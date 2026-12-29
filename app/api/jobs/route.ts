import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isClosingSoon, JOB_CLOSING_SOON_DAYS } from "@/lib/constants";
import { resolveQualificationLinks } from "@/lib/qualification-matching";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`jobs:${ip}`, 90, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please slow down." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q")?.trim() || "").slice(0, 100);
  const level = (searchParams.get("level")?.trim() || "").slice(0, 80);
  const field = (searchParams.get("field")?.trim() || "").slice(0, 150);
  const district = (searchParams.get("district")?.trim() || "").slice(0, 100);
  const windowParam = searchParams.get("window")?.trim() || "30d";
  const includeDuplicates = searchParams.get("includeDuplicates") === "true";
  const closingSoonOnly = searchParams.get("closingSoon") === "true";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(searchParams.get("limit") || "20", 10) || 20));

  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const closingCutoff = new Date(
    now.getTime() + JOB_CLOSING_SOON_DAYS * 24 * 60 * 60 * 1000
  );

  const andConditions: Array<Record<string, unknown>> = [];

  if (windowParam === "30d") {
    andConditions.push(
      {
        OR: [
          { postedAt: { gte: thirtyDaysAgo } },
          { postedAt: null, createdAt: { gte: thirtyDaysAgo } },
        ],
      },
      {
        OR: [{ deadline: { gte: now } }, { deadline: null }],
      }
    );
  }

  if (q) {
    const lowerQ = q.toLowerCase();
    const links = resolveQualificationLinks([q]);
    const synonyms = new Set<string>([q, ...links.keywords]);

    const tokens = lowerQ
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);

    const synonymOrs = Array.from(synonyms).flatMap((term) => [
      { title: { contains: term, mode: "insensitive" as const } },
      { company: { contains: term, mode: "insensitive" as const } },
      { description: { contains: term, mode: "insensitive" as const } },
      { requirements: { contains: term, mode: "insensitive" as const } },
      { field: { contains: term, mode: "insensitive" as const } },
      { district: { contains: term, mode: "insensitive" as const } },
    ]);

    if (tokens.length > 1) {
      andConditions.push({
        OR: [
          ...synonymOrs,
          {
            AND: tokens.map((tok) => ({
              OR: [
                { title: { contains: tok, mode: "insensitive" as const } },
                { description: { contains: tok, mode: "insensitive" as const } },
                { requirements: { contains: tok, mode: "insensitive" as const } },
                { field: { contains: tok, mode: "insensitive" as const } },
              ],
            })),
          },
        ],
      });
    } else {
      andConditions.push({ OR: synonymOrs });
    }
  }

  if (field) {
    if (field === "Internship") {
      andConditions.push({
        OR: [
          { employmentType: { contains: "Intern", mode: "insensitive" as const } },
          { title: { contains: "intern", mode: "insensitive" as const } },
          { title: { contains: "graduate trainee", mode: "insensitive" as const } },
          { title: { contains: "attachment", mode: "insensitive" as const } },
          { title: { contains: "apprentice", mode: "insensitive" as const } },
        ],
      });
    } else if (field === "General") {
      andConditions.push({
        OR: [
          { field: null },
          { field: { contains: "General", mode: "insensitive" as const } },
          { field: { contains: "Support", mode: "insensitive" as const } },
          { field: { contains: "Domestic", mode: "insensitive" as const } },
          { field: { contains: "Transport", mode: "insensitive" as const } },
          { field: { contains: "Trades", mode: "insensitive" as const } },
          { title: { contains: "driver", mode: "insensitive" as const } },
          { title: { contains: "maid", mode: "insensitive" as const } },
          { title: { contains: "cleaner", mode: "insensitive" as const } },
          { title: { contains: "guard", mode: "insensitive" as const } },
          { title: { contains: "messenger", mode: "insensitive" as const } },
        ],
      });
    } else if (/ict|computer|software|tech|stem|data|network|systems/i.test(field)) {
      andConditions.push({
        OR: [
          { field: { contains: "ICT", mode: "insensitive" as const } },
          { field: { contains: "Computer", mode: "insensitive" as const } },
          { field: { contains: "Information Technology", mode: "insensitive" as const } },
          { title: { contains: "software", mode: "insensitive" as const } },
          { title: { contains: "developer", mode: "insensitive" as const } },
          { title: { contains: "programmer", mode: "insensitive" as const } },
          { title: { contains: "ict", mode: "insensitive" as const } },
          { title: { contains: "computer", mode: "insensitive" as const } },
          { title: { contains: "it officer", mode: "insensitive" as const } },
          { title: { contains: "it support", mode: "insensitive" as const } },
          { title: { contains: "systems administrator", mode: "insensitive" as const } },
          { title: { contains: "systems engineer", mode: "insensitive" as const } },
          { title: { contains: "network", mode: "insensitive" as const } },
          { title: { contains: "cyber", mode: "insensitive" as const } },
          { title: { contains: "devops", mode: "insensitive" as const } },
          { title: { contains: "data entry", mode: "insensitive" as const } },
          { title: { contains: "data analyst", mode: "insensitive" as const } },
          { title: { contains: "data analysis", mode: "insensitive" as const } },
          { title: { contains: "data engineer", mode: "insensitive" as const } },
          { title: { contains: "data science", mode: "insensitive" as const } },
          { title: { contains: "data management", mode: "insensitive" as const } },
          { title: { contains: "database", mode: "insensitive" as const } },
          { title: { contains: "web developer", mode: "insensitive" as const } },
          { title: { contains: "business analyst", mode: "insensitive" as const } },
          { title: { contains: "monitoring and evaluation", mode: "insensitive" as const } },
          { title: { contains: "helpdesk", mode: "insensitive" as const } },
          { title: { contains: "technical support", mode: "insensitive" as const } },
        ],
      });
    } else {
      const fieldLinks = resolveQualificationLinks([field]);
      andConditions.push({
        OR: [
          { field: { contains: field, mode: "insensitive" as const } },
          { title: { contains: field, mode: "insensitive" as const } },
          ...Array.from(fieldLinks.relatedFields).map((rf) => ({
            field: { contains: rf, mode: "insensitive" as const },
          })),
          ...Array.from(fieldLinks.keywords).map((kw) => ({
            title: { contains: kw, mode: "insensitive" as const },
          })),
        ],
      });
    }
  }

  const where = {
    status: "approved",
    ...(includeDuplicates ? {} : { isDuplicate: false }),
    ...(level ? { level } : {}),
    ...(district ? { district } : {}),
    ...(closingSoonOnly
      ? { deadline: { gt: now, lte: closingCutoff } }
      : {}),
    ...(andConditions.length > 0 ? { AND: andConditions } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.job.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { postedAt: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        title: true,
        company: true,
        level: true,
        field: true,
        district: true,
        experienceYears: true,
        salary: true,
        employmentType: true,
        deadline: true,
        postedAt: true,
        createdAt: true,
        isDuplicate: true,
      },
    }),
    prisma.job.count({ where }),
  ]);

  return NextResponse.json({
    items: items.map((job) => ({
      ...job,
      closingSoon: isClosingSoon(job.deadline, JOB_CLOSING_SOON_DAYS),
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}
