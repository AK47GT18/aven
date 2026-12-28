import { NextResponse } from "next/server";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();
const MAX_STORE_ENTRIES = 5_000;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
}

function pruneExpired(now: number) {
  if (store.size < MAX_STORE_ENTRIES) return;
  for (const [k, v] of store.entries()) {
    if (v.resetAt <= now) {
      store.delete(k);
    }
  }
}

/**
 * Lightweight sliding-window rate limiter for API routes.
 * On serverless (Vercel Hobby), this protects each warm instance from bursts.
 */
export function checkRateLimit(
  key: string,
  limit = 60,
  windowMs = 60_000
): RateLimitResult {
  const now = Date.now();
  pruneExpired(now);

  const existing = store.get(key);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowMs;
    store.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: limit - 1, resetAt };
  }

  if (existing.count >= limit) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    resetAt: existing.resetAt,
  };
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}

export function enforceRateLimit(
  request: Request,
  options: {
    keyPrefix: string;
    limit?: number;
    windowMs?: number;
    identifier?: string;
    message?: string;
  }
): NextResponse | null {
  const limit = options.limit ?? 60;
  const windowMs = options.windowMs ?? 60_000;
  const id = options.identifier ?? getClientIp(request);
  const rl = checkRateLimit(`${options.keyPrefix}:${id}`, limit, windowMs);

  if (rl.allowed) return null;

  const retryAfterSec = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
  return NextResponse.json(
    { error: options.message ?? "Too many requests. Please slow down." },
    {
      status: 429,
      headers: {
        "Retry-After": String(retryAfterSec),
        "X-RateLimit-Limit": String(limit),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": String(Math.ceil(rl.resetAt / 1000)),
      },
    }
  );
}
