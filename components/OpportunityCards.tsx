"use client";

import React from "react";
import Link from "next/link";
import {
  HiOutlineBookmark as Bookmark,
  HiOutlineBriefcase as Briefcase,
  HiOutlineBuildingOffice2 as Building2,
  HiOutlineCalendar as Calendar,
  HiOutlineClock as Clock,
  HiOutlineFire as Flame,
  HiOutlineGlobeAlt as Globe,
  HiOutlineAcademicCap as GraduationCap,
  HiOutlineRectangleStack as Layers,
  HiOutlineMapPin as MapPin,
  HiOutlineTag as Ribbon,
  HiOutlineWallet as Wallet,
} from "react-icons/hi2";
import { getOrganisationLogo } from "@/lib/org-logos";

export interface JobSummary {
  id: string;
  title: string;
  company: string;
  sourceUrl?: string | null;
  level: string | null;
  field: string | null;
  district: string | null;
  experienceYears: number | null;
  salary: string | null;
  employmentType: string | null;
  deadline: string | null;
  postedAt?: string | null;
  createdAt?: string | null;
  closingSoon: boolean;
}

export function formatRelativeAdded(
  iso: string | null | undefined
): { label: string; isNew: boolean } | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const diffMs = Date.now() - d.getTime();
  if (diffMs < 0) return { label: "Just now", isNew: true };
  const mins = Math.floor(diffMs / 60_000);
  const hours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(diffMs / 86_400_000);
  const isNew = hours < 24;
  if (mins < 2) return { label: "Just now", isNew: true };
  if (mins < 60) return { label: `${mins}m ago`, isNew };
  if (hours < 24) return { label: `${hours}h ago`, isNew };
  if (days < 7) return { label: `${days}d ago`, isNew: false };
  return {
    label: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
    isNew: false,
  };
}

export interface ScholarshipItem {
  id: string;
  title: string;
  levels: string[];
  provider: string | null;
  country: string | null;
  summary: string | null;
  funding: string | null;
  deadline: string | null;
  deadlineText: string | null;
  statusNote: string | null;
  closingSoon: boolean;
}

export function formatDate(
  iso: string | null | undefined,
  fallback?: string | null
) {
  if (iso) {
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Africa/Blantyre",
      });
    }
  }
  return fallback?.trim() || "Not confirmed";
}

