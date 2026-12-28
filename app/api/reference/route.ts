import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { MALAWI_DISTRICTS } from "@/lib/constants";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const includeProgrammes = searchParams.get("includeProgrammes") === "1";

  const [levels, fields, programmes] = await Promise.all([
    prisma.qualificationLevel.findMany({ orderBy: { rank: "asc" } }),
    prisma.careerField.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, relatedFields: true },
    }),
    includeProgrammes
      ? prisma.institutionProgramme.findMany({
          orderBy: { programme: "asc" },
          select: {
            id: true,
            institution: true,
            levelName: true,
            programme: true,
            fieldName: true,
          },
          take: 400,
        })
      : Promise.resolve([]),
  ]);

  return NextResponse.json({
    levels,
    fields,
    districts: MALAWI_DISTRICTS,
    ...(includeProgrammes ? { programmes } : {}),
  });
}
