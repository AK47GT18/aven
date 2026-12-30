"use client";

export function saveListState<T>(key: string, payload: T) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(
      `aven:list-state:${key}`,
      JSON.stringify({ ...payload, scrollY: window.scrollY, savedAt: Date.now() })
    );
  } catch {}
}

export function loadListState<T>(
  key: string,
  maxAgeMs = 30 * 60 * 1000
): (T & { scrollY: number; savedAt: number }) | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(`aven:list-state:${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T & { scrollY?: number; savedAt?: number };
    if (!parsed.savedAt || Date.now() - parsed.savedAt > maxAgeMs) {
      sessionStorage.removeItem(`aven:list-state:${key}`);
      return null;
    }
    return { ...parsed, scrollY: Number(parsed.scrollY ?? 0), savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function restoreScrollY(y: number) {
  if (typeof window === "undefined" || y <= 0) return;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      window.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });
    });
  });
}
