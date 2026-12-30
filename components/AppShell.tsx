"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  HiOutlineArrowRight as ArrowRightIcon,
  HiOutlineBell as BellIcon,
  HiOutlineBriefcase as BriefcaseIcon,
  HiOutlineAcademicCap as CapIcon,
  HiOutlineFire as FlameIcon,
  HiOutlineHome as HomeIcon,
  HiOutlineMagnifyingGlass as SearchIcon,
  HiOutlineUser as UserIcon,
  HiOutlineXMark as XIcon,
} from "react-icons/hi2";
import { fetchWithCache, getCached } from "@/lib/client-cache";
import {
  getMobileNotificationPermission,
  showMobileNotification,
} from "@/lib/mobile-notify";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/jobs", label: "Jobs", icon: BriefcaseIcon },
  { href: "/scholarships", label: "Awards", icon: CapIcon },
  { href: "/profile", label: "Profile", icon: UserIcon },
];

interface QuickJobResult {
  id: string;
  title: string;
  company: string;
  district: string | null;
}

interface QuickSchResult {
  id: string;
  title: string;
  provider: string | null;
  country: string | null;
}

interface NotificationPreview {
  closingSaved: Array<{
    id: string;
    targetId: string;
    itemType: "job" | "scholarship";
    title: string;
    daysLeft: number;
  }>;
  latestJobs: Array<{
    id: string;
    title: string;
    company: string;
  }>;
}

