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

  // If there is no future deadline, reject titles/snippets that clearly reference an old year (2000..currentYear-1)
  if (!params.deadline || params.deadline.getTime() <= now.getTime()) {
    const currentYear = now.getUTCFullYear();
    const yearMatches = `${params.title} ${(params.description ?? "").slice(0, 220)}`.match(
      /\b(20\d{2})\b/g
    );
    if (yearMatches && yearMatches.some((y) => Number(y) < currentYear)) {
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

export async function findCanonicalDuplicate(
  title: string,
  excludeSourceId?: string | null
): Promise<{ id: string } | null> {
  const normalized = normalizeJobTitle(title);
  if (normalized.length < 4) return null;

  const recentJobs = await prisma.job.findMany({
    where: {
      status: { not: "hidden" },
      isDuplicate: false,
      ...(excludeSourceId ? { sourceId: { not: excludeSourceId } } : {}),
    },
    orderBy: { createdAt: "asc" },
    take: 300,
    select: { id: true, title: true },
  });

  const match = recentJobs.find(
    (j) => normalizeJobTitle(j.title) === normalized
  );
  return match ? { id: match.id } : null;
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
      _count: { select: { savedBy: true } },
    },
  });

  const groups = new Map<string, typeof allJobs>();
  for (const job of allJobs) {
    const key = normalizeJobTitle(job.title);
    if (!key) continue;
    const list = groups.get(key) ?? [];
    list.push(job);
    groups.set(key, list);
  }

  let duplicatesDeleted = 0;
  let keptCanonical = 0;
  const deletedIds = new Set<string>();

  for (const group of groups.values()) {
    if (group.length <= 1) continue;

    // Pick best canonical job to keep: approved > most detailed description > earliest
    const sorted = [...group].sort((a, b) => {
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
