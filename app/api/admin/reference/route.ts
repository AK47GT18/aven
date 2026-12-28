import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";

const fieldPatchSchema = z.object({
  id: z.string().min(1),
  name: z.string().trim().min(2).max(150).optional(),
  relatedFields: z.array(z.string().trim().min(1)).optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const [levels, fields] = await Promise.all([
    prisma.qualificationLevel.findMany({ orderBy: { rank: "asc" } }),
    prisma.careerField.findMany({ orderBy: { name: "asc" } }),
  ]);

  return NextResponse.json({ levels, fields });
}

export async function PATCH(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const body = await request.json().catch(() => null);
  const parsed = fieldPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid reference update", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { id, ...data } = parsed.data;
  const updated = await prisma.careerField.update({
    where: { id },
    data,
  });

  return NextResponse.json({ item: updated });
}
