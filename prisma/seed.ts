import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "../lib/prisma";

interface QualificationsSeed {
  levels: Array<{ name: string; rank: number }>;
  school_leaver_jobs: Record<string, string[]>;
  fields: Array<{
    field: string;
    jobs: Record<string, string[]>;
    related_fields: string[];
  }>;
  licensed_jobs: Array<{ title: string; licence: string }>;
  driving_jobs: Array<{
    class: string;
    vehicle: string;
    jobs: string[];
  }>;
  institutions: Record<
    string,
    Record<
      string,
      Array<{
        programme: string;
        field: string;
        jobs: string[];
      }>
    >
  >;
}

interface SourcesAndScholarshipsSeed {
  checked_on: string;
  facebook_manual_only?: string[];
  sources: Array<{
    name: string;
    url: string;
    type: string;
    notes?: string;
  }>;
  scholarships: Array<{
    name: string;
    levels: string[];
    provider?: string | null;
    country?: string | null;
    funding?: string | null;
    eligibility?: string | null;
    documents?: string | null;
    howToApply?: string | null;
    status_on_2026_12_27?: string;
    deadline: string | null;
    summary: string | null;
    url: string;
  }>;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parseIsoDateOrNull(value: string | null): Date | null {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return null;
  const date = new Date(`${value.trim()}T23:59:59Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

async function main() {
  const dataDir = path.join(process.cwd(), "data");
  const qualPath = path.join(dataDir, "malawi-jobs-by-qualification.json");
  const sourcesPath = path.join(dataDir, "sources-and-scholarships.json");

  const qualData = JSON.parse(
    fs.readFileSync(qualPath, "utf8")
  ) as QualificationsSeed;
  const sourcesData = JSON.parse(
    fs.readFileSync(sourcesPath, "utf8")
  ) as SourcesAndScholarshipsSeed;

  // 1. Qualification Levels
  for (const level of qualData.levels) {
    await prisma.qualificationLevel.upsert({
      where: { name: level.name },
      update: { rank: level.rank },
      create: { name: level.name, rank: level.rank },
    });
  }

  // 2. Career Fields (with related fields & jobsByLevel)
  for (const field of qualData.fields) {
    await prisma.careerField.upsert({
      where: { name: field.field },
      update: {
        relatedFields: field.related_fields ?? [],
        jobsByLevel: field.jobs ?? {},
      },
      create: {
        name: field.field,
        relatedFields: field.related_fields ?? [],
        jobsByLevel: field.jobs ?? {},
      },
    });
  }

  // 3. School-leaver, Licensed & Driving Job Title Suggestions (seed if empty)
  const existingSuggestions = await prisma.jobTitleSuggestion.count();
  if (existingSuggestions === 0) {
    const suggestionRows: Array<{
      title: string;
      category: string;
      levelName?: string;
      licence?: string;
      drivingClass?: string;
      vehicleType?: string;
    }> = [];

    for (const [levelName, titles] of Object.entries(
      qualData.school_leaver_jobs ?? {}
    )) {
      for (const title of titles) {
        suggestionRows.push({
          title,
          category: "school_leaver",
          levelName,
        });
      }
    }

    for (const item of qualData.licensed_jobs ?? []) {
      suggestionRows.push({
        title: item.title,
        category: "licensed",
        licence: item.licence,
      });
    }

    for (const group of qualData.driving_jobs ?? []) {
      for (const title of group.jobs) {
        suggestionRows.push({
          title,
          category: "driving",
          drivingClass: group.class,
          vehicleType: group.vehicle,
        });
      }
    }

    if (suggestionRows.length > 0) {
      await prisma.jobTitleSuggestion.createMany({ data: suggestionRows });
    }
  }

  // 4. Institution Programmes
  for (const [institution, levelsMap] of Object.entries(
    qualData.institutions ?? {}
  )) {
    for (const [levelName, programmes] of Object.entries(levelsMap)) {
      for (const prog of programmes) {
        await prisma.institutionProgramme.upsert({
          where: {
            institution_levelName_programme: {
              institution,
              levelName,
              programme: prog.programme,
            },
          },
          update: {
            fieldName: prog.field,
            jobs: prog.jobs ?? [],
          },
          create: {
            institution,
            levelName,
            programme: prog.programme,
            fieldName: prog.field,
            jobs: prog.jobs ?? [],
          },
        });
      }
    }
  }

  // 5. Sources (disabled and unapproved by default until admin enables)
  for (const src of sourcesData.sources) {
    await prisma.source.upsert({
      where: { url: src.url },
      update: {
        name: src.name,
        type: src.type,
        notes: src.notes ?? null,
      },
      create: {
        name: src.name,
        url: src.url,
        type: src.type,
        notes: src.notes ?? null,
        enabled: false,
        isApproved: false,
        respectRobotsTxt: true,
      },
    });
  }

  // 6. Seed Scholarships
  const verifiedDate = parseIsoDateOrNull(sourcesData.checked_on);
  for (const sch of sourcesData.scholarships) {
    const uniqueSourceUrl = `${sch.url}#${slugify(sch.name)}`;
    await prisma.scholarship.upsert({
      where: { sourceUrl: uniqueSourceUrl },
      update: {
        title: sch.name,
        levels: sch.levels ?? [],
        provider: sch.provider ?? null,
        country: sch.country ?? null,
        summary: sch.summary ?? null,
        eligibility: sch.eligibility ?? null,
        funding: sch.funding ?? null,
        documents: sch.documents ?? null,
        howToApply: sch.howToApply ?? null,
        deadline: parseIsoDateOrNull(sch.deadline),
        deadlineText: sch.deadline ?? null,
        statusNote: sch.status_on_2026_12_27 ?? null,
        officialLink: sch.url,
        lastVerified: verifiedDate,
      },
      create: {
        title: sch.name,
        levels: sch.levels ?? [],
        provider: sch.provider ?? null,
        country: sch.country ?? null,
        summary: sch.summary ?? null,
        eligibility: sch.eligibility ?? null,
        funding: sch.funding ?? null,
        documents: sch.documents ?? null,
        howToApply: sch.howToApply ?? null,
        deadline: parseIsoDateOrNull(sch.deadline),
        deadlineText: sch.deadline ?? null,
        statusNote: sch.status_on_2026_12_27 ?? null,
        officialLink: sch.url,
        sourceUrl: uniqueSourceUrl,
        status: "approved",
        lastVerified: verifiedDate,
      },
    });
  }

  const [levelsCount, fieldsCount, suggestionsCount, programmesCount, sourcesCount, scholarshipsCount, contentCount] =
    await Promise.all([
      prisma.qualificationLevel.count(),
      prisma.careerField.count(),
      prisma.jobTitleSuggestion.count(),
      prisma.institutionProgramme.count(),
      prisma.source.count(),
      prisma.scholarship.count(),
      prisma.content.count(),
    ]);

  // 7. Resources & Templates Content
  const contentPath = path.join(dataDir, "resources-content.json");
  if (fs.existsSync(contentPath)) {
    const contentItems = JSON.parse(fs.readFileSync(contentPath, "utf8")) as Array<{
      slug: string;
      type: string;
      title: string;
      summary: string;
      body: string;
      tags: string[];
      level: string | null;
      field: string | null;
      fileUrl: string | null;
      fileFormat: string | null;
    }>;

    for (const item of contentItems) {
      await prisma.content.upsert({
        where: { slug: item.slug },
        update: {
          type: item.type,
          title: item.title,
          summary: item.summary,
          body: item.body,
          tags: item.tags,
          level: item.level,
          field: item.field,
          fileUrl: item.fileUrl,
          fileFormat: item.fileFormat,
        },
        create: {
          ...item,
          isPublished: true,
        },
      });
    }
  }

  // 8. Seed Default Admin Account
  const adminEmail = "artkanjira@gmail.com";
  const adminPasswordHash = await hashPassword("Arthony@47K");
  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      role: "admin",
      emailVerified: true,
    },
    create: {
      name: "Art Kanjira",
      email: adminEmail,
      emailVerified: true,
      role: "admin",
    },
  });

  const existingCredentialAccount = await prisma.account.findFirst({
    where: { userId: adminUser.id, providerId: "credential" },
  });

  if (existingCredentialAccount) {
    await prisma.account.update({
      where: { id: existingCredentialAccount.id },
      data: { password: adminPasswordHash },
    });
  } else {
    await prisma.account.create({
      data: {
        userId: adminUser.id,
        accountId: adminUser.id,
        providerId: "credential",
        password: adminPasswordHash,
      },
    });
  }

  console.log("Seed complete:", {
    levels: levelsCount,
    fields: fieldsCount,
    jobSuggestions: suggestionsCount,
    institutionProgrammes: programmesCount,
    sources: sourcesCount,
    scholarships: scholarshipsCount,
    content: await prisma.content.count(),
    admin: adminEmail,
  });
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
