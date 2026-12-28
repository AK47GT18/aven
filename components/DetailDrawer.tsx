"use client";

import React, { useEffect } from "react";
import { HiOutlineXMark as CloseIcon } from "react-icons/hi2";

export interface DrawerMetaItem {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}

export interface DrawerSection {
  title: string;
  subtitle?: string;
  content: React.ReactNode;
}

interface DetailDrawerProps {
  open: boolean;
  onClose: () => void;
  badge?: string;
  title: string;
  subtitle?: string;
  hero?: React.ReactNode;
  metaItems?: DrawerMetaItem[];
  sections?: DrawerSection[];
  footer?: React.ReactNode;
}

export function DetailDrawer({
  open,
  onClose,
  badge,
  title,
  subtitle,
  hero,
  metaItems,
  sections,
  footer,
}: DetailDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#0F291A]/30 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="flex min-h-full justify-end">
        <aside
          onClick={(e) => e.stopPropagation()}
          className="animate-drawer-in flex min-h-full w-full max-w-lg flex-col border-l border-[#E5EBE7] bg-white shadow-2xl"
        >
          {/* Sticky Top Bar */}
          <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-[#EEF2F0] bg-white/95 backdrop-blur-sm px-6 py-4">
            <div className="min-w-0">
              {badge && (
                <div className="text-[10px] font-bold uppercase tracking-widest text-[#16A34A]">
                  {badge}
                </div>
              )}
              <h2 className="font-display text-base font-bold tracking-tight text-[#0F291A] truncate">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs text-[#6C8575] truncate">{subtitle}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details drawer"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E5EBE7] bg-white text-[#4A6355] transition hover:bg-[#F4F7F5] hover:text-[#0F291A]"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </header>

          {/* Full-page scrollable body */}
          <div className="flex-1 divide-y divide-[#EEF2F0] px-6 py-5">
            {hero && <div className="pb-5">{hero}</div>}

            {metaItems && metaItems.length > 0 && (
              <section className="py-5 space-y-3">
                <h3 className="font-display text-[11px] font-bold uppercase tracking-wider text-[#6C8575]">
                  Key Details
                </h3>
                <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                  {metaItems.map((item) => (
                    <div key={item.label} className="min-w-0">
                      <div className="text-[11px] text-[#6C8575]">{item.label}</div>
                      <div
                        className={`mt-0.5 text-xs font-semibold text-[#0F291A] break-words ${
                          item.mono ? "font-mono tabular-nums" : ""
                        }`}
                      >
                        {item.value || "—"}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {sections?.map((section) => (
              <section key={section.title} className="py-5 space-y-2.5">
                <div>
                  <h3 className="font-display text-sm font-bold text-[#0F291A]">
                    {section.title}
                  </h3>
                  {section.subtitle && (
                    <p className="mt-0.5 text-xs text-[#6C8575]">{section.subtitle}</p>
                  )}
                </div>
                <div className="text-[13px] leading-relaxed text-[#2C4737]">
                  {section.content}
                </div>
              </section>
            ))}
          </div>

          {footer && (
            <footer className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-[#EEF2F0] bg-[#FAFBFB]/95 backdrop-blur-sm px-6 py-3.5">
              {footer}
            </footer>
          )}
        </aside>
      </div>
    </div>
  );
}
