import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";
import { enforceRateLimit } from "@/lib/rate-limit";

export async function DELETE(request: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult.error;

  const limited = enforceRateLimit(request, {
    keyPrefix: "account-delete",
    limit: 5,
    identifier: authResult.user.id,
  });
  if (limited) return limited;

  await prisma.user.delete({
    where: { id: authResult.user.id },
  });

  return NextResponse.json({ deleted: true });
}
