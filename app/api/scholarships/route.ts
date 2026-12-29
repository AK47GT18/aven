import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isClosingSoon, SCHOLARSHIP_CLOSING_SOON_DAYS } from "@/lib/constants";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`scholarships:${ip}`, 90, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please slow down." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q")?.trim() || "").slice(0, 100);
  const level = (searchParams.get("level")?.trim() || "").slice(0, 80);
  const country = (searchParams.get("country")?.trim() || "").slice(0, 100);
  const closingSoonOnly = searchParams.get("closingSoon") === "true";
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(searchParams.get("limit") || "20", 10) || 20));

  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const closingCutoff = new Date(
    now.getTime() + SCHOLARSHIP_CLOSING_SOON_DAYS * 24 * 60 * 60 * 1000
  );

  const andConditions: Array<Record<string, unknown>> = [
    { OR: [{ deadline: { gte: thirtyDaysAgo } }, { deadline: null }] },
  ];

  if (q) {
    andConditions.push({
      OR: [
        { title: { contains: q, mode: "insensitive" as const } },
        { provider: { contains: q, mode: "insensitive" as const } },
        { country: { contains: q, mode: "insensitive" as const } },
        { summary: { contains: q, mode: "insensitive" as const } },
      ],
    });
  }

  const where = {
    status: "approved",
    ...(level ? { levels: { has: level } } : {}),
    ...(country ? { country: { contains: country, mode: "insensitive" as const } } : {}),
    ...(closingSoonOnly
      ? { deadline: { gt: now, lte: closingCutoff } }
      : {}),
    AND: andConditions,
  };

  const [items, total] = await Promise.all([
    prisma.scholarship.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { deadline: "asc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.scholarship.count({ where }),
  ]);

  return NextResponse.json({
    items: items.map((s) => ({
      ...s,
      closingSoon: isClosingSoon(s.deadline, SCHOLARSHIP_CLOSING_SOON_DAYS),
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}
