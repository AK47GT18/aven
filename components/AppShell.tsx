"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  HiOutlineArrowRight as ArrowRightIcon,
  HiOutlineBell as BellIcon,
  HiOutlineBriefcase as BriefcaseIcon,
  HiOutlineAcademicCap as CapIcon,
  HiOutlineHome as HomeIcon,
  HiOutlineMagnifyingGlass as SearchIcon,
  HiOutlineUser as UserIcon,
  HiOutlineXMark as XIcon,
} from "react-icons/hi2";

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
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const loadGreeting = useCallback(async () => {
    const res = await fetch("/api/profile", { credentials: "include" }).catch(
      () => null
    );
    if (res && res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.user?.name) setUserName(data.user.name.split(" ")[0]);
    }
  }, []);

  useEffect(() => {
    loadGreeting();
  }, [loadGreeting]);

  // Register Service Worker & check for newly opened positions for mobile alerts
  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => null);
    }
    if (!("Notification" in window) || Notification.permission !== "granted") {
      return;
    }

    const checkNewPositions = async () => {
      try {
        const res = await fetch("/api/jobs?limit=1");
        if (!res.ok) return;
        const data = await res.json();
        const latest = data?.items?.[0];
        if (!latest?.id) return;

        const lastSeenId = localStorage.getItem("aven:last-notified-job-id");
        if (!lastSeenId) {
          localStorage.setItem("aven:last-notified-job-id", latest.id);
          return;
        }
        if (lastSeenId !== latest.id) {
          localStorage.setItem("aven:last-notified-job-id", latest.id);
          const reg = await navigator.serviceWorker?.getRegistration();
          const noticeTitle = `New Position Open: ${latest.title}`;
          const noticeBody = `${latest.company}${
            latest.district ? ` · ${latest.district}` : ""
          }`;
          if (reg) {
            reg.showNotification(noticeTitle, {
              body: noticeBody,
              icon: "/images/aven-logo.jpg",
              badge: "/icon.svg",
              data: { url: `/jobs/${latest.id}` },
              tag: `job-${latest.id}`,
            });
          } else {
            new Notification(noticeTitle, {
              body: noticeBody,
              icon: "/images/aven-logo.jpg",
            });
          }
        }
      } catch {
        // Ignore background polling errors
      }
    };

    const timer = setTimeout(checkNewPositions, 2000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      const t = setTimeout(() => searchInputRef.current?.focus(), 40);
      return () => clearTimeout(t);
    }
  }, [searchOpen]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        searchWrapRef.current &&
        !searchWrapRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === "Escape") setSearchOpen(false);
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

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Mobile-First Header + Expandable Top Search */}
      <header
        ref={searchWrapRef}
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

          {/* Top Nav Actions (Search + Alerts, no Profile Icon) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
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
              onClick={() => router.push("/profile")}
              aria-label="Mobile Job Alerts & Preferences"
              className="w-9 h-9 rounded-full bg-white border border-[#E2E8F0] flex items-center justify-center text-[#475569] hover:border-[#16A34A] hover:text-[#16A34A] transition"
            >
              <BellIcon className="w-4 h-4" />
            </button>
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

              {/* Related Results Menu */}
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

      {/* Main Content with bottom clearance for floating mobile nav */}
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 pt-4 pb-28 md:pb-12">
        {children}
      </main>

      {/* Rounded Pill Floating Bottom Navigation (Mobile Primary) */}
      <nav
        aria-label="Primary Mobile Navigation"
        className="md:hidden fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-sm rounded-full border border-[#E2E8F0] bg-white/95 backdrop-blur-md shadow-xl px-3 py-1.5 flex items-center justify-around"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-full text-[10px] font-semibold transition-colors ${
                active ? "text-[#16A34A]" : "text-[#94A3B8]"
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
