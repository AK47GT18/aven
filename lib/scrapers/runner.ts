import { prisma } from "../prisma";
import {
  cleanupRedundantJobs,
  findCanonicalDuplicate,
  isDeadlinePassed,
  isOriginalCompanySource,
  isStaleHistoricalPosting,
} from "../jobs-maintenance";
import { SCRAPER_REGISTRY } from "./index";
import {
  extractExperienceYears,
  inferEmploymentType,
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

  let totalJobsCreated = 0;
  let totalScholarshipsCreated = 0;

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
          const inferredExp =
            job.experienceYears ??
            extractExperienceYears(
              `${job.requirements ?? ""}\n${job.description}`
            );
          const inferredType =
            job.employmentType ??
            inferEmploymentType(`${job.title}\n${job.description.slice(0, 600)}`);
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
              salary: job.salary ?? undefined,
              employmentType: inferredType,
              experienceYears: inferredExp ?? undefined,
              deadline: job.deadline ?? null,
              postedAt: job.postedAt ?? undefined,
              applyUrl: job.applyUrl ?? undefined,
            },
          });
          updated += 1;
        } else {
          // Block duplicates across sites using pattern recognition;
          // if an original company source arrives after an aggregator copy, upgrade the existing record to the original source.
          const duplicate = await findCanonicalDuplicate(
            {
              title: job.title,
              company: job.company,
              description: job.description,
            },
            source.id
          );

          if (duplicate) {
            duplicatesFlagged += 1;
            const incomingIsOriginal = isOriginalCompanySource(
              job.sourceUrl,
              source.type
            );
            const existingIsOriginal = isOriginalCompanySource(
              duplicate.sourceUrl,
              duplicate.sourceType
            );

            if (incomingIsOriginal && !existingIsOriginal) {
              await prisma.job.update({
                where: { id: duplicate.id },
                data: {
                  title: job.title,
                  company: job.company,
                  description: job.description,
                  requirements: job.requirements ?? undefined,
                  applyUrl: job.applyUrl ?? job.sourceUrl,
                  sourceUrl: job.sourceUrl,
                  sourceId: source.id,
                },
              });
              updated += 1;
            } else {
              skipped += 1;
            }
            continue;
          }

          await prisma.job.create({
            data: {
              title: job.title,
              company: job.company,
              description: job.description,
              requirements: job.requirements ?? null,
              level: job.level ?? null,
              field: job.field ?? null,
              district: job.district ?? null,
              experienceYears:
                job.experienceYears ??
                extractExperienceYears(
                  `${job.requirements ?? ""}\n${job.description}`
                ),
              salary: job.salary ?? null,
              employmentType:
                job.employmentType ??
                inferEmploymentType(
                  `${job.title}\n${job.description.slice(0, 600)}`
                ),
              deadline: job.deadline ?? null,
              applyUrl: job.applyUrl ?? job.sourceUrl,
              sourceUrl: job.sourceUrl,
              sourceId: source.id,
              status: "approved",
              isDuplicate: false,
              duplicateOfId: null,
              postedAt: job.postedAt ?? new Date(),
            },
          });
          created += 1;
          totalJobsCreated += 1;
        }
      }

      for (const sch of scholarships) {
        if (
          !isCompleteScholarship(sch) ||
          isDeadlinePassed(sch.deadline) ||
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
          totalScholarshipsCreated += 1;
        }
      }

      const itemsFound = jobs.length + scholarships.length;
      const status = itemsFound === 0 ? "empty" : "success";

      await prisma.scrapeRun.create({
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
      });
      await prisma.source.update({
        where: { id: source.id },
        data: {
          lastScrapedAt: new Date(),
          lastStatus: status,
        },
      });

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
    totalCreated: totalJobsCreated + totalScholarshipsCreated,
    jobsCreated: totalJobsCreated,
    scholarshipsCreated: totalScholarshipsCreated,
    cleanup,
    results,
  };
}
