"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LuFlame as Flame,
  LuSearch as Search,
  LuX as X,
} from "react-icons/lu";
import { AppShell } from "@/components/AppShell";
import {
  ScholarshipCard,
  ScholarshipItem,
  SkeletonCard,
} from "@/components/OpportunityCards";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/client-cache";
import { loadListState, restoreScrollY, saveListState } from "@/lib/scroll-state";

const LEVELS = ["Diploma", "Bachelors", "Masters", "PhD"];

export default function ScholarshipsPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [closingSoon, setClosingSoon] = useState(false);

  const [items, setItems] = useState<ScholarshipItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, string>>({});
  const [signedIn, setSignedIn] = useState(false);
  const restoredScrollRef = useRef<number | null>(null);
  const skipNextFetchRef = useRef(false);

  const loadSaved = useCallback(async () => {
    const data = await fetchWithCache(
      "scholarships:saved",
      () =>
        fetch("/api/saved", { credentials: "include" })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      120_000
    );
    if (data) {
      setSignedIn(true);
      const map: Record<string, string> = {};
      for (const item of data.items ?? []) {
        if (item.scholarshipId) map[item.scholarshipId] = item.id;
      }
      setSavedIds(map);
    }
  }, []);

  const loadScholarships = useCallback(
    async (targetPage = 1, append = false) => {
      const qs = new URLSearchParams();
      if (query.trim()) qs.set("q", query.trim());
      if (level) qs.set("level", level);
      if (closingSoon) qs.set("closingSoon", "true");
      qs.set("page", String(targetPage));
      qs.set("limit", "20");

      const qsStr = qs.toString();
      const cacheKey = `scholarships:list:${qsStr}`;
      const cached = getCached<{
        items?: ScholarshipItem[];
        pagination?: { page?: number; totalPages?: number };
      }>(cacheKey);
      if (cached && !append) {
        setPage(cached.pagination?.page ?? 1);
        setTotalPages(cached.pagination?.totalPages ?? 1);
        setItems(cached.items ?? []);
        setLoading(false);
        return;
      }

      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const data = await fetchWithCache(
          cacheKey,
          () => fetch(`/api/scholarships?${qsStr}`).then((r) => r.json()),
          120_000
        );
        setPage(data.pagination?.page ?? 1);
        setTotalPages(data.pagination?.totalPages ?? 1);
        setItems((prev) => (append ? [...prev, ...(data.items ?? [])] : (data.items ?? [])));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [query, level, closingSoon]
  );

  useEffect(() => {
    const saved = loadListState<{
      items: ScholarshipItem[];
      page: number;
      totalPages: number;
      query: string;
      level: string;
      closingSoon: boolean;
    }>("scholarships");
    if (saved && saved.items?.length > 0) {
      skipNextFetchRef.current = true;
      setQuery(saved.query || "");
      setLevel(saved.level || "");
      setClosingSoon(Boolean(saved.closingSoon));
      setItems(saved.items);
      setPage(saved.page || 1);
      setTotalPages(saved.totalPages || 1);
      setLoading(false);
      restoredScrollRef.current = saved.scrollY;
    }
    invalidateCache("scholarships:saved");
    invalidateCache("notifications:saved");
    invalidateCache("home:saved");
    loadSaved();
  }, [loadSaved]);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      if (restoredScrollRef.current !== null) {
        restoreScrollY(restoredScrollRef.current);
        restoredScrollRef.current = null;
      }
      return;
    }
    const t = setTimeout(() => loadScholarships(1, false), 220);
    return () => clearTimeout(t);
  }, [loadScholarships]);

  useEffect(() => {
    if (loading || items.length === 0) return;
    const persist = () =>
      saveListState("scholarships", {
        items,
        page,
        totalPages,
        query,
        level,
        closingSoon,
      });
    window.addEventListener("scroll", persist, { passive: true });
    window.addEventListener("pagehide", persist);
    return () => {
      persist();
      window.removeEventListener("scroll", persist);
      window.removeEventListener("pagehide", persist);
    };
  }, [loading, items, page, totalPages, query, level, closingSoon]);

  async function toggleSave(scholarshipId: string) {
    if (!signedIn) {
      router.push("/profile");
      return;
    }
    const existingId = savedIds[scholarshipId];
    if (existingId) {
      await fetch(`/api/saved/${existingId}`, { method: "DELETE", credentials: "include" });
    } else {
      await fetch("/api/saved", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemType: "scholarship", scholarshipId }),
      });
    }
    invalidateCache("scholarships:saved");
    invalidateCache("notifications:saved");
    invalidateCache("home:saved");
    loadSaved();
  }

  return (
    <AppShell
      title="Scholarships"
      subtitle="Local & international awards for Malawians"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 rounded-2xl bg-white border border-[#E2E8F0] px-3.5 py-3 shadow-2xs focus-within:border-[#16A34A] transition-colors">
          <Search className="w-4 h-4 text-[#64748B] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search scholarships, countries, providers..."
            className="w-full bg-transparent text-sm text-[#0F172A] placeholder:text-[#94A3B8] outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")}>
              <X className="w-4 h-4 text-[#94A3B8] hover:text-[#0F172A]" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {["", ...LEVELS].map((lvl) => (
            <button
              key={lvl || "all"}
              type="button"
              onClick={() => setLevel(lvl)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                level === lvl
                  ? "bg-[#16A34A] text-white border-[#16A34A]"
                  : "bg-white text-[#475569] border-[#E2E8F0] hover:border-[#16A34A]/50"
              }`}
            >
              {lvl || "All levels"}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setClosingSoon((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
              closingSoon
                ? "bg-amber-600 border-amber-600 text-white"
                : "bg-white border-[#E2E8F0] text-[#475569]"
            }`}
          >
            <Flame className="w-3.5 h-3.5" /> Closing soon
          </button>
        </div>

        {loading ? (
          <div className="grid gap-3 md:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-8 text-center text-sm text-[#64748B]">
            No matching scholarships found.
          </div>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-2">
              {items.map((sch, i) => (
                <ScholarshipCard
                  key={sch.id}
                  scholarship={sch}
                  index={i}
                  saved={Boolean(savedIds[sch.id])}
                  onToggleSave={() => toggleSave(sch.id)}
                />
              ))}
            </div>

            {page < totalPages && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => loadScholarships(page + 1, true)}
                className="w-full rounded-full bg-[var(--surface)] border border-[var(--border)] py-3 text-sm font-bold text-[var(--accent)]"
              >
                {loadingMore
                  ? "Loading more..."
                  : `Load more (page ${page} of ${totalPages})`}
              </button>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
