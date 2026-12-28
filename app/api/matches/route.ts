import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  isClosingSoon,
  JOB_CLOSING_SOON_DAYS,
  SCHOLARSHIP_CLOSING_SOON_DAYS,
} from "@/lib/constants";

export async function GET(request: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "matches-get",
    limit: 45,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const profile = await prisma.profile.findUnique({
    where: { userId: authResult.user.id },
  });

  if (
    !profile ||
    (!profile.level &&
      !profile.field &&
      !profile.district &&
      !profile.licence &&
      (!profile.skills || profile.skills.length === 0))
  ) {
    return NextResponse.json({
      profileComplete: false,
      exactJobs: [],
      relatedJobs: [],
      matchedScholarships: [],
    });
  }

  const [levelRows, fieldRow, jobs, scholarships] = await Promise.all([
    prisma.qualificationLevel.findMany({ orderBy: { rank: "asc" } }),
    profile.field
      ? prisma.careerField.findUnique({ where: { name: profile.field } })
      : Promise.resolve(null),
    prisma.job.findMany({
      where: { status: "approved" },
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      take: 100,
    }),
    prisma.scholarship.findMany({
      where: { status: "approved" },
      orderBy: [{ deadline: "asc" }, { createdAt: "desc" }],
      take: 50,
    }),
  ]);

  const rankMap = new Map(levelRows.map((l) => [l.name, l.rank]));
  const userRank = profile.level ? (rankMap.get(profile.level) ?? 0) : 0;
  const relatedFieldNames = new Set(fieldRow?.relatedFields ?? []);

  const userKeywords = [
    ...(profile.skills ?? []),
    ...(profile.licence ? [profile.licence] : []),
    ...(profile.licenceLevel ? [profile.licenceLevel] : []),
  ]
    .map((k) => k.trim().toLowerCase())
    .filter((k) => k.length >= 2);

  const exactJobs: Array<
    typeof jobs[number] & {
      matchType: "exact";
      closingSoon: boolean;
      matchedKeywords: string[];
    }
  > = [];
  const relatedJobs: Array<
    typeof jobs[number] & {
      matchType: "related";
      closingSoon: boolean;
      matchedKeywords: string[];
    }
  > = [];

  for (const job of jobs) {
    const jobRank = job.level ? (rankMap.get(job.level) ?? 0) : 0;
    const levelOk =
      !profile.level || !job.level || jobRank <= userRank;
    const expOk =
      job.experienceYears == null ||
      job.experienceYears <= profile.experienceYears;

    if (!levelOk || !expOk) continue;

    const exactField =
      !profile.field ||
      !job.field ||
      job.field.toLowerCase() === profile.field.toLowerCase();

    const districtOk =
      !profile.district ||
      !job.district ||
      job.district === "Nationwide / Remote" ||
      job.district.toLowerCase() === profile.district.toLowerCase();

    const isRelatedField =
      Boolean(job.field) &&
      Array.from(relatedFieldNames).some(
        (rf) => rf.toLowerCase() === job.field!.toLowerCase()
      );

    const haystack = `${job.title} ${job.description} ${job.requirements ?? ""} ${job.field ?? ""}`.toLowerCase();
    const matchedKeywords = userKeywords.filter((kw) => haystack.includes(kw));

    const closingSoon = isClosingSoon(job.deadline, JOB_CLOSING_SOON_DAYS);

    if (
      (exactField && districtOk && (job.field || job.level || job.district)) ||
      matchedKeywords.length >= 2
    ) {
      exactJobs.push({ ...job, matchType: "exact", closingSoon, matchedKeywords });
    } else if (isRelatedField || exactField || matchedKeywords.length >= 1) {
      relatedJobs.push({ ...job, matchType: "related", closingSoon, matchedKeywords });
    }
  }

  exactJobs.sort((a, b) => b.matchedKeywords.length - a.matchedKeywords.length);
  relatedJobs.sort((a, b) => b.matchedKeywords.length - a.matchedKeywords.length);

  const matchedScholarships = scholarships
    .filter((s) => {
      const levelOk =
        !profile.level ||
        s.levels.some((lvl) => {
          const lvlRank = rankMap.get(lvl) ?? 0;
          return lvlRank >= userRank && lvlRank <= userRank + 1;
        });
      if (!levelOk) return false;

      if (!profile.field || !s.fields || s.fields.length === 0) return true;
      const userFieldLower = profile.field.toLowerCase();
      const exactField = s.fields.some((f) => f.toLowerCase() === userFieldLower);
      const relatedField = s.fields.some((f) =>
        Array.from(relatedFieldNames).some(
          (rf) => rf.toLowerCase() === f.toLowerCase()
        )
      );
      return exactField || relatedField;
    })
    .sort((a, b) => {
      if (!profile.field) return 0;
      const userFieldLower = profile.field.toLowerCase();
      const aExact = a.fields?.some((f) => f.toLowerCase() === userFieldLower) ? 1 : 0;
      const bExact = b.fields?.some((f) => f.toLowerCase() === userFieldLower) ? 1 : 0;
      return bExact - aExact;
    })
    .map((s) => ({
      ...s,
      closingSoon: isClosingSoon(s.deadline, SCHOLARSHIP_CLOSING_SOON_DAYS),
    }));

  return NextResponse.json({
    profileComplete: true,
    exactJobs: exactJobs.slice(0, 20),
    relatedJobs: relatedJobs.slice(0, 20),
    matchedScholarships: matchedScholarships.slice(0, 15),
  });
}
