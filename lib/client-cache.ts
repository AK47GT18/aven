"use client";

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

export function getCached<T>(key: string): T | null {
  const now = Date.now();
  const mem = memoryCache.get(key) as CacheEntry<T> | undefined;
  if (mem && mem.expiresAt > now) {
    return mem.data;
  }
  if (typeof window !== "undefined") {
    try {
      const raw = sessionStorage.getItem(`aven_cache:${key}`);
      if (raw) {
        const parsed = JSON.parse(raw) as CacheEntry<T>;
        if (parsed.expiresAt > now) {
          memoryCache.set(key, parsed);
          return parsed.data;
        }
        sessionStorage.removeItem(`aven_cache:${key}`);
      }
    } catch {
      // Ignore storage errors
    }
  }
  return null;
}

export function setCached<T>(key: string, data: T, ttlMs = 120_000): void {
  const entry: CacheEntry<T> = {
    data,
    expiresAt: Date.now() + ttlMs,
  };
  memoryCache.set(key, entry);
  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem(`aven_cache:${key}`, JSON.stringify(entry));
    } catch {
      // Ignore quota errors
    }
  }
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    memoryCache.clear();
  } else {
    for (const k of memoryCache.keys()) {
      if (k.startsWith(prefix)) memoryCache.delete(k);
    }
  }
  if (typeof window !== "undefined") {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(`aven_cache:${prefix ?? ""}`)) {
          toRemove.push(k);
        }
      }
      for (const k of toRemove) sessionStorage.removeItem(k);
    } catch {
      // Ignore storage errors
    }
  }
}

export async function fetchWithCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttlMs = 120_000
): Promise<T> {
  const hit = getCached<T>(key);
  if (hit !== null) return hit;
  const fresh = await fetcher();
  setCached(key, fresh, ttlMs);
  return fresh;
}
