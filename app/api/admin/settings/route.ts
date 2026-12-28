import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";

const settingsSchema = z.object({
  cronHoursUtc: z.string().trim().min(3).max(120),
  cronEnabled: z.boolean(),
  expiryDays: z.coerce.number().int().min(7).max(365),
  maxJobsPerSource: z.coerce.number().int().min(5).max(100),
  autoApproveComplete: z.boolean(),
  requireEmailOtp: z.boolean(),
});

export async function GET(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const settings = await prisma.systemSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });

  return NextResponse.json({ settings });
}

export async function PUT(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "admin-settings-put",
    limit: 30,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid system settings", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const settings = await prisma.systemSettings.upsert({
    where: { id: "default" },
    update: parsed.data,
    create: { id: "default", ...parsed.data },
  });

  return NextResponse.json({ settings });
}
