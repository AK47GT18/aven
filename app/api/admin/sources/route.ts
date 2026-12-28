import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { sourceInputSchema } from "@/lib/validation";

const sourcePatchSchema = sourceInputSchema.partial().extend({
  id: z.string().min(1),
});

export async function GET(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const items = await prisma.source.findMany({
    orderBy: { name: "asc" },
    include: {
      scrapeRuns: {
        take: 1,
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const body = await request.json().catch(() => null);
  const parsed = sourceInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid source payload", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const created = await prisma.source.create({
    data: {
      name: parsed.data.name,
      url: parsed.data.url,
      type: parsed.data.type,
      notes: parsed.data.notes ?? null,
      isApproved: parsed.data.isApproved ?? false,
      enabled:
        (parsed.data.isApproved ?? false) && (parsed.data.enabled ?? false),
      respectRobotsTxt: parsed.data.respectRobotsTxt ?? true,
    },
  });

  return NextResponse.json({ item: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const body = await request.json().catch(() => null);
  const parsed = sourcePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid source update", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id, ...data } = parsed.data;
  const existing = await prisma.source.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Source not found" }, { status: 404 });
  }

  const nextApproved = data.isApproved ?? existing.isApproved;
  const nextEnabled = nextApproved ? (data.enabled ?? existing.enabled) : false;

  const updated = await prisma.source.update({
    where: { id },
    data: {
      ...data,
      isApproved: nextApproved,
      enabled: nextEnabled,
    },
  });

  return NextResponse.json({ item: updated });
}
