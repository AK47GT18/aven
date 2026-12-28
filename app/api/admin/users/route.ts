import { NextResponse } from "next/server";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";

const userCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(180),
  password: z.string().min(8).max(128),
  role: z.enum(["user", "admin"]).default("user"),
  level: z.string().trim().max(80).optional().nullable(),
  field: z.string().trim().max(150).optional().nullable(),
  district: z.string().trim().max(100).optional().nullable(),
  licence: z.string().trim().max(100).optional().nullable(),
  licenceLevel: z.string().trim().max(80).optional().nullable(),
  skills: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
});

const userPatchSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(180).optional(),
  role: z.enum(["user", "admin"]).optional(),
  suspended: z.boolean().optional(),
  level: z.string().trim().max(80).optional().nullable(),
  field: z.string().trim().max(150).optional().nullable(),
  district: z.string().trim().max(100).optional().nullable(),
  licence: z.string().trim().max(100).optional().nullable(),
  licenceLevel: z.string().trim().max(80).optional().nullable(),
  skills: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q")?.trim() || "").slice(0, 100);
  const level = (searchParams.get("level")?.trim() || "").slice(0, 80);

  const users = await prisma.user.findMany({
    where: {
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(level ? { profile: { level } } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 150,
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      role: true,
      suspended: true,
      createdAt: true,
      profile: {
        select: {
          level: true,
          field: true,
          district: true,
          experienceYears: true,
          licence: true,
          licenceLevel: true,
          skills: true,
        },
      },
      _count: {
        select: {
          savedItems: true,
          reports: true,
        },
      },
    },
  });

  return NextResponse.json({ items: users });
}

export async function POST(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const body = await request.json().catch(() => null);
  const parsed = userCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid user payload", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json(
      { error: "An account with this email already exists." },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(parsed.data.password);
  const created = await prisma.user.create({
    data: {
      name: parsed.data.name,
      email,
      emailVerified: true,
      role: parsed.data.role,
      accounts: {
        create: {
          accountId: email,
          providerId: "credential",
          password: passwordHash,
        },
      },
      profile: {
        create: {
          level: parsed.data.level ?? null,
          field: parsed.data.field ?? null,
          district: parsed.data.district ?? null,
          licence: parsed.data.licence ?? null,
          licenceLevel: parsed.data.licenceLevel ?? null,
          skills: parsed.data.skills ?? [],
        },
      },
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      suspended: true,
    },
  });

  return NextResponse.json({ item: created }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const body = await request.json().catch(() => null);
  const parsed = userPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user update" }, { status: 400 });
  }

  const { id, name, email, role, suspended, level, field, district, licence, licenceLevel, skills } =
    parsed.data;

  if (id === authResult.user.id && role && role !== "admin") {
    return NextResponse.json(
      { error: "You cannot remove your own admin role." },
      { status: 400 }
    );
  }
  if (id === authResult.user.id && suspended === true) {
    return NextResponse.json(
      { error: "You cannot suspend your own account." },
      { status: 400 }
    );
  }

  const updated = await prisma.user.update({
    where: { id },
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(email !== undefined ? { email: email.toLowerCase() } : {}),
      ...(role !== undefined ? { role } : {}),
      ...(suspended !== undefined ? { suspended } : {}),
      ...(level !== undefined ||
      field !== undefined ||
      district !== undefined ||
      licence !== undefined ||
      licenceLevel !== undefined ||
      skills !== undefined
        ? {
            profile: {
              upsert: {
                create: {
                  level: level ?? null,
                  field: field ?? null,
                  district: district ?? null,
                  licence: licence ?? null,
                  licenceLevel: licenceLevel ?? null,
                  skills: skills ?? [],
                },
                update: {
                  ...(level !== undefined ? { level } : {}),
                  ...(field !== undefined ? { field } : {}),
                  ...(district !== undefined ? { district } : {}),
                  ...(licence !== undefined ? { licence } : {}),
                  ...(licenceLevel !== undefined ? { licenceLevel } : {}),
                  ...(skills !== undefined ? { skills } : {}),
                },
              },
            },
          }
        : {}),
    },
    select: { id: true, name: true, email: true, role: true, suspended: true },
  });

  if (suspended === true) {
    await prisma.session.deleteMany({ where: { userId: id } });
  }

  return NextResponse.json({ item: updated });
}

export async function DELETE(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "User id required" }, { status: 400 });
  }
  if (id === authResult.user.id) {
    return NextResponse.json(
      { error: "You cannot delete your own admin account from here." },
      { status: 400 }
    );
  }

  await prisma.user.delete({ where: { id } });
  return NextResponse.json({ deleted: true });
}
