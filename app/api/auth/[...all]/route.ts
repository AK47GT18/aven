import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";

const handler = toNextJsHandler(auth);

export const GET = handler.GET;

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, {
    keyPrefix: "auth-post",
    limit: 25,
    windowMs: 60_000,
    message: "Too many authentication attempts. Please wait a minute and try again.",
  });
  if (limited) return limited;

  const startedAt = Date.now();
  const res = await handler.POST(request);
  const elapsedMs = Date.now() - startedAt;
  if (elapsedMs > 3000) {
    console.warn(`[Aven Auth] Slow POST ${request.url} (${elapsedMs}ms)`);
  }
  return res;
}
