import { prisma } from "../prisma";
import {
  cleanupRedundantJobs,
  findCanonicalDuplicate,
  isExpiredOver30Days,
  isStaleHistoricalPosting,
} from "../jobs-maintenance";
import { SCRAPER_REGISTRY } from "./index";
import {
  inferField,
  isAllowedByRobots,
  isNonJobDocumentTitle,
  isScholarshipListingTitle,
  ScrapedJob,
  ScrapedScholarship,
} from "./utils";

const MAX_RUN_MS = 250_000; // Stay safely under 300s Vercel limit

function isCompleteJob(job: ScrapedJob): boolean {
  return (
    job.title.trim().length >= 3 &&
    job.company.trim().length >= 2 &&
    job.description.trim().length >= 15 &&
    Boolean(job.sourceUrl)
  );
}

function isCompleteScholarship(sch: ScrapedScholarship): boolean {
  return (
    sch.title.trim().length >= 4 &&
    sch.levels.length > 0 &&
    Boolean(sch.sourceUrl)
  );
}

export async function runScrapeBatch(options?: {
  batchIndex?: number;
  batchCount?: number;
  sourceId?: string;
}) {
  const startedAt = Date.now();
  const batchCount = Math.max(1, options?.batchCount ?? 4);
  const batchIndex = options?.batchIndex;

  const allSources = await prisma.source.findMany({
    where: {
      isApproved: true,
      enabled: true,
      ...(options?.sourceId ? { id: options.sourceId } : {}),
    },
    orderBy: { name: "asc" },
  });

  const targetSources =
    typeof batchIndex === "number" && !options?.sourceId
      ? allSources.filter((_, idx) => idx % batchCount === batchIndex % batchCount)
      : allSources;

  const results: Array<{
    source: string;
    status: string;
    found: number;
    created: number;
    updated: number;
    skipped: number;
    duplicatesFlagged: number;
    error?: string;
  }> = [];

  for (const source of targetSources) {
    if (Date.now() - startedAt > MAX_RUN_MS) {
      break;
    }

    const runStarted = new Date();
    const scraper = SCRAPER_REGISTRY[source.url];

    if (!scraper) {
      await prisma.scrapeRun.create({
        data: {
          sourceId: source.id,
          startedAt: runStarted,
          finishedAt: new Date(),
          status: "failed",
          errorMessage: `No scraper registered for ${source.url}`,
        },
      });
      results.push({
        source: source.name,
        status: "failed",
        found: 0,
        created: 0,
        updated: 0,
        skipped: 0,
        duplicatesFlagged: 0,
        error: "No scraper registered",
      });
      continue;
    }

    try {
      if (source.respectRobotsTxt) {
        const allowed = await isAllowedByRobots(source.url);
        if (!allowed) {
          await prisma.scrapeRun.create({
            data: {
              sourceId: source.id,
              startedAt: runStarted,
              finishedAt: new Date(),
              status: "failed",
              errorMessage: "Blocked by robots.txt",
            },
          });
          results.push({
            source: source.name,
            status: "failed",
            found: 0,
            created: 0,
            updated: 0,
            skipped: 0,
            duplicatesFlagged: 0,
            error: "Blocked by robots.txt",
          });
          continue;
        }
      }

      const output = await scraper();
      const jobs = output.jobs ?? [];
      const scholarships = output.scholarships ?? [];
      let skipped = output.skipped ?? 0;
      let created = 0;
      let updated = 0;
      let duplicatesFlagged = 0;
      const batchUrls = new Set<string>();

      for (const job of jobs) {
        if (
          !isCompleteJob(job) ||
          isNonJobDocumentTitle(job.title, job.sourceUrl) ||
          isScholarshipListingTitle(job.title) ||
          isStaleHistoricalPosting(job) ||
          batchUrls.has(job.sourceUrl)
        ) {
          skipped += 1;
          continue;
        }
        batchUrls.add(job.sourceUrl);

        const existing = await prisma.job.findUnique({
          where: { sourceUrl: job.sourceUrl },
          select: { id: true, status: true },
        });

        if (existing) {
          // Never restore hidden listings
          if (existing.status === "hidden") {
            skipped += 1;
            continue;
          }
          await prisma.job.update({
            where: { id: existing.id },
            data: {
              title: job.title,
              company: job.company,
              description: job.description,
              requirements: job.requirements ?? undefined,
              level: job.level ?? undefined,
              field: job.field ?? undefined,
              district: job.district ?? undefined,
              deadline: job.deadline ?? null,
              postedAt: job.postedAt ?? undefined,
              applyUrl: job.applyUrl ?? undefined,
            },
          });
          updated += 1;
        } else {
          // Check likely duplicate across sites using normalized title
          const duplicate = await findCanonicalDuplicate(job.title, source.id);

          if (duplicate) duplicatesFlagged += 1;

          await prisma.job.create({
            data: {
              title: job.title,
              company: job.company,
              description: job.description,
              requirements: job.requirements ?? null,
              level: job.level ?? null,
              field: job.field ?? null,
              district: job.district ?? null,
              experienceYears: job.experienceYears ?? null,
              salary: job.salary ?? null,
              employmentType: job.employmentType ?? null,
              deadline: job.deadline ?? null,
              applyUrl: job.applyUrl ?? job.sourceUrl,
              sourceUrl: job.sourceUrl,
              sourceId: source.id,
              status: "approved",
              isDuplicate: Boolean(duplicate),
              duplicateOfId: duplicate?.id ?? null,
              postedAt: job.postedAt ?? new Date(),
            },
          });
          created += 1;
        }
      }

      for (const sch of scholarships) {
        if (
          !isCompleteScholarship(sch) ||
          isExpiredOver30Days(sch.deadline) ||
          batchUrls.has(sch.sourceUrl)
        ) {
          skipped += 1;
          continue;
        }
        batchUrls.add(sch.sourceUrl);

        const existing = await prisma.scholarship.findUnique({
          where: { sourceUrl: sch.sourceUrl },
          select: { id: true, status: true },
        });

        if (existing) {
          // Never restore hidden listings
          if (existing.status === "hidden") {
            skipped += 1;
            continue;
          }
          const inferredSchField =
            sch.fields && sch.fields.length > 0
              ? sch.fields
              : (() => {
                  const f = inferField(`${sch.title} ${sch.summary ?? ""}`);
                  return f ? [f] : [];
                })();

          await prisma.scholarship.update({
            where: { id: existing.id },
            data: {
              title: sch.title,
              levels: sch.levels,
              fields: inferredSchField,
              provider: sch.provider ?? undefined,
              country: sch.country ?? undefined,
              summary: sch.summary ?? undefined,
              eligibility: sch.eligibility ?? undefined,
              funding: sch.funding ?? undefined,
              documents: sch.documents ?? undefined,
              howToApply: sch.howToApply ?? undefined,
              deadline: sch.deadline ?? undefined,
              deadlineText: sch.deadlineText ?? undefined,
              statusNote: sch.statusNote ?? undefined,
              officialLink: sch.officialLink ?? undefined,
              lastVerified: new Date(),
            },
          });
          updated += 1;
        } else {
          const duplicate = await prisma.scholarship.findFirst({
            where: {
              title: { equals: sch.title, mode: "insensitive" },
              sourceId: { not: source.id },
              status: { not: "hidden" },
            },
            select: { id: true },
          });

          if (duplicate) duplicatesFlagged += 1;

          const inferredSchField =
            sch.fields && sch.fields.length > 0
              ? sch.fields
              : (() => {
                  const f = inferField(`${sch.title} ${sch.summary ?? ""}`);
                  return f ? [f] : [];
                })();

          await prisma.scholarship.create({
            data: {
              title: sch.title,
              levels: sch.levels,
              fields: inferredSchField,
              provider: sch.provider ?? null,
              country: sch.country ?? null,
              summary: sch.summary ?? null,
              eligibility: sch.eligibility ?? null,
              funding: sch.funding ?? null,
              documents: sch.documents ?? null,
              howToApply: sch.howToApply ?? null,
              deadline: sch.deadline ?? null,
              deadlineText: sch.deadlineText ?? null,
              statusNote: sch.statusNote ?? null,
              officialLink: sch.officialLink ?? sch.sourceUrl,
              sourceUrl: sch.sourceUrl,
              sourceId: source.id,
              status: "approved",
              isDuplicate: Boolean(duplicate),
              duplicateOfId: duplicate?.id ?? null,
              lastVerified: new Date(),
            },
          });
          created += 1;
        }
      }

      const itemsFound = jobs.length + scholarships.length;
      const status = itemsFound === 0 ? "empty" : "success";

      await prisma.$transaction([
        prisma.scrapeRun.create({
          data: {
            sourceId: source.id,
            startedAt: runStarted,
            finishedAt: new Date(),
            status,
            itemsFound,
            itemsCreated: created,
            itemsUpdated: updated,
            itemsSkipped: skipped,
            duplicatesFlagged,
          },
        }),
        prisma.source.update({
          where: { id: source.id },
          data: {
            lastScrapedAt: new Date(),
            lastStatus: status,
          },
        }),
      ]);

      results.push({
        source: source.name,
        status,
        found: itemsFound,
        created,
        updated,
        skipped,
        duplicatesFlagged,
      });
    } catch (err) {
      const errorMessage =
        err instanceof Error ? err.message : "Unknown scraper error";

      await prisma.$transaction([
        prisma.scrapeRun.create({
          data: {
            sourceId: source.id,
            startedAt: runStarted,
            finishedAt: new Date(),
            status: "failed",
            errorMessage,
          },
        }),
        prisma.source.update({
          where: { id: source.id },
          data: {
            lastScrapedAt: new Date(),
            lastStatus: "failed",
          },
        }),
      ]);

      results.push({
        source: source.name,
        status: "failed",
        found: 0,
        created: 0,
        updated: 0,
        skipped: 0,
        duplicatesFlagged: 0,
        error: errorMessage,
      });
    }
  }

  const cleanup = await cleanupRedundantJobs().catch(() => null);

  return {
    durationMs: Date.now() - startedAt,
    sourcesProcessed: results.length,
    cleanup,
    results,
  };
}
