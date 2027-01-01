import { prisma } from "./prisma";
import {
  isNonJobDocumentTitle,
  isScholarshipListingTitle,
} from "./scrapers/utils";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

export function isDeadlinePassed(
  deadline: Date | null | undefined,
  now = new Date()
): boolean {
  if (!deadline) return false;
  return deadline.getTime() < now.getTime();
}

export function isExpiredOver30Days(
  deadline: Date | null | undefined,
  now = new Date()
): boolean {
  if (!deadline) return false;
  return deadline.getTime() < now.getTime() - THIRTY_DAYS_MS;
}

/**
 * Rejects expired postings (deadline passed) and old archived postings
 * (e.g. 2014/2015 RBM notices or posts >30 days old) even when no explicit closing deadline was parsed.
 */
export function isStaleHistoricalPosting(
  params: {
    title: string;
    description?: string | null;
    deadline?: Date | null;
    postedAt?: Date | null;
  },
  now = new Date()
): boolean {
  if (isDeadlinePassed(params.deadline, now)) return true;

  const cutoff30 = now.getTime() - THIRTY_DAYS_MS;
  if (params.postedAt && params.postedAt.getTime() < cutoff30) {
    return true;
  }

  // If there is no future deadline, reject titles/snippets that clearly reference an old archive year (< currentYear - 1, e.g. 2015..2025 in 2027)
  if (!params.deadline || params.deadline.getTime() <= now.getTime()) {
    const currentYear = now.getUTCFullYear();
    const yearMatches = `${params.title} ${(params.description ?? "").slice(0, 220)}`.match(
      /\b(20\d{2})\b/g
    );
    if (yearMatches && yearMatches.some((y) => Number(y) < currentYear - 1)) {
      return true;
    }
  }

  return false;
}

const DISTRICTS_SUFFIX_RE =
  /\s*[|\-–—,(]\s*(lilongwe|blantyre|mzuzu|zomba|mangochi|kasungu|salima|karonga|mulanje|thyolo|dedza|balaka|ntcheu|mzimba|nkhotakota|chikwawa|nsanje|mchinji|dowa|phalombe|rumphi|nkhata bay|chitipa|mwanza|neno|chiradzulu|machinga|ntchisi|likoma|malawi|remote|nationwide)\)?\s*$/i;

export function normalizeJobTitle(title: string): string {
  let clean = title.trim().toLowerCase();
  // Strip trailing district/location tags like "FINANCE OFFICER | Ntcheu"
  clean = clean.replace(DISTRICTS_SUFFIX_RE, "");
  clean = clean.replace(/[^a-z0-9]+/g, " ").trim();
  return clean;
}

const TITLE_STOP_WORDS = new Set([
  "job",
  "jobs",
  "vacancy",
  "vacancies",
  "position",
  "opportunity",
  "urgent",
  "re",
  "advertised",
  "readvertised",
  "remote",
  "full",
  "time",
  "part",
  "contract",
  "malawi",
  "the",
  "and",
  "of",
  "for",
  "in",
  "to",
  "a",
  "an",
  "at",
  "with",
]);

