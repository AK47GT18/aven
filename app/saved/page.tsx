"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  LuBookmark as Bookmark,
  LuTrash2 as Trash2,
} from "react-icons/lu";
import { AppShell } from "@/components/AppShell";
import { formatDate, SkeletonCard } from "@/components/OpportunityCards";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/client-cache";

type TrackerStatus = "saved" | "applied" | "interview";

interface SavedRecord {
  id: string;
  itemType: "job" | "scholarship";
  trackerStatus: TrackerStatus;
  job?: {
    id: string;
    title: string;
    company: string;
    district: string | null;
    deadline: string | null;
  } | null;
  scholarship?: {
    id: string;
    title: string;
    country: string | null;
    deadline: string | null;
    deadlineText: string | null;
  } | null;
}

const CACHE_KEY = "aven:web:saved:v1";

export default function SavedPage() {
  const [items, setItems] = useState<SavedRecord[]>([]);
  const [filter, setFilter] = useState<"" | TrackerStatus>("");
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    const cached = getCached<{ items?: SavedRecord[] }>("saved:list");
    if (cached) {
      setSignedIn(true);
      setItems(cached.items ?? []);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/saved", { credentials: "include" });
      if (res.status === 401) {
        setSignedIn(false);
        return;
      }
      setSignedIn(true);
      const data = await res.json();
      setItems(data.items ?? []);
      localStorage.setItem(CACHE_KEY, JSON.stringify(data.items ?? []));
      await fetchWithCache("saved:list", async () => data, 120_000);
    } catch {
      const fallback = localStorage.getItem(CACHE_KEY);
      if (fallback) {
        setSignedIn(true);
        setItems(JSON.parse(fallback));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function updateStage(id: string, trackerStatus: TrackerStatus) {
    setItems((prev) =>
      prev.map((x) => (x.id === id ? { ...x, trackerStatus } : x))
    );
    await fetch(`/api/saved/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ trackerStatus }),
    });
  }

  async function removeSaved(id: string) {
    setItems((prev) => prev.filter((x) => x.id !== id));
    invalidateCache("saved:list");
    invalidateCache("notifications:saved");
    await fetch(`/api/saved/${id}`, { method: "DELETE", credentials: "include" });
  }

  const filtered = filter
    ? items.filter((i) => i.trackerStatus === filter)
    : items;

  return (
    <AppShell
      title="Saved"
      subtitle="Track saved, applied & interview stages"
    >
      {loading ? (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : signedIn === false ? (
        <div className="rounded-[24px] bg-[var(--surface)] border border-[var(--border)] p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mx-auto">
            <Bookmark className="w-5 h-5" />
          </div>
          <h2 className="font-[family-name:var(--font-outfit)] text-lg font-bold">
            Sign in to save &amp; track
          </h2>
          <p className="text-sm text-[var(--foreground-secondary)] max-w-sm mx-auto">
            Save jobs and scholarships, track your application progress, and view
            them offline.
          </p>
          <Link
            href="/profile"
            className="inline-flex rounded-full bg-[var(--accent)] text-white px-6 py-2.5 text-sm font-bold"
          >
            Sign in
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {(
              [
                ["", "All"],
                ["saved", "Saved"],
                ["applied", "Applied"],
                ["interview", "Interview"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => setFilter(val)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold border ${
                  filter === val
                    ? "bg-[var(--accent)] text-white border-[var(--accent)]"
                    : "bg-[var(--surface)] border-[var(--border)] text-[var(--foreground-secondary)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-8 text-center space-y-3">
              <p className="font-semibold">Nothing saved yet</p>
              <Link
                href="/jobs"
                className="inline-flex rounded-full bg-[var(--accent)] text-white px-5 py-2 text-xs font-bold"
              >
                Browse Jobs
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((item) => {
                const isJob = item.itemType === "job" && item.job;
                const title = isJob
                  ? item.job!.title
                  : item.scholarship?.title || "Saved item";
                const sub = isJob
                  ? `${item.job!.company} · ${item.job!.district || "Malawi"} · ${formatDate(item.job!.deadline)}`
                  : `${item.scholarship?.country || "Scholarship"} · ${formatDate(item.scholarship?.deadline, item.scholarship?.deadlineText)}`;
                const href = isJob
                  ? `/jobs/${item.job!.id}`
                  : `/scholarships/${item.scholarship?.id}`;

                return (
                  <div
                    key={item.id}
                    className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <Link href={href} className="min-w-0 flex-1">
                        <h3 className="font-[family-name:var(--font-outfit)] font-bold text-base hover:text-[var(--accent)]">
                          {title}
                        </h3>
                        <p className="text-xs text-[var(--foreground-secondary)]">
                          {sub}
                        </p>
                      </Link>
                      <button
                        type="button"
                        onClick={() => removeSaved(item.id)}
                        className="p-2 rounded-full hover:bg-[var(--surface-muted)] text-[var(--foreground-muted)]"
                        aria-label="Remove saved item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {(["saved", "applied", "interview"] as const).map((stage) => {
                        const active = item.trackerStatus === stage;
                        return (
                          <button
                            key={stage}
                            type="button"
                            onClick={() => updateStage(item.id, stage)}
                            className={`py-2 rounded-full text-xs font-bold border capitalize ${
                              active
                                ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)]"
                                : "bg-[var(--surface-muted)] border-transparent text-[var(--foreground-secondary)]"
                            }`}
                          >
                            {stage}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}
