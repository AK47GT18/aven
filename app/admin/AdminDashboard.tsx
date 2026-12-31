"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  HiOutlineChartBar as Activity,
  HiOutlineBell as Bell,
  HiOutlineBookOpen as BookOpen,
  HiOutlineBriefcase as Briefcase,
  HiOutlineCheckCircle as CheckCircle,
  HiOutlineEye as Eye,
  HiOutlineArrowUpTray as FileUp,
  HiOutlineFlag as Flag,
  HiOutlineGlobeAlt as Globe,
  HiOutlineAcademicCap as GraduationCap,
  HiOutlineSquares2X2 as LayoutDashboard,
  HiOutlineArrowPath as Loader,
  HiOutlineArrowRightStartOnRectangle as LogOut,
  HiOutlinePlay as Play,
  HiOutlinePlus as Plus,
  HiOutlineArrowPath as RefreshCw,
  HiOutlineMagnifyingGlass as Search,
  HiOutlineCog6Tooth as Settings,
  HiOutlineShieldExclamation as ShieldAlert,
  HiOutlineAdjustmentsHorizontal as Sliders,
  HiOutlineTrash as Trash2,
  HiOutlineUsers as Users,
  HiOutlineXMark as X,
} from "react-icons/hi2";
import { AuthPanel } from "@/components/AuthPanel";
import { AdminTableCard, KpiCardRow, downloadCsv } from "@/components/AdminTableCard";
import { DetailDrawer } from "@/components/DetailDrawer";
import Loader5 from "@/components/ui/loader-5";
import { getOrganisationLogo } from "@/lib/org-logos";
import { parseJobContent } from "@/lib/job-parser";

type Tab =
  | "overview"
  | "jobs"
  | "scholarships"
  | "sources"
  | "users"
  | "content"
  | "reports"
  | "audits"
  | "rules"
  | "settings";

interface ToastItem {
  id: string;
  tone: "loading" | "success" | "error";
  title: string;
  detail?: string;
}

interface OverviewData {
  counts: {
    jobsTotal: number;
    jobsHidden: number;
    scholarshipsTotal: number;
    sourcesEnabled: number;
    sourcesTotal: number;
    openReports: number;
    contentCount: number;
  };
  recentRuns: any[];
  problemRuns: any[];
}

