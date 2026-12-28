"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  LuDownload as Download,
  LuSearch as Search,
  LuX as X,
} from "react-icons/lu";
import { AppShell } from "@/components/AppShell";
import { SkeletonCard } from "@/components/OpportunityCards";
import { fetchWithCache, getCached } from "@/lib/client-cache";

interface ContentItem {
  id: string;
  slug: string;
  type: string;
  title: string;
  summary: string;
  level: string | null;
  fileUrl: string | null;
}

const TYPE_OPTIONS = [
  ["", "All"],
  ["cv_template", "CV Templates"],
  ["cover_letter_template", "Cover Letters"],
  ["guide", "Guides"],
  ["checklist", "Checklists"],
  ["scam_alert", "Scam Safety"],
] as const;

const CACHE_KEY = "aven:web:resources:v1";

export default function ResourcesPage() {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [items, setItems] = useState<ContentItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const qs = new URLSearchParams();
    if (type) qs.set("type", type);
    if (query.trim()) qs.set("q", query.trim());
    const qsStr = qs.toString();
    const cacheKey = `resources:list:${qsStr}`;

    const cached = getCached<{ items?: ContentItem[] }>(cacheKey);
    if (cached) {
      setItems(cached.items ?? []);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const data = await fetchWithCache(
        cacheKey,
        () => fetch(`/api/content?${qsStr}`).then((r) => r.json()),
        180_000
      );
      setItems(data.items ?? []);
      if (!type && !query.trim()) {
        localStorage.setItem(CACHE_KEY, JSON.stringify(data.items ?? []));
      }
    } catch {
      const fallback = localStorage.getItem(CACHE_KEY);
      if (fallback) setItems(JSON.parse(fallback));
    } finally {
      setLoading(false);
    }
  }, [type, query]);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (type) qs.set("type", type);
    if (query.trim()) qs.set("q", query.trim());
    const cacheKey = `resources:list:${qs.toString()}`;
    if (getCached(cacheKey)) {
      load();
      return;
    }
    const t = setTimeout(load, 160);
    return () => clearTimeout(t);
  }, [load, type, query]);

  return (
    <AppShell
      title="Resources"
      subtitle="CV templates, interview prep & scam safety"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] px-3.5 py-3">
          <Search className="w-4 h-4 text-[var(--foreground-muted)] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search templates, checklists, guides..."
            className="w-full bg-transparent text-sm outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")}>
              <X className="w-4 h-4 text-[var(--foreground-muted)]" />
            </button>
          )}
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {TYPE_OPTIONS.map(([val, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => setType(val)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border ${
                type === val
                  ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                  : "bg-[var(--surface)] border-[var(--border)] text-[var(--foreground-secondary)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="grid gap-3 md:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {items.map((item) => {
              const isScam = item.type === "scam_alert";
              return (
                <Link
                  key={item.id}
                  href={`/resources/${item.slug}`}
                  className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-2.5 hover:border-[var(--accent)]/50 transition-colors"
                >
                  <div className="flex flex-wrap gap-1.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        isScam
                          ? "bg-red-100 text-red-700"
                          : "bg-[var(--accent-soft)] text-[var(--accent-text)]"
                      }`}
                    >
                      {item.type.replace(/_/g, " ")}
                    </span>
                    {item.level && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-muted)] text-[var(--foreground-secondary)]">
                        {item.level}
                      </span>
                    )}
                    {item.fileUrl && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--surface-muted)] text-[var(--foreground-secondary)]">
                        <Download className="w-3 h-3" /> PDF / DOCX
                      </span>
                    )}
                  </div>
                  <h3 className="font-[family-name:var(--font-outfit)] font-bold text-base">
                    {item.title}
                  </h3>
                  <p className="text-xs text-[var(--foreground-secondary)] line-clamp-2">
                    {item.summary}
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
