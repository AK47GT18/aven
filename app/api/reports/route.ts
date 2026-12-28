import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { reportCreateSchema } from "@/lib/validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`reports:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many reports submitted. Please try again later." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = reportCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid report payload", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const session = await getSession(request);
  const { itemType, jobId, scholarshipId, reason, details } = parsed.data;

  const report = await prisma.report.create({
    data: {
      userId: session?.user?.id ?? null,
      itemType,
      jobId: itemType === "job" ? jobId : null,
      scholarshipId: itemType === "scholarship" ? scholarshipId : null,
      reason,
      details,
    },
  });

  return NextResponse.json({ id: report.id, status: report.status }, { status: 201 });
}