function tokenizeMeaningful(text: string): Set<string> {
  const tokens = normalizeJobTitle(text)
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !TITLE_STOP_WORDS.has(t));
  return new Set(tokens);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const t of a) {
    if (b.has(t)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function normalizeCompanyName(company?: string | null): string {
  if (!company) return "";
  return company
    .toLowerCase()
    .replace(
      /\b(?:limited|ltd|plc|inc|malawi|corp|corporation|company|co|trust|foundation|group|holdings|services|lilongwe|blantyre|mzuzu|zomba)\b/g,
      ""
    )
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function bigramSimilarity(a: string, b: string): number {
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const getBigrams = (s: string) => {
    const set = new Set<string>();
    for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
    return set;
  };
  const ba = getBigrams(a);
  const bb = getBigrams(b);
  let overlap = 0;
  for (const bg of ba) {
    if (bb.has(bg)) overlap += 1;
  }
  return (2 * overlap) / (ba.size + bb.size);
}

function companiesLikelySame(rawA?: string | null, rawB?: string | null): boolean {
  const a = normalizeCompanyName(rawA);
  const b = normalizeCompanyName(rawB);
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;
  // Shared primary brand token (e.g. "sunbird lilongwe" vs "sunbird tourism")
  const firstA = a.split(/\s+/)[0] ?? "";
  const firstB = b.split(/\s+/)[0] ?? "";
  if (firstA.length >= 4 && firstA === firstB) return true;
  // Typo-tolerant similarity (e.g. "mthunzi" vs "mnthuzi")
  if (bigramSimilarity(a.replace(/\s+/g, ""), b.replace(/\s+/g, "")) >= 0.72) {
    return true;
  }
  return false;
}

const GENERIC_MULTI_ROLE_RE =
  /^(?:multiple\s+(?:positions?|vacancies|roles)|various\s+(?:vacancies|positions)|vacancies|general\s+worker|field\s+officers?)$/i;

function extractDescriptionSentences(desc?: string | null): Set<string> {
  if (!desc) return new Set();
  const sentences = desc
    .slice(0, 1800)
    .toLowerCase()
    .split(/[\n.!?;]+/)
    .map((s) => s.replace(/[^a-z0-9]+/g, " ").trim())
    .filter((s) => s.length >= 35);
  return new Set(sentences);
}

function isGenericCompany(company?: string | null): boolean {
  if (!company) return true;
  return /^(?:employer\s+on|listed\s+on|unknown|not\s+confirmed)/i.test(company.trim());
}

/**
 * Pure text pattern-recognition duplicate detector (no AI):
 * checks exact normalized title + company compatibility, meaningful-token Jaccard similarity,
 * and description sentence overlap so different employers with similar titles are never merged.
 */
export function isLikelyDuplicateJob(
  a: { title: string; company?: string | null; description?: string | null },
  b: { title: string; company?: string | null; description?: string | null }
): boolean {
  const normA = normalizeJobTitle(a.title);
  const normB = normalizeJobTitle(b.title);
  if (!normA || !normB) return false;

  const bothKnown =
    !isGenericCompany(a.company) && !isGenericCompany(b.company);
  const sameCompany = bothKnown && companiesLikelySame(a.company, b.company);

  // Never treat generic multi-role titles ("Multiple Positions") from different companies as duplicates
  if (bothKnown && !sameCompany && (GENERIC_MULTI_ROLE_RE.test(normA) || GENERIC_MULTI_ROLE_RE.test(normB))) {
    return false;
  }

  // If both companies are clearly different AND descriptions don't overlap, skip
  if (bothKnown && !sameCompany) {
    if (a.description && b.description) {
      const sentA = extractDescriptionSentences(a.description);
      const sentB = extractDescriptionSentences(b.description);
      if (sentA.size >= 2 && sentB.size >= 2) {
        let shared = 0;
        for (const s of sentA) {
          if (sentB.has(s)) shared += 1;
        }
        if (shared >= 2 || shared / Math.min(sentA.size, sentB.size) >= 0.35) {
          return normA === normB || jaccardSimilarity(tokenizeMeaningful(a.title), tokenizeMeaningful(b.title)) >= 0.5;
        }
      }
    }
    return false;
  }

  if (normA === normB) return true;

  const tokA = tokenizeMeaningful(a.title);
  const tokB = tokenizeMeaningful(b.title);
  const titleSim = jaccardSimilarity(tokA, tokB);

  if (titleSim >= 0.78) return true;

  if (sameCompany && titleSim >= 0.52) return true;

  if (titleSim >= 0.35 && a.description && b.description) {
    const sentA = extractDescriptionSentences(a.description);
    const sentB = extractDescriptionSentences(b.description);
    if (sentA.size >= 2 && sentB.size >= 2) {
      let shared = 0;
      for (const s of sentA) {
        if (sentB.has(s)) shared += 1;
      }
      if (shared >= 3 || shared / Math.min(sentA.size, sentB.size) >= 0.45) {
        return true;
      }
    }
  }

  return false;
}

export function isOriginalCompanySource(
  sourceUrl?: string | null,
  sourceType?: string | null
): boolean {
  const t = (sourceType ?? "").toLowerCase();
  if (
    t === "company" ||
    t === "government" ||
    t === "parastatal" ||
    t === "regulator"
  ) {
    return true;
  }
  const u = (sourceUrl ?? "").toLowerCase();
  return /\b(?:mra\.mw|escom\.mw|rbm\.mw|macra\.mw|labour\.gov\.mw|smartrecruiters\.com\/standardbankgroup|sunking\.pinpointhq\.com|mcidirecthire\.com|idias\.mw|edf\.mw|raiplymalawi\.com|mtl\.mw|airtel|tnm\.co\.mw|fdh\.co\.mw)\b/.test(
    u
  );
}

export async function findCanonicalDuplicate(
  candidate:
    | string
    | { title: string; company?: string | null; description?: string | null },
  excludeSourceId?: string | null
): Promise<{
  id: string;
  sourceId: string | null;
  sourceUrl: string;
  sourceType: string | null;
} | null> {
  const cand =
    typeof candidate === "string" ? { title: candidate } : candidate;
  const normalized = normalizeJobTitle(cand.title);
  if (normalized.length < 4) return null;

  const recentJobs = await prisma.job.findMany({
    where: {
      status: { not: "hidden" },
      isDuplicate: false,
      ...(excludeSourceId ? { sourceId: { not: excludeSourceId } } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: 300,
    select: {
      id: true,
      title: true,
      company: true,
      description: true,
      sourceId: true,
      sourceUrl: true,
      source: { select: { type: true } },
    },
  });

  const match = recentJobs.find((j) => isLikelyDuplicateJob(cand, j));
  return match
    ? {
        id: match.id,
        sourceId: match.sourceId,
        sourceUrl: match.sourceUrl ?? "",
        sourceType: match.source?.type ?? null,
      }
    : null;
}

export async function getRedundantJobsReport() {
  const cutoff30Days = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const [duplicates, expiredOver30Days] = await Promise.all([
    prisma.job.findMany({
      where: { isDuplicate: true },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { source: { select: { name: true } } },
    }),
    prisma.job.findMany({
      where: {
        OR: [
          { deadline: { lt: cutoff30Days } },
          { deadline: null, createdAt: { lt: cutoff30Days } },
        ],
      },
      orderBy: { createdAt: "asc" },
      take: 100,
      include: { source: { select: { name: true } } },
    }),
  ]);

  return { duplicates, expiredOver30Days };
}

/**
 * Keeps ONE canonical listing per normalized title group, transfers any SavedItems
 * from duplicate rows to the canonical row, deletes the redundant duplicates,
 * and prunes unsaved jobs older than 30 days past deadline/creation.
 */
export async function cleanupRedundantJobs() {
  const now = new Date();
  const cutoff30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const allJobs = await prisma.job.findMany({
    orderBy: [{ createdAt: "asc" }],
    include: {
      source: { select: { type: true } },
      _count: { select: { savedBy: true } },
    },
  });

  const groups: Array<typeof allJobs> = [];
  for (const job of allJobs) {
    const key = normalizeJobTitle(job.title);
    if (!key) continue;
    const matchGroup = groups.find((g) => isLikelyDuplicateJob(job, g[0]));
    if (matchGroup) {
      matchGroup.push(job);
    } else {
      groups.push([job]);
    }
  }

  let duplicatesDeleted = 0;
  let keptCanonical = 0;
  const deletedIds = new Set<string>();

  for (const group of groups) {
    if (group.length <= 1) continue;

    // Pick best canonical job to keep: original company source > approved > most detailed > earliest
    const sorted = [...group].sort((a, b) => {
      const aOrig = isOriginalCompanySource(a.sourceUrl, a.source?.type) ? 1 : 0;
      const bOrig = isOriginalCompanySource(b.sourceUrl, b.source?.type) ? 1 : 0;
      if (aOrig !== bOrig) return bOrig - aOrig;
      if (a.status === "approved" && b.status !== "approved") return -1;
      if (b.status === "approved" && a.status !== "approved") return 1;
      if (b.description.length !== a.description.length) {
        return b.description.length - a.description.length;
      }
      return a.createdAt.getTime() - b.createdAt.getTime();
    });

    const canonical = sorted[0];
    keptCanonical += 1;

    if (canonical.isDuplicate || canonical.duplicateOfId) {
      await prisma.job.update({
        where: { id: canonical.id },
        data: { isDuplicate: false, duplicateOfId: null },
      });
    }

    for (const extra of sorted.slice(1)) {
      // Preserve user's saved item by moving it to the canonical job if needed
      if (extra._count.savedBy > 0) {
        const savedRows = await prisma.savedItem.findMany({
          where: { jobId: extra.id },
        });
        for (const s of savedRows) {
          const alreadySaved = await prisma.savedItem.findUnique({
            where: { userId_jobId: { userId: s.userId, jobId: canonical.id } },
          });
          if (!alreadySaved) {
            await prisma.savedItem.update({
              where: { id: s.id },
              data: { jobId: canonical.id },
            });
          } else {
            await prisma.savedItem.delete({ where: { id: s.id } });
          }
        }
      }

      await prisma.job.delete({ where: { id: extra.id } });
      deletedIds.add(extra.id);
      duplicatesDeleted += 1;
    }
  }

  // Delete jobs whose deadline has passed, or >30 days old with no deadline
  const expiredJobsDelete = await prisma.job.deleteMany({
    where: {
      id: { notIn: Array.from(deletedIds) },
      OR: [
        { deadline: { lt: now } },
        { postedAt: { lt: cutoff30Days } },
        { deadline: null, createdAt: { lt: cutoff30Days } },
      ],
    },
  });

  // Also prune any remaining active jobs whose title/summary clearly references an old year, scholarship, or non-job act/document
  const currentYear = new Date().getUTCFullYear();
  const candidates = await prisma.job.findMany({
    where: { id: { notIn: Array.from(deletedIds) } },
    select: {
      id: true,
      title: true,
      description: true,
      deadline: true,
      postedAt: true,
      sourceUrl: true,
    },
  });
  const staleIds = candidates
    .filter(
      (j) =>
        isScholarshipListingTitle(j.title) ||
        isNonJobDocumentTitle(j.title, j.sourceUrl) ||
        (!j.deadline && isStaleHistoricalPosting(j))
    )
    .map((j) => j.id);
  let historicalDeleted = 0;
  if (staleIds.length > 0 && currentYear >= 2024) {
    const res = await prisma.job.deleteMany({ where: { id: { in: staleIds } } });
    historicalDeleted = res.count;
  }

  // Delete scholarships whose deadline has passed
  const expiredScholarshipsDelete = await prisma.scholarship.deleteMany({
    where: {
      deadline: { lt: now },
    },
  });

  // Remove outdated Ntchito aggregator jobs & source if still present
  const ntchitoSource = await prisma.source.findUnique({
    where: { url: "https://ntchito.com/" },
    select: { id: true },
  });
  let ntchitoDeleted = 0;
  if (ntchitoSource) {
    const delJobs = await prisma.job.deleteMany({
      where: { sourceId: ntchitoSource.id },
    });
    ntchitoDeleted = delJobs.count;
    await prisma.source.delete({ where: { id: ntchitoSource.id } });
  }

  return {
    keptCanonical,
    duplicatesDeleted,
    expiredOver30DaysDeleted: expiredJobsDelete.count + historicalDeleted + ntchitoDeleted,
    expiredScholarshipsDeleted: expiredScholarshipsDelete.count,
  };
}
