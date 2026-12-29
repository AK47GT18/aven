import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/session";

const reportPatchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["open", "resolved", "dismissed"]),
  hideListing: z.boolean().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const items = await prisma.report.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 100,
    include: {
      job: { select: { id: true, title: true, company: true, status: true } },
      scholarship: { select: { id: true, title: true, status: true } },
      user: { select: { email: true } },
    },
  });

  return NextResponse.json({ items });
}

export async function PATCH(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const body = await request.json().catch(() => null);
  const parsed = reportPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid report update", issues: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const existing = await prisma.report.findUnique({ where: { id: parsed.data.id } });
  if (!existing) {
    return NextResponse.json({ error: "Report not found" }, { status: 404 });
  }

  const report = await prisma.report.update({
    where: { id: parsed.data.id },
    data: { status: parsed.data.status },
  });

  if (parsed.data.hideListing) {
    if (report.itemType === "job" && report.jobId) {
      await prisma.job.update({
        where: { id: report.jobId },
        data: { status: "hidden" },
      });
    } else if (report.itemType === "scholarship" && report.scholarshipId) {
      await prisma.scholarship.update({
        where: { id: report.scholarshipId },
        data: { status: "hidden" },
      });
    }
  }

  return NextResponse.json({ item: report });
}

export async function DELETE(request: Request) {
  const authResult = await requireAdmin(request);
  if ("error" in authResult) return authResult.error;

  const { searchParams } = new URL(request.url);
  let id = searchParams.get("id")?.trim() || "";
  if (!id) {
    const body = await request.json().catch(() => null);
    id = typeof body?.id === "string" ? body.id.trim() : "";
  }
  if (!id) {
    return NextResponse.json({ error: "Report id is required" }, { status: 400 });
  }

  await prisma.report.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
