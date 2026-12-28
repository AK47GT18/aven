import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const tokens = await prisma.pushToken.findMany({
    where: { userId: authResult.user.id, enabled: true },
    select: { id: true, platform: true, deviceId: true, updatedAt: true },
  });

  return NextResponse.json({
    enabled: tokens.length > 0,
    count: tokens.length,
    devices: tokens,
  });
}

export async function POST(request: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "push-register",
    limit: 30,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  const platform =
    typeof body?.platform === "string" &&
    ["ios", "android", "web"].includes(body.platform)
      ? body.platform
      : "web";
  const deviceId =
    typeof body?.deviceId === "string" ? body.deviceId.slice(0, 150) : null;

  if (!token || token.length < 10 || token.length > 1500) {
    return NextResponse.json(
      { error: "Valid push token or subscription is required." },
      { status: 400 }
    );
  }

  const saved = await prisma.pushToken.upsert({
    where: { token },
    update: {
      userId: authResult.user.id,
      platform,
      deviceId,
      enabled: true,
    },
    create: {
      userId: authResult.user.id,
      token,
      platform,
      deviceId,
      enabled: true,
    },
  });

  await prisma.profile.upsert({
    where: { userId: authResult.user.id },
    update: { notificationsEnabled: true },
    create: {
      userId: authResult.user.id,
      notificationsEnabled: true,
    },
  });

  return NextResponse.json({ ok: true, id: saved.id });
}

export async function DELETE(request: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  await prisma.pushToken.updateMany({
    where: { userId: authResult.user.id },
    data: { enabled: false },
  });

  return NextResponse.json({ ok: true });
}
