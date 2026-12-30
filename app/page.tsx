"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  HiOutlineArrowRight as ArrowRight,
  HiOutlineBellAlert as BellAlert,
  HiOutlineChevronRight as ChevronRight,
  HiOutlineFire as Flame,
} from "react-icons/hi2";
import { AppShell } from "@/components/AppShell";
import {
  JobCard,
  JobSummary,
  ScholarshipCard,
  ScholarshipItem,
  SkeletonCard,
} from "@/components/OpportunityCards";
import { fetchWithCache, getCached, invalidateCache } from "@/lib/client-cache";
import { loadListState, restoreScrollY, saveListState } from "@/lib/scroll-state";
import {
  getMobileNotificationPermission,
  requestMobileNotificationPermission,
  showMobileNotification,
} from "@/lib/mobile-notify";

const HOME_CATEGORIES = [
  { label: "All", field: "" },
  { label: "ICT & Tech", field: "ICT" },
  { label: "Finance & Admin", field: "Accounting" },
  { label: "Driving", field: "Transport" },
  { label: "Health", field: "Medicine" },
  { label: "General", field: "General" },
];

export default function HomePage() {
  const router = useRouter();
  const [selectedField, setSelectedField] = useState("");
  const [closingOnly, setClosingOnly] = useState(false);
  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [totalJobs, setTotalJobs] = useState(0);
  const [totalScholarships, setTotalScholarships] = useState(0);
  const [exactJobs, setExactJobs] = useState<JobSummary[]>([]);
  const [relatedJobs, setRelatedJobs] = useState<JobSummary[]>([]);
  const [scholarships, setScholarships] = useState<ScholarshipItem[]>([]);
  const [savedJobIds, setSavedJobIds] = useState<Record<string, string>>({});
  const [savedSchIds, setSavedSchIds] = useState<Record<string, string>>({});
  const [signedIn, setSignedIn] = useState(false);
  const [pushReady, setPushReady] = useState(true);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ limit: "6" });
      if (selectedField) qs.set("field", selectedField);
      if (closingOnly) qs.set("closingSoon", "true");
      const qsStr = qs.toString();
      const jobsCacheKey = `home:jobs:${qsStr}`;
      const cachedJobs = getCached<{
        items?: JobSummary[];
        pagination?: { total?: number };
      }>(jobsCacheKey);
      const cachedSch = getCached<{
        items?: ScholarshipItem[];
        pagination?: { total?: number };
      }>("home:scholarships");

      if (cachedJobs && cachedSch) {
        setJobs(cachedJobs.items ?? []);
        setTotalJobs(
          cachedJobs.pagination?.total ?? (cachedJobs.items ?? []).length
        );
        setScholarships(cachedSch.items ?? []);
        setTotalScholarships(
          cachedSch.pagination?.total ?? (cachedSch.items ?? []).length
        );
        setLoading(false);
      }

      const [jobsRes, schRes, matchRes, savedRes] = await Promise.all([
        fetchWithCache(
          jobsCacheKey,
          () => fetch(`/api/jobs?${qsStr}`).then((r) => r.json()),
          120_000
        ),
        fetchWithCache(
          "home:scholarships",
          () => fetch("/api/scholarships?limit=4").then((r) => r.json()),
          120_000
        ),
        fetchWithCache(
          "home:matches",
          () =>
            fetch("/api/matches", { credentials: "include" })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null),
          120_000
        ),
        fetchWithCache(
          "home:saved",
          () =>
            fetch("/api/saved", { credentials: "include" })
              .then((r) => (r.ok ? r.json() : null))
              .catch(() => null),
          120_000
        ),
      ]);

      setJobs(jobsRes.items ?? []);
      setTotalJobs(jobsRes.pagination?.total ?? (jobsRes.items ?? []).length);
      setScholarships(schRes.items ?? []);
      setTotalScholarships(
        schRes.pagination?.total ?? (schRes.items ?? []).length
      );

      if (matchRes) {
        setSignedIn(true);
        setExactJobs(matchRes.exactJobs ?? []);
        setRelatedJobs(matchRes.relatedJobs ?? []);
      }

      if (savedRes) {
        const jMap: Record<string, string> = {};
        const sMap: Record<string, string> = {};
        for (const item of savedRes.items ?? []) {
          if (item.jobId) jMap[item.jobId] = item.id;
          if (item.scholarshipId) sMap[item.scholarshipId] = item.id;
        }
        setSavedJobIds(jMap);
        setSavedSchIds(sMap);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedField, closingOnly]);

  useEffect(() => {
    const saved = loadListState<{ selectedField: string; closingOnly: boolean }>("home");
    if (saved) {
      if (saved.selectedField) setSelectedField(saved.selectedField);
      if (saved.closingOnly) setClosingOnly(saved.closingOnly);
    }
    const dismissed = localStorage.getItem("aven:alerts:dismissed");
    if (dismissed) {
      setPushReady(true);
    } else {
      getMobileNotificationPermission().then((perm) =>
        setPushReady(perm === "granted")
      );
    }
    loadData().then(() => {
      if (saved?.scrollY) restoreScrollY(saved.scrollY);
    });
  }, [loadData]);

  useEffect(() => {
    if (loading) return;
    const persist = () => saveListState("home", { selectedField, closingOnly });
    window.addEventListener("scroll", persist, { passive: true });
    window.addEventListener("pagehide", persist);
    return () => {
      persist();
      window.removeEventListener("scroll", persist);
      window.removeEventListener("pagehide", persist);
    };
  }, [loading, selectedField, closingOnly]);

  async function enableQuickAlerts() {
    localStorage.setItem("aven:alerts:dismissed", "1");
    setPushReady(true);
    const perm = await requestMobileNotificationPermission();
    if (perm === "granted") {
      await navigator.serviceWorker?.register("/sw.js").catch(() => null);
      await showMobileNotification({
        title: "Aven Malawi Alerts Active",
        body: "You will get alerts when new jobs open or saved listings are closing.",
        url: "/notifications",
      });
    }
  }

  async function toggleSave(itemType: "job" | "scholarship", id: string) {
    if (!signedIn) {
      router.push("/profile");
      return;
    }
    const existingId = itemType === "job" ? savedJobIds[id] : savedSchIds[id];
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
        body: JSON.stringify({
          itemType,
          jobId: itemType === "job" ? id : undefined,
          scholarshipId: itemType === "scholarship" ? id : undefined,
        }),
      });
    }
    invalidateCache("home:saved");
    invalidateCache("jobs:saved");
    invalidateCache("notifications:saved");
    loadData();
  }

  return (
    <AppShell
      title="Aven Malawi"
      subtitle="Curated jobs & scholarships across Malawi"
    >
      <div className="space-y-5">
        {/* Compact Merged Hero (Text + Integrated Illustration) */}
        <section className="relative rounded-3xl bg-white border border-[#E2E8F0] overflow-hidden shadow-[0_2px_10px_rgba(15,23,42,0.03)] p-5 sm:p-6">
          <img
            src="/images/hero-career.jpg?v=2"
            alt=""
            aria-hidden="true"
            className="pointer-events-none select-none absolute right-1 bottom-0 h-full w-48 sm:w-64 object-contain object-right-bottom opacity-45 sm:opacity-100"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white via-white/75 to-transparent sm:via-white/45 sm:to-transparent" />

          <div className="relative z-10 max-w-md space-y-2.5">
            <h2 className="font-display text-lg sm:text-2xl font-extrabold tracking-tight text-[#0F172A] leading-snug">
              Opportunities across Malawi, updated daily.
            </h2>
            <p className="text-xs text-[#64748B] leading-relaxed">
              Verified vacancies, driving &amp; general roles, and scholarships matched to you.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Link
                href="/jobs"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] text-white px-4 py-2 text-xs font-bold hover:bg-[#15803D] transition shadow-xs"
              >
                Browse Jobs <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <Link
                href="/scholarships"
                className="inline-flex items-center rounded-full border border-[#E2E8F0] bg-white/90 px-4 py-2 text-xs font-semibold text-[#0F172A] hover:border-[#16A34A] transition"
              >
                Scholarships
              </Link>
            </div>
          </div>
        </section>

        {/* Mobile Push Alerts Prompt */}
        {!pushReady && (
          <section className="rounded-2xl bg-white border border-[#E2E8F0] px-4 py-3.5 flex items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center shrink-0">
                <BellAlert className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0F172A] truncate">
                  Get instant mobile alerts when positions open
                </p>
                <p className="text-[11px] text-[#64748B] truncate">
                  Never miss new Malawi jobs or 7-day closing reminders.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={enableQuickAlerts}
              className="shrink-0 rounded-full bg-[#16A34A] text-white px-4 py-1.5 text-xs font-bold hover:bg-[#15803D] transition"
            >
              Turn on
            </button>
          </section>
        )}

        {/* Clean Category Strip */}
        <section className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {HOME_CATEGORIES.map((cat) => {
            const active = selectedField === cat.field && !closingOnly;
            return (
              <button
                key={cat.label}
                type="button"
                onClick={() => {
                  setClosingOnly(false);
                  setSelectedField(cat.field);
                }}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  active
                    ? "bg-[#16A34A] text-white border-[#16A34A]"
                    : "bg-white text-[#475569] border-[#E2E8F0] hover:border-[#16A34A]/50 hover:text-[#0F172A]"
                }`}
              >
                {cat.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setClosingOnly((v) => !v)}
            className={`shrink-0 inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
              closingOnly
                ? "bg-amber-600 text-white border-amber-600"
                : "bg-white text-[#475569] border-[#E2E8F0] hover:border-amber-300"
            }`}
          >
            <Flame className="w-3.5 h-3.5" /> Closing soon
          </button>
        </section>

        {!signedIn && !loading && (
          <section className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#475569]">
              Browsing all listings.{" "}
              <span className="font-semibold text-[#0F172A]">
                Sign in or create a profile
              </span>{" "}
              to get jobs matched to your qualifications, licence, and district.
            </p>
            <Link
              href="/onboarding"
              className="shrink-0 rounded-full bg-[#16A34A] text-white px-4 py-1.5 text-xs font-bold hover:bg-[#15803D] transition"
            >
              Sign in / Match
            </Link>
          </section>
        )}

        {/* Exact Matches */}
        {exactJobs.length > 0 && !selectedField && !closingOnly && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
                Matched to Your Profile
              </h2>
              <Link
                href="/profile"
                className="text-xs font-semibold text-[#475569] hover:text-[#16A34A]"
              >
                Tune skills
              </Link>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {exactJobs.map((job, i) => (
                <JobCard
                  key={`exact-${job.id}`}
                  job={job}
                  index={i}
                  saved={Boolean(savedJobIds[job.id])}
                  onToggleSave={() => toggleSave("job", job.id)}
                />
              ))}
            </div>
          </section>
        )}

        {/* Related Opportunities */}
        {relatedJobs.length > 0 && !selectedField && !closingOnly && (
          <section className="space-y-3">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
              Related Opportunities
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {relatedJobs.map((job, i) => (
                <JobCard
                  key={`rel-${job.id}`}
                  job={job}
                  index={i}
                  saved={Boolean(savedJobIds[job.id])}
                  onToggleSave={() => toggleSave("job", job.id)}
                />
              ))}
            </div>
          </section>
        )}

        {/* Latest Jobs */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
                {closingOnly
                  ? "Closing Within 7 Days"
                  : selectedField
                  ? `${HOME_CATEGORIES.find((c) => c.field === selectedField)?.label ?? selectedField} Jobs`
                  : "Latest Jobs"}
              </h2>
              {!loading && (
                <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-bold text-[#475569] tabular-nums">
                  {totalJobs}
                </span>
              )}
            </div>
            <Link
              href={
                selectedField
                  ? `/jobs?field=${encodeURIComponent(selectedField)}`
                  : "/jobs"
              }
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#475569] hover:text-[#16A34A]"
            >
              See All <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {loading ? (
            <div className="grid gap-3 md:grid-cols-2">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : jobs.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-8 text-center text-sm text-[#64748B]">
              No jobs matched this filter right now.
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {jobs.map((job, i) => (
                <JobCard
                  key={job.id}
                  job={job}
                  index={i}
                  saved={Boolean(savedJobIds[job.id])}
                  onToggleSave={() => toggleSave("job", job.id)}
                />
              ))}
            </div>
          )}
        </section>

        {/* Scholarships */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
                Scholarships &amp; Awards
              </h2>
              {!loading && (
                <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-bold text-[#475569] tabular-nums">
                  {totalScholarships}
                </span>
              )}
            </div>
            <Link
              href="/scholarships"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#475569] hover:text-[#16A34A]"
            >
              See All <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {loading ? (
            <div className="grid gap-3 md:grid-cols-2">
              <SkeletonCard />
              <SkeletonCard />
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {scholarships.map((sch, i) => (
                <ScholarshipCard
                  key={sch.id}
                  scholarship={sch}
                  index={i}
                  saved={Boolean(savedSchIds[sch.id])}
                  onToggleSave={() => toggleSave("scholarship", sch.id)}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
