import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { savedItemCreateSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "saved-get",
    limit: 60,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const items = await prisma.savedItem.findMany({
    where: { userId: authResult.user.id },
    orderBy: { updatedAt: "desc" },
    include: {
      job: true,
      scholarship: true,
    },
  });

  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "saved-post",
    limit: 45,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  const parsed = savedItemCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid saved item payload", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { itemType, jobId, scholarshipId, trackerStatus, notes } = parsed.data;
  const userId = authResult.user.id;

  if (itemType === "job" && jobId) {
    const saved = await prisma.savedItem.upsert({
      where: { userId_jobId: { userId, jobId } },
      update: {
        trackerStatus,
        notes,
        appliedAt: trackerStatus === "applied" ? new Date() : undefined,
      },
      create: {
        userId,
        itemType: "job",
        jobId,
        trackerStatus,
        notes,
        appliedAt: trackerStatus === "applied" ? new Date() : null,
      },
    });
    return NextResponse.json({ item: saved }, { status: 201 });
  }

  if (itemType === "scholarship" && scholarshipId) {
    const saved = await prisma.savedItem.upsert({
      where: { userId_scholarshipId: { userId, scholarshipId } },
      update: {
        trackerStatus,
        notes,
        appliedAt: trackerStatus === "applied" ? new Date() : undefined,
      },
      create: {
        userId,
        itemType: "scholarship",
        scholarshipId,
        trackerStatus,
        notes,
        appliedAt: trackerStatus === "applied" ? new Date() : null,
      },
    });
    return NextResponse.json({ item: saved }, { status: 201 });
  }

  return NextResponse.json({ error: "Invalid item reference" }, { status: 400 });
}
