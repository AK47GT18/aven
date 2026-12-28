"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LuCalendar as Calendar,
  LuFlame as Flame,
  LuSearch as Search,
  LuX as X,
} from "react-icons/lu";
import { AppShell } from "@/components/AppShell";
import { JobCard, JobSummary, SkeletonCard } from "@/components/OpportunityCards";

const LEVELS = ["JCE", "MSCE", "Certificate", "Diploma", "Bachelors", "Masters", "PhD"];
const CATEGORIES = [
  { label: "All categories", value: "" },
  { label: "General & Support", value: "General" },
  { label: "Driving & Transport", value: "Transport" },
  { label: "Domestic & Hospitality", value: "Hospitality" },
  { label: "Trades & Technical", value: "Trades" },
  { label: "ICT & Tech", value: "ICT" },
  { label: "Finance & Admin", value: "Accounting" },
  { label: "Health & Medical", value: "Medicine" },
];
const DISTRICTS = ["Lilongwe", "Blantyre", "Mzuzu", "Zomba", "Nationwide / Remote"];

export default function JobsPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [category, setCategory] = useState("");
  const [district, setDistrict] = useState("");
  const [dateWindow, setDateWindow] = useState<"30d" | "all">("30d");
  const [closingSoon, setClosingSoon] = useState(false);

  const [jobs, setJobs] = useState<JobSummary[]>([]);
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
        if (item.jobId) map[item.jobId] = item.id;
      }
      setSavedIds(map);
    }
  }, []);

  const loadJobs = useCallback(
    async (targetPage = 1, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (query.trim()) qs.set("q", query.trim());
        if (level) qs.set("level", level);
        if (category) qs.set("field", category);
        if (district) qs.set("district", district);
        qs.set("window", dateWindow);
        if (closingSoon) qs.set("closingSoon", "true");
        qs.set("page", String(targetPage));
        qs.set("limit", "20");

        const res = await fetch(`/api/jobs?${qs.toString()}`);
        const data = await res.json();
        setPage(data.pagination?.page ?? 1);
        setTotalPages(data.pagination?.totalPages ?? 1);
        setJobs((prev) => (append ? [...prev, ...(data.items ?? [])] : (data.items ?? [])));
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [query, level, category, district, dateWindow, closingSoon]
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("q");
    const f = params.get("field");
    if (q) setQuery(q);
    if (f) setCategory(f);
    loadSaved();
  }, [loadSaved]);

  useEffect(() => {
    const t = setTimeout(() => loadJobs(1, false), 220);
    return () => clearTimeout(t);
  }, [loadJobs]);

  async function toggleSave(jobId: string) {
    if (!signedIn) {
      router.push("/profile");
      return;
    }
    const existingId = savedIds[jobId];
    if (existingId) {
      await fetch(`/api/saved/${existingId}`, { method: "DELETE", credentials: "include" });
    } else {
      await fetch("/api/saved", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemType: "job", jobId }),
      });
    }
    loadSaved();
  }

  return (
    <AppShell title="Jobs" subtitle="Search by title, qualification or district">
      <div className="space-y-4">
        {/* Search */}
        <div className="flex items-center gap-2.5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] px-3.5 py-3">
          <Search className="w-4 h-4 text-[var(--foreground-muted)] shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search jobs, companies, fields..."
            className="w-full bg-transparent text-sm outline-none"
          />
          {query && (
            <button type="button" onClick={() => setQuery("")}>
              <X className="w-4 h-4 text-[var(--foreground-muted)]" />
            </button>
          )}
        </div>

        {/* Level Chips */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {["", ...LEVELS].map((lvl) => (
            <button
              key={lvl || "all"}
              type="button"
              onClick={() => setLevel(lvl)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                level === lvl
                  ? "bg-[#16A34A] text-white border-[#16A34A]"
                  : "bg-white text-[#475569] border-[#E2E8F0] hover:border-[#16A34A]/50"
              }`}
            >
              {lvl || "All levels"}
            </button>
          ))}
        </div>

        {/* Category / Work Type Chips (including General, Driving, Domestic, Trades) */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.label}
              type="button"
              onClick={() => setCategory(cat.value)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                category === cat.value
                  ? "bg-[#16A34A] text-white border-[#16A34A]"
                  : "bg-white text-[#475569] border-[#E2E8F0] hover:border-[#16A34A]/50"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Date Window & Closing Soon */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setDateWindow((w) => (w === "30d" ? "all" : "30d"))}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
              dateWindow === "30d"
                ? "bg-[#16A34A] border-[#16A34A] text-white"
                : "bg-white border-[#E2E8F0] text-[#475569]"
            }`}
          >
            <Calendar className="w-3.5 h-3.5" />
            {dateWindow === "30d" ? "Past 30 days" : "All dates"}
          </button>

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

        {/* District Chips */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {["", ...DISTRICTS].map((d) => (
            <button
              key={d || "all-d"}
              type="button"
              onClick={() => setDistrict(d)}
              className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                district === d
                  ? "bg-[#16A34A] text-white border-[#16A34A]"
                  : "bg-white text-[#475569] border-[#E2E8F0] hover:border-[#16A34A]/50"
              }`}
            >
              {d || "All districts"}
            </button>
          ))}
        </div>

        {/* Results */}
        {loading ? (
          <div className="grid gap-3 md:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : jobs.length === 0 ? (
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-8 text-center space-y-2">
            <p className="font-semibold">No matching jobs</p>
            <p className="text-xs text-[var(--foreground-secondary)]">
              Try clearing a filter or switching to &ldquo;All dates&rdquo;.
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-3 md:grid-cols-2">
              {jobs.map((job, i) => (
                <JobCard
                  key={job.id}
                  job={job}
                  index={i}
                  saved={Boolean(savedIds[job.id])}
                  onToggleSave={() => toggleSave(job.id)}
                />
              ))}
            </div>

            {page < totalPages && (
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => loadJobs(page + 1, true)}
                className="w-full rounded-full bg-[var(--surface)] border border-[var(--border)] py-3 text-sm font-bold text-[var(--accent)] hover:border-[var(--accent)] transition-colors"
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
