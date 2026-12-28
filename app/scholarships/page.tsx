"use client";

import React, { useCallback, useEffect, useState } from "react";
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

  const loadSaved = useCallback(async () => {
    const res = await fetch("/api/saved", { credentials: "include" }).catch(() => null);
    if (res && res.ok) {
      setSignedIn(true);
      const data = await res.json();
      const map: Record<string, string> = {};
      for (const item of data.items ?? []) {
        if (item.scholarshipId) map[item.scholarshipId] = item.id;
      }
      setSavedIds(map);
    }
  }, []);

  const loadScholarships = useCallback(
    async (targetPage = 1, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (query.trim()) qs.set("q", query.trim());
        if (level) qs.set("level", level);
        if (closingSoon) qs.set("closingSoon", "true");
        qs.set("page", String(targetPage));
        qs.set("limit", "20");

        const res = await fetch(`/api/scholarships?${qs.toString()}`);
        const data = await res.json();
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
    loadSaved();
  }, [loadSaved]);

  useEffect(() => {
    const t = setTimeout(() => loadScholarships(1, false), 220);
    return () => clearTimeout(t);
  }, [loadScholarships]);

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
    loadSaved();
  }

  return (
    <AppShell
      title="Scholarships"
      subtitle="Local & international awards for Malawians"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] px-3.5 py-3">
          <Search className="w-4 h-4 text-[var(--foreground-muted)] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search scholarships, countries, providers..."
            className="w-full bg-transparent text-sm outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")}>
              <X className="w-4 h-4 text-[var(--foreground-muted)]" />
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
                ? "bg-amber-100 border-amber-500 text-amber-800"
                : "bg-[var(--surface)] border-[var(--border)] text-[var(--foreground-secondary)]"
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
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-8 text-center text-sm text-[var(--foreground-secondary)]">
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
