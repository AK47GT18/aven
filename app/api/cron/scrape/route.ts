import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { runScrapeBatch } from "@/lib/scrapers/runner";

export const maxDuration = 300;

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await prisma.systemSettings
    .findUnique({ where: { id: "default" } })
    .catch(() => null);
  if (settings && !settings.cronEnabled) {
    return NextResponse.json({ skipped: true, reason: "Cron disabled in admin settings" });
  }

  const { searchParams } = new URL(request.url);
  const batchParam = searchParams.get("batch");
  const sourceId = searchParams.get("sourceId") || undefined;

  const batchIndex =
    batchParam !== null && !Number.isNaN(Number(batchParam))
      ? Number(batchParam)
      : undefined;

  const summary = await runScrapeBatch({
    batchIndex,
    batchCount: 4,
    sourceId,
  });

  return NextResponse.json(summary);
}
