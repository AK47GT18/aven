"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  HiOutlineAdjustmentsHorizontal as FilterIcon,
  HiOutlineFire as Flame,
  HiOutlineXMark as X,
} from "react-icons/hi2";
import { AppShell } from "@/components/AppShell";
import { JobCard, JobSummary, SkeletonCard } from "@/components/OpportunityCards";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/client-cache";
import { loadListState, restoreScrollY, saveListState } from "@/lib/scroll-state";

const LEVELS = ["JCE", "MSCE", "Certificate", "Diploma", "Bachelors", "Masters", "PhD"];
const CATEGORIES = [
  { label: "All categories", value: "" },
  { label: "Internships & Graduate", value: "Internship" },
  { label: "General & Support", value: "General" },
  { label: "Driving & Transport", value: "Transport" },
  { label: "Domestic & Hospitality", value: "Hospitality" },
  { label: "Trades & Technical", value: "Trades" },
  { label: "ICT & Tech", value: "ICT" },
  { label: "Finance & Admin", value: "Accounting" },
  { label: "Education & Teaching", value: "Education" },
  { label: "Public Health", value: "Public Health" },
  { label: "Nursing & Midwifery", value: "Nursing" },
  { label: "Health & Medical", value: "Medicine" },
  { label: "Environmental & Climate", value: "Environmental" },
  { label: "Land Surveying & GIS", value: "Land Surveying" },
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
  const filterWrapRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [savedIds, setSavedIds] = useState<Record<string, string>>({});
  const [signedIn, setSignedIn] = useState(false);
  const restoredScrollRef = useRef<number | null>(null);
  const skipNextFetchRef = useRef(false);

  const activeFilterCount =
    (level ? 1 : 0) +
    (category ? 1 : 0) +
    (district ? 1 : 0) +
    (dateWindow === "all" ? 1 : 0) +
    (closingSoon ? 1 : 0);

  const loadSaved = useCallback(async () => {
    const data = await fetchWithCache(
      "jobs:saved",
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
        if (item.jobId) map[item.jobId] = item.id;
      }
      setSavedIds(map);
    }
  }, []);

  const loadJobs = useCallback(
    async (targetPage = 1, append = false) => {
      const qs = new URLSearchParams();
      if (query.trim()) qs.set("q", query.trim());
      if (level) qs.set("level", level);
      if (category) qs.set("field", category);
      if (district) qs.set("district", district);
      qs.set("window", dateWindow);
      if (closingSoon) qs.set("closingSoon", "true");
      qs.set("page", String(targetPage));
      qs.set("limit", "20");

      const qsStr = qs.toString();
      const cacheKey = `jobs:list:${qsStr}`;
      const cached = getCached<{
        items?: JobSummary[];
        pagination?: { page?: number; totalPages?: number };
      }>(cacheKey);

      if (cached && !append) {
        setPage(cached.pagination?.page ?? 1);
        setTotalPages(cached.pagination?.totalPages ?? 1);
        setJobs(cached.items ?? []);
        setLoading(false);
        return;
      }

      if (append) setLoadingMore(true);
      else setLoading(true);
      try {
        const data = await fetchWithCache(
          cacheKey,
          () => fetch(`/api/jobs?${qsStr}`).then((r) => r.json()),
          20_000
        );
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
    if (q || f) {
      if (q) setQuery(q);
      if (f) setCategory(f);
    } else {
      const saved = loadListState<{
        jobs: JobSummary[];
        page: number;
        totalPages: number;
        query: string;
        level: string;
        category: string;
        district: string;
        dateWindow: "30d" | "all";
        closingSoon: boolean;
      }>("jobs");
      if (saved && saved.jobs?.length > 0) {
        skipNextFetchRef.current = true;
        setQuery(saved.query || "");
        setLevel(saved.level || "");
        setCategory(saved.category || "");
        setDistrict(saved.district || "");
        setDateWindow(saved.dateWindow || "30d");
        setClosingSoon(Boolean(saved.closingSoon));
        setJobs(saved.jobs);
        setPage(saved.page || 1);
        setTotalPages(saved.totalPages || 1);
        setLoading(false);
        restoredScrollRef.current = saved.scrollY;
      }
    }
    loadSaved();
  }, [loadSaved]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        filterWrapRef.current &&
        !filterWrapRef.current.contains(e.target as Node)
      ) {
        setFilterOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setFilterOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      if (restoredScrollRef.current !== null) {
        restoreScrollY(restoredScrollRef.current);
        restoredScrollRef.current = null;
      }
      return;
    }
    const t = setTimeout(() => loadJobs(1, false), 160);
    return () => clearTimeout(t);
  }, [loadJobs]);

  useEffect(() => {
    if (loading || jobs.length === 0) return;
    const persist = () =>
      saveListState("jobs", {
        jobs,
        page,
        totalPages,
        query,
        level,
        category,
        district,
        dateWindow,
        closingSoon,
      });
    const onScroll = () => persist();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", persist);
    return () => {
      persist();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", persist);
    };
  }, [loading, jobs, page, totalPages, query, level, category, district, dateWindow, closingSoon]);

  // Infinite scroll observer
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || loading || loadingMore || page >= totalPages) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          loadJobs(page + 1, true);
        }
      },
      { rootMargin: "240px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loading, loadingMore, page, totalPages, loadJobs]);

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
    invalidateCache("jobs:saved");
    invalidateCache("notifications:saved");
    invalidateCache("home:saved");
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
    <AppShell title="Jobs" subtitle="Browse & filter Malawi vacancies">
      <div className="space-y-4">
        {/* Filter Bar (Search is in the Top Navigation Bar) */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="text-xs font-medium text-[#64748B] truncate">
            {query.trim()
              ? `Search: "${query.trim()}"`
              : "Showing latest Malawi vacancies"}
          </div>

          <div ref={filterWrapRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-2.5 text-xs sm:text-sm font-semibold transition ${
                activeFilterCount > 0 || filterOpen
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

            {/* Small Anchored Popover Menu */}
            {filterOpen && (
              <div className="absolute right-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] sm:w-80 rounded-2xl bg-white border border-[#E2E8F0] shadow-xl p-4 space-y-3.5 z-40">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-[#0F172A]">
                    Filter Jobs
                  </span>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="text-[11px] font-semibold text-[#16A34A] hover:underline"
                    >
                      Reset
                    </button>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-[#64748B]">
                    Qualification Level
                  </label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] outline-none focus:border-[#16A34A]"
                  >
                    <option value="">All levels</option>
                    {LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-[#64748B]">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] outline-none focus:border-[#16A34A]"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat.label} value={cat.value}>
                        {cat.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[11px] font-semibold text-[#64748B]">
                    District
                  </label>
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] outline-none focus:border-[#16A34A]"
                  >
                    <option value="">All districts</option>
                    {DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      setDateWindow((w) => (w === "30d" ? "all" : "30d"))
                    }
                    className={`flex-1 rounded-xl border py-1.5 text-[11px] font-semibold transition ${
                      dateWindow === "30d"
                        ? "bg-[#16A34A] border-[#16A34A] text-white"
                        : "bg-white border-[#E2E8F0] text-[#475569]"
                    }`}
                  >
                    {dateWindow === "30d" ? "Past 30 days" : "All dates"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setClosingSoon((v) => !v)}
                    className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl border py-1.5 text-[11px] font-semibold transition ${
                      closingSoon
                        ? "bg-amber-600 border-amber-600 text-white"
                        : "bg-white border-[#E2E8F0] text-[#475569]"
                    }`}
                  >
                    <Flame className="w-3 h-3" /> Closing soon
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  className="w-full rounded-xl bg-[#16A34A] text-white py-2 text-xs font-bold hover:bg-[#15803D] transition"
                >
                  Done
                </button>
              </div>
            )}
          </div>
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
            <div className="grid gap-3 md:grid-cols-2 min-w-0">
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
              <div
                ref={sentinelRef}
                className="py-6 flex items-center justify-center text-xs font-medium text-[#64748B]"
              >
                {loadingMore ? "Loading more jobs..." : "Scroll for more"}
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
