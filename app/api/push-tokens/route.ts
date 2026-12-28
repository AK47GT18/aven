import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { pushTokenSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "push-token",
    limit: 30,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  const parsed = pushTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid push token", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const record = await prisma.pushToken.upsert({
    where: { token: parsed.data.token },
    update: {
      userId: authResult.user.id,
      platform: parsed.data.platform,
      deviceId: parsed.data.deviceId ?? null,
      enabled: true,
    },
    create: {
      userId: authResult.user.id,
      token: parsed.data.token,
      platform: parsed.data.platform,
      deviceId: parsed.data.deviceId ?? null,
      enabled: true,
    },
  });

  return NextResponse.json({ pushToken: record }, { status: 201 });
}

export async function DELETE(request: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const { searchParams } = new URL(request.url);
  const token = searchParams.get("token")?.trim();
  if (!token) {
    return NextResponse.json({ error: "token query param required" }, { status: 400 });
  }

  await prisma.pushToken.deleteMany({
    where: { token, userId: authResult.user.id },
  });

  return NextResponse.json({ deleted: true });
}
