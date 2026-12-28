import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";

export async function GET(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const [
    jobsTotal,
    jobsHidden,
    scholarshipsTotal,
    sourcesEnabled,
    sourcesTotal,
    openReports,
    contentCount,
    recentRuns,
    problemRuns,
  ] = await Promise.all([
    prisma.job.count({ where: { status: "approved" } }),
    prisma.job.count({ where: { status: "hidden" } }),
    prisma.scholarship.count({ where: { status: "approved" } }),
    prisma.source.count({ where: { enabled: true } }),
    prisma.source.count(),
    prisma.report.count({ where: { status: "open" } }),
    prisma.content.count(),
    prisma.scrapeRun.findMany({
      take: 20,
      orderBy: { createdAt: "desc" },
      include: { source: { select: { name: true, url: true } } },
    }),
    prisma.scrapeRun.findMany({
      where: { status: { in: ["failed", "empty"] } },
      take: 15,
      orderBy: { createdAt: "desc" },
      include: { source: { select: { name: true, url: true } } },
    }),
  ]);

  return NextResponse.json({
    counts: {
      jobsTotal,
      jobsHidden,
      scholarshipsTotal,
      sourcesEnabled,
      sourcesTotal,
      openReports,
      contentCount,
    },
    recentRuns,
    problemRuns,
  });
}
