import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MALAWI_DISTRICTS } from "@/lib/constants";

export async function GET() {
  const [levels, fields] = await Promise.all([
    prisma.qualificationLevel.findMany({ orderBy: { rank: "asc" } }),
    prisma.careerField.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, relatedFields: true },
    }),
  ]);

  return NextResponse.json({
    levels,
    fields,
    districts: MALAWI_DISTRICTS,
  });
}
