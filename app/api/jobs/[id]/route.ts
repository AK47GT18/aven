import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isClosingSoon, JOB_CLOSING_SOON_DAYS } from "@/lib/constants";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`job-detail:${ip}`, 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const { id } = await context.params;
  const job = await prisma.job.findFirst({
    where: { id, status: "approved" },
    include: {
      source: { select: { name: true, url: true } },
    },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  return NextResponse.json({
    ...job,
    closingSoon: isClosingSoon(job.deadline, JOB_CLOSING_SOON_DAYS),
  });
}
