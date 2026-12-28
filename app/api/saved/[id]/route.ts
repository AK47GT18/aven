import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { savedItemPatchSchema } from "@/lib/validation";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "saved-patch",
    limit: 45,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const { id } = await context.params;
  const existing = await prisma.savedItem.findFirst({
    where: { id, userId: authResult.user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Saved item not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const parsed = savedItemPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid update payload", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const updated = await prisma.savedItem.update({
    where: { id },
    data: {
      ...parsed.data,
      appliedAt:
        parsed.data.trackerStatus === "applied" && !existing.appliedAt
          ? new Date()
          : undefined,
    },
  });

  return NextResponse.json({ item: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "saved-delete",
    limit: 45,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const { id } = await context.params;
  const existing = await prisma.savedItem.findFirst({
    where: { id, userId: authResult.user.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Saved item not found" }, { status: 404 });
  }

  await prisma.savedItem.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