export default function AdminDashboard({
  initialTab = "overview",
}: {
  initialTab?: Tab;
}) {
  const [authState, setAuthState] = useState<
    "loading" | "unauthenticated" | "forbidden" | "admin"
  >("loading");
  const [userId, setUserId] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userName, setUserName] = useState("Admin");

  const [adminAccountForm, setAdminAccountForm] = useState({
    name: "",
    email: "",
  });
  const [adminPwForm, setAdminPwForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [adminOtpSent, setAdminOtpSent] = useState(false);
  const [adminOtpCode, setAdminOtpCode] = useState("");
  const [systemSettings, setSystemSettings] = useState({
    cronHoursUtc: "04:00, 06:00, 08:00, 10:00, 12:00, 14:00, 16:00, 18:00",
    cronEnabled: true,
    expiryDays: 30,
    maxJobsPerSource: 30,
    autoApproveComplete: true,
    requireEmailOtp: false,
  });

  const VALID_TABS: Tab[] = [
    "overview",
    "jobs",
    "scholarships",
    "sources",
    "users",
    "content",
    "reports",
    "audits",
    "rules",
    "settings",
  ];

  const [tab, setTabState] = useState<Tab>(initialTab);
  const setTab = useCallback((nextTab: Tab) => {
    setTabState(nextTab);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem("aven:admin:tab", nextTab);
        const url = new URL(window.location.href);
        url.searchParams.set("tab", nextTab);
        window.history.replaceState(null, "", url.toString());
      } catch {}
    }
  }, []);
  const [globalSearch, setGlobalSearch] = useState("");
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [backgroundScraping, setBackgroundScraping] = useState(false);
  const [syncingTab, setSyncingTab] = useState(false);
  const [drawerItem, setDrawerItem] = useState<{
    kind: "job" | "scholarship" | "source" | "user" | "content" | "report";
    item: any;
  } | null>(null);
  const [addDrawer, setAddDrawer] = useState<
    "job" | "scholarship" | "source" | "content" | null
  >(null);
  const tabCacheRef = useRef<Map<Tab, { fetchedAt: number; searchKey: string }>>(
    new Map()
  );

  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [scholarships, setScholarships] = useState<any[]>([]);
  const [sources, setSources] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [auditRuns, setAuditRuns] = useState<any[]>([]);
  const [contentItems, setContentItems] = useState<any[]>([]);
  const [fields, setFields] = useState<any[]>([]);
  const [editingField, setEditingField] = useState<any | null>(null);
  const [editingRelated, setEditingRelated] = useState("");

  // Forms
  const [jobForm, setJobForm] = useState({
    title: "",
    company: "",
    description: "",
    level: "Bachelors",
    field: "",
    district: "Lilongwe",
    deadline: "",
    applyUrl: "",
  });

  const [schForm, setSchForm] = useState({
    title: "",
    levels: "Masters",
    provider: "",
    country: "",
    summary: "",
    eligibility: "",
    funding: "",
    documents: "",
    howToApply: "",
    deadline: "",
    officialLink: "",
  });

  const [sourceForm, setSourceForm] = useState({
    name: "",
    url: "",
    type: "job board",
    notes: "",
  });

  const [contentForm, setContentForm] = useState({
    slug: "",
    type: "cv_template",
    title: "",
    summary: "",
    body: "",
    level: "",
    field: "",
    fileUrl: "",
    fileFormat: "pdf",
  });
  const [uploadingFile, setUploadingFile] = useState(false);

  const [userLevelFilter, setUserLevelFilter] = useState("");
  const [jobLevelFilter, setJobLevelFilter] = useState("");
  const [jobSourceFilter, setJobSourceFilter] = useState("");
  const [schSourceFilter, setSchSourceFilter] = useState("");
  const [userDrawer, setUserDrawer] = useState<"create" | any | null>(null);
  const [userForm, setUserForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "user" as "user" | "admin",
    suspended: false,
    level: "",
    field: "",
    district: "",
    licence: "",
    licenceLevel: "",
    skills: "",
  });

  const pushToast = useCallback(
    (toast: Omit<ToastItem, "id">, autoDismissMs = 5500) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { ...toast, id }]);
      if (toast.tone !== "loading" && autoDismissMs > 0) {
        setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== id));
        }, autoDismissMs);
      }
      return id;
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const checkSession = useCallback(async () => {
    setAuthState("loading");
    try {
      const res = await fetch("/api/profile", { credentials: "include" });
      if (res.status === 401) {
        setAuthState("unauthenticated");
        return;
      }
      const data = await res.json();
      setUserId(data.user?.id ?? "");
      setUserEmail(data.user?.email ?? "");
      setUserName(data.user?.name ?? "Admin");
      setAdminAccountForm({
        name: data.user?.name ?? "Admin",
        email: data.user?.email ?? "",
      });
      if (data.user?.role === "admin") {
        setAuthState("admin");
      } else {
        setAuthState("forbidden");
      }
    } catch {
      setAuthState("unauthenticated");
    }
  }, []);

  const loadTabData = useCallback(
    async (activeTab: Tab, force = false) => {
      const cached = tabCacheRef.current.get(activeTab);
      const searchRelevant =
        activeTab === "jobs" || activeTab === "scholarships" || activeTab === "users";
      const searchKey = searchRelevant ? globalSearch.trim() : "";

      if (!force && cached && cached.searchKey === searchKey) {
        return;
      }

      setSyncingTab(true);
      try {
        let ok = false;
        if (activeTab === "settings") {
          const res = await fetch("/api/admin/settings", { cache: "no-store" });
          if (res.ok) {
            const d = await res.json();
            if (d.settings) setSystemSettings(d.settings);
            ok = true;
          }
        } else if (activeTab === "overview") {
          const res = await fetch("/api/admin/overview", { cache: "no-store" });
          if (res.ok) {
            setOverview(await res.json());
            ok = true;
          }
        } else if (activeTab === "jobs") {
          const qs = searchKey ? `?q=${encodeURIComponent(searchKey)}` : "";
          const res = await fetch(`/api/admin/jobs${qs}`, { cache: "no-store" });
          if (res.ok) {
            setJobs((await res.json()).items);
            ok = true;
          }
        } else if (activeTab === "scholarships") {
          const qs = searchKey ? `?q=${encodeURIComponent(searchKey)}` : "";
          const res = await fetch(`/api/admin/scholarships${qs}`, { cache: "no-store" });
          if (res.ok) {
            setScholarships((await res.json()).items);
            ok = true;
          }
        } else if (activeTab === "sources") {
          const res = await fetch("/api/admin/sources", { cache: "no-store" });
          if (res.ok) {
            setSources((await res.json()).items);
            ok = true;
          }
        } else if (activeTab === "users") {
          const qs = searchKey ? `?q=${encodeURIComponent(searchKey)}` : "";
          const res = await fetch(`/api/admin/users${qs}`, { cache: "no-store" });
          if (res.ok) {
            setUsers((await res.json()).items);
            ok = true;
          }
        } else if (activeTab === "reports") {
          const res = await fetch("/api/admin/reports", { cache: "no-store" });
          if (res.ok) {
            setReports((await res.json()).items);
            ok = true;
          }
        } else if (activeTab === "audits") {
          const res = await fetch("/api/admin/audits", { cache: "no-store" });
          if (res.ok) {
            setAuditRuns((await res.json()).items);
            ok = true;
          }
        } else if (activeTab === "content") {
          const res = await fetch("/api/admin/content", { cache: "no-store" });
          if (res.ok) {
            setContentItems((await res.json()).items);
            ok = true;
          }
        } else if (activeTab === "rules") {
          const res = await fetch("/api/admin/reference", { cache: "no-store" });
          if (res.ok) {
            setFields((await res.json()).fields);
            ok = true;
          }
        }

        if (ok) {
          tabCacheRef.current.set(activeTab, {
            fetchedAt: Date.now(),
            searchKey,
          });
        }
      } finally {
        setSyncingTab(false);
      }
    },
    [globalSearch]
  );

  useEffect(() => {
    let resolvedTab: Tab = initialTab;
    if (typeof window !== "undefined") {
      const qp = new URLSearchParams(window.location.search).get("tab") as Tab | null;
      const saved = sessionStorage.getItem("aven:admin:tab") as Tab | null;
      if (qp && VALID_TABS.includes(qp)) resolvedTab = qp;
      else if (saved && VALID_TABS.includes(saved)) resolvedTab = saved;
      if (resolvedTab !== tab) setTabState(resolvedTab);
    }
    Promise.all([checkSession(), loadTabData(resolvedTab, true)]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (authState === "admin") {
      loadTabData(tab);
    }
  }, [authState, tab, loadTabData]);

  async function handleSignOut() {
    await fetch("/api/auth/sign-out", { method: "POST" });
    setAuthState("unauthenticated");
  }

  // Background scraper runner with live toast notification
  function triggerBackgroundScrape(sourceId?: string, label?: string) {
    if (backgroundScraping) {
      pushToast({
        tone: "error",
        title: "Scraper already running",
        detail: "Wait for the current background batch to finish.",
      });
      return;
    }

    setBackgroundScraping(true);
    const loadingId = pushToast({
      tone: "loading",
      title: label ? `Scraping ${label}...` : "Running enabled scrapers in background...",
      detail: "You can keep working while this completes.",
    });

    fetch("/api/admin/scrape", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sourceId ? { sourceId } : {}),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        dismissToast(loadingId);
        if (!res.ok) {
          pushToast({
            tone: "error",
            title: "Scrape failed",
            detail: data.error || `HTTP ${res.status}`,
          });
          return;
        }
        const results: any[] = data.results ?? [];
        const failed = results.filter((r) => r.status === "failed");
        const created = results.reduce((acc, r) => acc + (r.created || 0), 0);
        const found = results.reduce((acc, r) => acc + (r.found || 0), 0);
        const jobsAdded = Number(data.jobsCreated ?? created);
        const schAdded = Number(data.scholarshipsCreated ?? 0);
        const pruned =
          Number(data.cleanup?.duplicatesDeleted ?? 0) +
          Number(data.cleanup?.expiredOver30DaysDeleted ?? 0);

        pushToast({
          tone: failed.length > 0 && created === 0 ? "error" : "success",
          title:
            failed.length > 0
              ? `Finished with ${failed.length} error(s)`
              : "Background scrape complete",
          detail: `Checked ${results.length} source(s): ${found} found · +${jobsAdded} jobs, +${schAdded} scholarships${pruned > 0 ? ` · ${pruned} expired/dup pruned` : ""}.`,
        });
        tabCacheRef.current.delete("jobs");
        tabCacheRef.current.delete("scholarships");
        tabCacheRef.current.delete("overview");
        loadTabData("sources", true);
        if (tab === "overview" || tab === "jobs" || tab === "scholarships") {
          loadTabData(tab, true);
        }
      })
      .catch(() => {
        dismissToast(loadingId);
        pushToast({
          tone: "error",
          title: "Network error",
          detail: "Could not reach /api/admin/scrape.",
        });
      })
      .finally(() => {
        setBackgroundScraping(false);
      });
  }

  // Optimistic instant source approval/enable toggle
  async function toggleSource(
    id: string,
    patch: { isApproved?: boolean; enabled?: boolean }
  ) {
    setSources((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const nextApproved = patch.isApproved ?? s.isApproved;
        const nextEnabled = nextApproved
          ? (patch.enabled ?? s.enabled)
          : false;
        return { ...s, isApproved: nextApproved, enabled: nextEnabled };
      })
    );

    const res = await fetch("/api/admin/sources", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      pushToast({
        tone: "success",
        title: "Source updated",
        detail:
          patch.isApproved !== undefined
            ? patch.isApproved
              ? "Source approved."
              : "Source unapproved & disabled."
            : patch.enabled
              ? "Scraper enabled for cron & batch runs."
              : "Scraper paused.",
      }, 3000);
    } else {
      pushToast({ tone: "error", title: "Could not update source" });
      loadTabData("sources", true);
    }
  }

  async function createJob(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(jobForm),
    });
    if (res.ok) {
      setJobForm({
        title: "",
        company: "",
        description: "",
        level: "Bachelors",
        field: "",
        district: "Lilongwe",
        deadline: "",
        applyUrl: "",
      });
      setAddDrawer(null);
      pushToast({ tone: "success", title: "Job published" });
      loadTabData("jobs", true);
    } else {
      const err = await res.json().catch(() => ({}));
      pushToast({ tone: "error", title: err.error || "Failed to add job" });
    }
  }

  async function toggleJobStatus(id: string, nextStatus: "approved" | "hidden") {
    setJobs((prev) =>
      prev.map((j) => (j.id === id ? { ...j, status: nextStatus } : j))
    );
    const res = await fetch("/api/admin/jobs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: nextStatus }),
    });
    if (!res.ok) loadTabData("jobs", true);
  }

  async function runJobCleanup() {
    const lid = pushToast({
      tone: "loading",
      title: "Cleaning duplicates & >30d expired...",
    });
    const res = await fetch("/api/admin/cleanup", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    dismissToast(lid);
    if (res.ok) {
      pushToast({
        tone: "success",
        title: "Cleanup complete",
        detail: `Kept ${data.keptCanonical ?? 0} canonical, deleted ${data.duplicatesDeleted ?? 0} duplicates, pruned ${data.expiredOver30DaysDeleted ?? 0} expired jobs.`,
      });
      loadTabData("jobs", true);
    } else {
      pushToast({ tone: "error", title: data.error || "Cleanup failed" });
    }
  }

  async function createScholarship(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/scholarships", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...schForm,
        levels: schForm.levels
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    });
    if (res.ok) {
      setSchForm({
        title: "",
        levels: "Masters",
        provider: "",
        country: "",
        summary: "",
        eligibility: "",
        funding: "",
        documents: "",
        howToApply: "",
        deadline: "",
        officialLink: "",
      });
      setAddDrawer(null);
      pushToast({ tone: "success", title: "Scholarship published" });
      loadTabData("scholarships", true);
    } else {
      const err = await res.json().catch(() => ({}));
      pushToast({ tone: "error", title: err.error || "Failed to add scholarship" });
    }
  }

  async function toggleScholarshipStatus(
    id: string,
    nextStatus: "approved" | "hidden"
  ) {
    setScholarships((prev) =>
      prev.map((s) => (s.id === id ? { ...s, status: nextStatus } : s))
    );
    const res = await fetch("/api/admin/scholarships", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: nextStatus }),
    });
    if (!res.ok) loadTabData("scholarships", true);
  }

  async function createSource(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sourceForm),
    });
    if (res.ok) {
      setSourceForm({ name: "", url: "", type: "job board", notes: "" });
      setAddDrawer(null);
      pushToast({ tone: "success", title: "Source added (approve & enable to run)" });
      loadTabData("sources", true);
    } else {
      const err = await res.json().catch(() => ({}));
      pushToast({ tone: "error", title: err.error || "Invalid source" });
    }
  }

  async function toggleUserRole(id: string, nextRole: "user" | "admin") {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, role: nextRole }),
    });
    if (res.ok) {
      pushToast({ tone: "success", title: `Updated user role to ${nextRole}` });
      loadTabData("users", true);
    } else {
      const err = await res.json().catch(() => ({}));
      pushToast({ tone: "error", title: err.error || "Could not update role" });
    }
  }

  function openCreateUserDrawer() {
    setUserForm({
      name: "",
      email: "",
      password: "",
      role: "user",
      suspended: false,
      level: "",
      field: "",
      district: "",
      licence: "",
      licenceLevel: "",
      skills: "",
    });
    setUserDrawer("create");
  }

  function openEditUserDrawer(u: any) {
    setUserForm({
      name: u.name || "",
      email: u.email || "",
      password: "",
      role: u.role === "admin" ? "admin" : "user",
      suspended: Boolean(u.suspended),
      level: u.profile?.level || "",
      field: u.profile?.field || "",
      district: u.profile?.district || "",
      licence: u.profile?.licence || "",
      licenceLevel: u.profile?.licenceLevel || "",
      skills: Array.isArray(u.profile?.skills) ? u.profile.skills.join(", ") : "",
    });
    setUserDrawer(u);
  }

  async function saveUserForm(e: React.FormEvent) {
    e.preventDefault();
    const skillsArray = userForm.skills
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (userDrawer === "create") {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: userForm.name,
          email: userForm.email,
          password: userForm.password,
          role: userForm.role,
          level: userForm.level || null,
          field: userForm.field || null,
          district: userForm.district || null,
          licence: userForm.licence || null,
          licenceLevel: userForm.licenceLevel || null,
          skills: skillsArray,
        }),
      });
      if (res.ok) {
        setUserDrawer(null);
        pushToast({ tone: "success", title: "User created" });
        loadTabData("users", true);
      } else {
        const err = await res.json().catch(() => ({}));
        pushToast({ tone: "error", title: err.error || "Could not create user" });
      }
      return;
    }

    if (userDrawer?.id) {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: userDrawer.id,
          name: userForm.name,
          email: userForm.email,
          role: userForm.role,
          suspended: userForm.suspended,
          level: userForm.level || null,
          field: userForm.field || null,
          district: userForm.district || null,
          licence: userForm.licence || null,
          licenceLevel: userForm.licenceLevel || null,
          skills: skillsArray,
        }),
      });
      if (res.ok) {
        setUserDrawer(null);
        pushToast({ tone: "success", title: "User updated" });
        loadTabData("users", true);
      } else {
        const err = await res.json().catch(() => ({}));
        pushToast({ tone: "error", title: err.error || "Could not update user" });
      }
    }
  }

  async function toggleUserSuspended(u: any) {
    const next = !u.suspended;
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: u.id, suspended: next }),
    });
    if (res.ok) {
      pushToast({
        tone: "success",
        title: next ? "User suspended" : "User reactivated",
      });
      loadTabData("users", true);
    } else {
      const err = await res.json().catch(() => ({}));
      pushToast({ tone: "error", title: err.error || "Action failed" });
    }
  }

  async function deleteUser(u: any) {
    if (!confirm(`Permanently remove ${u.name} (${u.email})?`)) return;
    const res = await fetch(`/api/admin/users?id=${encodeURIComponent(u.id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      pushToast({ tone: "success", title: "User removed" });
      loadTabData("users", true);
    } else {
      const err = await res.json().catch(() => ({}));
      pushToast({ tone: "error", title: err.error || "Could not remove user" });
    }
  }

  async function handleTemplateUpload(file: File) {
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        pushToast({ tone: "error", title: data.error || "Upload failed" });
        return;
      }
      setContentForm((prev) => ({
        ...prev,
        fileUrl: data.fileUrl,
        fileFormat: data.fileFormat === "docx" ? "docx" : "pdf",
      }));
      pushToast({
        tone: "success",
        title: "Template file uploaded",
        detail: data.filename,
      });
    } finally {
      setUploadingFile(false);
    }
  }

  async function createContent(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/content", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...contentForm, tags: [] }),
    });
    if (res.ok) {
      setContentForm({
        slug: "",
        type: "cv_template",
        title: "",
        summary: "",
        body: "",
        level: "",
        field: "",
        fileUrl: "",
        fileFormat: "pdf",
      });
      setAddDrawer(null);
      pushToast({ tone: "success", title: "Content item published" });
      loadTabData("content", true);
    } else {
      const err = await res.json().catch(() => ({}));
      pushToast({ tone: "error", title: err.error || "Failed to save content" });
    }
  }

  async function deleteContent(id: string) {
    const res = await fetch(`/api/admin/content?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      pushToast({ tone: "success", title: "Content deleted" });
      loadTabData("content", true);
    }
  }

  async function updateReport(
    id: string,
    status: "resolved" | "dismissed",
    hideListing = false
  ) {
    const res = await fetch("/api/admin/reports", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, hideListing }),
    });
    if (res.ok) {
      pushToast({ tone: "success", title: `Report marked ${status}` });
      loadTabData("reports", true);
    }
  }

  async function deleteReport(id: string) {
    const res = await fetch(`/api/admin/reports?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setReports((prev) => prev.filter((r) => r.id !== id));
      pushToast({ tone: "success", title: "Report deleted" });
    } else {
      pushToast({ tone: "error", title: "Failed to delete report" });
    }
  }

  async function saveAdminProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!userId) return;
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: userId,
        name: adminAccountForm.name,
        email: adminAccountForm.email,
      }),
    });
    if (res.ok) {
      setUserName(adminAccountForm.name);
      setUserEmail(adminAccountForm.email);
      pushToast({ tone: "success", title: "Admin name & email updated" });
    } else {
      const err = await res.json().catch(() => ({}));
      pushToast({ tone: "error", title: err.error || "Could not update profile" });
    }
  }

  async function saveAdminPassword(e: React.FormEvent) {
    e.preventDefault();
    if (adminPwForm.newPassword.length < 8) {
      pushToast({ tone: "error", title: "Password must be at least 8 characters" });
      return;
    }
    if (adminPwForm.newPassword !== adminPwForm.confirmPassword) {
      pushToast({ tone: "error", title: "Passwords do not match" });
      return;
    }
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        currentPassword: adminPwForm.currentPassword,
        newPassword: adminPwForm.newPassword,
        revokeOtherSessions: false,
      }),
    });
    if (res.ok) {
      setAdminPwForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
      pushToast({ tone: "success", title: "Admin password updated" });
    } else {
      const err = await res.json().catch(() => ({}));
      pushToast({ tone: "error", title: err.message || err.error || "Incorrect current password" });
    }
  }

  async function sendAdminOtp() {
    const res = await fetch("/api/auth/email-otp/send-verification-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: userEmail, type: "email-verification" }),
    });
    if (res.ok) {
      setAdminOtpSent(true);
      pushToast({
        tone: "success",
        title: "OTP sent",
        detail: `Check ${userEmail} (or server terminal in local dev).`,
      });
    } else {
      pushToast({ tone: "error", title: "Could not send OTP" });
    }
  }

  async function verifyAdminOtp(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/auth/email-otp/verify-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: userEmail, otp: adminOtpCode.trim() }),
    });
    if (res.ok) {
      setAdminOtpSent(false);
      setAdminOtpCode("");
      pushToast({ tone: "success", title: "Email OTP verified & activated" });
    } else {
      pushToast({ tone: "error", title: "Invalid or expired OTP" });
    }
  }

  async function saveSystemSettings(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(systemSettings),
    });
    if (res.ok) {
      const d = await res.json();
      if (d.settings) setSystemSettings(d.settings);
      pushToast({ tone: "success", title: "System & cron settings saved" });
    } else {
      const err = await res.json().catch(() => ({}));
      pushToast({ tone: "error", title: err.error || "Could not save settings" });
    }
  }

  async function saveRelatedFields(id: string) {
    const relatedFields = editingRelated
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch("/api/admin/reference", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, relatedFields }),
    });
    if (res.ok) {
      setEditingField(null);
      pushToast({ tone: "success", title: "Matching rule updated" });
      loadTabData("rules", true);
    }
  }

  if (authState === "loading") {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <Loader5 label="Loading workspace..." />
      </div>
    );
  }

  if (authState === "unauthenticated") {
    return (
      <AuthPanel
        fullPage
        initialView="login"
        onSuccess={async () => {
          await checkSession();
        }}
      />
    );
  }

  if (authState === "forbidden") {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-3xl bg-white border border-[#E5E9E7] p-8 shadow-sm space-y-4">
          <h1 className="font-[family-name:var(--font-dm-sans)] text-2xl font-extrabold text-[#14532D]">
            Admin Access Required
          </h1>
          <p className="text-sm text-[#4A6355]">
            Signed in as <strong>{userEmail}</strong>, which does not have the{" "}
            <code className="bg-[#F4F6F5] px-1.5 py-0.5 rounded">admin</code>{" "}
            role.
          </p>
          <div className="flex gap-3 pt-2">
            <button
              onClick={checkSession}
              className="rounded-xl bg-[#16A34A] px-4 py-2.5 text-xs font-bold text-white"
            >
              Re-check access
            </button>
            <button
              onClick={handleSignOut}
              className="rounded-xl border border-[#E5E9E7] px-4 py-2.5 text-xs font-semibold"
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ key: Tab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "jobs", label: "Jobs", icon: Briefcase },
    { key: "scholarships", label: "Scholarships", icon: GraduationCap },
    { key: "sources", label: "Sources & Scrapers", icon: Globe },
    { key: "users", label: "Users", icon: Users },
    { key: "content", label: "Templates & Content", icon: BookOpen },
    { key: "reports", label: "Reports", icon: Flag },
    { key: "audits", label: "Scrape Audits", icon: Activity },
    { key: "rules", label: "Rules & Fields", icon: Sliders },
    { key: "settings", label: "Settings", icon: Settings },
  ];

  const automationPct = overview
    ? Math.round(
        (overview.counts.sourcesEnabled /
          Math.max(1, overview.counts.sourcesTotal)) *
          100
      )
    : 0;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#14532D] flex">
      {/* Left Fixed Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-white border-r border-[#E8ECEA] px-4 py-5 justify-between fixed top-0 left-0 h-screen z-30">
        <div className="space-y-6 overflow-y-auto no-scrollbar">
          <Link href="/" className="flex items-center gap-3 px-2">
            <img
              src="/images/aven-logo.jpg?v=2"
              alt="Aven Malawi"
              className="w-9 h-9 rounded-xl object-cover border border-[#EEF2F0]"
            />
            <div>
              <span className="font-display font-extrabold text-base tracking-tight text-[#0F291A] block leading-none">
                Aven Malawi
              </span>
              <span className="text-[11px] font-medium text-[#6C8575]">
                Admin Workspace
              </span>
            </div>
          </Link>

          <div className="space-y-5">
            <div className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#7A9184]">
                Main Menu
              </div>
              {navItems.slice(0, 5).map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => setTab(item.key)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#ECFDF5] text-[#15803D] font-bold"
                        : "text-[#4A6355] hover:bg-[#F8FAF9] hover:text-[#0F291A]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />}
                  </button>
                );
              })}
            </div>

            <div className="space-y-1">
              <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[#7A9184]">
                Content &amp; Governance
              </div>
              {navItems.slice(5).map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => setTab(item.key)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#ECFDF5] text-[#15803D] font-bold"
                        : "text-[#4A6355] hover:bg-[#F8FAF9] hover:text-[#0F291A]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-[#16A34A]" />}
                  </button>
                );
              })}

            </div>
          </div>
        </div>

        <div className="space-y-2.5 border-t border-[#EEF2F0] pt-4">
          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl bg-[#FAFBFB] border border-[#EEF2F0]">
            <div className="w-8 h-8 rounded-full bg-[#16A34A] text-white text-xs font-bold flex items-center justify-center shrink-0">
              {userName[0]?.toUpperCase() || "A"}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-[#0F291A] truncate">{userName}</div>
              <div className="text-[10px] text-[#6C8575] truncate">{userEmail}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Link
              href="/"
              className="flex items-center justify-center rounded-xl border border-[#E5EBE7] py-1.5 text-[11px] font-semibold text-[#3F5C4A] hover:border-[#16A34A]"
            >
              Public App
            </Link>
            <button
              onClick={handleSignOut}
              className="flex items-center justify-center gap-1 rounded-xl border border-[#E5EBE7] py-1.5 text-[11px] font-semibold text-[#4A6355] hover:border-red-300 hover:text-red-600"
            >
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col lg:pl-64">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-[#E5E9E7] px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 flex-1 max-w-md rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3.5 py-2">
            <Search className="w-4 h-4 text-[#7A9184] shrink-0" />
            <input
              type="text"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search jobs, scholarships, or users..."
              className="w-full bg-transparent text-xs outline-none placeholder:text-[#7A9184]"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => loadTabData(tab, true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-semibold text-[#3F5C4A] hover:border-[#16A34A] transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingTab ? "animate-spin text-[#16A34A]" : ""}`} />
              {syncingTab ? "Syncing..." : "Refresh"}
            </button>

            {backgroundScraping && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-xs font-bold">
                <Loader className="w-3.5 h-3.5 animate-spin" />
                Scraping in background
              </span>
            )}

            <button
              onClick={() => setTab("reports")}
              aria-label="Open Reports"
              className="relative w-9 h-9 rounded-full border border-[#E5E9E7] bg-white flex items-center justify-center hover:border-[#16A34A]"
            >
              <Bell className="w-4 h-4 text-[#4A6355]" />
              {(overview?.counts.openReports ?? 0) > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {overview?.counts.openReports}
                </span>
              )}
            </button>

            <button
              onClick={() => setTab("settings")}
              className="flex items-center gap-2.5 pl-1 pr-3 py-1 rounded-full border border-[#E5E9E7] bg-white hover:border-[#16A34A]"
            >
              <div className="w-7 h-7 rounded-full bg-[#16A34A] text-white text-xs font-bold flex items-center justify-center">
                {userName[0]?.toUpperCase() || "A"}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-bold leading-none">{userName}</p>
                <p className="text-[10px] text-[#6C947B]">Admin</p>
              </div>
            </button>
          </div>
        </header>

        {/* Mobile Nav Strip */}
        <div className="lg:hidden flex gap-1.5 overflow-x-auto no-scrollbar bg-white border-b border-[#E5E9E7] px-4 py-2.5">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold ${
                tab === item.key
                  ? "bg-[#DCFCE7] text-[#15803D] font-bold"
                  : "bg-[#F4F6F5] text-[#4A6355]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Workspace Body */}
        <main className="p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* OVERVIEW */}
          {tab === "overview" && overview && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#4A6355]">
                    Welcome back, {userName}
                  </p>
                  <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#0F291A]">
                    Overview
                  </h1>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTab("audits")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E5E9E7] px-4 py-2 text-xs font-semibold hover:border-[#16A34A]"
                  >
                    <Activity className="w-3.5 h-3.5 text-[#16A34A]" />
                    View Audits
                  </button>
                  <button
                    onClick={() => triggerBackgroundScrape()}
                    disabled={backgroundScraping}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] text-white px-4 py-2 text-xs font-bold hover:bg-[#15803D] disabled:opacity-60"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Run Scrapers
                  </button>
                </div>
              </div>

              {/* 4 KPI Cards (1-1 with reference) */}
              <KpiCardRow
                items={[
                  {
                    label: "Active Jobs",
                    value: overview.counts.jobsTotal,
                    sublabel: `${overview.counts.jobsHidden} hidden moderated`,
                    icon: <Briefcase className="w-4 h-4" />,
                  },
                  {
                    label: "Scholarships",
                    value: overview.counts.scholarshipsTotal,
                    sublabel: "Verified active awards",
                    icon: <GraduationCap className="w-4 h-4" />,
                  },
                  {
                    label: "Scraper Coverage",
                    value: `${automationPct}%`,
                    sublabel: `${overview.counts.sourcesEnabled} of ${overview.counts.sourcesTotal} sources enabled`,
                    icon: <Globe className="w-4 h-4" />,
                  },
                  {
                    label: "Open Reports",
                    value: overview.counts.openReports,
                    sublabel: `${overview.problemRuns.length} scrape alerts · ${overview.counts.contentCount} guides`,
                    icon: <ShieldAlert className="w-4 h-4" />,
                    iconBg: "bg-amber-50 text-amber-600",
                  },
                ]}
              />

              {/* Tasker-style Quick Actions & Live Feed */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 rounded-2xl bg-white border border-[#E8ECEA] p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display font-bold text-sm text-[#0F291A]">
                        Recent Scrape Activity
                      </h2>
                      <p className="text-[11px] text-[#6C8575]">
                        Latest automated and manual source runs across Malawi portals
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTab("sources")}
                        className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3F5C4A] hover:border-[#16A34A]"
                      >
                        Manage Sources
                      </button>
                      <Link
                        href="/admin/audits"
                        className="text-xs font-semibold text-[#16A34A] hover:underline"
                      >
                        Full Audit Log →
                      </Link>
                    </div>
                  </div>
                  {overview.recentRuns.length === 0 ? (
                    <p className="text-xs text-[#6C8575] py-4">
                      No scrape runs recorded yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-[#EEF2F0]">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#FAFBFB] border-b border-[#EEF2F0] text-[10px] font-semibold uppercase tracking-wider text-[#6C8575]">
                          <tr>
                            <th className="py-2.5 px-3.5">Source</th>
                            <th className="py-2.5 px-3.5">Result</th>
                            <th className="py-2.5 px-3.5">Status</th>
                            <th className="py-2.5 px-3.5 text-right">Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF2F0]">
                          {overview.recentRuns.slice(0, 6).map((run) => (
                            <tr key={run.id} className="hover:bg-[#F8FAF9]">
                              <td className="py-2.5 px-3.5 font-semibold text-[#0F291A]">
                                {run.source?.name ?? "Batch Run"}
                              </td>
                              <td className="py-2.5 px-3.5 text-[#4A6355] truncate max-w-[220px]">
                                {run.errorMessage
                                  ? run.errorMessage
                                  : `${run.itemsFound} found · ${run.itemsCreated} new · ${run.itemsUpdated} updated`}
                              </td>
                              <td className="py-2.5 px-3.5">
                                <span
                                  className={`inline-flex items-center gap-1.5 font-semibold capitalize ${
                                    run.status === "success"
                                      ? "text-[#15803D]"
                                      : run.status === "failed"
                                        ? "text-red-600"
                                        : "text-amber-700"
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      run.status === "success"
                                        ? "bg-[#16A34A]"
                                        : run.status === "failed"
                                          ? "bg-red-600"
                                          : "bg-amber-500"
                                    }`}
                                  />
                                  {run.status}
                                </span>
                              </td>
                              <td className="py-2.5 px-3.5 text-right font-mono text-[11px] text-[#6C8575] tabular-nums">
                                {new Date(run.createdAt).toLocaleDateString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl bg-white border border-[#E8ECEA] p-5 space-y-4">
                    <div>
                      <h2 className="font-display font-bold text-sm text-[#0F291A]">
                        Workspace Breakdown
                      </h2>
                      <p className="text-[11px] text-[#6C8575]">
                        Live distribution across Aven Malawi
                      </p>
                    </div>
                    <div className="space-y-3 text-xs">
                      {[
                        {
                          label: "Approved Jobs",
                          count: overview.counts.jobsTotal,
                          total: Math.max(1, overview.counts.jobsTotal + overview.counts.jobsHidden),
                          color: "bg-[#16A34A]",
                        },
                        {
                          label: "Scholarships",
                          count: overview.counts.scholarshipsTotal,
                          total: Math.max(1, overview.counts.scholarshipsTotal + 10),
                          color: "bg-[#15803D]",
                        },
                        {
                          label: "Enabled Scrapers",
                          count: overview.counts.sourcesEnabled,
                          total: Math.max(1, overview.counts.sourcesTotal),
                          color: "bg-[#22C55E]",
                        },
                        {
                          label: "Templates & Guides",
                          count: overview.counts.contentCount,
                          total: Math.max(1, overview.counts.contentCount + 5),
                          color: "bg-[#4ADE80]",
                        },
                      ].map((row) => {
                        const pct = Math.min(100, Math.round((row.count / row.total) * 100));
                        return (
                          <div key={row.label} className="space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="font-medium text-[#3F5C4A]">{row.label}</span>
                              <span className="font-mono font-semibold text-[#0F291A] tabular-nums">
                                {row.count}
                              </span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[#EEF2F0] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${row.color}`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white border border-[#E8ECEA] p-5 space-y-3">
                    <h2 className="font-display font-bold text-sm text-[#0F291A]">
                      Quick Actions
                    </h2>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setTab("jobs");
                          setAddDrawer("job");
                        }}
                        className="rounded-xl border border-[#E5EBE7] bg-[#FAFBFB] px-3 py-2 font-semibold text-[#0F291A] hover:border-[#16A34A] text-left"
                      >
                        + Post Job
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTab("scholarships");
                          setAddDrawer("scholarship");
                        }}
                        className="rounded-xl border border-[#E5EBE7] bg-[#FAFBFB] px-3 py-2 font-semibold text-[#0F291A] hover:border-[#16A34A] text-left"
                      >
                        + Scholarship
                      </button>
                      <button
                        type="button"
                        onClick={runJobCleanup}
                        className="rounded-xl border border-[#E5EBE7] bg-[#FAFBFB] px-3 py-2 font-semibold text-[#0F291A] hover:border-[#16A34A] text-left"
                      >
                        Prune Old Jobs
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab("reports")}
                        className="rounded-xl border border-[#E5EBE7] bg-[#FAFBFB] px-3 py-2 font-semibold text-[#0F291A] hover:border-[#16A34A] text-left"
                      >
                        Review Reports
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Problem Runs Table */}
              <div className="rounded-2xl bg-white border border-[#E5E9E7] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-[family-name:var(--font-dm-sans)] font-bold text-base">
                    Scrape Attention Needed
                  </h2>
                  <Link
                    href="/admin/audits"
                    className="text-xs font-bold text-[#16A34A] hover:underline"
                  >
                    Full Audit Log →
                  </Link>
                </div>
                {overview.problemRuns.length === 0 ? (
                  <p className="text-xs text-[#6C947B]">
                    No failed or empty scrape runs logged.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E5E9E7] text-xs">
                    {overview.problemRuns.slice(0, 6).map((run) => (
                      <div
                        key={run.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <span className="font-bold">
                            {run.source?.name ?? "Batch"}
                          </span>{" "}
                          <span
                            className={`ml-2 text-[11px] font-semibold capitalize ${
                              run.status === "failed"
                                ? "text-red-600"
                                : "text-amber-700"
                            }`}
                          >
                            · {run.status}
                          </span>
                          {run.errorMessage && (
                            <p className="text-[#6C947B] truncate mt-0.5">
                              {run.errorMessage}
                            </p>
                          )}
                        </div>
                        <span className="text-[#6C947B] shrink-0">
                          {new Date(run.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* JOBS */}
          {tab === "jobs" && (
            <div className="space-y-5">
              <KpiCardRow
                items={[
                  {
                    label: "Total Jobs",
                    value: jobs.length,
                    sublabel: "Loaded in current view",
                    icon: <Briefcase className="w-4 h-4" />,
                  },
                  {
                    label: "Approved & Live",
                    value: jobs.filter((j) => j.status === "approved").length,
                    sublabel: "Visible to job seekers",
                    icon: <CheckCircle className="w-4 h-4" />,
                  },
                  {
                    label: "With Deadlines",
                    value: jobs.filter((j) => Boolean(j.deadline)).length,
                    sublabel: "Tracked for expiry & alerts",
                    icon: <Activity className="w-4 h-4" />,
                  },
                  {
                    label: "Hidden / Duplicates",
                    value: jobs.filter((j) => j.status === "hidden" || j.isDuplicate).length,
                    sublabel: "Moderated or flagged",
                    icon: <ShieldAlert className="w-4 h-4" />,
                    iconBg: "bg-amber-50 text-amber-600",
                  },
                ]}
              />

              <AdminTableCard
                title="Job Listings"
                subtitle="Click any row to inspect full requirements & contacts"
                rows={jobs.filter((j) => {
                  if (jobLevelFilter && (j.level || "Any") !== jobLevelFilter) return false;
                  if (jobSourceFilter && (j.source?.name || "Manual") !== jobSourceFilter) {
                    return false;
                  }
                  return true;
                })}
                loading={syncingTab}
                searchPlaceholder="Search jobs, companies..."
                getSearchText={(j) =>
                  `${j.title} ${j.company} ${j.district ?? ""} ${j.field ?? ""} ${j.source?.name ?? ""}`
                }
                filterLabel="All statuses"
                filterOptions={[
                  { label: "Approved", value: "approved" },
                  { label: "Hidden", value: "hidden" },
                ]}
                getFilterValue={(j) => j.status}
                onExportCsv={(filtered) =>
                  downloadCsv(
                    "aven-jobs.csv",
                    ["ID", "Title", "Company", "Field", "Level", "District", "Deadline", "Status"],
                    filtered.map((j) => [
                      j.id,
                      j.title,
                      j.company,
                      j.field || "General",
                      j.level || "Any",
                      j.district || "Malawi",
                      j.deadline ? new Date(j.deadline).toISOString().slice(0, 10) : "Open",
                      j.status,
                    ])
                  )
                }
                headerActions={
                  <>
                    <select
                      aria-label="Filter jobs by source"
                      value={jobSourceFilter}
                      onChange={(e) => setJobSourceFilter(e.target.value)}
                      className="rounded-xl border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3F5C4A] outline-none hover:border-[#16A34A]"
                    >
                      <option value="">All sources</option>
                      {Array.from(new Set(jobs.map((j) => j.source?.name || "Manual")))
                        .sort()
                        .map((src) => (
                          <option key={src} value={src}>
                            {src}
                          </option>
                        ))}
                    </select>
                    <select
                      aria-label="Filter jobs by level"
                      value={jobLevelFilter}
                      onChange={(e) => setJobLevelFilter(e.target.value)}
                      className="rounded-xl border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3F5C4A] outline-none hover:border-[#16A34A]"
                    >
                      <option value="">All levels</option>
                      {["JCE", "MSCE", "Certificate", "Diploma", "Bachelors", "Masters", "PhD", "Any"].map(
                        (lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        )
                      )}
                    </select>
                    <button
                      type="button"
                      onClick={runJobCleanup}
                      className="rounded-xl border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-semibold text-[#3F5C4A] hover:border-[#16A34A]"
                    >
                      Clean Duplicates &amp; &gt;30d
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddDrawer("job")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#15803D]"
                    >
                      <Plus className="w-4 h-4" /> Add Job
                    </button>
                  </>
                }
              columns={[
                { key: "role", label: "Role & Employer" },
                { key: "field", label: "Field & Level" },
                { key: "location", label: "Location" },
                { key: "fetched", label: "Fetched" },
                { key: "deadline", label: "Deadline" },
                { key: "status", label: "Status" },
                { key: "actions", label: "Actions", alignRight: true },
              ]}
              renderRow={(job) => {
                const logo = getOrganisationLogo(job.company, job.sourceUrl);
                return (
                  <tr
                    key={job.id}
                    onClick={() => setDrawerItem({ kind: "job", item: job })}
                    className="cursor-pointer transition hover:bg-[#F8FAF9]"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={logo.src}
                          alt={job.company}
                          className="h-9 w-9 shrink-0 rounded-xl border border-[#EEF2F0] object-contain p-0.5 bg-white"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0F291A] truncate max-w-[260px]">
                            {job.title}
                          </div>
                          <div className="text-[11px] text-[#6C8575]">
                            {job.company}
                            {job.isDuplicate ? " · Duplicate" : ""}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#3F5C4A]">
                      <div className="font-medium">{job.field || "General"}</div>
                      <div className="text-[11px] text-[#6C8575]">{job.level || "Any level"}</div>
                    </td>
                    <td className="py-3.5 px-4 text-[#3F5C4A]">
                      {job.district || "Malawi"}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-[#6C8575] whitespace-nowrap tabular-nums">
                      {job.createdAt
                        ? new Date(job.createdAt).toLocaleString("en-GB", {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "—"}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-[#6C8575] tabular-nums">
                      {job.deadline ? new Date(job.deadline).toLocaleDateString() : "Open"}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold capitalize ${
                          job.status === "approved" ? "text-[#15803D]" : "text-[#6C8575]"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            job.status === "approved" ? "bg-[#16A34A]" : "bg-[#9CA3AF]"
                          }`}
                        />
                        {job.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDrawerItem({ kind: "job", item: job });
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E5EBE7] bg-white px-2.5 text-[11px] font-semibold text-[#15803D] hover:border-[#16A34A]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleJobStatus(
                              job.id,
                              job.status === "hidden" ? "approved" : "hidden"
                            );
                          }}
                          className="inline-flex h-7 items-center rounded-lg border border-[#E5EBE7] bg-white px-2.5 text-[11px] font-semibold text-[#3F5C4A] hover:border-[#16A34A]"
                        >
                          {job.status === "hidden" ? "Approve" : "Hide"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }}
            />
            </div>
          )}

          {/* SCHOLARSHIPS */}
          {tab === "scholarships" && (
            <div className="space-y-5">
              <KpiCardRow
                items={[
                  {
                    label: "Total Scholarships",
                    value: scholarships.length,
                    sublabel: "Loaded in current view",
                    icon: <GraduationCap className="w-4 h-4" />,
                  },
                  {
                    label: "Approved & Live",
                    value: scholarships.filter((s) => s.status === "approved").length,
                    sublabel: "Visible to applicants",
                    icon: <CheckCircle className="w-4 h-4" />,
                  },
                  {
                    label: "With Deadlines",
                    value: scholarships.filter((s) => Boolean(s.deadline)).length,
                    sublabel: "Tracked for 30d/7d reminders",
                    icon: <Activity className="w-4 h-4" />,
                  },
                  {
                    label: "Hidden",
                    value: scholarships.filter((s) => s.status === "hidden").length,
                    sublabel: "Paused or moderated",
                    icon: <ShieldAlert className="w-4 h-4" />,
                    iconBg: "bg-amber-50 text-amber-600",
                  },
                ]}
              />

              <AdminTableCard
                title="Scholarships"
              subtitle="Verified local & international awards"
              rows={
                schSourceFilter
                  ? scholarships.filter((s) => (s.source?.name || "Manual") === schSourceFilter)
                  : scholarships
              }
              loading={syncingTab}
              searchPlaceholder="Search scholarships, country..."
              getSearchText={(s) =>
                `${s.title} ${s.provider ?? ""} ${s.country ?? ""} ${s.funding ?? ""} ${s.source?.name ?? ""}`
              }
              filterLabel="All statuses"
              filterOptions={[
                { label: "Approved", value: "approved" },
                { label: "Hidden", value: "hidden" },
              ]}
              getFilterValue={(s) => s.status}
              onExportCsv={(filtered) =>
                downloadCsv(
                  "aven-scholarships.csv",
                  ["ID", "Title", "Provider", "Levels", "Country", "Funding", "Deadline", "Status"],
                  filtered.map((s) => [
                    s.id,
                    s.title,
                    s.provider || "Not confirmed",
                    s.levels?.join(" / ") || "Any",
                    s.country || "Not confirmed",
                    s.funding || "Not confirmed",
                    s.deadline ? new Date(s.deadline).toISOString().slice(0, 10) : "Not confirmed",
                    s.status,
                  ])
                )
              }
              headerActions={
                <>
                  <select
                    aria-label="Filter scholarships by source"
                    value={schSourceFilter}
                    onChange={(e) => setSchSourceFilter(e.target.value)}
                    className="rounded-xl border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3F5C4A] outline-none hover:border-[#16A34A]"
                  >
                    <option value="">All sources</option>
                    {Array.from(new Set(scholarships.map((s) => s.source?.name || "Manual")))
                      .sort()
                      .map((src) => (
                        <option key={src} value={src}>
                          {src}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setAddDrawer("scholarship")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#15803D]"
                  >
                    <Plus className="w-4 h-4" /> Add Scholarship
                  </button>
                </>
              }
              columns={[
                { key: "title", label: "Scholarship & Provider" },
                { key: "levels", label: "Levels" },
                { key: "country", label: "Country & Funding" },
                { key: "deadline", label: "Deadline" },
                { key: "status", label: "Status" },
                { key: "actions", label: "Actions", alignRight: true },
              ]}
              renderRow={(s) => (
                <tr
                  key={s.id}
                  onClick={() => setDrawerItem({ kind: "scholarship", item: s })}
                  className="cursor-pointer transition hover:bg-[#F8FAF9]"
                >
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-[#0F291A] truncate max-w-[260px]">
                      {s.title}
                    </div>
                    <div className="text-[11px] text-[#6C8575]">
                      {s.provider || "Provider not confirmed"}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-[#3F5C4A]">
                    {s.levels?.join(", ") || "Any level"}
                  </td>
                  <td className="py-3.5 px-4 text-[#3F5C4A]">
                    <div className="font-medium">{s.country || "Not confirmed"}</div>
                    <div className="text-[11px] text-[#6C8575] truncate max-w-[200px]">
                      {s.funding || "Funding not confirmed"}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-[11px] text-[#6C8575] tabular-nums">
                    {s.deadline ? new Date(s.deadline).toLocaleDateString() : "Not confirmed"}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold capitalize ${
                        s.status === "approved" ? "text-[#15803D]" : "text-[#6C8575]"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          s.status === "approved" ? "bg-[#16A34A]" : "bg-[#9CA3AF]"
                        }`}
                      />
                      {s.status}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDrawerItem({ kind: "scholarship", item: s });
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E5EBE7] bg-white px-2.5 text-[11px] font-semibold text-[#15803D] hover:border-[#16A34A]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleScholarshipStatus(
                            s.id,
                            s.status === "hidden" ? "approved" : "hidden"
                          );
                        }}
                        className="inline-flex h-7 items-center rounded-lg border border-[#E5EBE7] bg-white px-2.5 text-[11px] font-semibold text-[#3F5C4A] hover:border-[#16A34A]"
                      >
                        {s.status === "hidden" ? "Approve" : "Hide"}
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            />
            </div>
          )}

          {/* SOURCES & BACKGROUND SCRAPERS */}
          {tab === "sources" && (
            <div className="space-y-5">
              <KpiCardRow
                items={[
                  {
                    label: "Total Sources",
                    value: sources.length,
                    sublabel: "Configured job & scholarship sites",
                    icon: <Globe className="w-4 h-4" />,
                  },
                  {
                    label: "Approved",
                    value: sources.filter((s) => s.isApproved).length,
                    sublabel: "Cleared by admin",
                    icon: <CheckCircle className="w-4 h-4" />,
                  },
                  {
                    label: "Enabled",
                    value: sources.filter((s) => s.enabled).length,
                    sublabel: "Active in daily cron",
                    icon: <Play className="w-4 h-4" />,
                  },
                  {
                    label: "Failed Last Run",
                    value: sources.filter((s) => s.lastStatus === "failed").length,
                    sublabel: "Check Scrape Audits for logs",
                    icon: <ShieldAlert className="w-4 h-4" />,
                    iconBg: "bg-amber-50 text-amber-600",
                  },
                ]}
              />

              <AdminTableCard
                title="Sources & Scrapers"
                subtitle="Approvals update instantly; scrapers run in the background"
                rows={sources}
                loading={syncingTab}
                searchPlaceholder="Search source name, URL..."
                getSearchText={(src) => `${src.name} ${src.url} ${src.type}`}
                filterLabel="All statuses"
                filterOptions={[
                  { label: "Enabled", value: "enabled" },
                  { label: "Approved", value: "approved" },
                  { label: "Unapproved", value: "unapproved" },
                ]}
                getFilterValue={(src) =>
                  src.enabled ? "enabled" : src.isApproved ? "approved" : "unapproved"
                }
                headerActions={
                  <>
                    <button
                      type="button"
                      onClick={() => setTab("audits")}
                      className="rounded-xl border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-semibold text-[#3F5C4A] hover:border-[#16A34A]"
                    >
                      Scrape Audits
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddDrawer("source")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5EBE7] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F291A] hover:border-[#16A34A]"
                    >
                      <Plus className="w-4 h-4 text-[#16A34A]" /> Add Source
                    </button>
                    <button
                      disabled={backgroundScraping}
                      onClick={() => triggerBackgroundScrape()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${backgroundScraping ? "animate-spin" : ""}`}
                      />
                      Run All Enabled
                    </button>
                  </>
                }
                columns={[
                  { key: "source", label: "Source & URL" },
                  { key: "type", label: "Category" },
                  { key: "lastRun", label: "Last Run" },
                  { key: "controls", label: "Controls", alignRight: true },
                ]}
                renderRow={(src) => (
                  <tr
                    key={src.id}
                    onClick={() => setDrawerItem({ kind: "source", item: src })}
                    className="cursor-pointer transition hover:bg-[#F8FAF9]"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#0F291A]">{src.name}</div>
                      <div className="text-[11px] text-[#6C8575] truncate max-w-[300px]">
                        {src.url}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 capitalize text-[#3F5C4A]">{src.type}</td>
                    <td className="py-3.5 px-4">
                      {src.lastStatus ? (
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold capitalize ${
                            src.lastStatus === "success"
                              ? "text-[#15803D]"
                              : src.lastStatus === "failed"
                                ? "text-red-600"
                                : "text-amber-700"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              src.lastStatus === "success"
                                ? "bg-[#16A34A]"
                                : src.lastStatus === "failed"
                                  ? "bg-red-600"
                                  : "bg-amber-500"
                            }`}
                          />
                          {src.lastStatus}
                        </span>
                      ) : (
                        <span className="text-[#6C8575]">Never</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDrawerItem({ kind: "source", item: src });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5EBE7] bg-white px-2 py-1 text-[11px] font-semibold text-[#15803D] hover:border-[#16A34A]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      <button
                        type="button"
                        disabled={!src.enabled || backgroundScraping}
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerBackgroundScrape(src.id, src.name);
                        }}
                        className="rounded-lg border border-[#E5EBE7] px-2.5 py-1 text-[11px] font-semibold disabled:opacity-40 hover:border-[#16A34A]"
                      >
                        Run
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSource(src.id, { isApproved: !src.isApproved });
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          src.isApproved
                            ? "bg-[#DCFCE7] text-[#15803D]"
                            : "bg-amber-50 text-amber-700 border border-amber-200"
                        }`}
                      >
                        {src.isApproved ? "Approved" : "Approve"}
                      </button>
                      <button
                        type="button"
                        disabled={!src.isApproved}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSource(src.id, { enabled: !src.enabled });
                        }}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-bold disabled:opacity-40 ${
                          src.enabled
                            ? "border border-[#E5E9E7] bg-white text-[#4A6355] hover:border-red-300 hover:text-red-600"
                            : "bg-[#16A34A] text-white hover:bg-[#15803D]"
                        }`}
                      >
                        {src.enabled ? "Disable" : "Enable"}
                      </button>
                    </td>
                  </tr>
                )}
              />
            </div>
          )}

          {/* USERS MANAGEMENT */}
          {tab === "users" && (
            <div className="space-y-5">
              <KpiCardRow
                items={[
                  {
                    label: "Total Users",
                    value: users.length,
                    sublabel: "Registered accounts",
                    icon: <Users className="w-4 h-4" />,
                  },
                  {
                    label: "Administrators",
                    value: users.filter((u) => u.role === "admin").length,
                    sublabel: "Full moderation access",
                    icon: <ShieldAlert className="w-4 h-4" />,
                  },
                  {
                    label: "Profiles Completed",
                    value: users.filter((u) => Boolean(u.profile?.level || u.profile?.field)).length,
                    sublabel: "Active job matching",
                    icon: <CheckCircle className="w-4 h-4" />,
                  },
                  {
                    label: "Saved Items",
                    value: users.reduce((acc, u) => acc + (u._count?.savedItems ?? 0), 0),
                    sublabel: "Tracked applications",
                    icon: <Briefcase className="w-4 h-4" />,
                  },
                ]}
              />

              <AdminTableCard
                title="System Users"
                subtitle="Create, edit, suspend, or remove accounts & matching profiles"
                rows={
                  userLevelFilter
                    ? users.filter((u) => (u.profile?.level || "") === userLevelFilter)
                    : users
                }
                loading={syncingTab}
                searchPlaceholder="Search name, email, skills, licence..."
                getSearchText={(u) =>
                  `${u.name} ${u.email} ${u.profile?.level ?? ""} ${u.profile?.district ?? ""} ${u.profile?.licence ?? ""} ${(u.profile?.skills ?? []).join(" ")}`
                }
                filterLabel="All statuses"
                filterOptions={[
                  { label: "Active Users", value: "active" },
                  { label: "Admins", value: "admin" },
                  { label: "Suspended", value: "suspended" },
                ]}
                getFilterValue={(u) =>
                  u.suspended ? "suspended" : u.role === "admin" ? "admin" : "active"
                }
                onExportCsv={(filtered) =>
                  downloadCsv(
                    "aven-users.csv",
                    ["ID", "Name", "Email", "Role", "Suspended", "Level", "Licence", "Skills", "District", "Saved"],
                    filtered.map((u) => [
                      u.id,
                      u.name,
                      u.email,
                      u.role,
                      u.suspended ? "Yes" : "No",
                      u.profile?.level || "Any",
                      u.profile?.licence || "None",
                      (u.profile?.skills ?? []).join("; "),
                      u.profile?.district || "Any",
                      u._count?.savedItems ?? 0,
                    ])
                  )
                }
                headerActions={
                  <>
                    <select
                      aria-label="Filter users by qualification level"
                      value={userLevelFilter}
                      onChange={(e) => setUserLevelFilter(e.target.value)}
                      className="rounded-xl border border-[#E5EBE7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3F5C4A] outline-none hover:border-[#16A34A]"
                    >
                      <option value="">All levels</option>
                      {["JCE", "MSCE", "Certificate", "Diploma", "Bachelors", "Masters", "PhD"].map(
                        (lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        )
                      )}
                    </select>
                    <button
                      type="button"
                      onClick={openCreateUserDrawer}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#15803D]"
                    >
                      <Plus className="w-4 h-4" /> Add User
                    </button>
                  </>
                }
                columns={[
                  { key: "user", label: "User" },
                  { key: "profile", label: "Level & Licence / Skills" },
                  { key: "saved", label: "Saved" },
                  { key: "role", label: "Role & Status" },
                  { key: "actions", label: "Actions", alignRight: true },
                ]}
                renderRow={(u) => (
                  <tr
                    key={u.id}
                    onClick={() => setDrawerItem({ kind: "user", item: u })}
                    className="cursor-pointer transition hover:bg-[#F8FAF9]"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#0F291A]">{u.name}</div>
                      <div className="font-mono text-[11px] text-[#6C8575]">{u.email}</div>
                    </td>
                    <td className="py-3.5 px-4 text-[#3F5C4A]">
                      <div>
                        {u.profile?.level || "Any"} · {u.profile?.district || "Any district"}
                      </div>
                      {(u.profile?.licence || (u.profile?.skills?.length ?? 0) > 0) && (
                        <div className="text-[11px] text-[#6C8575] truncate max-w-[220px]">
                          {[u.profile?.licence, ...(u.profile?.skills ?? [])]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-semibold tabular-nums">
                      {u._count?.savedItems ?? 0}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            u.suspended
                              ? "bg-red-600"
                              : u.role === "admin"
                                ? "bg-[#16A34A]"
                                : "bg-[#9CA3AF]"
                          }`}
                        />
                        <span
                          className={`text-xs font-semibold capitalize ${
                            u.suspended
                              ? "text-red-600"
                              : u.role === "admin"
                                ? "text-[#15803D]"
                                : "text-[#4A6355]"
                          }`}
                        >
                          {u.suspended ? "Suspended" : u.role}
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDrawerItem({ kind: "user", item: u });
                          }}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#E5EBE7] bg-white px-2.5 text-[11px] font-semibold text-[#15803D] hover:border-[#16A34A]"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditUserDrawer(u);
                          }}
                          className="inline-flex h-7 items-center rounded-lg border border-[#E5EBE7] bg-white px-2.5 text-[11px] font-semibold text-[#0F291A] hover:border-[#16A34A]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleUserSuspended(u);
                          }}
                          className={`inline-flex h-7 items-center rounded-lg border px-2.5 text-[11px] font-semibold ${
                            u.suspended
                              ? "border-[#BBF7D0] bg-[#ECFDF5] text-[#15803D]"
                              : "border-amber-200 bg-white text-amber-700 hover:border-amber-400"
                          }`}
                        >
                          {u.suspended ? "Activate" : "Suspend"}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteUser(u);
                          }}
                          className="inline-flex h-7 items-center rounded-lg border border-red-200 bg-white px-2 text-[11px] font-semibold text-red-600 hover:bg-red-50"
                          aria-label="Remove user"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              />
            </div>
          )}

          {/* TEMPLATES & CONTENT */}
          {tab === "content" && (
            <div className="space-y-5">
              <KpiCardRow
                items={[
                  {
                    label: "Total Resources",
                    value: contentItems.length,
                    sublabel: "Templates & career guides",
                    icon: <BookOpen className="w-4 h-4" />,
                  },
                  {
                    label: "CV & Cover Letters",
                    value: contentItems.filter((c) =>
                      c.type === "cv_template" || c.type === "cover_letter_template"
                    ).length,
                    sublabel: "Downloadable templates",
                    icon: <FileUp className="w-4 h-4" />,
                  },
                  {
                    label: "Guides & Checklists",
                    value: contentItems.filter((c) =>
                      c.type === "guide" || c.type === "checklist"
                    ).length,
                    sublabel: "Interview & prep articles",
                    icon: <CheckCircle className="w-4 h-4" />,
                  },
                  {
                    label: "With File Uploads",
                    value: contentItems.filter((c) => Boolean(c.fileUrl)).length,
                    sublabel: "Attached PDF / DOCX",
                    icon: <Activity className="w-4 h-4" />,
                  },
                ]}
              />

              <AdminTableCard
                title="Templates & Guides"
                subtitle="Downloadable CV templates & career resources"
                rows={contentItems}
                loading={syncingTab}
                searchPlaceholder="Search title, slug, type..."
                getSearchText={(item) => `${item.title} ${item.slug} ${item.type}`}
                filterLabel="All types"
                filterOptions={[
                  { label: "CV Template", value: "cv_template" },
                  { label: "Cover Letter", value: "cover_letter_template" },
                  { label: "Guide", value: "guide" },
                  { label: "Checklist", value: "checklist" },
                  { label: "Scam Alert", value: "scam_alert" },
                ]}
                getFilterValue={(item) => item.type}
                headerActions={
                  <button
                    type="button"
                    onClick={() => setAddDrawer("content")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#15803D]"
                  >
                    <FileUp className="w-4 h-4" /> Add / Upload Template
                  </button>
                }
                columns={[
                  { key: "title", label: "Title & Slug" },
                  { key: "type", label: "Type" },
                  { key: "file", label: "Attachment" },
                  { key: "actions", label: "Actions", alignRight: true },
                ]}
                renderRow={(item) => (
                  <tr
                    key={item.id}
                    onClick={() => setDrawerItem({ kind: "content", item })}
                    className="cursor-pointer transition hover:bg-[#F8FAF9]"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#0F291A] truncate max-w-[300px]">
                        {item.title}
                      </div>
                      <div className="font-mono text-[11px] text-[#6C8575]">
                        /{item.slug}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#3F5C4A]">{item.type}</td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-[#6C8575]">
                      {item.fileUrl ? item.fileFormat?.toUpperCase() || "FILE" : "Text only"}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDrawerItem({ kind: "content", item });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#15803D] hover:border-[#16A34A]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteContent(item.id);
                        }}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 align-middle"
                        aria-label="Delete content"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                )}
              />
            </div>
          )}

          {/* REPORTS (1-1 with Reference KPI + Table Layout) */}
          {tab === "reports" && (
            <div className="space-y-5">
              <KpiCardRow
                items={[
                  {
                    label: "Total Reports",
                    value: reports.length,
                    sublabel: "All submitted moderation flags",
                    icon: <Flag className="w-4 h-4" />,
                  },
                  {
                    label: "Open Queue",
                    value: reports.filter((r) => r.status === "open").length,
                    sublabel: "Awaiting admin review",
                    icon: <ShieldAlert className="w-4 h-4" />,
                    iconBg: "bg-amber-50 text-amber-600",
                  },
                  {
                    label: "Resolved",
                    value: reports.filter((r) => r.status === "resolved").length,
                    sublabel: "Listings hidden & resolved",
                    icon: <CheckCircle className="w-4 h-4" />,
                  },
                  {
                    label: "Dismissed",
                    value: reports.filter((r) => r.status === "dismissed").length,
                    sublabel: "Cleared after verification",
                    icon: <Activity className="w-4 h-4" />,
                    iconBg: "bg-slate-100 text-slate-600",
                  },
                ]}
              />

              <AdminTableCard
                title="Listing Reports"
                subtitle="User-submitted moderation & scam alerts"
                rows={reports}
                loading={syncingTab}
                searchPlaceholder="Search reason, listing..."
                getSearchText={(r) =>
                  `${r.reason} ${r.job?.title ?? ""} ${r.scholarship?.title ?? ""} ${r.details ?? ""}`
                }
                filterLabel="All statuses"
                filterOptions={[
                  { label: "Open", value: "open" },
                  { label: "Resolved", value: "resolved" },
                  { label: "Dismissed", value: "dismissed" },
                ]}
                getFilterValue={(r) => r.status}
                onExportCsv={(filtered) =>
                  downloadCsv(
                    "aven-reports.csv",
                    ["ID", "Reason", "Listing", "Type", "Status", "Created"],
                    filtered.map((r) => [
                      r.id,
                      r.reason,
                      r.job?.title || r.scholarship?.title || r.itemType,
                      r.itemType,
                      r.status,
                      new Date(r.createdAt).toISOString(),
                    ])
                  )
                }
                columns={[
                  { key: "id", label: "Report ID" },
                  { key: "reason", label: "Reason & Listing" },
                  { key: "type", label: "Type" },
                  { key: "date", label: "Submitted" },
                  { key: "status", label: "Status" },
                  { key: "actions", label: "Actions", alignRight: true },
                ]}
                renderRow={(r) => (
                  <tr
                    key={r.id}
                    onClick={() => setDrawerItem({ kind: "report", item: r })}
                    className="cursor-pointer transition hover:bg-[#F8FAF9]"
                  >
                    <td className="py-3.5 px-4 font-mono text-[11px] font-semibold text-[#16A34A]">
                      {r.id.slice(0, 8)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#0F291A]">{r.reason}</div>
                      <div className="text-[11px] text-[#6C8575] truncate max-w-[300px]">
                        {r.job?.title || r.scholarship?.title || r.itemType}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 capitalize text-[#3F5C4A]">
                      {r.itemType}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-[#6C8575] tabular-nums">
                      {new Date(r.createdAt).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold capitalize ${
                          r.status === "open"
                            ? "text-amber-700"
                            : r.status === "resolved"
                              ? "text-[#15803D]"
                              : "text-[#6C8575]"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            r.status === "open"
                              ? "bg-amber-500"
                              : r.status === "resolved"
                                ? "bg-[#16A34A]"
                                : "bg-[#9CA3AF]"
                          }`}
                        />
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDrawerItem({ kind: "report", item: r });
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#15803D] hover:border-[#16A34A]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View
                      </button>
                      {r.status === "open" && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateReport(r.id, "resolved", true);
                            }}
                            className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            Hide &amp; Resolve
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateReport(r.id, "dismissed", false);
                            }}
                            className="rounded-lg border border-[#E5EBE7] px-2.5 py-1 text-[11px] font-semibold"
                          >
                            Dismiss
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteReport(r.id);
                        }}
                        className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-100"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                )}
              />
            </div>
          )}

          {/* SCRAPE AUDITS (Integrated in Dashboard) */}
          {tab === "audits" && (
            <div className="space-y-5">
              <KpiCardRow
                items={[
                  {
                    label: "Total Runs",
                    value: auditRuns.length,
                    sublabel: "Recent scrape executions",
                    icon: <Activity className="w-4 h-4" />,
                  },
                  {
                    label: "Successful",
                    value: auditRuns.filter((r) => r.status === "success").length,
                    sublabel: "Completed cleanly",
                    icon: <CheckCircle className="w-4 h-4" />,
                  },
                  {
                    label: "Empty / Warnings",
                    value: auditRuns.filter((r) => r.status === "empty").length,
                    sublabel: "Returned 0 listings",
                    icon: <ShieldAlert className="w-4 h-4" />,
                    iconBg: "bg-amber-50 text-amber-600",
                  },
                  {
                    label: "Failed",
                    value: auditRuns.filter((r) => r.status === "failed").length,
                    sublabel: "Requires attention",
                    icon: <ShieldAlert className="w-4 h-4" />,
                    iconBg: "bg-red-50 text-red-600",
                  },
                ]}
              />

              <AdminTableCard
                title="Scrape Audit Logs"
                subtitle="Inspect every scheduled or manual scraper run"
                rows={auditRuns}
                loading={syncingTab}
                searchPlaceholder="Search source or status..."
                getSearchText={(r) =>
                  `${r.source?.name ?? "Batch"} ${r.status} ${r.errorMessage ?? ""}`
                }
                filterLabel="All statuses"
                filterOptions={[
                  { label: "Success", value: "success" },
                  { label: "Empty", value: "empty" },
                  { label: "Failed", value: "failed" },
                ]}
                getFilterValue={(r) => r.status}
                headerActions={
                  <button
                    type="button"
                    onClick={() => triggerBackgroundScrape()}
                    disabled={backgroundScraping}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#15803D] disabled:opacity-60"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Run All Enabled
                  </button>
                }
                columns={[
                  { key: "source", label: "Source" },
                  { key: "status", label: "Status" },
                  { key: "counts", label: "Found / Created / Updated" },
                  { key: "started", label: "Started" },
                  { key: "error", label: "Notes" },
                ]}
                renderRow={(run) => (
                  <tr key={run.id} className="hover:bg-[#F8FAF9]">
                    <td className="py-3.5 px-4 font-semibold text-[#0F291A]">
                      {run.source?.name ?? "Batch Scrape Run"}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold capitalize ${
                          run.status === "success"
                            ? "text-[#15803D]"
                            : run.status === "failed"
                              ? "text-red-600"
                              : "text-amber-700"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            run.status === "success"
                              ? "bg-[#16A34A]"
                              : run.status === "failed"
                                ? "bg-red-500"
                                : "bg-amber-500"
                          }`}
                        />
                        {run.status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#3F5C4A] tabular-nums">
                      {run.itemsFound} / {run.itemsCreated} / {run.itemsUpdated}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-[#6C8575] whitespace-nowrap tabular-nums">
                      {new Date(run.startedAt).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#6C8575] max-w-[260px] truncate">
                      {run.errorMessage || "—"}
                    </td>
                  </tr>
                )}
              />
            </div>
          )}

          {/* RULES & REFERENCE DATA */}
          {tab === "rules" && (
            <div className="space-y-5">
              <KpiCardRow
                items={[
                  {
                    label: "Career Fields",
                    value: fields.length,
                    sublabel: "Active matching taxonomy",
                    icon: <Sliders className="w-4 h-4" />,
                  },
                  {
                    label: "With Related Rules",
                    value: fields.filter((f) => (f.relatedFields?.length ?? 0) > 0).length,
                    sublabel: "Cross-field job suggestions",
                    icon: <CheckCircle className="w-4 h-4" />,
                  },
                  {
                    label: "Total Cross-Links",
                    value: fields.reduce(
                      (acc, f) => acc + (f.relatedFields?.length ?? 0),
                      0
                    ),
                    sublabel: "Related field mappings",
                    icon: <Activity className="w-4 h-4" />,
                  },
                  {
                    label: "Qualification Levels",
                    value: 7,
                    sublabel: "JCE through PhD",
                    icon: <GraduationCap className="w-4 h-4" />,
                  },
                ]}
              />

              <AdminTableCard
                title="Matching Rules & Career Fields"
                subtitle="Configure related fields used for job & scholarship matching"
                rows={fields}
                loading={syncingTab}
                pageSize={12}
                searchPlaceholder="Search career fields..."
                getSearchText={(f) => `${f.name} ${(f.relatedFields ?? []).join(" ")}`}
                columns={[
                  { key: "field", label: "Primary Field" },
                  { key: "related", label: "Related Fields" },
                  { key: "actions", label: "Edit", alignRight: true },
                ]}
                renderRow={(f) => (
                  <tr
                    key={f.id}
                    onClick={() => {
                      setEditingField(f);
                      setEditingRelated((f.relatedFields ?? []).join(", "));
                    }}
                    className="cursor-pointer transition hover:bg-[#F8FAF9]"
                  >
                    <td className="py-3.5 px-4 font-semibold text-[#0F291A]">
                      {f.name}
                    </td>
                    <td className="py-3.5 px-4 text-[#3F5C4A]">
                      <span>
                        {f.relatedFields?.length
                          ? f.relatedFields.join(", ")
                          : "None configured"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingField(f);
                          setEditingRelated((f.relatedFields ?? []).join(", "));
                        }}
                        className="rounded-lg border border-[#E5EBE7] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#15803D] hover:border-[#16A34A]"
                      >
                        Edit Rules
                      </button>
                    </td>
                  </tr>
                )}
              />
            </div>
          )}

          {/* SETTINGS */}
          {tab === "settings" && (
            <div className="space-y-5">
              <div>
                <h1 className="font-display text-xl font-extrabold text-[#0F291A]">
                  Admin Account, OTP &amp; Cron Settings
                </h1>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Admin Name & Email */}
                <form
                  onSubmit={saveAdminProfile}
                  className="rounded-2xl bg-white border border-[#E8ECEA] p-5 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-[#16A34A] text-white font-bold flex items-center justify-center">
                        {userName[0]?.toUpperCase() || "A"}
                      </div>
                      <div>
                        <h2 className="font-display font-bold text-sm text-[#0F291A]">
                          Admin Identity
                        </h2>
                        <p className="text-[11px] text-[#6C8575]">
                          Update your display name &amp; login email
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="rounded-xl border border-red-200 text-red-600 px-3 py-1.5 text-xs font-semibold hover:bg-red-50"
                    >
                      Sign out
                    </button>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4A6355] mb-1">
                        Full Name
                      </label>
                      <input
                        required
                        value={adminAccountForm.name}
                        onChange={(e) =>
                          setAdminAccountForm({ ...adminAccountForm, name: e.target.value })
                        }
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs outline-none focus:border-[#16A34A]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4A6355] mb-1">
                        Email Address
                      </label>
                      <input
                        required
                        type="email"
                        value={adminAccountForm.email}
                        onChange={(e) =>
                          setAdminAccountForm({ ...adminAccountForm, email: e.target.value })
                        }
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs outline-none focus:border-[#16A34A]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="rounded-xl bg-[#16A34A] text-white px-4 py-2 text-xs font-bold hover:bg-[#15803D]"
                  >
                    Save Name &amp; Email
                  </button>
                </form>

                {/* Change Admin Password */}
                <form
                  onSubmit={saveAdminPassword}
                  className="rounded-2xl bg-white border border-[#E8ECEA] p-5 space-y-3"
                >
                  <div>
                    <h2 className="font-display font-bold text-sm text-[#0F291A]">
                      Change Admin Password
                    </h2>
                    <p className="text-[11px] text-[#6C8575]">
                      Minimum 8 characters required
                    </p>
                  </div>
                  <input
                    required
                    type="password"
                    placeholder="Current password"
                    value={adminPwForm.currentPassword}
                    onChange={(e) =>
                      setAdminPwForm({ ...adminPwForm, currentPassword: e.target.value })
                    }
                    className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs outline-none focus:border-[#16A34A]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      minLength={8}
                      type="password"
                      placeholder="New password"
                      value={adminPwForm.newPassword}
                      onChange={(e) =>
                        setAdminPwForm({ ...adminPwForm, newPassword: e.target.value })
                      }
                      className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs outline-none focus:border-[#16A34A]"
                    />
                    <input
                      required
                      minLength={8}
                      type="password"
                      placeholder="Confirm password"
                      value={adminPwForm.confirmPassword}
                      onChange={(e) =>
                        setAdminPwForm({ ...adminPwForm, confirmPassword: e.target.value })
                      }
                      className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs outline-none focus:border-[#16A34A]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#16A34A] text-white px-4 py-2 text-xs font-bold hover:bg-[#15803D]"
                  >
                    Update Password
                  </button>
                </form>

                {/* Cron & Automation Settings */}
                <form
                  onSubmit={saveSystemSettings}
                  className="rounded-2xl bg-white border border-[#E8ECEA] p-5 space-y-3"
                >
                  <div>
                    <h2 className="font-display font-bold text-sm text-[#0F291A]">
                      Cron Search Schedule &amp; Scraper Rules
                    </h2>
                    <p className="text-[11px] text-[#6C8575]">
                      Configure automated scrape hours (UTC), expiry window &amp; limits
                    </p>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#4A6355] mb-1">
                        Daily Cron Search Times (UTC)
                      </label>
                      <input
                        required
                        value={systemSettings.cronHoursUtc}
                        onChange={(e) =>
                          setSystemSettings({ ...systemSettings, cronHoursUtc: e.target.value })
                        }
                        placeholder="04:00, 08:00, 12:00, 16:00"
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 font-mono text-xs outline-none focus:border-[#16A34A]"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4A6355] mb-1">
                          Expiry Pruning (days)
                        </label>
                        <input
                          type="number"
                          min={7}
                          max={365}
                          value={systemSettings.expiryDays}
                          onChange={(e) =>
                            setSystemSettings({
                              ...systemSettings,
                              expiryDays: Number.parseInt(e.target.value, 10) || 30,
                            })
                          }
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#4A6355] mb-1">
                          Max Jobs / Source
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={100}
                          value={systemSettings.maxJobsPerSource}
                          onChange={(e) =>
                            setSystemSettings({
                              ...systemSettings,
                              maxJobsPerSource: Number.parseInt(e.target.value, 10) || 30,
                            })
                          }
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-[#3F5C4A]">
                      <input
                        type="checkbox"
                        checked={systemSettings.cronEnabled}
                        onChange={(e) =>
                          setSystemSettings({ ...systemSettings, cronEnabled: e.target.checked })
                        }
                        className="accent-[#16A34A]"
                      />
                      Enable automated cron scraping
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[#3F5C4A]">
                      <input
                        type="checkbox"
                        checked={systemSettings.autoApproveComplete}
                        onChange={(e) =>
                          setSystemSettings({
                            ...systemSettings,
                            autoApproveComplete: e.target.checked,
                          })
                        }
                        className="accent-[#16A34A]"
                      />
                      Auto-approve complete scraped listings
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[#3F5C4A]">
                      <input
                        type="checkbox"
                        checked={systemSettings.requireEmailOtp}
                        onChange={(e) =>
                          setSystemSettings({
                            ...systemSettings,
                            requireEmailOtp: e.target.checked,
                          })
                        }
                        className="accent-[#16A34A]"
                      />
                      Require Email OTP verification on new signups
                    </label>
                  </div>

                  <button
                    type="submit"
                    className="rounded-xl bg-[#16A34A] text-white px-4 py-2 text-xs font-bold hover:bg-[#15803D]"
                  >
                    Save Cron &amp; System Settings
                  </button>
                </form>

                {/* Activate / Verify Admin Email OTP */}
                <div className="rounded-2xl bg-white border border-[#E8ECEA] p-5 space-y-3">
                  <div>
                    <h2 className="font-display font-bold text-sm text-[#0F291A]">
                      Email OTP Activation &amp; Verification
                    </h2>
                    <p className="text-[11px] text-[#6C8575]">
                      Send and verify a 6-digit OTP code for your admin email ({userEmail})
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={sendAdminOtp}
                      className="rounded-xl border border-[#E5EBE7] bg-[#FAFBFB] px-4 py-2 text-xs font-semibold text-[#0F291A] hover:border-[#16A34A]"
                    >
                      {adminOtpSent ? "Resend 6-Digit OTP" : "Send Verification OTP"}
                    </button>
                    <Link
                      href="/admin/audits"
                      className="rounded-xl border border-[#E5EBE7] px-4 py-2 text-xs font-semibold text-[#16A34A] hover:border-[#16A34A]"
                    >
                      Open Scrape Audits →
                    </Link>
                  </div>
                  {adminOtpSent && (
                    <form onSubmit={verifyAdminOtp} className="flex gap-2 pt-1">
                      <input
                        required
                        maxLength={6}
                        placeholder="Enter 6-digit OTP"
                        value={adminOtpCode}
                        onChange={(e) =>
                          setAdminOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                        }
                        className="flex-1 rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 font-mono text-xs tracking-widest outline-none focus:border-[#16A34A]"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-[#16A34A] text-white px-4 py-2 text-xs font-bold hover:bg-[#15803D]"
                      >
                        Verify OTP
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* 2-Section Table Detail Drawer */}
      <DetailDrawer
        open={Boolean(drawerItem)}
        onClose={() => setDrawerItem(null)}
        badge={drawerItem?.kind.toUpperCase()}
        title={
          drawerItem?.kind === "job"
            ? drawerItem.item.title
            : drawerItem?.kind === "scholarship"
              ? drawerItem.item.title
              : drawerItem?.kind === "source"
                ? drawerItem.item.name
                : drawerItem?.kind === "user"
                  ? drawerItem.item.name
                  : drawerItem?.kind === "content"
                    ? drawerItem.item.title
                    : drawerItem?.item.reason ?? "Details"
        }
        subtitle={
          drawerItem?.kind === "job"
            ? drawerItem.item.company
            : drawerItem?.kind === "scholarship"
              ? drawerItem.item.provider || "Provider not confirmed"
              : drawerItem?.kind === "source"
                ? drawerItem.item.url
                : drawerItem?.kind === "user"
                  ? drawerItem.item.email
                  : drawerItem?.kind === "content"
                    ? `/${drawerItem.item.slug}`
                    : drawerItem?.item.itemType
        }
        metaItems={
          drawerItem?.kind === "job"
            ? [
                { label: "Location", value: drawerItem.item.district || "Malawi" },
                { label: "Level", value: drawerItem.item.level || "Any" },
                { label: "Field", value: drawerItem.item.field || "General" },
                { label: "Status", value: drawerItem.item.status },
                {
                  label: "Deadline",
                  value: drawerItem.item.deadline
                    ? new Date(drawerItem.item.deadline).toLocaleDateString()
                    : "Not specified",
                  mono: true,
                },
                { label: "ID", value: drawerItem.item.id, mono: true },
              ]
            : drawerItem?.kind === "scholarship"
              ? [
                  { label: "Levels", value: drawerItem.item.levels?.join(", ") || "Any" },
                  { label: "Country", value: drawerItem.item.country || "Not confirmed" },
                  { label: "Funding", value: drawerItem.item.funding || "Not confirmed" },
                  { label: "Status", value: drawerItem.item.status },
                  {
                    label: "Deadline",
                    value: drawerItem.item.deadline
                      ? new Date(drawerItem.item.deadline).toLocaleDateString()
                      : "Not confirmed",
                    mono: true,
                  },
                  { label: "ID", value: drawerItem.item.id, mono: true },
                ]
              : drawerItem?.kind === "source"
                ? [
                    { label: "Type", value: drawerItem.item.type },
                    { label: "Approved", value: drawerItem.item.isApproved ? "Yes" : "No" },
                    { label: "Enabled", value: drawerItem.item.enabled ? "Yes" : "No" },
                    { label: "Last Status", value: drawerItem.item.lastStatus || "Never" },
                  ]
                : drawerItem?.kind === "user"
                  ? [
                      { label: "Role", value: drawerItem.item.role },
                      { label: "Level", value: drawerItem.item.profile?.level || "Not set" },
                      { label: "Field", value: drawerItem.item.profile?.field || "Not set" },
                      { label: "District", value: drawerItem.item.profile?.district || "Not set" },
                      { label: "Saved Items", value: drawerItem.item._count?.savedItems ?? 0, mono: true },
                      { label: "Reports", value: drawerItem.item._count?.reports ?? 0, mono: true },
                    ]
                  : drawerItem?.kind === "content"
                    ? [
                        { label: "Type", value: drawerItem.item.type },
                        { label: "Level", value: drawerItem.item.level || "All" },
                        { label: "Field", value: drawerItem.item.field || "All" },
                        { label: "File URL", value: drawerItem.item.fileUrl || "None", mono: true },
                      ]
                    : drawerItem?.kind === "report"
                      ? [
                          { label: "Status", value: drawerItem.item.status },
                          { label: "Item Type", value: drawerItem.item.itemType },
                          {
                            label: "Listing",
                            value:
                              drawerItem.item.job?.title ||
                              drawerItem.item.scholarship?.title ||
                              "—",
                          },
                          {
                            label: "Created",
                            value: new Date(drawerItem.item.createdAt).toLocaleString(),
                            mono: true,
                          },
                        ]
                      : undefined
        }
        hero={
          drawerItem?.kind === "job" ? (
            (() => {
              const logo = getOrganisationLogo(
                drawerItem.item.company,
                drawerItem.item.sourceUrl
              );
              return (
                <div className="space-y-4">
                  <div className="flex items-start gap-3.5">
                    <img
                      src={logo.src}
                      alt={drawerItem.item.company}
                      className="h-12 w-12 shrink-0 rounded-xl border border-[#EEF2F0] object-contain p-1 bg-white"
                    />
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-bold text-[#0F291A] leading-snug">
                        {drawerItem.item.title}
                      </h3>
                      <p className="mt-1 text-xs font-medium text-[#4A6355]">
                        {drawerItem.item.company} · {drawerItem.item.district || "Malawi"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#6C8575]">
                        {drawerItem.item.level || "Any level"} ·{" "}
                        {drawerItem.item.field || "General"} ·{" "}
                        {drawerItem.item.deadline
                          ? `Closes ${new Date(drawerItem.item.deadline).toLocaleDateString()}`
                          : "Open until filled"}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {drawerItem.item.applyUrl && (
                      <a
                        href={drawerItem.item.applyUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#15803D]"
                      >
                        Apply Now
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        toggleJobStatus(
                          drawerItem.item.id,
                          drawerItem.item.status === "hidden" ? "approved" : "hidden"
                        )
                      }
                      className="rounded-full border border-[#E5EBE7] bg-white px-4 py-1.5 text-xs font-semibold text-[#3F5C4A] hover:border-[#16A34A]"
                    >
                      {drawerItem.item.status === "hidden" ? "Approve Listing" : "Hide Listing"}
                    </button>
                  </div>
                </div>
              );
            })()
          ) : drawerItem?.kind === "scholarship" ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#EEF2F0] bg-[#ECFDF5] text-[#16A34A]">
                  <GraduationCap className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold text-[#0F291A] leading-snug">
                    {drawerItem.item.title}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-[#4A6355]">
                    {drawerItem.item.provider || "Provider not confirmed"} ·{" "}
                    {drawerItem.item.country || "Country not confirmed"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6C8575]">
                    {drawerItem.item.levels?.join(", ") || "Any level"} ·{" "}
                    {drawerItem.item.funding || "Funding not confirmed"}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {drawerItem.item.officialLink && (
                  <a
                    href={drawerItem.item.officialLink}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#16A34A] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#15803D]"
                  >
                    Official Link
                  </a>
                )}
                <button
                  type="button"
                  onClick={() =>
                    toggleScholarshipStatus(
                      drawerItem.item.id,
                      drawerItem.item.status === "hidden" ? "approved" : "hidden"
                    )
                  }
                  className="rounded-full border border-[#E5EBE7] bg-white px-4 py-1.5 text-xs font-semibold text-[#3F5C4A] hover:border-[#16A34A]"
                >
                  {drawerItem.item.status === "hidden" ? "Approve Award" : "Hide Award"}
                </button>
              </div>
            </div>
          ) : undefined
        }
        sections={
          drawerItem?.kind === "job"
            ? (() => {
                const parsed = parseJobContent({
                  description: drawerItem.item.description || "",
                  requirements: drawerItem.item.requirements,
                  applyUrl: drawerItem.item.applyUrl,
                  sourceUrl: drawerItem.item.sourceUrl,
                });
                const resultSections: Array<{
                  title: string;
                  subtitle?: string;
                  content: React.ReactNode;
                }> = [
                  {
                    title: "About the role",
                    content: (
                      <div className="space-y-3.5">
                        {parsed.metadata.length > 0 && (
                          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#EEF2F0] bg-[#FAFBFB] p-3">
                            {parsed.metadata.map((m) => (
                              <div key={m.label}>
                                <div className="text-[11px] text-[#6C8575]">{m.label}</div>
                                <div className="text-xs font-semibold text-[#0F291A]">
                                  {m.value}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                        {parsed.overview.length > 0 ? (
                          <div className="space-y-2.5 text-sm leading-relaxed text-[#1F3A2A]">
                            {parsed.overview.map((p, idx) => (
                              <p key={idx}>{p}</p>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-[#6C8575]">
                            No overview paragraphs provided.
                          </p>
                        )}
                      </div>
                    ),
                  },
                ];

                if (parsed.responsibilities.length > 0) {
                  resultSections.push({
                    title: "Key Responsibilities",
                    content: (
                      <ul className="list-disc pl-5 space-y-2 text-sm leading-relaxed text-[#1F3A2A]">
                        {parsed.responsibilities.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    ),
                  });
                }

                if (parsed.requirements.length > 0) {
                  resultSections.push({
                    title: "Minimum Requirements & Qualifications",
                    content: (
                      <ul className="list-disc pl-5 space-y-2 text-sm leading-relaxed text-[#1F3A2A]">
                        {parsed.requirements.map((req, idx) => (
                          <li key={idx}>{req}</li>
                        ))}
                      </ul>
                    ),
                  });
                }

                if (
                  parsed.howToApply.length > 0 ||
                  parsed.emails.length > 0 ||
                  parsed.phones.length > 0 ||
                  parsed.postalAddresses.length > 0 ||
                  drawerItem.item.applyUrl
                ) {
                  resultSections.push({
                    title: "How to Apply & Contact Details",
                    content: (
                      <div className="space-y-3 text-sm text-[#1F3A2A]">
                        {parsed.howToApply.map((line, idx) => (
                          <p key={idx}>{line}</p>
                        ))}
                        {(parsed.emails.length > 0 ||
                          parsed.phones.length > 0 ||
                          parsed.postalAddresses.length > 0) && (
                          <div className="rounded-xl border border-[#BBF7D0] bg-[#ECFDF5]/60 p-3.5 space-y-1 text-xs">
                            {parsed.emails.length > 0 && (
                              <div>
                                <span className="font-semibold text-[#15803D]">Email: </span>
                                {parsed.emails.join(", ")}
                              </div>
                            )}
                            {parsed.phones.length > 0 && (
                              <div>
                                <span className="font-semibold text-[#15803D]">Phone: </span>
                                {parsed.phones.join(", ")}
                              </div>
                            )}
                            {parsed.postalAddresses.length > 0 && (
                              <div>
                                <span className="font-semibold text-[#15803D]">Address: </span>
                                {parsed.postalAddresses.join(" | ")}
                              </div>
                            )}
                          </div>
                        )}
                        {drawerItem.item.applyUrl && (
                          <a
                            href={drawerItem.item.applyUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A34A] px-4 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
                          >
                            Open Application Portal
                          </a>
                        )}
                      </div>
                    ),
                  });
                }

                return resultSections;
              })()
            : drawerItem?.kind === "scholarship"
              ? [
                  {
                    title: "About this scholarship",
                    content: (
                      <p className="whitespace-pre-wrap">
                        {drawerItem.item.summary || "Not confirmed"}
                      </p>
                    ),
                  },
                  {
                    title: "Eligibility Criteria",
                    content: (
                      <p className="whitespace-pre-wrap">
                        {drawerItem.item.eligibility || "Not confirmed"}
                      </p>
                    ),
                  },
                  {
                    title: "Funding & Benefits",
                    content: (
                      <p className="whitespace-pre-wrap">
                        {drawerItem.item.funding || "Not confirmed"}
                      </p>
                    ),
                  },
                  {
                    title: "Required Documents",
                    content: (
                      <p className="whitespace-pre-wrap">
                        {drawerItem.item.documents || "Not confirmed"}
                      </p>
                    ),
                  },
                  {
                    title: "How to Apply",
                    content: (
                      <p className="whitespace-pre-wrap">
                        {drawerItem.item.howToApply || "Not confirmed"}
                      </p>
                    ),
                  },
                ]
              : drawerItem?.kind === "source"
                ? [
                    {
                      title: "Scraper Notes & Diagnostics",
                      content: (
                        <p className="whitespace-pre-wrap">
                          {drawerItem.item.notes || "No notes recorded for this source."}
                        </p>
                      ),
                    },
                  ]
                : drawerItem?.kind === "user"
                  ? [
                      {
                        title: "Account & Matching Summary",
                        content: (
                          <p>
                            Programme: {drawerItem.item.profile?.programme || "Not specified"} ·
                            Experience: {drawerItem.item.profile?.experienceYears ?? 0} yr(s)
                          </p>
                        ),
                      },
                    ]
                  : drawerItem?.kind === "content"
                    ? [
                        {
                          title: "Summary & Body",
                          content: (
                            <div className="space-y-2 whitespace-pre-wrap">
                              {drawerItem.item.summary && (
                                <p className="font-semibold text-[#0F291A]">
                                  {drawerItem.item.summary}
                                </p>
                              )}
                              <p>{drawerItem.item.body || "No body text."}</p>
                            </div>
                          ),
                        },
                      ]
                    : drawerItem?.kind === "report"
                      ? [
                          {
                            title: "Reporter Notes",
                            content: (
                              <p className="whitespace-pre-wrap">
                                {drawerItem.item.details || "No additional details provided."}
                              </p>
                            ),
                          },
                        ]
                      : undefined
        }
      />

      {/* Slide-Over Add Drawer (Jobs / Scholarships / Sources / Content) */}
      <DetailDrawer
        open={Boolean(addDrawer)}
        onClose={() => setAddDrawer(null)}
        badge="CREATE NEW"
        title={
          addDrawer === "job"
            ? "Add New Job"
            : addDrawer === "scholarship"
              ? "Add New Scholarship"
              : addDrawer === "source"
                ? "Add Scrape Source"
                : "Add / Upload Template or Guide"
        }
        sections={
          addDrawer === "job"
            ? [
                {
                  title: "Job Details & Description",
                  content: (
                    <form onSubmit={createJob} className="space-y-3">
                      <input
                        required
                        placeholder="Job title"
                        value={jobForm.title}
                        onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                      />
                      <input
                        required
                        placeholder="Company / Organization"
                        value={jobForm.company}
                        onChange={(e) => setJobForm({ ...jobForm, company: e.target.value })}
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          placeholder="Level (Bachelors)"
                          value={jobForm.level}
                          onChange={(e) => setJobForm({ ...jobForm, level: e.target.value })}
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                        />
                        <input
                          placeholder="District (Lilongwe)"
                          value={jobForm.district}
                          onChange={(e) => setJobForm({ ...jobForm, district: e.target.value })}
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                        />
                      </div>
                      <input
                        placeholder="Field (e.g. Accounting and Finance)"
                        value={jobForm.field}
                        onChange={(e) => setJobForm({ ...jobForm, field: e.target.value })}
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                      />
                      <input
                        type="date"
                        value={jobForm.deadline}
                        onChange={(e) => setJobForm({ ...jobForm, deadline: e.target.value })}
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                      />
                      <input
                        type="url"
                        placeholder="Apply URL (https://...)"
                        value={jobForm.applyUrl}
                        onChange={(e) => setJobForm({ ...jobForm, applyUrl: e.target.value })}
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                      />
                      <textarea
                        required
                        rows={5}
                        placeholder="Description, responsibilities, requirements, phone/email & how to apply..."
                        value={jobForm.description}
                        onChange={(e) =>
                          setJobForm({ ...jobForm, description: e.target.value })
                        }
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        className="w-full rounded-xl bg-[#16A34A] py-2.5 text-xs font-bold text-white hover:bg-[#15803D]"
                      >
                        Publish Job
                      </button>
                    </form>
                  ),
                },
              ]
            : addDrawer === "scholarship"
              ? [
                  {
                    title: "Scholarship Details & Eligibility",
                    content: (
                      <form onSubmit={createScholarship} className="space-y-2.5">
                        <input
                          required
                          placeholder="Title"
                          value={schForm.title}
                          onChange={(e) => setSchForm({ ...schForm, title: e.target.value })}
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                        />
                        <input
                          required
                          placeholder="Levels (e.g. Bachelors, Masters)"
                          value={schForm.levels}
                          onChange={(e) => setSchForm({ ...schForm, levels: e.target.value })}
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            placeholder="Provider"
                            value={schForm.provider}
                            onChange={(e) =>
                              setSchForm({ ...schForm, provider: e.target.value })
                            }
                            className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                          />
                          <input
                            placeholder="Country"
                            value={schForm.country}
                            onChange={(e) =>
                              setSchForm({ ...schForm, country: e.target.value })
                            }
                            className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                          />
                        </div>
                        <input
                          placeholder="Funding (e.g. Full tuition + stipend)"
                          value={schForm.funding}
                          onChange={(e) => setSchForm({ ...schForm, funding: e.target.value })}
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                        />
                        <input
                          type="date"
                          value={schForm.deadline}
                          onChange={(e) => setSchForm({ ...schForm, deadline: e.target.value })}
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                        />
                        <input
                          type="url"
                          placeholder="Official Link (https://...)"
                          value={schForm.officialLink}
                          onChange={(e) =>
                            setSchForm({ ...schForm, officialLink: e.target.value })
                          }
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                        />
                        <textarea
                          rows={2}
                          placeholder="Summary"
                          value={schForm.summary}
                          onChange={(e) => setSchForm({ ...schForm, summary: e.target.value })}
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                        />
                        <textarea
                          rows={2}
                          placeholder="Eligibility"
                          value={schForm.eligibility}
                          onChange={(e) =>
                            setSchForm({ ...schForm, eligibility: e.target.value })
                          }
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                        />
                        <textarea
                          rows={2}
                          placeholder="Required documents"
                          value={schForm.documents}
                          onChange={(e) =>
                            setSchForm({ ...schForm, documents: e.target.value })
                          }
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                        />
                        <textarea
                          rows={2}
                          placeholder="How to apply"
                          value={schForm.howToApply}
                          onChange={(e) =>
                            setSchForm({ ...schForm, howToApply: e.target.value })
                          }
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                        />
                        <button
                          type="submit"
                          className="w-full rounded-xl bg-[#16A34A] py-2.5 text-xs font-bold text-white hover:bg-[#15803D]"
                        >
                          Save Scholarship
                        </button>
                      </form>
                    ),
                  },
                ]
              : addDrawer === "source"
                ? [
                    {
                      title: "Source Configuration",
                      content: (
                        <form onSubmit={createSource} className="space-y-3">
                          <input
                            required
                            placeholder="Name (e.g. ESCOM Vacancies)"
                            value={sourceForm.name}
                            onChange={(e) => setSourceForm({ ...sourceForm, name: e.target.value })}
                            className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                          />
                          <input
                            required
                            type="url"
                            placeholder="URL (https://...)"
                            value={sourceForm.url}
                            onChange={(e) => setSourceForm({ ...sourceForm, url: e.target.value })}
                            className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                          />
                          <input
                            required
                            placeholder="Type (job board, government, scholarships)"
                            value={sourceForm.type}
                            onChange={(e) => setSourceForm({ ...sourceForm, type: e.target.value })}
                            className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                          />
                          <textarea
                            rows={3}
                            placeholder="Notes"
                            value={sourceForm.notes}
                            onChange={(e) => setSourceForm({ ...sourceForm, notes: e.target.value })}
                            className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                          />
                          <button
                            type="submit"
                            className="w-full rounded-xl bg-[#16A34A] py-2.5 text-xs font-bold text-white hover:bg-[#15803D]"
                          >
                            Add Source
                          </button>
                        </form>
                      ),
                    },
                  ]
                : addDrawer === "content"
                  ? [
                      {
                        title: "Template / Guide Content",
                        content: (
                          <form onSubmit={createContent} className="space-y-3">
                            <input
                              required
                              placeholder="Slug (e.g. cv-template-ict)"
                              value={contentForm.slug}
                              onChange={(e) =>
                                setContentForm({ ...contentForm, slug: e.target.value })
                              }
                              className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                            />
                            <select
                              value={contentForm.type}
                              onChange={(e) =>
                                setContentForm({ ...contentForm, type: e.target.value })
                              }
                              className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                            >
                              <option value="cv_template">CV Template</option>
                              <option value="cover_letter_template">Cover Letter Template</option>
                              <option value="guide">Career / Interview Guide</option>
                              <option value="checklist">Application Checklist</option>
                              <option value="scam_alert">Scam Alert</option>
                            </select>
                            <input
                              required
                              placeholder="Title"
                              value={contentForm.title}
                              onChange={(e) =>
                                setContentForm({ ...contentForm, title: e.target.value })
                              }
                              className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                            />
                            <input
                              required
                              placeholder="Short summary"
                              value={contentForm.summary}
                              onChange={(e) =>
                                setContentForm({ ...contentForm, summary: e.target.value })
                              }
                              className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                            />
                            <div className="rounded-xl border border-dashed border-[#16A34A]/50 bg-[#F0FDF4] p-3 space-y-1.5">
                              <label className="text-[11px] font-bold text-[#15803D] block">
                                Upload PDF / DOCX Template (max 4 MB)
                              </label>
                              <input
                                type="file"
                                accept=".pdf,.docx,.doc,.txt,.md"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handleTemplateUpload(f);
                                }}
                                className="w-full text-[11px]"
                              />
                              {uploadingFile && (
                                <p className="text-[11px] text-[#15803D] font-semibold">
                                  Uploading file...
                                </p>
                              )}
                              {contentForm.fileUrl && (
                                <p className="text-[11px] text-[#15803D] truncate">
                                  Attached: {contentForm.fileUrl}
                                </p>
                              )}
                            </div>
                            <textarea
                              required
                              rows={5}
                              placeholder="Body / template text..."
                              value={contentForm.body}
                              onChange={(e) =>
                                setContentForm({ ...contentForm, body: e.target.value })
                              }
                              className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5E9E7] px-3 py-2 text-xs"
                            />
                            <button
                              type="submit"
                              className="w-full rounded-xl bg-[#16A34A] py-2.5 text-xs font-bold text-white hover:bg-[#15803D]"
                            >
                              Save Content
                            </button>
                          </form>
                        ),
                      },
                    ]
                  : undefined
        }
      />

      {/* Slide-Over Edit Matching Rules Drawer */}
      <DetailDrawer
        open={Boolean(editingField)}
        onClose={() => setEditingField(null)}
        badge="MATCHING RULES"
        title={editingField?.name ?? "Edit Matching Rules"}
        subtitle="Configure related career fields for cross-matching jobs & scholarships"
        metaItems={
          editingField
            ? [
                { label: "Primary Field", value: editingField.name },
                {
                  label: "Current Links",
                  value: editingField.relatedFields?.length ?? 0,
                  mono: true,
                },
              ]
            : undefined
        }
        sections={
          editingField
            ? [
                {
                  title: "Related Fields",
                  subtitle: "Comma-separated field names that match alongside this field",
                  content: (
                    <div className="space-y-4">
                      <textarea
                        rows={4}
                        value={editingRelated}
                        onChange={(e) => setEditingRelated(e.target.value)}
                        placeholder="e.g. Transport and Logistics, General and Support, Hospitality and Domestic"
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2.5 text-xs outline-none focus:border-[#16A34A]"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        {fields
                          .filter((other) => other.id !== editingField.id)
                          .slice(0, 12)
                          .map((other) => (
                            <button
                              key={other.id}
                              type="button"
                              onClick={() => {
                                const current = editingRelated
                                  .split(",")
                                  .map((s) => s.trim())
                                  .filter(Boolean);
                                if (!current.includes(other.name)) {
                                  setEditingRelated([...current, other.name].join(", "));
                                }
                              }}
                              className="rounded-lg border border-[#E5EBE7] bg-[#FAFBFB] px-2.5 py-1 text-[11px] font-medium text-[#3F5C4A] hover:border-[#16A34A]"
                            >
                              + {other.name}
                            </button>
                          ))}
                      </div>
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => saveRelatedFields(editingField.id)}
                          className="flex-1 rounded-xl bg-[#16A34A] py-2.5 text-xs font-bold text-white hover:bg-[#15803D]"
                        >
                          Save Matching Rules
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingField(null)}
                          className="rounded-xl border border-[#E5EBE7] px-4 py-2.5 text-xs font-semibold text-[#3F5C4A]"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ),
                },
              ]
            : undefined
        }
      />

      {/* Slide-Over Create / Edit User Drawer */}
      <DetailDrawer
        open={Boolean(userDrawer)}
        onClose={() => setUserDrawer(null)}
        badge={userDrawer === "create" ? "CREATE USER" : "EDIT USER"}
        title={userDrawer === "create" ? "Add New User" : userForm.name || "Edit User"}
        subtitle={
          userDrawer === "create"
            ? "Create an account with qualification level, licence & skills"
            : userForm.email
        }
        sections={
          userDrawer
            ? [
                {
                  title: "Account & Matching Profile",
                  content: (
                    <form onSubmit={saveUserForm} className="space-y-3">
                      <input
                        required
                        placeholder="Full name"
                        value={userForm.name}
                        onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs"
                      />
                      <input
                        required
                        type="email"
                        placeholder="Email address"
                        value={userForm.email}
                        onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs"
                      />
                      {userDrawer === "create" && (
                        <input
                          required
                          minLength={8}
                          type="password"
                          placeholder="Initial password (min 8 chars)"
                          value={userForm.password}
                          onChange={(e) =>
                            setUserForm({ ...userForm, password: e.target.value })
                          }
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs"
                        />
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <select
                          value={userForm.role}
                          onChange={(e) =>
                            setUserForm({
                              ...userForm,
                              role: e.target.value === "admin" ? "admin" : "user",
                            })
                          }
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs"
                        >
                          <option value="user">User</option>
                          <option value="admin">Admin</option>
                        </select>
                        <select
                          value={userForm.level}
                          onChange={(e) => setUserForm({ ...userForm, level: e.target.value })}
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs"
                        >
                          <option value="">Any level</option>
                          {["JCE", "MSCE", "Certificate", "Diploma", "Bachelors", "Masters", "PhD"].map(
                            (l) => (
                              <option key={l} value={l}>
                                {l}
                              </option>
                            )
                          )}
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          placeholder="Career field"
                          value={userForm.field}
                          onChange={(e) => setUserForm({ ...userForm, field: e.target.value })}
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs"
                        />
                        <input
                          placeholder="District (e.g. Lilongwe)"
                          value={userForm.district}
                          onChange={(e) =>
                            setUserForm({ ...userForm, district: e.target.value })
                          }
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          placeholder="Licence (e.g. Class CE, NMCM)"
                          value={userForm.licence}
                          onChange={(e) =>
                            setUserForm({ ...userForm, licence: e.target.value })
                          }
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs"
                        />
                        <input
                          placeholder="Licence level (e.g. Grade 1)"
                          value={userForm.licenceLevel}
                          onChange={(e) =>
                            setUserForm({ ...userForm, licenceLevel: e.target.value })
                          }
                          className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs"
                        />
                      </div>
                      <textarea
                        rows={2}
                        placeholder="Skills (comma-separated, e.g. Driving, Excel, Accounting)"
                        value={userForm.skills}
                        onChange={(e) => setUserForm({ ...userForm, skills: e.target.value })}
                        className="w-full rounded-xl bg-[#F8FAFC] border border-[#E5EBE7] px-3 py-2 text-xs"
                      />
                      {userDrawer !== "create" && (
                        <label className="flex items-center gap-2 text-xs font-medium text-[#3F5C4A]">
                          <input
                            type="checkbox"
                            checked={userForm.suspended}
                            onChange={(e) =>
                              setUserForm({ ...userForm, suspended: e.target.checked })
                            }
                            className="accent-red-600"
                          />
                          Suspend this account
                        </label>
                      )}
                      <button
                        type="submit"
                        className="w-full rounded-xl bg-[#16A34A] py-2.5 text-xs font-bold text-white hover:bg-[#15803D]"
                      >
                        {userDrawer === "create" ? "Create User" : "Save Changes"}
                      </button>
                    </form>
                  ),
                },
              ]
            : undefined
        }
      />

      {/* Floating Background Toast Stack */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
          {toasts.map((t) => (
            <div
              key={t.id}
              className="pointer-events-auto rounded-2xl bg-white border border-[#E5E9E7] shadow-xl p-3.5 flex items-start gap-3"
            >
              {t.tone === "loading" ? (
                <Loader className="w-4 h-4 text-[#16A34A] animate-spin shrink-0 mt-0.5" />
              ) : t.tone === "success" ? (
                <CheckCircle className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold">{t.title}</p>
                {t.detail && (
                  <p className="text-[11px] text-[#4A6355] mt-0.5">{t.detail}</p>
                )}
              </div>
              <button
                onClick={() => dismissToast(t.id)}
                className="text-[#7A9184] hover:text-[#14532D]"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
