"use client";

import React, { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  LuArrowLeft as ArrowLeft,
  LuBookmark as Bookmark,
  LuExternalLink as ExternalLink,
  LuFlag as Flag,
  LuFlame as Flame,
  LuShare2 as Share2,
} from "react-icons/lu";
import {
  FaFacebookF,
  FaLinkedinIn,
  FaWhatsapp,
  FaXTwitter,
} from "react-icons/fa6";
import { AppShell } from "@/components/AppShell";
import { formatDate, SkeletonCard } from "@/components/OpportunityCards";

interface ScholarshipDetail {
  id: string;
  title: string;
  levels: string[];
  provider: string | null;
  country: string | null;
  summary: string | null;
  eligibility: string | null;
  funding: string | null;
  documents: string | null;
  howToApply: string | null;
  deadline: string | null;
  deadlineText: string | null;
  officialLink: string | null;
  lastVerified: string | null;
  closingSoon: boolean;
}

function ScholarshipDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const [item, setItem] = useState<ScholarshipDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("Expired or outdated deadline");
  const [reportDetails, setReportDetails] = useState("");
  const [reportSending, setReportSending] = useState(false);
  const [reportStatus, setReportStatus] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch(`/api/scholarships/${id}`).then((r) => (r.ok ? r.json() : null)),
      fetch("/api/saved", { credentials: "include" }).catch(() => null),
    ])
      .then(async ([data, savedRes]) => {
        setItem(data);
        if (savedRes && savedRes.ok) {
          setSignedIn(true);
          const s = await savedRes.json();
          const match = (s.items ?? []).find(
            (x: { scholarshipId?: string }) => x.scholarshipId === id
          );
          if (match) setSavedId(match.id);
        }
      })
      .finally(() => setLoading(false));
  }, [id]);

  async function handleToggleSave() {
    if (!signedIn) {
      router.push("/profile");
      return;
    }
    if (savedId) {
      await fetch(`/api/saved/${savedId}`, { method: "DELETE", credentials: "include" });
      setSavedId(null);
    } else {
      const res = await fetch("/api/saved", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemType: "scholarship", scholarshipId: id }),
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
          itemType: "scholarship",
          scholarshipId: id,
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
      <AppShell title="Scholarship Details">
        <SkeletonCard />
      </AppShell>
    );
  }

  if (!item) {
    return (
      <AppShell title="Scholarship Details">
        <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-8 text-center">
          <p className="font-semibold">Scholarship not found.</p>
          <Link href="/scholarships" className="text-sm text-[var(--accent)] underline">
            Back to Scholarships
          </Link>
        </div>
      </AppShell>
    );
  }

  const shareText = `${item.title} (${item.levels.join(", ")}). Deadline: ${formatDate(item.deadline, item.deadlineText)}\n${item.officialLink || ""}`;
  const shareUrl =
    typeof window !== "undefined" ? window.location.href : item.officialLink || "";

  return (
    <AppShell title="Scholarship Details" subtitle={item.provider || "Malawi"}>
      <div className="space-y-4">
        <Link
          href="/scholarships"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground-secondary)] hover:text-[var(--accent)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Scholarships
        </Link>

        <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-4">
          {item.closingSoon && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
              <Flame className="w-3.5 h-3.5" /> Closing soon
            </span>
          )}
          <div>
            <h2 className="font-[family-name:var(--font-outfit)] text-2xl font-extrabold tracking-tight">
              {item.title}
            </h2>
            <p className="mt-1 text-sm font-semibold text-[var(--foreground-secondary)]">
              {item.levels.join(", ")} · {item.country || "Not confirmed"}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[var(--border)] text-xs">
            <div>
              <div className="text-[10px] font-bold uppercase text-[var(--foreground-muted)]">
                Provider
              </div>
              <div className="font-semibold">{item.provider || "Not confirmed"}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-[var(--foreground-muted)]">
                Country
              </div>
              <div className="font-semibold">{item.country || "Not confirmed"}</div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-[var(--foreground-muted)]">
                Deadline
              </div>
              <div className="font-semibold">
                {formatDate(item.deadline, item.deadlineText)}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase text-[var(--foreground-muted)]">
                Last Verified
              </div>
              <div className="font-semibold">{formatDate(item.lastVerified)}</div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 space-y-4">
          {[
            ["Summary", item.summary],
            ["Eligibility", item.eligibility],
            ["Funding", item.funding],
            ["Required Documents", item.documents],
            ["How to Apply", item.howToApply],
          ].map(([label, val]) => (
            <div key={String(label)} className="space-y-1">
              <h3 className="font-[family-name:var(--font-outfit)] font-bold text-sm">
                {label}
              </h3>
              <p className="text-sm leading-relaxed text-[var(--foreground-secondary)]">
                {val || "Not confirmed"}
              </p>
            </div>
          ))}
        </section>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleToggleSave}
            className={`w-12 h-12 rounded-full border flex items-center justify-center shrink-0 transition ${
              savedId
                ? "bg-amber-50 border-amber-400 text-amber-500"
                : "bg-white border-[#E2E8F0] text-[#64748B] hover:border-amber-400 hover:bg-amber-50 hover:text-amber-500"
            }`}
          >
            <Bookmark className={`w-5 h-5 ${savedId ? "fill-current" : ""}`} />
          </button>

          <button
            type="button"
            onClick={() => {
              if (navigator.share) navigator.share({ title: item.title, text: shareText });
              else navigator.clipboard?.writeText(shareText);
            }}
            className="w-12 h-12 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center shrink-0"
            aria-label="Share scholarship"
          >
            <Share2 className="w-5 h-5" />
          </button>

          {item.officialLink && (
            <a
              href={item.officialLink}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 rounded-full bg-[#16A34A] text-white py-3.5 text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#15803D] transition"
            >
              Official Link <ExternalLink className="w-4 h-4" />
            </a>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-[#E2E8F0] px-4 py-3 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#64748B]">Share scholarship</span>
          <div className="flex items-center gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Share on WhatsApp"
              title="WhatsApp"
              className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#15803D] flex items-center justify-center hover:bg-[#F0FDF4] hover:border-[#BBF7D0] transition"
            >
              <FaWhatsapp className="w-4 h-4" />
            </a>
            <a
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Share on Facebook"
              title="Facebook"
              className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#1877F2] flex items-center justify-center hover:bg-[#EFF6FF] hover:border-[#BFDBFE] transition"
            >
              <FaFacebookF className="w-4 h-4" />
            </a>
            <a
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Share on LinkedIn"
              title="LinkedIn"
              className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#0A66C2] flex items-center justify-center hover:bg-[#F0F9FF] hover:border-[#BAE6FD] transition"
            >
              <FaLinkedinIn className="w-4 h-4" />
            </a>
            <a
              href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Share on X"
              title="X"
              className="w-9 h-9 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] flex items-center justify-center hover:bg-[#F1F5F9] hover:border-[#CBD5E1] transition"
            >
              <FaXTwitter className="w-4 h-4" />
            </a>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => setReportOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-red-600 font-semibold hover:underline"
            >
              <Flag className="w-3.5 h-3.5" /> Report outdated info
            </button>
            {reportStatus && (
              <span className="text-[var(--accent)] font-semibold">{reportStatus}</span>
            )}
          </div>

          {reportOpen && (
            <form
              onSubmit={handleReportSubmit}
              className="rounded-2xl bg-white border border-[#E2E8F0] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F172A]">
                  Report scholarship (anonymous)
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
                <option value="Expired or outdated deadline">
                  Expired or outdated deadline
                </option>
                <option value="Broken official link">
                  Broken official link
                </option>
                <option value="Suspected scam or application fee fraud">
                  Suspected scam or fee fraud
                </option>
                <option value="Wrong eligibility or details">
                  Wrong eligibility or details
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

export default function ScholarshipDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <AppShell title="Scholarship Details">
          <SkeletonCard />
        </AppShell>
      }
    >
      <ScholarshipDetailContent params={params} />
    </Suspense>
  );
}