function AppShellInner({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [userName, setUserName] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [jobResults, setJobResults] = useState<QuickJobResult[]>([]);
  const [schResults, setSchResults] = useState<QuickSchResult[]>([]);

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifRead, setNotifRead] = useState(false);
  const [inAppToast, setInAppToast] = useState<{
    title: string;
    body: string;
    url: string;
  } | null>(null);
  const [notifData, setNotifData] = useState<NotificationPreview>({
    closingSaved: [],
    latestJobs: [],
  });

  const headerRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const loadHeaderMeta = useCallback(async () => {
    const [profData, savedData] = await Promise.all([
      fetchWithCache(
        "shell:profile",
        () =>
          fetch("/api/profile", { credentials: "include" })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        180_000
      ),
      fetchWithCache(
        "notifications:saved",
        () =>
          fetch("/api/saved", { credentials: "include" })
            .then((r) => (r.ok ? r.json() : { items: [] }))
            .catch(() => ({ items: [] })),
        90_000
      ),
    ]);

    const userField = profData?.profile?.field || "";
    const jobsUrl = userField
      ? `/api/jobs?limit=5&field=${encodeURIComponent(userField)}`
      : "/api/jobs?limit=5";
    const jobsData = await fetchWithCache(
      `notifications:newjobs:${userField || "all"}`,
      () =>
        fetch(jobsUrl)
          .then((r) => (r.ok ? r.json() : { items: [] }))
          .catch(() => ({ items: [] })),
      90_000
    );

    if (profData?.user?.name) {
      setUserName(profData.user.name.split(" ")[0]);
    }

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
    const closingSaved: NotificationPreview["closingSaved"] = [];
    for (const s of savedData?.items ?? []) {
      const target = s.job || s.scholarship;
      if (!target?.deadline) continue;
      if (dismissed.has(`closing:${s.id}`)) continue;
      const diff = new Date(target.deadline).getTime() - now;
      if (diff > 0 && diff <= sevenDaysMs) {
        closingSaved.push({
          id: s.id,
          targetId: target.id,
          itemType: s.itemType,
          title: target.title,
          daysLeft: Math.max(1, Math.ceil(diff / (24 * 60 * 60 * 1000))),
        });
      }
    }

    const latestJobs = ((jobsData?.items ?? []) as NotificationPreview["latestJobs"]).filter(
      (j) => !dismissed.has(`job:${j.id}`)
    );

    setNotifData({
      closingSaved: closingSaved.slice(0, 3),
      latestJobs: latestJobs.slice(0, 3),
    });
  }, []);

  const clearVisibleNotifications = useCallback(() => {
    try {
      const raw = localStorage.getItem("aven:notifications:dismissedIds");
      const prev: string[] = raw ? JSON.parse(raw) : [];
      const next = new Set(prev);
      for (const item of notifData.closingSaved) next.add(`closing:${item.id}`);
      for (const job of notifData.latestJobs) next.add(`job:${job.id}`);
      localStorage.setItem(
        "aven:notifications:dismissedIds",
        JSON.stringify(Array.from(next).slice(-300))
      );
      localStorage.setItem("aven:notifications:readAt", String(Date.now()));
    } catch {}
    setNotifRead(true);
    setNotifData({ closingSaved: [], latestJobs: [] });
    window.dispatchEvent(new Event("aven:notifications-updated"));
  }, [notifData]);

  useEffect(() => {
    loadHeaderMeta();
    if (typeof window !== "undefined") {
      const readAt = Number(localStorage.getItem("aven:notifications:readAt") || "0");
      if (readAt && Date.now() - readAt < 6 * 3600_000) {
        setNotifRead(true);
      }
      const onSync = () => {
        void loadHeaderMeta();
      };
      window.addEventListener("aven:notifications-updated", onSync);
      return () => window.removeEventListener("aven:notifications-updated", onSync);
    }
  }, [loadHeaderMeta]);

  // Register Service Worker & poll in real time (every 60s) for newly opened positions or closing saved items
  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => null);
    }

    const checkAlerts = async () => {
      try {
        const perm = await getMobileNotificationPermission();

        // 1. Check role/qualification-matched jobs first for signed-in users
        let handledMatched = false;
        const matchRes = await fetch("/api/matches", {
          credentials: "include",
          cache: "no-store",
        }).catch(() => null);

        if (matchRes && matchRes.ok) {
          const matchData = await matchRes.json().catch(() => null);
          const matchedJobs: Array<{
            id: string;
            title: string;
            company: string;
            district?: string | null;
            createdAt?: string;
          }> = [
            ...(matchData?.exactJobs ?? []),
            ...(matchData?.relatedJobs ?? []),
          ];

          if (matchData?.profileComplete && matchedJobs.length > 0) {
            handledMatched = true;
            const rawSeen = localStorage.getItem("aven:notified-match-ids");
            const seenIds: string[] = rawSeen ? JSON.parse(rawSeen) : [];
            const seenSet = new Set(seenIds);

            if (!rawSeen) {
              // First initialization: notify at most 1 very recent match (<6h), seed the rest
              const sixHoursAgo = Date.now() - 6 * 60 * 60 * 1000;
              const fresh = matchedJobs.find(
                (j) => j.createdAt && new Date(j.createdAt).getTime() >= sixHoursAgo
              );
              localStorage.setItem(
                "aven:notified-match-ids",
                JSON.stringify(matchedJobs.map((j) => j.id).slice(0, 100))
              );
              if (fresh) {
                localStorage.removeItem("aven:notifications:readAt");
                setNotifRead(false);
                const title = `Role Match: ${fresh.title}`;
                const body = `${fresh.company}${
                  fresh.district ? ` · ${fresh.district}` : ""
                }`;
                setInAppToast({ title, body, url: `/jobs/${fresh.id}` });
                if (perm === "granted") {
                  await showMobileNotification({
                    title,
                    body,
                    url: `/jobs/${fresh.id}`,
                    tag: `match-${fresh.id}`,
                  });
                }
              }
            } else {
              const unseen = matchedJobs.filter((j) => !seenSet.has(j.id));
              if (unseen.length > 0) {
                const updatedIds = [
                  ...unseen.map((j) => j.id),
                  ...seenIds,
                ].slice(0, 100);
                localStorage.setItem(
                  "aven:notified-match-ids",
                  JSON.stringify(updatedIds)
                );
                localStorage.removeItem("aven:notifications:readAt");
                setNotifRead(false);

                const top = unseen[0];
                const title =
                  unseen.length > 1
                    ? `${unseen.length} New Matches: ${top.title}`
                    : `Role Match: ${top.title}`;
                const body = `${top.company}${
                  top.district ? ` · ${top.district}` : ""
                }`;
                setInAppToast({ title, body, url: `/jobs/${top.id}` });

                if (perm === "granted") {
                  for (const job of unseen.slice(0, 3)) {
                    await showMobileNotification({
                      title: `Role Match: ${job.title}`,
                      body: `${job.company}${
                        job.district ? ` · ${job.district}` : ""
                      }`,
                      url: `/jobs/${job.id}`,
                      tag: `match-${job.id}`,
                    });
                  }
                }
              }
            }
          }
        }

        // Fallback for guests or incomplete profiles: newest general job
        if (!handledMatched) {
          const res = await fetch("/api/jobs?limit=1", { cache: "no-store" });
          if (res.ok) {
            const data = await res.json();
            const latest = data?.items?.[0];
            if (latest?.id) {
              const lastSeenId = localStorage.getItem("aven:last-notified-job-id");
              if (!lastSeenId) {
                localStorage.setItem("aven:last-notified-job-id", latest.id);
              } else if (lastSeenId !== latest.id) {
                localStorage.setItem("aven:last-notified-job-id", latest.id);
                localStorage.removeItem("aven:notifications:readAt");
                setNotifRead(false);
                const title = `New Position: ${latest.title}`;
                const body = `${latest.company}${
                  latest.district ? ` · ${latest.district}` : ""
                }`;
                setInAppToast({ title, body, url: `/jobs/${latest.id}` });
                if (perm === "granted") {
                  await showMobileNotification({
                    title,
                    body,
                    url: `/jobs/${latest.id}`,
                    tag: `job-${latest.id}`,
                  });
                }
              }
            }
          }
        }

        if (perm !== "granted") return;

        // 2. Saved listing closing within 7 days (once per day per item)
        const savedRes = await fetch("/api/saved", { credentials: "include" }).catch(
          () => null
        );
        if (savedRes && savedRes.ok) {
          const savedData = await savedRes.json().catch(() => null);
          const now = Date.now();
          const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
          const todayKey = new Date().toISOString().slice(0, 10);

          for (const s of savedData?.items ?? []) {
            const target = s.job || s.scholarship;
            if (!target?.deadline) continue;
            const diff = new Date(target.deadline).getTime() - now;
            if (diff > 0 && diff <= sevenDaysMs) {
              const seenKey = `aven:closing-alert:${s.id}:${todayKey}`;
              if (!localStorage.getItem(seenKey)) {
                localStorage.setItem(seenKey, "1");
                const daysLeft = Math.max(
                  1,
                  Math.ceil(diff / (24 * 60 * 60 * 1000))
                );
                await showMobileNotification({
                  title: `Closing in ${daysLeft}d: ${target.title}`,
                  body: s.job
                    ? `${target.company} — Apply before it closes`
                    : `${target.provider || "Scholarship"} — Deadline approaching`,
                  url: s.job ? `/jobs/${target.id}` : `/scholarships/${target.id}`,
                  tag: `closing-${s.id}`,
                });
                break;
              }
            }
          }
        }
      } catch {
        // Ignore background errors
      }
    };

    const initialTimer = setTimeout(checkAlerts, 2000);
    const interval = setInterval(checkAlerts, 60_000);
    const onResume = () => {
      if (document.visibilityState === "visible") {
        void checkAlerts();
      }
    };
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("focus", onResume);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("focus", onResume);
    };
  }, []);

  useEffect(() => {
    if (searchOpen) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 40);
      return () => clearTimeout(t);
    }
  }, [searchOpen]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setSearchOpen(false);
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!searchOpen || !q) {
      setJobResults([]);
      setSchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const [jRes, sRes] = await Promise.all([
          fetch(`/api/jobs?q=${encodeURIComponent(q)}&limit=4`, {
            signal: controller.signal,
          }).then((r) => (r.ok ? r.json() : { items: [] })),
          fetch(`/api/scholarships?q=${encodeURIComponent(q)}&limit=3`, {
            signal: controller.signal,
          }).then((r) => (r.ok ? r.json() : { items: [] })),
        ]);
        setJobResults(jRes.items ?? []);
        setSchResults(sRes.items ?? []);
      } catch {
        // Ignore abort errors
      } finally {
        setSearching(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, searchOpen]);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    setSearchOpen(false);
    router.push(q ? `/jobs?q=${encodeURIComponent(q)}` : "/jobs");
  }

  const notifCount = notifData.closingSaved.length + notifData.latestJobs.length;

  return (
    <div className="min-h-screen w-full overflow-x-hidden flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile-First Header + Expandable Top Search & Notification Popover */}
      <header
        ref={headerRef}
        className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-md"
      >
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="w-9 h-9 rounded-xl border border-[#E2E8F0] bg-white flex items-center justify-center shrink-0 overflow-hidden"
            >
              <img
                src="/images/aven-logo.jpg?v=2"
                alt="Aven Malawi"
                className="w-full h-full object-cover"
              />
            </Link>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0F172A] truncate">
                {userName && pathname === "/" ? `Hello, ${userName}` : title}
              </h1>
              {subtitle && (
                <p className="text-[11px] sm:text-xs text-[#64748B] truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {/* Desktop Navigation (Home, Jobs, Awards, Profile) */}
          <nav className="hidden md:flex items-center gap-1 bg-[#F1F5F9] p-1 rounded-full border border-[#E2E8F0]">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                    active
                      ? "bg-white text-[#16A34A] shadow-2xs"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Top Nav Actions (Search + Notification Popover) */}
          <div className="flex items-center gap-2 shrink-0 relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen(false);
                setSearchOpen((v) => !v);
              }}
              aria-label="Toggle Search"
              className={`w-9 h-9 rounded-full border flex items-center justify-center transition ${
                searchOpen
                  ? "bg-[#16A34A] border-[#16A34A] text-white"
                  : "bg-white border-[#E2E8F0] text-[#475569] hover:border-[#16A34A] hover:text-[#16A34A]"
              }`}
            >
              {searchOpen ? (
                <XIcon className="w-4 h-4" />
              ) : (
                <SearchIcon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setNotifOpen((v) => !v);
              }}
              aria-label="Notifications"
              className={`relative w-9 h-9 rounded-full border flex items-center justify-center transition ${
                notifOpen || pathname === "/notifications"
                  ? "bg-[#16A34A] border-[#16A34A] text-white"
                  : "bg-white border-[#E2E8F0] text-[#475569] hover:border-[#16A34A] hover:text-[#16A34A]"
              }`}
            >
              <BellIcon className="w-4 h-4" />
              {notifCount > 0 && !notifOpen && !notifRead && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white" />
              )}
            </button>

            {/* Small Notification Popover Menu */}
            {notifOpen && (
              <div className="absolute right-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] sm:w-80 rounded-2xl bg-white border border-[#E2E8F0] shadow-xl overflow-hidden z-50">
                <div className="px-4 py-2.5 border-b border-[#F1F5F9] flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-bold text-[#0F172A]">
                    Notifications
                  </span>
                  <div className="flex items-center gap-3">
                    {notifCount > 0 && (
                      <button
                        type="button"
                        onClick={clearVisibleNotifications}
                        className="text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A]"
                      >
                        Clear
                      </button>
                    )}
                    <Link
                      href="/notifications"
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] font-semibold text-[#16A34A] hover:underline"
                    >
                      View all
                    </Link>
                  </div>
                </div>

                <div className="max-h-72 overflow-y-auto divide-y divide-[#F1F5F9]">
                  {notifData.closingSaved.length > 0 && (
                    <div className="py-1.5">
                      <div className="px-4 py-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-600">
                        <FlameIcon className="w-3 h-3" /> Saved Closing Soon
                      </div>
                      {notifData.closingSaved.map((item) => (
                        <Link
                          key={item.id}
                          href={
                            item.itemType === "job"
                              ? `/jobs/${item.targetId}`
                              : `/scholarships/${item.targetId}`
                          }
                          onClick={() => setNotifOpen(false)}
                          className="flex items-center justify-between gap-2 px-4 py-2 hover:bg-[#F8FAFC]"
                        >
                          <span className="text-xs font-semibold text-[#0F172A] truncate">
                            {item.title}
                          </span>
                          <span className="text-[10px] font-bold text-amber-700 shrink-0">
                            {item.daysLeft}d left
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}

                  {notifData.latestJobs.length > 0 && (
                    <div className="py-1.5">
                      <div className="px-4 py-1 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#16A34A]">
                        <BriefcaseIcon className="w-3 h-3" /> New Job Listings
                      </div>
                      {notifData.latestJobs.map((job) => (
                        <Link
                          key={job.id}
                          href={`/jobs/${job.id}`}
                          onClick={() => setNotifOpen(false)}
                          className="block px-4 py-2 hover:bg-[#F8FAFC]"
                        >
                          <p className="text-xs font-semibold text-[#0F172A] truncate">
                            {job.title}
                          </p>
                          <p className="text-[11px] text-[#64748B] truncate">
                            {job.company}
                          </p>
                        </Link>
                      ))}
                    </div>
                  )}

                  {notifCount === 0 && (
                    <div className="px-4 py-6 text-center text-xs text-[#64748B]">
                      You&apos;re all caught up.
                    </div>
                  )}
                </div>

                <Link
                  href="/notifications"
                  onClick={() => setNotifOpen(false)}
                  className="flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#16A34A] bg-[#F8FAFC] border-t border-[#F1F5F9] hover:bg-[#F1F5F9]"
                >
                  Open Notifications Center <ArrowRightIcon className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Expandable Top-Nav Search Input & Related Results Dropdown */}
        {searchOpen && (
          <div className="border-t border-[#F1F5F9] bg-white">
            <div className="mx-auto max-w-5xl px-4 sm:px-6 py-3 relative">
              <form
                onSubmit={handleSearchSubmit}
                className="flex items-center gap-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5 focus-within:border-[#16A34A] transition-colors"
              >
                <SearchIcon className="w-4 h-4 text-[#64748B] shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search jobs, companies, driving, scholarships..."
                  className="w-full bg-transparent text-xs sm:text-sm text-[#0F172A] placeholder:text-[#94A3B8] outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="text-[#94A3B8] hover:text-[#0F172A]"
                  >
                    <XIcon className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="submit"
                  className="rounded-lg bg-[#16A34A] text-white px-3 py-1 text-[11px] font-semibold hover:bg-[#15803D] shrink-0"
                >
                  Search
                </button>
              </form>

              {searchQuery.trim().length > 0 && (
                <div className="mt-2 rounded-2xl bg-white border border-[#E2E8F0] shadow-lg overflow-hidden divide-y divide-[#F1F5F9] max-h-80 overflow-y-auto">
                  {searching ? (
                    <div className="px-4 py-3 text-xs text-[#64748B]">
                      Searching opportunities...
                    </div>
                  ) : jobResults.length === 0 && schResults.length === 0 ? (
                    <div className="px-4 py-3 text-xs text-[#64748B]">
                      No instant matches for &ldquo;{searchQuery.trim()}&rdquo;. Press Enter to browse all jobs.
                    </div>
                  ) : (
                    <>
                      {jobResults.length > 0 && (
                        <div className="py-1.5">
                          <div className="px-4 py-1 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                            Jobs
                          </div>
                          {jobResults.map((job) => (
                            <Link
                              key={job.id}
                              href={`/jobs/${job.id}`}
                              onClick={() => setSearchOpen(false)}
                              className="flex items-center justify-between gap-3 px-4 py-2 hover:bg-[#F8FAFC] transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#0F172A] truncate">
                                  {job.title}
                                </p>
                                <p className="text-[11px] text-[#64748B] truncate">
                                  {job.company}
                                  {job.district ? ` · ${job.district}` : ""}
                                </p>
                              </div>
                              <ArrowRightIcon className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                            </Link>
                          ))}
                        </div>
                      )}

                      {schResults.length > 0 && (
                        <div className="py-1.5">
                          <div className="px-4 py-1 text-[10px] font-bold uppercase tracking-wider text-[#94A3B8]">
                            Scholarships
                          </div>
                          {schResults.map((sch) => (
                            <Link
                              key={sch.id}
                              href={`/scholarships/${sch.id}`}
                              onClick={() => setSearchOpen(false)}
                              className="flex items-center justify-between gap-3 px-4 py-2 hover:bg-[#F8FAFC] transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#0F172A] truncate">
                                  {sch.title}
                                </p>
                                <p className="text-[11px] text-[#64748B] truncate">
                                  {sch.provider || "Verified Award"}
                                  {sch.country ? ` · ${sch.country}` : ""}
                                </p>
                              </div>
                              <ArrowRightIcon className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                            </Link>
                          ))}
                        </div>
                      )}

                      <Link
                        href={`/jobs?q=${encodeURIComponent(searchQuery.trim())}`}
                        onClick={() => setSearchOpen(false)}
                        className="flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#16A34A] bg-[#F8FAFC] hover:bg-[#F1F5F9]"
                      >
                        See all results for &ldquo;{searchQuery.trim()}&rdquo;
                        <ArrowRightIcon className="w-3.5 h-3.5" />
                      </Link>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content with bottom clearance for mobile nav */}
      <main className="flex-1 mx-auto w-full max-w-5xl min-w-0 px-4 sm:px-6 pt-4 pb-24 md:pb-12">
        {children}
      </main>

      {/* Real-Time In-App Notification Toast */}
      {inAppToast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 left-4 sm:left-auto sm:w-80 z-50 rounded-2xl bg-white border border-[#E2E8F0] shadow-xl p-3.5 flex items-start gap-3">
          <img
            src="/images/aven-logo.jpg"
            alt="Aven"
            className="w-9 h-9 rounded-xl object-cover shrink-0 border border-[#E2E8F0]"
          />
          <Link
            href={inAppToast.url}
            onClick={() => setInAppToast(null)}
            className="flex-1 min-w-0"
          >
            <p className="text-xs font-bold text-[#0F172A] truncate">
              {inAppToast.title}
            </p>
            <p className="text-[11px] text-[#64748B] truncate">
              {inAppToast.body}
            </p>
          </Link>
          <button
            type="button"
            onClick={() => setInAppToast(null)}
            aria-label="Dismiss notification"
            className="text-[#94A3B8] hover:text-[#0F172A]"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Full-Width Docked Bottom Navigation (Mobile Primary) */}
      <nav
        aria-label="Primary Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-[#E2E8F0] bg-white/95 backdrop-blur-md px-2 py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] flex items-center justify-around"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-semibold transition-colors ${
                active
                  ? "text-[#16A34A]"
                  : "text-[#94A3B8] hover:text-[#475569]"
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
          <header className="border-b border-[#E2E8F0] bg-white px-4 sm:px-6 py-3">
            <div className="mx-auto max-w-5xl h-9 flex items-center">
              <span className="font-display text-base font-bold text-[#0F172A]">
                {title}
              </span>
            </div>
          </header>
          <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 pt-4">
            {children}
          </main>
        </div>
      }
    >
      <AppShellInner title={title} subtitle={subtitle}>
        {children}
      </AppShellInner>
    </Suspense>
  );
}
