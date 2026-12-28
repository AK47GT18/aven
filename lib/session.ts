import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { auth } from "./auth";
import { prisma } from "./prisma";

export async function getSession(request?: Request) {
  const reqHeaders = request ? request.headers : await headers();
  return auth.api.getSession({ headers: reqHeaders });
}

export async function requireUser(request?: Request) {
  const session = await getSession(request);
  if (!session?.user) {
    return {
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    } as const;
  }
  try {
    const rows = await prisma.$queryRaw<Array<{ suspended: boolean }>>`
      SELECT "suspended" FROM "users" WHERE "id" = ${session.user.id} LIMIT 1
    `;
    if (rows[0]?.suspended) {
      return {
        error: NextResponse.json(
          { error: "Your account has been suspended. Contact an administrator." },
          { status: 403 }
        ),
      } as const;
    }
  } catch {
    // Fallback if column/client is mid-migration
  }
  return { session, user: session.user } as const;
}

export async function requireAdmin(request?: Request) {
  const authResult = await requireUser(request);
  if ("error" in authResult) return authResult;
  const role = (authResult.user as { role?: string }).role;
  if (role !== "admin") {
    return {
      error: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    } as const;
  }
  return authResult;
}
