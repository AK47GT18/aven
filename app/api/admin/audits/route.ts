import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";

export async function GET(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status")?.trim() || "";

  const runs = await prisma.scrapeRun.findMany({
    where: status ? { status } : undefined,
    orderBy: { createdAt: "desc" },
    take: 120,
    include: {
      source: {
        select: { id: true, name: true, url: true, type: true },
      },
    },
  });

  const [totalRuns, failedRuns, emptyRuns, successRuns] = await Promise.all([
    prisma.scrapeRun.count(),
    prisma.scrapeRun.count({ where: { status: "failed" } }),
    prisma.scrapeRun.count({ where: { status: "empty" } }),
    prisma.scrapeRun.count({ where: { status: "success" } }),
  ]);

  return NextResponse.json({
    summary: { totalRuns, failedRuns, emptyRuns, successRuns },
    items: runs,
  });
}
