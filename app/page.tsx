"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  HiOutlineBellAlert as BellAlert,
  HiOutlineBriefcase as Briefcase,
  HiOutlineChevronRight as ChevronRight,
  HiOutlineFire as Flame,
  HiOutlineAcademicCap as GraduationCap,
  HiOutlineSparkles as Sparkles,
} from "react-icons/hi2";
import { AppShell } from "@/components/AppShell";
import {
  JobCard,
  JobSummary,
  ScholarshipCard,
  ScholarshipItem,
  SkeletonCard,
} from "@/components/OpportunityCards";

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

      const [jobsRes, schRes, matchRes, savedRes] = await Promise.all([
        fetch(`/api/jobs?${qs.toString()}`).then((r) => r.json()),
        fetch("/api/scholarships?limit=4").then((r) => r.json()),
        fetch("/api/matches", { credentials: "include" }).catch(() => null),
        fetch("/api/saved", { credentials: "include" }).catch(() => null),
      ]);

      setJobs(jobsRes.items ?? []);
      setTotalJobs(jobsRes.pagination?.total ?? (jobsRes.items ?? []).length);
      setScholarships(schRes.items ?? []);
      setTotalScholarships(
        schRes.pagination?.total ?? (schRes.items ?? []).length
      );

      if (matchRes && matchRes.ok) {
        setSignedIn(true);
        const m = await matchRes.json();
        setExactJobs(m.exactJobs ?? []);
        setRelatedJobs(m.relatedJobs ?? []);
      }

      if (savedRes && savedRes.ok) {
        const s = await savedRes.json();
        const jMap: Record<string, string> = {};
        const sMap: Record<string, string> = {};
        for (const item of s.items ?? []) {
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
    const seen = localStorage.getItem("aven:onboarding:seen");
    if (!seen) {
      router.replace("/onboarding");
      return;
    }
    if (typeof window !== "undefined" && "Notification" in window) {
      setPushReady(Notification.permission === "granted");
    }
    loadData();
  }, [loadData, router]);

  async function enableQuickAlerts() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      router.push("/profile");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      setPushReady(true);
      const reg = await navigator.serviceWorker
        ?.register("/sw.js")
        .catch(() => null);
      if (reg) {
        reg.showNotification("Aven Mobile Alerts Enabled", {
          body: "You will be notified when new positions open.",
          icon: "/images/aven-logo.jpg",
          badge: "/icon.svg",
        });
      }
    } else {
      router.push("/profile");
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
    loadData();
  }

  const closingWeekCount = jobs.filter((j) => j.closingSoon).length;

  return (
    <AppShell
      title="Aven Malawi"
      subtitle="Curated jobs & scholarships across Malawi"
    >
      <div className="space-y-6">
        {/* Live Opportunity Pulse Strip */}
        <section className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <Link
            href="/jobs"
            className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 sm:p-4 hover:border-[#16A34A]/50 transition shadow-2xs"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
              <span>Open Jobs</span>
              <Briefcase className="w-4 h-4 text-[#16A34A]" />
            </div>
            <div className="mt-1.5 font-display text-lg sm:text-xl font-extrabold text-[#0F172A] tabular-nums">
              {loading ? "—" : totalJobs}
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setClosingOnly((v) => !v)}
            className={`rounded-2xl border p-3.5 sm:p-4 text-left transition shadow-2xs ${
              closingOnly
                ? "bg-amber-50 border-amber-300"
                : "bg-white border-[#E2E8F0] hover:border-amber-300"
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
              <span>Closing Soon</span>
              <Flame className="w-4 h-4 text-amber-600" />
            </div>
            <div className="mt-1.5 font-display text-lg sm:text-xl font-extrabold text-[#0F172A] tabular-nums">
              {loading ? "—" : closingWeekCount}
            </div>
          </button>

          <Link
            href="/scholarships"
            className="rounded-2xl bg-white border border-[#E2E8F0] p-3.5 sm:p-4 hover:border-[#16A34A]/50 transition shadow-2xs"
          >
            <div className="flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
              <span>Awards</span>
              <GraduationCap className="w-4 h-4 text-[#16A34A]" />
            </div>
            <div className="mt-1.5 font-display text-lg sm:text-xl font-extrabold text-[#0F172A] tabular-nums">
              {loading ? "—" : totalScholarships}
            </div>
          </Link>
        </section>

        {/* Mobile Push Alerts Prompt (disappears once enabled) */}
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

        {/* Exact Matches (Keyword + Licence + Qualification) */}
        {exactJobs.length > 0 && !selectedField && !closingOnly && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 font-display text-base sm:text-lg font-bold text-[#0F172A]">
                <Sparkles className="w-4 h-4 text-[#16A34A]" />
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
            <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
              {closingOnly
                ? "Closing Within 7 Days"
                : selectedField
                ? `${HOME_CATEGORIES.find((c) => c.field === selectedField)?.label ?? selectedField} Jobs`
                : "Latest Jobs"}
            </h2>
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
            <h2 className="font-display text-base sm:text-lg font-bold text-[#0F172A]">
              Scholarships &amp; Awards
            </h2>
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
