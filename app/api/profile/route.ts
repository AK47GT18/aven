import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";
import { profileInputSchema } from "@/lib/validation";

export async function GET(request: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "profile-get",
    limit: 60,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const [profile, dbUser] = await Promise.all([
    prisma.profile.findUnique({
      where: { userId: authResult.user.id },
    }),
    prisma.user.findUnique({
      where: { id: authResult.user.id },
      select: { image: true, emailVerified: true },
    }),
  ]);

  return NextResponse.json({
    user: {
      id: authResult.user.id,
      name: authResult.user.name,
      email: authResult.user.email,
      emailVerified: Boolean(dbUser?.emailVerified),
      image: dbUser?.image ?? null,
      role: (authResult.user as { role?: string }).role ?? "user",
    },
    profile: profile ?? {
      level: null,
      field: null,
      district: null,
      experienceYears: 0,
      programme: null,
      extraQualifications: [],
      licence: null,
      licenceLevel: null,
      skills: [],
      notificationsEnabled: true,
    },
  });
}

export async function PUT(request: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "profile-put",
    limit: 30,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  const parsed = profileInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid profile data", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const profile = await prisma.profile.upsert({
    where: { userId: authResult.user.id },
    update: parsed.data,
    create: {
      userId: authResult.user.id,
      ...parsed.data,
    },
  });

  return NextResponse.json({ profile });
}

export async function PATCH(request: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "profile-patch",
    limit: 20,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  const body = await request.json().catch(() => null);
  const image = body?.image;

  if (image !== null && typeof image !== "string") {
    return NextResponse.json({ error: "Invalid image format" }, { status: 400 });
  }

  if (typeof image === "string") {
    const isValidDataUrl = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(
      image
    );
    if (!isValidDataUrl) {
      return NextResponse.json(
        { error: "Only compressed JPEG, PNG, or WebP images are allowed." },
        { status: 400 }
      );
    }
    if (image.length > 220_000) {
      return NextResponse.json(
        { error: "Compressed image exceeds the 165KB limit." },
        { status: 413 }
      );
    }
  }

  const updated = await prisma.user.update({
    where: { id: authResult.user.id },
    data: { image: image ?? null },
    select: { image: true },
  });

  return NextResponse.json({ image: updated.image });
}
