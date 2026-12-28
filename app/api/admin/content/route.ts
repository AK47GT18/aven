import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { contentInputSchema } from "@/lib/validation";

const contentPatchSchema = contentInputSchema.partial().extend({
  id: z.string().min(1),
});

export async function GET(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const items = await prisma.content.findMany({
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const body = await request.json().catch(() => null);
  const parsed = contentInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid content payload", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const created = await prisma.content.create({
    data: parsed.data,
  });

  return NextResponse.json({ item: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const body = await request.json().catch(() => null);
  const parsed = contentPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid content update", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id, ...data } = parsed.data;
  const existing = await prisma.content.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    return NextResponse.json({ error: "Content not found" }, { status: 404 });
  }
  const updated = await prisma.content.update({
    where: { id },
    data,
  });

  return NextResponse.json({ item: updated });
}

export async function DELETE(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "id query param required" }, { status: 400 });
  }

  await prisma.content.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
