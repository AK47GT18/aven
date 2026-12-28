"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  HiOutlineChartBar as Activity,
  HiOutlineArrowLeft as ArrowLeft,
  HiOutlineCheckCircle as CheckCircle,
  HiOutlineEye as Eye,
  HiOutlineArrowPath as Loader,
  HiOutlineArrowPath as RefreshCw,
  HiOutlineShieldExclamation as ShieldAlert,
} from "react-icons/hi2";
import { AuthPanel } from "@/components/AuthPanel";
import { DetailDrawer } from "@/components/DetailDrawer";
import Loader5 from "@/components/ui/loader-5";

interface AuditRun {
  id: string;
  status: string;
  itemsFound: number;
  itemsCreated: number;
  itemsUpdated: number;
  itemsSkipped: number;
  duplicatesFlagged: number;
  errorMessage: string | null;
  startedAt: string;
  finishedAt: string | null;
  createdAt: string;
  source: { id: string; name: string; url: string; type: string } | null;
}

interface AuditResponse {
  summary: {
    totalRuns: number;
    failedRuns: number;
    emptyRuns: number;
    successRuns: number;
  };
  items: AuditRun[];
}

const STALE_MS = 30_000;

export default function ScrapeAuditsPage() {
  const [auth, setAuth] = useState<"loading" | "unauthenticated" | "admin">(
    "loading"
  );
  const [filter, setFilter] = useState<"" | "failed" | "empty" | "success">("");
  const [runs, setRuns] = useState<AuditRun[]>([]);
  const [summary, setSummary] = useState({
    totalRuns: 0,
    failedRuns: 0,
    emptyRuns: 0,
    successRuns: 0,
  });
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [selectedRun, setSelectedRun] = useState<AuditRun | null>(null);

  const cacheRef = useRef<Map<string, AuditResponse>>(new Map());

  const loadAudits = useCallback(async (statusFilter: string, force = false) => {
    const cached = cacheRef.current.get(statusFilter);
    if (cached && !force) {
      setSummary(cached.summary);
      setRuns(cached.items);
      setAuth("admin");
      return;
    }

    setLoadingRuns(true);
    try {
      const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : "";
      const res = await fetch(`/api/admin/audits${qs}`, { cache: "no-store" });
      if (res.status === 401 || res.status === 403) {
        setAuth("unauthenticated");
        return;
      }
      if (res.ok) {
        setAuth("admin");
        const data: AuditResponse = await res.json();
        cacheRef.current.set(statusFilter, data);
        setSummary(data.summary);
        setRuns(data.items ?? []);
      }
    } finally {
      setLoadingRuns(false);
    }
  }, []);

  useEffect(() => {
    loadAudits(filter, false);
  }, [filter, loadAudits]);

  if (auth === "loading") {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <Loader5 label="Loading scrape audits..." />
      </div>
    );
  }

  if (auth === "unauthenticated") {
    return (
      <AuthPanel
        fullPage
        initialView="login"
        onSuccess={() => loadAudits(filter, true)}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-[#0F291A] p-4 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4A6355] hover:text-[#16A34A]"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Admin Dashboard
            </Link>
            <h1 className="font-display text-2xl font-extrabold tracking-tight flex items-center gap-2">
              <Activity className="w-6 h-6 text-[#16A34A]" />
              Scrape Audits &amp; Error Logs
            </h1>
          </div>

          <button
            onClick={() => loadAudits(filter, true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E5EBE7] px-4 py-2 text-xs font-semibold hover:border-[#16A34A] transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingRuns ? "animate-spin" : ""}`} />
            {loadingRuns ? "Syncing..." : "Refresh"}
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            ["Total Runs", summary.totalRuns, "text-[#0F291A]"],
            ["Successful", summary.successRuns, "text-[#16A34A]"],
            ["Empty (0 found)", summary.emptyRuns, "text-[#D97706]"],
            ["Failed / Errors", summary.failedRuns, "text-red-600"],
          ].map(([label, val, cls]) => (
            <div
              key={String(label)}
              className="rounded-2xl bg-white border border-[#E5EBE7] p-4 shadow-2xs"
            >
              <p className="text-xs font-semibold text-[#6C8575]">{label}</p>
              <p className={`font-display text-2xl font-extrabold tabular-nums mt-1 ${cls}`}>
                {val}
              </p>
            </div>
          ))}
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["", "All Runs"],
                ["failed", "Failed Only"],
                ["empty", "Empty (0 items)"],
                ["success", "Success"],
              ] as const
            ).map(([val, label]) => (
              <button
                key={label}
                onClick={() => setFilter(val)}
                className={`px-4 py-1.5 rounded-full text-xs font-bold border transition ${
                  filter === val
                    ? "bg-[#16A34A] text-white border-[#16A34A]"
                    : "bg-white border-[#E5EBE7] text-[#4A6355] hover:border-[#16A34A]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="text-[11px] font-medium text-[#6C8575]">
            Click any row to inspect full diagnostics
          </span>
        </div>

        {/* Audit Table */}
        <div className="rounded-2xl bg-white border border-[#E5EBE7] overflow-hidden shadow-2xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAF9] border-b border-[#E5EBE7] text-[11px] font-semibold uppercase tracking-wider text-[#6C8575]">
                <tr>
                  <th className="py-3.5 px-4">Source</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Found / Created / Updated</th>
                  <th className="py-3.5 px-4">Skipped / Dupes</th>
                  <th className="py-3.5 px-4">Error Preview</th>
                  <th className="py-3.5 px-4 text-right">Timestamp</th>
                  <th className="py-3.5 px-4 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5EBE7]">
                {loadingRuns && runs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center">
                      <Loader5 label="Loading scrape audits..." />
                    </td>
                  </tr>
                ) : runs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#6C8575]">
                      No scrape runs recorded for this filter.
                    </td>
                  </tr>
                ) : (
                  runs.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedRun(r)}
                      className="cursor-pointer transition hover:bg-[#F4F7F5]/70"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#0F291A]">
                          {r.source?.name ?? "Batch"}
                        </div>
                        <div className="text-[11px] text-[#6C8575] truncate max-w-[220px]">
                          {r.source?.url ?? "—"}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold capitalize ${
                            r.status === "success"
                              ? "text-[#15803D]"
                              : r.status === "failed"
                                ? "text-red-600"
                                : "text-amber-700"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              r.status === "success"
                                ? "bg-[#16A34A]"
                                : r.status === "failed"
                                  ? "bg-red-600"
                                  : "bg-amber-500"
                            }`}
                          />
                          {r.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono font-semibold tabular-nums">
                        {r.itemsFound} / {r.itemsCreated} / {r.itemsUpdated}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#4A6355] tabular-nums">
                        {r.itemsSkipped} / {r.duplicatesFlagged}
                      </td>
                      <td className="py-3.5 px-4 text-red-600 max-w-xs truncate">
                        {r.errorMessage || "—"}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-[11px] text-[#6C8575] whitespace-nowrap tabular-nums">
                        {new Date(r.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRun(r);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#15803D] hover:border-[#16A34A]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 2-Section Audit Detail Drawer */}
      <DetailDrawer
        open={Boolean(selectedRun)}
        onClose={() => setSelectedRun(null)}
        badge={selectedRun?.status.toUpperCase()}
        badgeTone={
          selectedRun?.status === "success"
            ? "emerald"
            : selectedRun?.status === "failed"
              ? "rose"
              : "amber"
        }
        title={selectedRun?.source?.name ?? "Batch Scrape Run"}
        subtitle={selectedRun?.source?.url ?? "Scheduled / Manual Batch"}
        metaItems={
          selectedRun
            ? [
                { label: "Run ID", value: selectedRun.id, mono: true },
                { label: "Source Type", value: selectedRun.source?.type ?? "batch" },
                { label: "Items Found", value: selectedRun.itemsFound, mono: true },
                {
                  label: "Created / Updated",
                  value: `${selectedRun.itemsCreated} / ${selectedRun.itemsUpdated}`,
                  mono: true,
                },
                {
                  label: "Skipped / Duplicates",
                  value: `${selectedRun.itemsSkipped} / ${selectedRun.duplicatesFlagged}`,
                  mono: true,
                },
                {
                  label: "Started At",
                  value: new Date(selectedRun.startedAt).toLocaleString(),
                  mono: true,
                },
                {
                  label: "Finished At",
                  value: selectedRun.finishedAt
                    ? new Date(selectedRun.finishedAt).toLocaleString()
                    : "In progress / Unknown",
                  mono: true,
                },
              ]
            : undefined
        }
        sections={
          selectedRun
            ? [
                {
                  title: "Diagnostics & Error Log",
                  subtitle: "Full scraper response or error trace",
                  content: selectedRun.errorMessage ? (
                    <pre className="whitespace-pre-wrap break-words rounded-xl bg-red-50 p-3 font-mono text-xs text-red-700 border border-red-200">
                      {selectedRun.errorMessage}
                    </pre>
                  ) : (
                    <p className="text-sm text-[#15803D]">
                      Completed without errors. {selectedRun.itemsFound} listing(s)
                      discovered during this run.
                    </p>
                  ),
                },
              ]
            : undefined
        }
        footer={
          selectedRun?.source?.url ? (
            <a
              href={selectedRun.source.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-4 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
            >
              Open Source URL
            </a>
          ) : null
        }
      />
    </div>
  );
}
