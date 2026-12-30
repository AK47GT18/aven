"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  HiOutlineBriefcase as Briefcase,
  HiOutlineChevronRight as ChevronRight,
  HiOutlineClock as Clock,
  HiOutlineFire as Flame,
  HiOutlineAcademicCap as GraduationCap,
} from "react-icons/hi2";
import { AppShell } from "@/components/AppShell";
import { formatDate, SkeletonCard } from "@/components/OpportunityCards";
import { fetchWithCache, getCached } from "@/lib/client-cache";

interface ClosingSavedItem {
  id: string;
  itemType: "job" | "scholarship";
  targetId: string;
  title: string;
  subtitle: string;
  deadline: string | null;
  daysLeft: number;
}

interface NewJobNotice {
  id: string;
  title: string;
  company: string;
  district: string | null;
  level: string | null;
  createdAt?: string;
}

export default function NotificationsPage() {
  const [closingSaved, setClosingSaved] = useState<ClosingSavedItem[]>([]);
  const [newJobs, setNewJobs] = useState<NewJobNotice[]>([]);
  const [loading, setLoading] = useState(true);
  const [markedRead, setMarkedRead] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const prof = await fetchWithCache(
        "shell:profile",
        () =>
          fetch("/api/profile", { credentials: "include" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        180_000
      );
      const userField = prof?.profile?.field || "";
      const jobsUrl = userField
        ? `/api/jobs?limit=8&field=${encodeURIComponent(userField)}`
        : "/api/jobs?limit=8";

      const [savedRes, jobsRes] = await Promise.all([
        fetchWithCache(
          "notifications:saved",
          () =>
            fetch("/api/saved", { credentials: "include" })
              .then((r) => (r.ok ? r.json() : { items: [] }))
              .catch(() => ({ items: [] })),
          90_000
        ),
        fetchWithCache(
          `notifications:newjobs:${userField || "all"}`,
          () =>
            fetch(jobsUrl)
              .then((r) => r.json())
              .catch(() => ({ items: [] })),
          90_000
        ),
      ]);

      const getDismissed = (): Set<string> => {
        try {
          const raw = localStorage.getItem("aven:notifications:dismissedIds");
          return new Set(raw ? (JSON.parse(raw) as string[]) : []);
        } catch {
          return new Set();
        }
      };
      const dismissed = getDismissed();

      const now = Date.now();
      const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
      const urgent: ClosingSavedItem[] = [];

      for (const s of savedRes?.items ?? []) {
        const target = s.job || s.scholarship;
        if (!target?.deadline) continue;
        if (dismissed.has(`closing:${s.id}`)) continue;
        const deadlineMs = new Date(target.deadline).getTime();
        const diff = deadlineMs - now;
        if (diff > 0 && diff <= sevenDaysMs) {
          urgent.push({
            id: s.id,
            itemType: s.itemType,
            targetId: target.id,
            title: target.title,
            subtitle: s.job
              ? target.company
              : target.provider || target.country || "Scholarship",
            deadline: target.deadline,
            daysLeft: Math.max(1, Math.ceil(diff / (24 * 60 * 60 * 1000))),
          });
        }
      }

      urgent.sort((a, b) => a.daysLeft - b.daysLeft);
      setClosingSaved(urgent);
      setNewJobs(
        ((jobsRes?.items ?? []) as NewJobNotice[]).filter(
          (j) => !dismissed.has(`job:${j.id}`)
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const clearNotifications = useCallback(
    (scope: "all" | "closing" | "jobs") => {
      try {
        const raw = localStorage.getItem("aven:notifications:dismissedIds");
        const prev: string[] = raw ? JSON.parse(raw) : [];
        const next = new Set(prev);
        if (scope === "all" || scope === "closing") {
          for (const item of closingSaved) next.add(`closing:${item.id}`);
          setClosingSaved([]);
        }
        if (scope === "all" || scope === "jobs") {
          for (const job of newJobs) next.add(`job:${job.id}`);
          setNewJobs([]);
        }
        localStorage.setItem(
          "aven:notifications:dismissedIds",
          JSON.stringify(Array.from(next).slice(-300))
        );
        localStorage.setItem("aven:notifications:readAt", String(Date.now()));
      } catch {}
      setMarkedRead(true);
      window.dispatchEvent(new Event("aven:notifications-updated"));
    },
    [closingSaved, newJobs]
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      const readAt = Number(localStorage.getItem("aven:notifications:readAt") || "0");
      if (readAt && Date.now() - readAt < 6 * 3600_000) {
        setMarkedRead(true);
      }
      const onSync = () => {
        void loadNotifications();
      };
      window.addEventListener("aven:notifications-updated", onSync);
      loadNotifications();
      return () => window.removeEventListener("aven:notifications-updated", onSync);
    }
    loadNotifications();
  }, [loadNotifications]);

  return (
    <AppShell
      title="Notifications"
      subtitle="Closing deadlines & newly opened positions"
    >
      <div className="space-y-6">
        {/* Saved Items Closing Soon */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 font-display text-sm sm:text-base font-bold text-[#0F172A] truncate">
              <Flame className="w-4 h-4 text-amber-600 shrink-0" />
              <span className="truncate">Saved Closing Soon</span>
            </h2>
            <div className="flex items-center gap-3 shrink-0">
              {(closingSaved.length > 0 || newJobs.length > 0) && (
                <button
                  type="button"
                  onClick={() => clearNotifications("all")}
                  className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] whitespace-nowrap"
                >
                  {markedRead && closingSaved.length === 0 && newJobs.length === 0
                    ? "Cleared"
                    : "Mark read & clear"}
                </button>
              )}
              <Link
                href="/saved"
                className="text-xs font-semibold text-[#16A34A] hover:underline whitespace-nowrap"
              >
                Open Saved
              </Link>
            </div>
          </div>

          {loading ? (
            <SkeletonCard />
          ) : closingSaved.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 text-center space-y-1.5">
              <p className="text-sm font-semibold text-[#0F172A]">
                No saved deadlines within 7 days
              </p>
              <p className="text-xs text-[#64748B]">
                Save jobs or scholarships to get 7-day closing alerts here.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[#E2E8F0] divide-y divide-[#F1F5F9] overflow-hidden">
              {closingSaved.map((item) => (
                <Link
                  key={item.id}
                  href={
                    item.itemType === "job"
                      ? `/jobs/${item.targetId}`
                      : `/scholarships/${item.targetId}`
                  }
                  className="flex items-center justify-between gap-3 p-4 hover:bg-[#F8FAFC] transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                      {item.itemType === "job" ? (
                        <Briefcase className="w-4 h-4" />
                      ) : (
                        <GraduationCap className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F172A] truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-[#64748B] truncate">
                        {item.subtitle} · Closes {formatDate(item.deadline)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                      <Clock className="w-3 h-3" /> {item.daysLeft}d left
                    </span>
                    <ChevronRight className="w-4 h-4 text-[#94A3B8]" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* New Job Listings */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-1.5 font-display text-base font-bold text-[#0F172A]">
              <Briefcase className="w-4 h-4 text-[#16A34A]" />
              New Job Listings
            </h2>
            <div className="flex items-center gap-3 shrink-0">
              {newJobs.length > 0 && (
                <button
                  type="button"
                  onClick={() => clearNotifications("jobs")}
                  className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
                >
                  Clear
                </button>
              )}
              <Link
                href="/jobs"
                className="text-xs font-semibold text-[#16A34A] hover:underline"
              >
                Browse All
              </Link>
            </div>
          </div>

          {loading ? (
            <SkeletonCard />
          ) : newJobs.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 text-center text-sm text-[#64748B]">
              No new job listings right now.
            </div>
          ) : (
            <div className="rounded-2xl bg-white border border-[#E2E8F0] divide-y divide-[#F1F5F9] overflow-hidden">
              {newJobs.map((job) => (
                <Link
                  key={job.id}
                  href={`/jobs/${job.id}`}
                  className="flex items-center justify-between gap-3 p-4 hover:bg-[#F8FAFC] transition"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F172A] truncate">
                      {job.title}
                    </p>
                    <p className="text-xs text-[#64748B] truncate">
                      {job.company}
                      {job.district ? ` · ${job.district}` : ""}
                      {job.level ? ` · ${job.level}` : ""}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" />
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
