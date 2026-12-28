"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  HiOutlineChevronRight as ChevronRight,
  HiOutlineFire as Flame,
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
  const [exactJobs, setExactJobs] = useState<JobSummary[]>([]);
  const [relatedJobs, setRelatedJobs] = useState<JobSummary[]>([]);
  const [scholarships, setScholarships] = useState<ScholarshipItem[]>([]);
  const [savedJobIds, setSavedJobIds] = useState<Record<string, string>>({});
  const [savedSchIds, setSavedSchIds] = useState<Record<string, string>>({});
  const [signedIn, setSignedIn] = useState(false);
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
      setScholarships(schRes.items ?? []);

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
    loadData();
  }, [loadData, router]);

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

  return (
    <AppShell
      title="Aven Malawi"
      subtitle="Curated jobs & scholarships across Malawi"
    >
      <div className="space-y-6">
        {/* Clean Category Strip (No Search Box, No Hero Clutter) */}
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
                className="text-xs font-semibold text-[#475569] hover:text-[#0F172A]"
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
                ? "Closing Soon"
                : selectedField
                ? `${HOME_CATEGORIES.find((c) => c.field === selectedField)?.label ?? selectedField} Jobs`
                : "Latest Jobs"}
            </h2>
            <Link
              href={selectedField ? `/jobs?field=${encodeURIComponent(selectedField)}` : "/jobs"}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#475569] hover:text-[#0F172A]"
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
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#475569] hover:text-[#0F172A]"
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
