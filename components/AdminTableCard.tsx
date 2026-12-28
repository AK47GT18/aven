"use client";

import React, { useMemo, useState } from "react";
import {
  HiOutlineArrowDownTray as DownloadIcon,
  HiOutlineMagnifyingGlass as SearchIcon,
} from "react-icons/hi2";
import Loader5 from "@/components/ui/loader-5";

export interface KpiCardItem {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  iconBg?: string;
}

export function KpiCardRow({ items }: { items: KpiCardItem[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item, idx) => (
        <div
          key={item.label}
          className="rounded-2xl border border-[#E8ECEA] bg-white p-4.5 transition hover:border-[#D5DFDA]"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#5A7564]">{item.label}</span>
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                item.iconBg ?? "bg-[#ECFDF5] text-[#16A34A]"
              }`}
            >
              {item.icon}
            </span>
          </div>
          <div className="mt-3 flex items-end justify-between gap-3">
            <div>
              <div className="font-display text-2xl font-extrabold tracking-tight text-[#0F291A] tabular-nums leading-none">
                {item.value}
              </div>
              {item.sublabel && (
                <p className="mt-1.5 text-[11px] font-medium text-[#6C8575]">
                  {item.sublabel}
                </p>
              )}
            </div>
            {/* Tasker-style mini vertical bar strip */}
            <div className="flex items-end gap-[2.5px] h-5 pb-0.5" aria-hidden="true">
              {[0.55, 0.85, 0.45, 0.95, 0.7, 1, 0.6, 0.8, 0.5, 0.9].map((h, i) => (
                <span
                  key={i}
                  style={{ height: `${Math.round(h * 100)}%` }}
                  className={`w-[2px] rounded-full ${
                    i < 7 - (idx % 3) ? "bg-[#16A34A]" : "bg-[#E5EBE7]"
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export interface TableFilterOption {
  label: string;
  value: string;
}

interface AdminTableCardProps<T> {
  title: string;
  subtitle?: string;
  rows: T[];
  pageSize?: number;
  searchPlaceholder?: string;
  getSearchText: (row: T) => string;
  filterLabel?: string;
  filterOptions?: TableFilterOption[];
  getFilterValue?: (row: T) => string;
  onExportCsv?: (filteredRows: T[]) => void;
  headerActions?: React.ReactNode;
  columns: Array<{ key: string; label: string; alignRight?: boolean }>;
  renderRow: (row: T) => React.ReactNode;
  loading?: boolean;
  emptyText?: string;
}

export function AdminTableCard<T>({
  title,
  subtitle,
  rows,
  pageSize = 10,
  searchPlaceholder = "Search...",
  getSearchText,
  filterLabel,
  filterOptions,
  getFilterValue,
  onExportCsv,
  headerActions,
  columns,
  renderRow,
  loading = false,
  emptyText = "No matching records found.",
}: AdminTableCardProps<T>) {
  const [query, setQuery] = useState("");
  const [filterVal, setFilterVal] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      if (filterVal && getFilterValue && getFilterValue(row) !== filterVal) {
        return false;
      }
      if (q && !getSearchText(row).toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rows, query, filterVal, getFilterValue, getSearchText]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(startIdx, startIdx + pageSize);

  const pageNumbers = useMemo(() => {
    const nums: number[] = [];
    const maxButtons = 5;
    let start = Math.max(1, safePage - 2);
    const end = Math.min(totalPages, start + maxButtons - 1);
    if (end - start + 1 < maxButtons) {
      start = Math.max(1, end - maxButtons + 1);
    }
    for (let i = start; i <= end; i++) nums.push(i);
    return nums;
  }, [safePage, totalPages]);

  return (
    <div className="rounded-2xl border border-[#E8ECEA] bg-white overflow-hidden">
      {/* Toolbar Header (1-1 with reference) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF2F0] px-5 py-4">
        <div className="flex items-baseline gap-2.5">
          <h2 className="font-display text-base font-bold text-[#0F291A]">{title}</h2>
          <span className="font-mono text-xs font-semibold text-[#6C8575] tabular-nums">
            {filtered.length}
          </span>
          {subtitle && (
            <span className="hidden md:inline text-xs text-[#6C8575]">· {subtitle}</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-[#E5EBE7] bg-[#FAFBFB] px-3 py-1.5">
            <SearchIcon className="h-3.5 w-3.5 text-[#6C8575]" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder={searchPlaceholder}
              className="w-40 sm:w-48 bg-transparent text-xs text-[#0F291A] outline-none placeholder:text-[#7A9184]"
            />
          </div>

          {filterOptions && filterOptions.length > 0 && (
            <select
              aria-label={filterLabel || "Filter"}
              value={filterVal}
              onChange={(e) => {
                setFilterVal(e.target.value);
                setPage(1);
              }}
              className="rounded-xl border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-medium text-[#3F5C4A] outline-none hover:border-[#16A34A]"
            >
              <option value="">{filterLabel || "All"}</option>
              {filterOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          )}

          {onExportCsv && (
            <button
              type="button"
              onClick={() => onExportCsv(filtered)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F291A] hover:border-[#16A34A] transition"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-[#4A6355]" />
              Export
            </button>
          )}

          {headerActions}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#EEF2F0] bg-[#FAFBFB] text-[11px] font-semibold uppercase tracking-wider text-[#6C8575]">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`py-3 px-4 ${col.alignRight ? "text-right" : ""}`}
                >
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EEF2F0]">
            {loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-12 text-center">
                  <Loader5 label="Loading records..." />
                </td>
              </tr>
            ) : pageRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="py-10 text-center text-xs text-[#6C8575]"
                >
                  {emptyText}
                </td>
              </tr>
            ) : (
              pageRows.map((row) => renderRow(row))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer (1-1 with reference) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EEF2F0] px-5 py-3.5 text-xs text-[#6C8575]">
        <div className="tabular-nums">
          Showing{" "}
          <span className="font-semibold text-[#0F291A]">
            {filtered.length === 0 ? 0 : startIdx + 1}
          </span>{" "}
          to{" "}
          <span className="font-semibold text-[#0F291A]">
            {Math.min(startIdx + pageSize, filtered.length)}
          </span>{" "}
          of <span className="font-semibold text-[#0F291A]">{filtered.length}</span> entries
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1 text-xs font-medium text-[#3F5C4A] disabled:opacity-40 hover:border-[#16A34A]"
          >
            Prev
          </button>
          {pageNumbers.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => setPage(num)}
              className={`h-7 min-w-[28px] rounded-lg px-2 text-xs font-semibold tabular-nums transition ${
                num === safePage
                  ? "bg-[#16A34A] text-white"
                  : "border border-[#E5EBE7] bg-white text-[#3F5C4A] hover:border-[#16A34A]"
              }`}
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1 text-xs font-medium text-[#3F5C4A] disabled:opacity-40 hover:border-[#16A34A]"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (v: string | number) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
