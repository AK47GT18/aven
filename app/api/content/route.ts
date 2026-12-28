import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import resourcesSeed from "@/data/resources-content.json";

let docsSynced = false;

async function ensureDocTemplatesSeeded() {
  if (docsSynced) return;
  docsSynced = true;
  const officialSlugs = [
    "official-cv-template-pdf",
    "official-job-cover-letter-pdf",
    "official-scholarship-letter-pdf",
    "official-application-guide-pdf",
  ];
  const entries = (resourcesSeed as Array<{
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
  }>).filter((r) => officialSlugs.includes(r.slug));

  await Promise.all(
    entries.map((item) =>
      prisma.content.upsert({
        where: { slug: item.slug },
        update: {
          title: item.title,
          summary: item.summary,
          body: item.body,
          tags: item.tags,
          fileUrl: item.fileUrl,
          fileFormat: item.fileFormat,
          isPublished: true,
        },
        create: {
          slug: item.slug,
          type: item.type,
          title: item.title,
          summary: item.summary,
          body: item.body,
          tags: item.tags,
          level: item.level,
          field: item.field,
          fileUrl: item.fileUrl,
          fileFormat: item.fileFormat,
          isPublished: true,
        },
      })
    )
  ).catch(() => {
    docsSynced = false;
  });
}

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`content:${ip}`, 90, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  await ensureDocTemplatesSeeded();

  const { searchParams } = new URL(request.url);
  const type = (searchParams.get("type")?.trim() || "").slice(0, 60);
  const level = (searchParams.get("level")?.trim() || "").slice(0, 80);
  const field = (searchParams.get("field")?.trim() || "").slice(0, 150);
  const q = (searchParams.get("q")?.trim() || "").slice(0, 100);
  const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(searchParams.get("limit") || "20", 10) || 20));

  const where = {
    isPublished: true,
    ...(type ? { type } : {}),
    ...(level ? { level } : {}),
    ...(field ? { field } : {}),
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" as const } },
            { summary: { contains: q, mode: "insensitive" as const } },
            { body: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    prisma.content.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.content.count({ where }),
  ]);

  return NextResponse.json({
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}
