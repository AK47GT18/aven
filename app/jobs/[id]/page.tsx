"use client";

import React, { Suspense, use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  HiOutlineArrowLeft as ArrowLeft,
  HiOutlineBookmark as Bookmark,
  HiOutlineBriefcase as Briefcase,
  HiOutlineBuildingOffice2 as Building2,
  HiOutlineCalendar as Calendar,
  HiOutlineCheckCircle as CheckCircle2,
  HiOutlineClock as Clock,
  HiOutlineArrowTopRightOnSquare as ExternalLink,
  HiOutlineDocumentText as FileText,
  HiOutlineFlag as Flag,
  HiOutlineFire as Flame,
  HiOutlineGlobeAlt as Globe,
  HiOutlineRectangleStack as Layers,
  HiOutlineLink as Link2,
  HiOutlineEnvelope as Mail,
  HiOutlineMapPin as MapPin,
  HiOutlineTag as Ribbon,
  HiOutlinePaperAirplane as Send,
  HiOutlineShare as Share2,
  HiOutlineWallet as Wallet,
} from "react-icons/hi2";
import {
  FaFacebookF,
  FaLinkedinIn,
  FaWhatsapp,
  FaXTwitter,
} from "react-icons/fa6";
import { AppShell } from "@/components/AppShell";
import { formatDate, SkeletonCard } from "@/components/OpportunityCards";
import { getHostname, parseJobContent } from "@/lib/job-parser";
import { getOrganisationLogo } from "@/lib/org-logos";

interface JobDetail {
  id: string;
  title: string;
  company: string;
  description: string;
  requirements: string | null;
  level: string | null;
  field: string | null;
  district: string | null;
  experienceYears: number | null;
  salary: string | null;
  employmentType: string | null;
  deadline: string | null;
  applyUrl: string | null;
  sourceUrl: string | null;
  closingSoon: boolean;
  source?: { name: string; url: string } | null;
}

function JobDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [showAllLinks, setShowAllLinks] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Expired or already closed");
  const [reportDetails, setReportDetails] = useState("");
  const [reportSending, setReportSending] = useState(false);
  const [reportStatus, setReportStatus] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch(`/api/jobs/${id}`).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/saved", { credentials: "include" }).catch(() => null),
    ])
      .then(async ([jobData, savedRes]) => {
        setJob(jobData);
        if (savedRes && savedRes.ok) {
          setSignedIn(true);
          const s = await savedRes.json();
          const match = (s.items ?? []).find(
            (x: { jobId?: string }) => x.jobId === id
          );
          if (match) setSavedId(match.id);
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  const parsed = useMemo(() => {
    if (!job) return null;
    return parseJobContent({
      description: job.description,
      requirements: job.requirements,
      applyUrl: job.applyUrl,
      sourceUrl: job.sourceUrl,
      sourceName: job.source?.name ?? null,
    });
  }, [job]);

  async function handleToggleSave() {
    if (!signedIn) {
      router.push("/profile");
      return;
    }
    if (savedId) {
      await fetch(`/api/saved/${savedId}`, {
        method: "DELETE",
        credentials: "include",
      });
      setSavedId(null);
    } else {
      const res = await fetch("/api/saved", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemType: "job", jobId: id }),
      });
      if (res.ok) {
        const d = await res.json();
        setSavedId(d.item?.id ?? "saved");
      }
    }
  }

  async function handleReportSubmit(e: React.FormEvent) {
    e.preventDefault();
    setReportSending(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemType: "job",
          jobId: id,
          reason: reportReason,
          details: reportDetails.trim() || null,
        }),
      });
      if (res.ok) {
        setReportStatus("Anonymous report sent to admins. Thank you!");
        setReportOpen(false);
        setReportDetails("");
      } else {
        setReportStatus("Could not submit report.");
      }
    } finally {
      setReportSending(false);
    }
  }

  if (loading) {
    return (
      <AppShell title="Job Details">
        <SkeletonCard />
      </AppShell>
    );
  }

  if (!job || !parsed) {
    return (
      <AppShell title="Job Details">
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-8 text-center space-y-3">
          <p className="font-semibold text-[#0F172A]">
            Job not found or unavailable.
          </p>
          <Link
            href="/jobs"
            className="text-sm font-bold text-[#16A34A] underline"
          >
            Back to Jobs
          </Link>
        </div>
      </AppShell>
    );
  }

  const logo = getOrganisationLogo(job.company, job.sourceUrl);
  const sourceHost = getHostname(job.source?.url || job.sourceUrl);
  const sourceDisplay = job.source?.name || sourceHost;
  const pageUrl = typeof window !== "undefined" ? window.location.href : "";
  const shareText = `${job.title} at ${job.company} (${job.district || "Malawi"}). Deadline: ${formatDate(job.deadline)}\n${job.applyUrl || pageUrl}`;

  return (
    <AppShell title="Job Details" subtitle={job.company}>
      <div className="space-y-4">
        <Link
          href="/jobs"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#16A34A]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Jobs
        </Link>

        {/* LinkedIn-Style Job Header Card */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 sm:p-6 shadow-[0_1px_3px_rgba(15,23,42,0.03)] space-y-5">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl border flex items-center justify-center overflow-hidden shrink-0 ${
                logo.isDefault
                  ? "bg-[#F1F5F9] border-[#E2E8F0] text-[#334155] font-display font-bold text-sm"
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
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#475569]">
                <span className="inline-flex items-center gap-1 font-semibold text-[#0F172A]">
                  <Building2 className="w-3.5 h-3.5 text-[#64748B]" />
                  {job.company}
                </span>
                {sourceDisplay && (
                  <a
                    href={job.sourceUrl || job.source?.url || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#16A34A] hover:underline"
                  >
                    · via {sourceDisplay}
                  </a>
                )}
              </div>

              <h2 className="mt-1 font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A]">
                {job.title}
              </h2>

              <p className="mt-1.5 text-xs text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>{job.district || "Malawi"}</span>
                <span>·</span>
                <span>{job.employmentType || "Full-time"}</span>
                <span>·</span>
                <span>Deadline {formatDate(job.deadline)}</span>
                {job.closingSoon && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                    <Flame className="w-3 h-3" /> Closing this week
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Primary Actions Right in Header (LinkedIn Pattern) */}
          <div className="flex flex-wrap items-center gap-2.5">
            {job.applyUrl && (
              <a
                href={job.applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-[#16A34A] text-white px-6 py-2.5 text-sm font-bold hover:bg-[#15803D] transition"
              >
                Apply Now <ExternalLink className="w-4 h-4" />
              </a>
            )}
            <button
              type="button"
              onClick={handleToggleSave}
              className={`inline-flex items-center gap-1.5 rounded-full border px-5 py-2.5 text-sm font-semibold transition ${
                savedId
                  ? "bg-amber-50 border-amber-400 text-amber-600"
                  : "bg-white border-[#CBD5E1] text-[#334155] hover:border-amber-400 hover:bg-amber-50 hover:text-amber-600"
              }`}
            >
              <Bookmark className={`w-4 h-4 ${savedId ? "fill-current" : ""}`} />
              {savedId ? "Saved" : "Save"}
            </button>
          </div>

          {/* Structured Highlights Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5 pt-4 border-t border-[#F1F5F9] text-xs">
            {[
              {
                icon: MapPin,
                label: "Location",
                val: job.district || "Not confirmed",
              },
              {
                icon: Calendar,
                label: "Deadline",
                val: formatDate(job.deadline),
              },
              {
                icon: Layers,
                label: "Field",
                val: job.field || "Not confirmed",
              },
              {
                icon: Briefcase,
                label: "Employment",
                val: job.employmentType || "Not confirmed",
              },
              {
                icon: Ribbon,
                label: "Level",
                val: job.level || "Any",
              },
              {
                icon: Clock,
                label: "Experience",
                val:
                  job.experienceYears != null
                    ? job.experienceYears === 0
                      ? "No experience required"
                      : `${job.experienceYears}+ years`
                    : "Not specified",
              },
              {
                icon: Wallet,
                label: "Salary",
                val: job.salary || "Not confirmed",
              },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <div key={m.label} className="space-y-0.5">
                  <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                    <Icon className="w-3 h-3" /> {m.label}
                  </div>
                  <div className="font-semibold text-[#0F172A] truncate">
                    {m.val}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* About the Role */}
        {parsed.overview.length > 0 && (
          <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 sm:p-6 space-y-2.5">
            <h3 className="flex items-center gap-2 font-display font-bold text-base text-[#0F172A]">
              <FileText className="w-5 h-5 text-[#16A34A]" />
              About the job
            </h3>
            <div className="space-y-2.5 text-sm leading-relaxed text-[#475569] whitespace-pre-line">
              {parsed.overview.join("\n\n")}
            </div>
          </section>
        )}

        {/* Key Responsibilities */}
        {parsed.responsibilities.length > 0 && (
          <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 sm:p-6 space-y-3">
            <h3 className="flex items-center gap-2 font-display font-bold text-base text-[#0F172A]">
              <CheckCircle2 className="w-5 h-5 text-[#16A34A]" />
              Key Responsibilities
            </h3>
            <ul className="space-y-2 text-sm text-[#475569]">
              {parsed.responsibilities.map((item, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] mt-2 shrink-0" />
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Minimum Requirements */}
        {parsed.requirements.length > 0 && (
          <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 sm:p-6 space-y-3">
            <h3 className="flex items-center gap-2 font-display font-bold text-base text-[#0F172A]">
              <Ribbon className="w-5 h-5 text-[#16A34A]" />
              Minimum Requirements
            </h3>
            <ul className="space-y-2 text-sm text-[#475569]">
              {parsed.requirements.map((item, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A] mt-2 shrink-0" />
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* How to Apply */}
        {parsed.howToApply.length > 0 && (
          <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 sm:p-6 space-y-2.5">
            <h3 className="flex items-center gap-2 font-display font-bold text-base text-[#0F172A]">
              <Send className="w-4 h-4 text-[#16A34A]" />
              How to Apply
            </h3>
            <p className="text-sm leading-relaxed text-[#475569] whitespace-pre-line">
              {parsed.howToApply.join("\n")}
            </p>
          </section>
        )}

        {/* Links, Emails & Icon Share */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 font-display font-bold text-base text-[#0F172A]">
              <Link2 className="w-5 h-5 text-[#16A34A]" />
              Links &amp; Share
            </h3>
            {parsed.links.length + parsed.emails.length > 2 && (
              <button
                type="button"
                onClick={() => setShowAllLinks((v) => !v)}
                className="text-xs font-semibold text-[#16A34A] hover:underline"
              >
                {showAllLinks
                  ? "Show fewer"
                  : `View all (${parsed.links.length + parsed.emails.length})`}
              </button>
            )}
          </div>

          {(parsed.emails.length > 0 || parsed.links.length > 0) && (
            <div className="space-y-2">
              {(showAllLinks ? parsed.emails : parsed.emails.slice(0, 2)).map(
                (email) => (
                  <a
                    key={email}
                    href={`mailto:${email}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 text-xs font-semibold text-[#0F172A] hover:border-[#16A34A]/50"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Mail className="w-4 h-4 text-[#64748B] shrink-0" />
                      <span className="truncate">{email}</span>
                    </span>
                    <span className="text-[#16A34A]">Email</span>
                  </a>
                )
              )}

              {(showAllLinks ? parsed.links : parsed.links.slice(0, 2)).map(
                (lnk) => (
                  <a
                    key={lnk.url}
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 text-xs font-semibold text-[#0F172A] hover:border-[#16A34A]/50"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Globe className="w-4 h-4 text-[#64748B] shrink-0" />
                      <span className="truncate">{lnk.label}</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                  </a>
                )
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
            <span className="text-xs font-medium text-[#64748B]">
              Share this job
            </span>
            <div className="flex items-center gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Share on WhatsApp"
                title="WhatsApp"
                className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#16A34A] flex items-center justify-center hover:bg-[#ECFDF5] hover:border-[#BBF7D0] transition"
              >
                <FaWhatsapp className="w-4 h-4" />
              </a>
              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(job.applyUrl || pageUrl)}&quote=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Share on Facebook"
                title="Facebook"
                className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#1877F2] flex items-center justify-center hover:bg-[#EFF6FF] hover:border-[#BFDBFE] transition"
              >
                <FaFacebookF className="w-4 h-4" />
              </a>
              <a
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(job.applyUrl || pageUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Share on LinkedIn"
                title="LinkedIn"
                className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#0A66C2] flex items-center justify-center hover:bg-[#F0F9FF] hover:border-[#BAE6FD] transition"
              >
                <FaLinkedinIn className="w-4 h-4" />
              </a>
              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Share on X"
                title="X"
                className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] flex items-center justify-center hover:bg-[#F1F5F9] hover:border-[#CBD5E1] transition"
              >
                <FaXTwitter className="w-4 h-4" />
              </a>
              <button
                type="button"
                aria-label="Copy link"
                title="Copy link"
                onClick={() => {
                  if (navigator.share) {
                    navigator.share({ title: job.title, text: shareText });
                  } else {
                    navigator.clipboard?.writeText(shareText);
                  }
                }}
                className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] flex items-center justify-center hover:bg-[#F1F5F9] hover:text-[#0F172A] transition"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* Anonymous Report */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => setReportOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-red-600 font-semibold hover:underline"
            >
              <Flag className="w-3.5 h-3.5" /> Report listing
            </button>
            {reportStatus && (
              <span className="text-[#16A34A] font-semibold">{reportStatus}</span>
            )}
          </div>

          {reportOpen && (
            <form
              onSubmit={handleReportSubmit}
              className="rounded-2xl bg-white border border-[#E2E8F0] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F172A]">
                  Report this listing (anonymous)
                </span>
                <button
                  type="button"
                  onClick={() => setReportOpen(false)}
                  className="text-xs text-[#64748B]"
                >
                  Cancel
                </button>
              </div>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#16A34A]"
              >
                <option value="Expired or already closed">
                  Expired or already closed
                </option>
                <option value="Suspected scam or asking for money">
                  Suspected scam or asking for money
                </option>
                <option value="Broken or wrong application link">
                  Broken or wrong application link
                </option>
                <option value="Wrong details or duplicate listing">
                  Wrong details or duplicate listing
                </option>
                <option value="Other issue">Other issue</option>
              </select>
              <textarea
                rows={2}
                placeholder="Optional details (no personal info needed)..."
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                className="w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:border-[#16A34A]"
              />
              <button
                type="submit"
                disabled={reportSending}
                className="rounded-full bg-red-600 text-white px-4 py-2 text-xs font-bold hover:bg-red-700 disabled:opacity-60"
              >
                {reportSending ? "Sending..." : "Submit Anonymous Report"}
              </button>
            </form>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export default function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <AppShell title="Job Details">
          <SkeletonCard />
        </AppShell>
      }
    >
      <JobDetailContent params={params} />
    </Suspense>
  );
}
