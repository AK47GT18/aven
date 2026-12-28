"use client";

import React, { Suspense, use, useEffect, useState } from "react";
import Link from "next/link";
import {
  LuArrowLeft as ArrowLeft,
  LuDownload as Download,
  LuFileText as FileText,
  LuShare2 as Share2,
} from "react-icons/lu";
import { AppShell } from "@/components/AppShell";
import { SkeletonCard } from "@/components/OpportunityCards";
import { fetchWithCache, getCached } from "@/lib/client-cache";

interface ContentItem {
  slug: string;
  type: string;
  title: string;
  summary: string;
  body: string;
  updatedAt: string;
}

function ResourceDetailContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const [item, setItem] = useState<ContentItem | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const cacheKey = `resources:detail:${slug}`;
    const cached = getCached<ContentItem>(cacheKey);
    if (cached) {
      setItem(cached);
      setLoading(false);
      return;
    }
    fetchWithCache(
      cacheKey,
      () => fetch(`/api/content/${slug}`).then((r) => (r.ok ? r.json() : null)),
      300_000
    )
      .then(setItem)
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <AppShell title="Resource">
        <SkeletonCard />
      </AppShell>
    );
  }

  if (!item) {
    return (
      <AppShell title="Resource">
        <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-8 text-center">
          <p className="font-semibold">Resource not found.</p>
          <Link href="/resources" className="text-sm text-[var(--accent)] underline">
            Back to Resources
          </Link>
        </div>
      </AppShell>
    );
  }

  const isTemplate =
    item.type === "cv_template" || item.type === "cover_letter_template";

  return (
    <AppShell title="Resource" subtitle={item.title}>
      <div className="space-y-4">
        <Link
          href="/resources"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground-secondary)] hover:text-[var(--accent)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Resources
        </Link>

        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5 space-y-2">
          <h2 className="font-[family-name:var(--font-outfit)] text-2xl font-extrabold tracking-tight">
            {item.title}
          </h2>
          <p className="text-sm text-[var(--foreground-secondary)]">
            {item.summary}
          </p>
          <p className="text-xs text-[var(--foreground-muted)]">
            Updated {new Date(item.updatedAt).toLocaleDateString("en-GB")}
          </p>
        </section>

        <section className="rounded-[20px] bg-[var(--surface)] border border-[var(--border)] p-5">
          <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-[var(--foreground)]">
            {item.body}
          </pre>
        </section>

        {isTemplate && (
          <div className="grid grid-cols-2 gap-3">
            <a
              href={`/api/templates/${item.slug}?format=pdf`}
              className="rounded-full bg-[var(--accent)] text-white py-3 text-sm font-bold flex items-center justify-center gap-2 hover:opacity-90"
            >
              <FileText className="w-4 h-4" /> Download PDF
            </a>
            <a
              href={`/api/templates/${item.slug}?format=docx`}
              className="rounded-full bg-[var(--surface)] border border-[var(--border)] py-3 text-sm font-bold flex items-center justify-center gap-2 hover:border-[var(--accent)]"
            >
              <Download className="w-4 h-4" /> Download DOCX
            </a>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            if (navigator.share) {
              navigator.share({ title: item.title, text: item.body });
            } else {
              navigator.clipboard?.writeText(`${item.title}\n\n${item.body}`);
            }
          }}
          className="w-full rounded-full bg-[var(--surface)] border border-[var(--border)] py-3 text-sm font-semibold flex items-center justify-center gap-2"
        >
          <Share2 className="w-4 h-4" /> Share Guide
        </button>
      </div>
    </AppShell>
  );
}

export default function ResourceDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <AppShell title="Resource">
          <SkeletonCard />
        </AppShell>
      }
    >
      <ResourceDetailContent params={params} />
    </Suspense>
  );
}
