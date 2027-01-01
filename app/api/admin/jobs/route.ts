import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { jobInputSchema } from "@/lib/validation";

const jobPatchSchema = jobInputSchema.partial().extend({
  id: z.string().min(1),
});

export async function GET(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status")?.trim() || "";
  const q = searchParams.get("q")?.trim() || "";

  const now = new Date();
  await prisma.job.deleteMany({ where: { deadline: { lt: now } } }).catch(() => null);

  const items = await prisma.job.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" as const } },
              { company: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 1000,
    include: { source: { select: { name: true } } },
  });

  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const body = await request.json().catch(() => null);
  const parsed = jobInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid job payload", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const created = await prisma.job.create({
    data: {
      ...parsed.data,
      postedAt: new Date(),
    },
  });

  return NextResponse.json({ item: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const body = await request.json().catch(() => null);
  const parsed = jobPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid job update", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id, ...data } = parsed.data;
  const existing = await prisma.job.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }
  const updated = await prisma.job.update({
    where: { id },
    data,
  });

  return NextResponse.json({ item: updated });
}
