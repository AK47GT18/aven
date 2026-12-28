"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  HiOutlineAdjustmentsHorizontal as FilterIcon,
  HiOutlineFire as Flame,
  HiOutlineMagnifyingGlass as Search,
  HiOutlineXMark as X,
} from "react-icons/hi2";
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

  const [filterOpen, setFilterOpen] = useState(false);
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, string>>({});
  const [signedIn, setSignedIn] = useState(false);

  const activeFilterCount =
    (level ? 1 : 0) +
    (category ? 1 : 0) +
    (district ? 1 : 0) +
    (dateWindow === "all" ? 1 : 0) +
    (closingSoon ? 1 : 0);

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
        setJobs((prev) =>
          append ? [...prev, ...(data.items ?? [])] : (data.items ?? [])
        );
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
      await fetch(`/api/saved/${existingId}`, {
        method: "DELETE",
        credentials: "include",
      });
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

  function resetFilters() {
    setLevel("");
    setCategory("");
    setDistrict("");
    setDateWindow("30d");
    setClosingSoon(false);
  }

  return (
    <AppShell title="Jobs" subtitle="Search by title, qualification or district">
      <div className="space-y-4">
        {/* White Search Bar + Filter Popup Button */}
        <div className="flex items-center gap-2.5">
          <div className="flex-1 flex items-center gap-2.5 rounded-2xl bg-white border border-[#E2E8F0] px-3.5 py-2.5 shadow-2xs focus-within:border-[#16A34A] transition-colors">
            <Search className="w-4 h-4 text-[#64748B] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search jobs, companies, fields..."
              className="w-full bg-transparent text-sm text-[#0F172A] placeholder:text-[#94A3B8] outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="text-[#94A3B8] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs sm:text-sm font-semibold transition shrink-0 ${
              activeFilterCount > 0
                ? "bg-[#16A34A] border-[#16A34A] text-white"
                : "bg-white border-[#E2E8F0] text-[#0F172A] hover:border-[#16A34A]"
            }`}
          >
            <FilterIcon className="w-4 h-4" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-white text-[#16A34A] text-[11px] font-bold">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Active Filter Summary Chips (only shown when filters are applied) */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {level && (
              <button
                type="button"
                onClick={() => setLevel("")}
                className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E2E8F0] px-3 py-1 text-xs font-semibold text-[#334155] hover:border-red-300"
              >
                Level: {level} <X className="w-3.5 h-3.5 text-[#94A3B8]" />
              </button>
            )}
            {category && (
              <button
                type="button"
                onClick={() => setCategory("")}
                className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E2E8F0] px-3 py-1 text-xs font-semibold text-[#334155] hover:border-red-300"
              >
                {CATEGORIES.find((c) => c.value === category)?.label || category}{" "}
                <X className="w-3.5 h-3.5 text-[#94A3B8]" />
              </button>
            )}
            {district && (
              <button
                type="button"
                onClick={() => setDistrict("")}
                className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E2E8F0] px-3 py-1 text-xs font-semibold text-[#334155] hover:border-red-300"
              >
                {district} <X className="w-3.5 h-3.5 text-[#94A3B8]" />
              </button>
            )}
            {closingSoon && (
              <button
                type="button"
                onClick={() => setClosingSoon(false)}
                className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-semibold text-amber-700"
              >
                <Flame className="w-3 h-3" /> Closing this week{" "}
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {dateWindow === "all" && (
              <button
                type="button"
                onClick={() => setDateWindow("30d")}
                className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E2E8F0] px-3 py-1 text-xs font-semibold text-[#334155]"
              >
                All dates <X className="w-3.5 h-3.5 text-[#94A3B8]" />
              </button>
            )}
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-[#16A34A] hover:underline px-1"
            >
              Reset all
            </button>
          </div>
        )}

        {/* Results */}
        {loading ? (
          <div className="grid gap-3 md:grid-cols-2">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : jobs.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-8 text-center space-y-2">
            <p className="font-semibold text-[#0F172A]">No matching jobs</p>
            <p className="text-xs text-[#64748B]">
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
                className="w-full rounded-full bg-white border border-[#E2E8F0] py-3 text-sm font-bold text-[#16A34A] hover:border-[#16A34A] transition-colors"
              >
                {loadingMore
                  ? "Loading more..."
                  : `Load more (page ${page} of ${totalPages})`}
              </button>
            )}
          </>
        )}
      </div>

      {/* Filter Popup Modal */}
      {filterOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setFilterOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-[#E2E8F0] p-5 sm:p-6 space-y-5 max-h-[85vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-[#0F172A]">
                  Filter Jobs
                </h3>
                <p className="text-xs text-[#64748B]">
                  Narrow down by qualification, category, district or deadline
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F1F5F9] flex items-center justify-center text-[#475569] hover:text-[#0F172A]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Level */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Qualification Level
              </label>
              <div className="flex flex-wrap gap-2">
                {["", ...LEVELS].map((lvl) => (
                  <button
                    key={lvl || "all"}
                    type="button"
                    onClick={() => setLevel(lvl)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                      level === lvl
                        ? "bg-[#16A34A] text-white border-[#16A34A]"
                        : "bg-white text-[#475569] border-[#E2E8F0] hover:border-[#16A34A]/50"
                    }`}
                  >
                    {lvl || "All levels"}
                  </button>
                ))}
              </div>
            </div>

            {/* Category */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Category
              </label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.label}
                    type="button"
                    onClick={() => setCategory(cat.value)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                      category === cat.value
                        ? "bg-[#16A34A] text-white border-[#16A34A]"
                        : "bg-white text-[#475569] border-[#E2E8F0] hover:border-[#16A34A]/50"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* District */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                District
              </label>
              <div className="flex flex-wrap gap-2">
                {["", ...DISTRICTS].map((d) => (
                  <button
                    key={d || "all-d"}
                    type="button"
                    onClick={() => setDistrict(d)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                      district === d
                        ? "bg-[#16A34A] text-white border-[#16A34A]"
                        : "bg-white text-[#475569] border-[#E2E8F0] hover:border-[#16A34A]/50"
                    }`}
                  >
                    {d || "All districts"}
                  </button>
                ))}
              </div>
            </div>

            {/* Timing */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                Deadline &amp; Date Window
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setDateWindow("30d")}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    dateWindow === "30d"
                      ? "bg-[#16A34A] text-white border-[#16A34A]"
                      : "bg-white text-[#475569] border-[#E2E8F0]"
                  }`}
                >
                  Past 30 days
                </button>
                <button
                  type="button"
                  onClick={() => setDateWindow("all")}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    dateWindow === "all"
                      ? "bg-[#16A34A] text-white border-[#16A34A]"
                      : "bg-white text-[#475569] border-[#E2E8F0]"
                  }`}
                >
                  All dates
                </button>
                <button
                  type="button"
                  onClick={() => setClosingSoon((v) => !v)}
                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                    closingSoon
                      ? "bg-amber-600 text-white border-amber-600"
                      : "bg-white text-[#475569] border-[#E2E8F0]"
                  }`}
                >
                  <Flame className="w-3.5 h-3.5" /> Closing within 7 days
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-2 border-t border-[#F1F5F9]">
              <button
                type="button"
                onClick={resetFilters}
                className="flex-1 rounded-full border border-[#E2E8F0] py-2.5 text-xs font-bold text-[#475569] hover:bg-[#F8FAFC]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setFilterOpen(false)}
                className="flex-1 rounded-full bg-[#16A34A] text-white py-2.5 text-xs font-bold hover:bg-[#15803D]"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