export function JobCard({
  job,
  saved,
  onToggleSave,
  index = 0,
}: {
  job: JobSummary;
  saved?: boolean;
  onToggleSave?: () => void;
  index?: number;
}) {
  const logo = getOrganisationLogo(job.company, job.sourceUrl);
  const addedInfo = formatRelativeAdded(job.createdAt || job.postedAt);
  return (
    <div
      style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}
      className="animate-card-enter min-w-0 w-full max-w-full overflow-hidden group rounded-2xl bg-white border border-[#E2E8F0] p-4 sm:p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-[#CBD5E1] hover:shadow-[0_4px_12px_rgba(15,23,42,0.05)] transition-all"
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <Link
          href={`/jobs/${job.id}`}
          className={`w-11 h-11 rounded-xl border flex items-center justify-center overflow-hidden shrink-0 ${
            logo.isDefault
              ? "bg-[#F1F5F9] border-[#E2E8F0] text-[#334155] font-display font-bold text-xs tracking-wide"
              : "bg-white border-[#E2E8F0] p-1"
          }`}
        >
          {logo.isDefault ? (
            <span>{logo.shortName}</span>
          ) : (
            <img
              src={logo.src}
              alt={job.company}
              className="w-full h-full object-contain"
            />
          )}
        </Link>

        <Link href={`/jobs/${job.id}`} className="flex-1 min-w-0">
          <h3 className="font-display font-bold text-[15px] leading-snug text-[#0F172A] line-clamp-2 break-words group-hover:text-[#16A34A] transition-colors">
            {job.title}
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#475569] truncate">
            <Building2 className="w-3.5 h-3.5 shrink-0 text-[#94A3B8]" />
            <span className="truncate">{job.company}</span>
          </p>
        </Link>

        {onToggleSave && (
          <button
            type="button"
            onClick={onToggleSave}
            aria-label={saved ? "Remove from saved" : "Save job"}
            className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition-all active:scale-90 ${
              saved
                ? "bg-amber-50 border-amber-400 text-amber-500 shadow-2xs"
                : "bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B] hover:border-amber-400 hover:bg-amber-50 hover:text-amber-500"
            }`}
          >
            <Bookmark className={`w-4 h-4 ${saved ? "fill-current" : ""}`} />
          </button>
        )}
      </div>

      {/* Clean Neutral Metadata Row */}
      <div className="mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] font-medium text-[#64748B]">
        {job.closingSoon && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-2 py-0.5 font-semibold text-amber-700">
            <Flame className="w-3 h-3" /> Closing soon
          </span>
        )}
        {(job.employmentType === "Internship" ||
          /\bintern(?:ship)?\b|\bgraduate\s+trainee\b/i.test(job.title)) && (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200/80 px-2 py-0.5 font-semibold text-blue-700">
            <Briefcase className="w-3 h-3" /> Internship
          </span>
        )}
        {job.level && (
          <span className="inline-flex items-center gap-1">
            <Ribbon className="w-3.5 h-3.5 text-[#94A3B8]" /> {job.level}
          </span>
        )}
        {job.experienceYears != null && (
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[#94A3B8]" />{" "}
            {job.experienceYears === 0
              ? "0 yrs exp"
              : `${job.experienceYears}+ yrs exp`}
          </span>
        )}
        {job.district && (
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-[#94A3B8]" /> {job.district}
          </span>
        )}
        {addedInfo && (
          <span
            className={`inline-flex items-center gap-1 ${
              addedInfo.isNew ? "text-[#16A34A] font-semibold" : "text-[#64748B]"
            }`}
          >
            {addedInfo.isNew && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
            )}
            {addedInfo.isNew ? `New · ${addedInfo.label}` : `Added ${addedInfo.label}`}
          </span>
        )}
      </div>

      <Link
        href={`/jobs/${job.id}`}
        className="mt-3.5 pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-xs"
      >
        <span className="flex items-center gap-1.5 text-[#64748B] truncate">
          <Layers className="w-3.5 h-3.5 shrink-0 text-[#94A3B8]" />
          <span className="truncate">{job.field || "General"}</span>
        </span>
        <span className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#334155] shrink-0 tabular-nums">
          <Calendar className="w-3.5 h-3.5 text-[#94A3B8]" />
          {formatDate(job.deadline)}
        </span>
      </Link>
    </div>
  );
}

export function ScholarshipCard({
  scholarship,
  saved,
  onToggleSave,
  index = 0,
}: {
  scholarship: ScholarshipItem;
  saved?: boolean;
  onToggleSave?: () => void;
  index?: number;
}) {
  return (
    <div
      style={{ animationDelay: `${Math.min(index, 8) * 35}ms` }}
      className="animate-card-enter min-w-0 w-full max-w-full overflow-hidden group rounded-2xl bg-white border border-[#E2E8F0] p-4 sm:p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-[#CBD5E1] hover:shadow-[0_4px_12px_rgba(15,23,42,0.05)] transition-all"
    >
      <div className="flex items-start gap-3.5 min-w-0">
        <Link
          href={`/scholarships/${scholarship.id}`}
          className="w-11 h-11 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center text-[#334155] shrink-0"
        >
          <GraduationCap className="w-5 h-5" />
        </Link>

        <Link href={`/scholarships/${scholarship.id}`} className="flex-1 min-w-0">
          <h3 className="font-display font-bold text-[15px] leading-snug text-[#0F172A] line-clamp-2 break-words group-hover:text-[#16A34A] transition-colors">
            {scholarship.title}
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#475569] truncate">
            <Globe className="w-3.5 h-3.5 shrink-0 text-[#94A3B8]" />
            <span className="truncate">
              {scholarship.provider || "Not confirmed"} ·{" "}
              {scholarship.country || "Not confirmed"}
            </span>
          </p>
        </Link>

        {onToggleSave && (
          <button
            type="button"
            onClick={onToggleSave}
            aria-label={saved ? "Remove from saved" : "Save scholarship"}
            className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 transition-all active:scale-90 ${
              saved
                ? "bg-amber-50 border-amber-400 text-amber-500 shadow-2xs"
                : "bg-[#F8FAFC] border-[#E2E8F0] text-[#64748B] hover:border-amber-400 hover:bg-amber-50 hover:text-amber-500"
            }`}
          >
            <Bookmark className={`w-4 h-4 ${saved ? "fill-current" : ""}`} />
          </button>
        )}
      </div>

      {scholarship.summary && (
        <p className="mt-2.5 text-xs leading-relaxed text-[#475569] line-clamp-2">
          {scholarship.summary}
        </p>
      )}

      {/* Clean Neutral Metadata Row */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] font-medium text-[#64748B]">
        {scholarship.closingSoon && (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-2 py-0.5 font-semibold text-amber-700">
            <Flame className="w-3 h-3" /> Closing soon
          </span>
        )}
        {scholarship.levels.length > 0 && (
          <span className="inline-flex items-center gap-1">
            <Ribbon className="w-3.5 h-3.5 text-[#94A3B8]" />
            {scholarship.levels.join(", ")}
          </span>
        )}
        {scholarship.statusNote && (
          <span className="text-[#64748B] capitalize">· {scholarship.statusNote}</span>
        )}
      </div>

      <Link
        href={`/scholarships/${scholarship.id}`}
        className="mt-3.5 pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2 text-xs"
      >
        <span className="flex items-center gap-1.5 text-[#64748B] truncate">
          <Wallet className="w-3.5 h-3.5 shrink-0 text-[#94A3B8]" />
          <span className="truncate">
            {scholarship.funding || "Not confirmed"}
          </span>
        </span>
        <span className="flex items-center gap-1.5 font-mono text-[11px] font-semibold text-[#334155] shrink-0 tabular-nums">
          <Calendar className="w-3.5 h-3.5 text-[#94A3B8]" />
          {formatDate(scholarship.deadline, scholarship.deadlineText)}
        </span>
      </Link>
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-3 animate-pulse">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-[#F1F5F9]" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-3/4 rounded bg-[#F1F5F9]" />
          <div className="h-3 w-1/2 rounded bg-[#F1F5F9]" />
        </div>
      </div>
      <div className="h-3 w-2/3 rounded bg-[#F1F5F9]" />
    </div>
  );
}
