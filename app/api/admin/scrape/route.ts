import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { runScrapeBatch } from "@/lib/scrapers/runner";

export const maxDuration = 300;

const triggerSchema = z.object({
  sourceId: z.string().min(1).optional(),
});

export async function POST(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "admin-scrape",
    limit: 10,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const body = await request.json().catch(() => ({}));
  const parsed = triggerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const summary = await runScrapeBatch({
    sourceId: parsed.data.sourceId,
  });

  return NextResponse.json(summary);
}
