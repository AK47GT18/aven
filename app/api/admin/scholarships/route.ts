import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { scholarshipInputSchema } from "@/lib/validation";

const scholarshipPatchSchema = scholarshipInputSchema.partial().extend({
  id: z.string().min(1),
});

export async function GET(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status")?.trim() || "";
  const q = searchParams.get("q")?.trim() || "";

  const now = new Date();
  await prisma.scholarship.deleteMany({ where: { deadline: { lt: now } } }).catch(() => null);

  const items = await prisma.scholarship.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q, mode: "insensitive" as const } },
              { provider: { contains: q, mode: "insensitive" as const } },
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
  const parsed = scholarshipInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid scholarship payload", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const created = await prisma.scholarship.create({
    data: {
      ...parsed.data,
      lastVerified: parsed.data.lastVerified ?? new Date(),
    },
  });

  return NextResponse.json({ item: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const body = await request.json().catch(() => null);
  const parsed = scholarshipPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid scholarship update", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id, ...data } = parsed.data;
  const existing = await prisma.scholarship.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    return NextResponse.json({ error: "Scholarship not found" }, { status: 404 });
  }
  const updated = await prisma.scholarship.update({
    where: { id },
    data,
  });

  return NextResponse.json({ item: updated });
}
