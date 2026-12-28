"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  HiOutlineBell as Bell,
  HiOutlineBookmark as Bookmark,
  HiOutlineBookOpen as BookOpen,
  HiOutlineBriefcase as Briefcase,
  HiOutlineCamera as Camera,
  HiOutlineCheckCircle as CheckCircle,
  HiOutlineChevronDown as ChevronDown,
  HiOutlineChevronRight as ChevronRight,
  HiOutlineDevicePhoneMobile as DevicePhoneMobile,
  HiOutlineArrowDownTray as DownloadTray,
  HiOutlineAcademicCap as GraduationCap,
  HiOutlineInformationCircle as InfoCircle,
  HiOutlineKey as Key,
  HiOutlineLockClosed as LockClosed,
  HiOutlineArrowRightStartOnRectangle as LogOut,
  HiOutlineMapPin as MapPin,
  HiOutlineShieldCheck as ShieldCheck,
  HiOutlineAdjustmentsHorizontal as SlidersHorizontal,
  HiOutlineTrash as Trash2,
  HiOutlineXMark as X,
} from "react-icons/hi2";
import { AppShell } from "@/components/AppShell";
import { AuthPanel } from "@/components/AuthPanel";
import Loader5 from "@/components/ui/loader-5";
import { getCached, invalidateCache, setCached } from "@/lib/client-cache";
import {
  getMobileNotificationPermission,
  requestMobileNotificationPermission,
  showMobileNotification,
} from "@/lib/mobile-notify";

interface ExtraQualification {
  level: string;
  programme?: string | null;
  field?: string | null;
}

interface UserProfile {
  level: string | null;
  field: string | null;
  district: string | null;
  experienceYears: number;
  programme: string | null;
  extraQualifications?: ExtraQualification[];
  licence: string | null;
  licenceLevel: string | null;
  skills: string[];
  notificationsEnabled: boolean;
}

export default function ProfilePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<{
    id: string;
    name: string;
    email: string;
    emailVerified?: boolean;
    image?: string | null;
    role: string;
  } | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [pushPerm, setPushPerm] = useState<
    "granted" | "denied" | "default" | "unsupported"
  >("default");
  const [profile, setProfile] = useState<UserProfile>({
    level: null,
    field: null,
    district: null,
    experienceYears: 0,
    programme: null,
    extraQualifications: [],
    licence: null,
    licenceLevel: null,
    skills: [],
    notificationsEnabled: true,
  });

  const [reference, setReference] = useState<{
    levels: Array<{ name: string }>;
    fields: Array<{ name: string }>;
    districts: string[];
  } | null>(null);

  const [otpModalOpen, setOtpModalOpen] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpError, setOtpError] = useState("");
  const [installOpen, setInstallOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<{
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: string }>;
  } | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const [pwForm, setPwForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
    revokeOtherSessions: true,
  });
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState("");
  const [newSkill, setNewSkill] = useState("");
  const [qualOpen, setQualOpen] = useState(false);
  const [howItWorksOpen, setHowItWorksOpen] = useState(false);
  const [newExtraQual, setNewExtraQual] = useState<ExtraQualification>({
    level: "",
    programme: "",
    field: "",
  });

  const loadSession = useCallback(async (force = false) => {
    const cached = !force
      ? getCached<{
          user: typeof user;
          profile: UserProfile;
          reference: typeof reference;
        }>("profile:page:data")
      : null;

    if (cached) {
      setUser(cached.user);
      setProfile(cached.profile);
      if (cached.reference) setReference(cached.reference);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const [profRes, refRes] = await Promise.all([
        fetch("/api/profile", { credentials: "include" }),
        fetch("/api/reference"),
      ]);
      const nextRef = refRes.ok ? await refRes.json() : null;
      if (nextRef) setReference(nextRef);

      if (profRes.ok) {
        const data = await profRes.json();
        setUser(data.user);
        setProfile(data.profile);
        setCached(
          "profile:page:data",
          { user: data.user, profile: data.profile, reference: nextRef },
          300_000
        );
      } else {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
    if (typeof window !== "undefined") {
      getMobileNotificationPermission().then(setPushPerm);

      const onBeforeInstall = (e: Event) => {
        e.preventDefault();
        setDeferredPrompt(
          e as unknown as {
            prompt: () => Promise<void>;
            userChoice: Promise<{ outcome: string }>;
          }
        );
      };
      window.addEventListener("beforeinstallprompt", onBeforeInstall);
      return () =>
        window.removeEventListener("beforeinstallprompt", onBeforeInstall);
    }
  }, [loadSession]);

  useEffect(() => {
    if (!statusBanner) return;
    const t = setTimeout(() => setStatusBanner(null), 5000);
    return () => clearTimeout(t);
  }, [statusBanner]);

  async function savePreferences(nextProfile?: UserProfile) {
    setSaving(true);
    setStatusBanner(null);
    try {
      const payload = nextProfile ?? profile;
      const res = await fetch("/api/profile", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const d = await res.json();
        setProfile(d.profile);
        setPrefsOpen(false);
        invalidateCache("shell:profile");
        invalidateCache("home:matches");
        invalidateCache("profile:page:data");
        setStatusBanner({
          tone: "success",
          text: "Matching preferences updated.",
        });
      } else {
        setStatusBanner({
          tone: "error",
          text: "Could not save preferences.",
        });
      }
    } finally {
      setSaving(false);
    }
  }

  async function compressAvatarFile(file: File): Promise<string> {
    if (file.size > 5 * 1024 * 1024) {
      throw new Error("Image must be under 5 MB before compression.");
    }
    const bitmap = await createImageBitmap(file);
    const maxDim = 256;
    const size = Math.min(bitmap.width, bitmap.height);
    const sx = Math.max(0, Math.floor((bitmap.width - size) / 2));
    const sy = Math.max(0, Math.floor((bitmap.height - size) / 2));

    const canvas = document.createElement("canvas");
    canvas.width = maxDim;
    canvas.height = maxDim;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is not supported in this browser.");
    ctx.drawImage(bitmap, sx, sy, size, size, 0, 0, maxDim, maxDim);
    bitmap.close?.();

    let dataUrl = canvas.toDataURL("image/jpeg", 0.78);
    if (dataUrl.length > 180_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.58);
    }
    if (dataUrl.length > 210_000) {
      throw new Error("Could not compress image under the 160 KB limit.");
    }
    return dataUrl;
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setAvatarUploading(true);
    setStatusBanner(null);
    try {
      const compressed = await compressAvatarFile(file);
      const res = await fetch("/api/profile", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: compressed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Could not update profile picture.");
      }
      setUser((prev) => (prev ? { ...prev, image: data.image } : prev));
      invalidateCache("profile:page:data");
      setStatusBanner({ tone: "success", text: "Profile picture updated." });
    } catch (err) {
      setStatusBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to upload picture.",
      });
    } finally {
      setAvatarUploading(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError("");
    if (pwForm.newPassword.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwError("New passwords do not match.");
      return;
    }

    setPwSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
          revokeOtherSessions: pwForm.revokeOtherSessions,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPwError(data?.message || data?.error || "Incorrect current password.");
        return;
      }
      setPasswordOpen(false);
      setPwForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
        revokeOtherSessions: true,
      });
      setStatusBanner({
        tone: "success",
        text: "Password updated successfully.",
      });
    } finally {
      setPwSaving(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth/sign-out", { method: "POST", credentials: "include" });
    invalidateCache();
    setUser(null);
  }

  async function deleteAccount() {
    if (!confirm("Permanently delete your account and all saved items?")) return;
    await fetch("/api/account", { method: "DELETE", credentials: "include" });
    invalidateCache();
    setUser(null);
  }

  if (loading && !user) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <Loader5 label="Loading..." />
      </div>
    );
  }

  if (!loading && !user) {
    return (
      <AuthPanel
        fullPage
        initialView="login"
        onSuccess={() => loadSession(true)}
        onSkip={() => router.push("/")}
      />
    );
  }

  return (
    <AppShell title="Profile & Security" subtitle="Account, password & job matching">
      {!user ? null : (
        <div className="max-w-3xl mx-auto space-y-5">
          {statusBanner && (
            <div
              className={`rounded-2xl border px-4 py-3 text-xs font-semibold flex items-center justify-between ${
                statusBanner.tone === "success"
                  ? "bg-[#ECFDF5] border-[#BBF7D0] text-[#15803D]"
                  : "bg-red-50 border-red-200 text-red-700"
              }`}
            >
              <span className="flex items-center gap-2">
                <CheckCircle className="w-4 h-4 shrink-0" />
                {statusBanner.text}
              </span>
              <button
                type="button"
                onClick={() => setStatusBanner(null)}
                aria-label="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Identity Header Card */}
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <label className="relative w-14 h-14 rounded-2xl bg-[#16A34A] text-white flex items-center justify-center font-display text-xl font-extrabold shrink-0 cursor-pointer overflow-hidden group">
                {user.image ? (
                  <img
                    src={user.image}
                    alt={user.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>
                    {user.name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase())
                      .join("") || "AM"}
                  </span>
                )}
                <span className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
                  <Camera className="w-4 h-4 text-white" />
                </span>
                <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-white border border-[#E2E8F0] text-[#0F172A] flex items-center justify-center shadow-xs">
                  <Camera className="w-3 h-3" />
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={avatarUploading}
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </label>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-lg font-bold truncate">
                    {user.name}
                  </h2>
                </div>
                <p className="font-mono text-xs text-[var(--foreground-secondary)] truncate">
                  {user.email}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {user.role === "admin" && (
                <Link
                  href="/admin"
                  className="rounded-xl bg-[#16A34A] text-white px-4 py-2 text-xs font-bold hover:bg-[#15803D] transition"
                >
                  Open Admin Console
                </Link>
              )}
              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--foreground)] hover:border-[#16A34A]"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </div>

          {/* 4 Profile Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--foreground-muted)]">
                <span>Qualification</span>
                <GraduationCap className="w-4 h-4 text-[#16A34A]" />
              </div>
              <div className="mt-2 font-display text-sm font-bold text-[var(--foreground)] truncate">
                {profile.level || "Not set"}
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--foreground-muted)]">
                <span>Career Field</span>
                <Briefcase className="w-4 h-4 text-[#16A34A]" />
              </div>
              <div className="mt-2 font-display text-sm font-bold text-[var(--foreground)] truncate">
                {profile.field || "Any field"}
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--foreground-muted)]">
                <span>District</span>
                <MapPin className="w-4 h-4 text-[#16A34A]" />
              </div>
              <div className="mt-2 font-display text-sm font-bold text-[var(--foreground)] truncate">
                {profile.district || "Nationwide"}
              </div>
            </div>

            <button
              type="button"
              onClick={async () => {
                if (pushPerm !== "granted") {
                  const perm = await requestMobileNotificationPermission();
                  setPushPerm(perm);
                  if (perm !== "granted") {
                    setStatusBanner({
                      tone: "error",
                      text: "Please allow notifications in your phone/browser settings.",
                    });
                    return;
                  }
                }
                const nextEnabled = !profile.notificationsEnabled;
                await savePreferences({
                  ...profile,
                  notificationsEnabled: nextEnabled,
                });
                if (nextEnabled) {
                  await showMobileNotification({
                    title: "Aven Malawi Alerts Active",
                    body: "You will be notified when new jobs open or saved items are closing.",
                    url: "/notifications",
                  });
                }
              }}
              className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 text-left hover:border-[#16A34A] transition"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--foreground-muted)]">
                <span>Push Alerts</span>
                <Bell
                  className={`w-4 h-4 ${
                    profile.notificationsEnabled && pushPerm === "granted"
                      ? "text-[#16A34A]"
                      : "text-[#94A3B8]"
                  }`}
                />
              </div>
              <div
                className={`mt-2 font-display text-sm font-bold ${
                  profile.notificationsEnabled && pushPerm === "granted"
                    ? "text-[#16A34A]"
                    : "text-[#64748B]"
                }`}
              >
                {profile.notificationsEnabled && pushPerm === "granted"
                  ? "Active"
                  : pushPerm === "denied"
                    ? "Blocked"
                    : "Off"}
              </div>
            </button>
          </div>

          {/* Collapsible Qualifications, Experience, Licence & Skills Section */}
          <section className="rounded-2xl bg-white border border-[#E2E8F0] p-5 sm:p-6 space-y-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setQualOpen((v) => !v)}
                className="flex-1 text-left flex items-center justify-between gap-2"
              >
                <div>
                  <h3 className="font-display text-sm sm:text-base font-bold text-[#0F172A]">
                    Qualifications, Experience &amp; Skills
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    {profile.level || "Any level"} ·{" "}
                    {profile.field || "General"} ·{" "}
                    {profile.experienceYears} yr(s) exp
                    {(profile.skills ?? []).length > 0
                      ? ` · ${(profile.skills ?? []).length} skill(s)`
                      : ""}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] px-3 py-1 text-[11px] font-semibold text-[#334155] shrink-0">
                  {qualOpen ? "Collapse" : "Edit"}
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      qualOpen ? "rotate-180" : ""
                    }`}
                  />
                </span>
              </button>
            </div>

            {/* How Matching Works Explainer */}
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5">
              <button
                type="button"
                onClick={() => setHowItWorksOpen((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-[#15803D]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <InfoCircle className="w-4 h-4 shrink-0" />
                  How job &amp; scholarship matching works
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    howItWorksOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
              {howItWorksOpen && (
                <ul className="mt-2.5 space-y-1.5 text-[11px] text-[#475569] leading-relaxed border-t border-[#E2E8F0] pt-2.5">
                  <li>
                    <strong className="text-[#0F172A]">1. Qualification &amp; Field:</strong>{" "}
                    We prioritize roles matching your level (e.g. MSCE, Diploma, Bachelors) and career field, followed by related fields.
                  </li>
                  <li>
                    <strong className="text-[#0F172A]">2. Papers, Skills &amp; Licences:</strong>{" "}
                    Keywords from your degree/programme, driving class, professional board, and skills are matched against job titles and requirements.
                  </li>
                  <li>
                    <strong className="text-[#0F172A]">3. District &amp; Experience:</strong>{" "}
                    Roles in your preferred district (plus Nationwide/Remote) and within your years of experience rank first.
                  </li>
                  <li>
                    <strong className="text-[#0F172A]">4. Default Feed:</strong>{" "}
                    Your Jobs tab and notifications filter to your selected Career Field automatically—choose &ldquo;General&rdquo; or clear the filter anytime to see all jobs.
                  </li>
                </ul>
              )}
            </div>

            {qualOpen && (
              <div className="space-y-4 pt-2 border-t border-[#F1F5F9]">

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#64748B]">
                  Qualification Level
                </label>
                <select
                  value={profile.level ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, level: e.target.value || null })
                  }
                  className="w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#16A34A]"
                >
                  <option value="">Any level</option>
                  {(reference?.levels ?? []).map((l) => (
                    <option key={l.name} value={l.name}>
                      {l.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#64748B]">
                  Programme / Certificate Title
                </label>
                <input
                  type="text"
                  placeholder="e.g. BSc Computer Science, MSCE"
                  value={profile.programme ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, programme: e.target.value || null })
                  }
                  className="w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:border-[#16A34A]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#64748B]">
                  Career Field
                </label>
                <select
                  value={profile.field ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, field: e.target.value || null })
                  }
                  className="w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#16A34A]"
                >
                  <option value="">Any field</option>
                  {(reference?.fields ?? []).map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#64748B]">
                  Preferred District
                </label>
                <select
                  value={profile.district ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, district: e.target.value || null })
                  }
                  className="w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#16A34A]"
                >
                  <option value="">Any district</option>
                  {(reference?.districts ?? []).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-[#64748B]">
                  Professional or Driving Licence (optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Driving Class CE, NMCM, ACCA"
                  value={profile.licence ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, licence: e.target.value || null })
                  }
                  className="w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:border-[#16A34A]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#64748B]">
                    Class / Grade (optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. PSV, Grade 1"
                    value={profile.licenceLevel ?? ""}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        licenceLevel: e.target.value || null,
                      })
                    }
                    className="w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:border-[#16A34A]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#64748B]">
                    Experience (yrs)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={profile.experienceYears}
                    onChange={(e) =>
                      setProfile({
                        ...profile,
                        experienceYears: Number.parseInt(e.target.value, 10) || 0,
                      })
                    }
                    className="w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#16A34A]"
                  />
                </div>
              </div>
            </div>

            {/* Additional Qualifications / Papers (e.g. extra MSCE, Diploma, Masters) */}
            <div className="space-y-2 pt-2 border-t border-[#F1F5F9]">
              <label className="block text-[11px] font-semibold text-[#64748B]">
                Additional Papers / Qualifications (optional)
              </label>

              {(profile.extraQualifications ?? []).length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {(profile.extraQualifications ?? []).map((eq, idx) => (
                    <span
                      key={`${eq.level}-${eq.programme ?? ""}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-1 text-xs font-semibold text-[#15803D]"
                    >
                      <span>
                        {eq.level}
                        {eq.programme ? ` · ${eq.programme}` : ""}
                        {eq.field ? ` (${eq.field})` : ""}
                      </span>
                      <button
                        type="button"
                        aria-label="Remove qualification"
                        onClick={() =>
                          setProfile({
                            ...profile,
                            extraQualifications: (
                              profile.extraQualifications ?? []
                            ).filter((_, i) => i !== idx),
                          })
                        }
                        className="text-[#15803D] hover:text-red-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <select
                  value={newExtraQual.level}
                  onChange={(e) =>
                    setNewExtraQual({ ...newExtraQual, level: e.target.value })
                  }
                  className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#16A34A]"
                >
                  <option value="">Add level (e.g. MSCE)</option>
                  {(reference?.levels ?? []).map((l) => (
                    <option key={l.name} value={l.name}>
                      {l.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Paper / Degree title"
                  value={newExtraQual.programme ?? ""}
                  onChange={(e) =>
                    setNewExtraQual({
                      ...newExtraQual,
                      programme: e.target.value,
                    })
                  }
                  className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:border-[#16A34A]"
                />
                <select
                  value={newExtraQual.field ?? ""}
                  onChange={(e) =>
                    setNewExtraQual({ ...newExtraQual, field: e.target.value })
                  }
                  className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#16A34A]"
                >
                  <option value="">Career field (optional)</option>
                  {(reference?.fields ?? []).map((f) => (
                    <option key={f.name} value={f.name}>
                      {f.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    if (!newExtraQual.level) return;
                    const next: ExtraQualification = {
                      level: newExtraQual.level,
                      programme: newExtraQual.programme?.trim() || null,
                      field: newExtraQual.field || null,
                    };
                    setProfile({
                      ...profile,
                      extraQualifications: [
                        ...(profile.extraQualifications ?? []),
                        next,
                      ],
                    });
                    setNewExtraQual({ level: "", programme: "", field: "" });
                  }}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#16A34A] hover:border-[#16A34A] transition"
                >
                  + Add Paper
                </button>
              </div>
            </div>

            {/* Interactive Skills Chips */}
            <div className="space-y-2 pt-1">
              <label className="block text-[11px] font-semibold text-[#64748B]">
                Skills
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(profile.skills ?? []).length === 0 ? (
                  <span className="text-xs text-[#94A3B8]">
                    No skills added yet. Add skills below for better job matches.
                  </span>
                ) : (
                  (profile.skills ?? []).map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 rounded-full bg-[#F1F5F9] border border-[#E2E8F0] px-3 py-1 text-xs font-semibold text-[#0F172A]"
                    >
                      {skill}
                      <button
                        type="button"
                        aria-label={`Remove ${skill}`}
                        onClick={() =>
                          setProfile({
                            ...profile,
                            skills: (profile.skills ?? []).filter(
                              (s) => s !== skill
                            ),
                          })
                        }
                        className="text-[#94A3B8] hover:text-red-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))
                )}
              </div>
              <div className="flex items-center gap-2 max-w-md">
                <input
                  type="text"
                  placeholder="Add a skill (e.g. Driving, Excel, Accounting)"
                  value={newSkill}
                  onChange={(e) => setNewSkill(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const clean = newSkill.trim();
                      if (clean && !(profile.skills ?? []).includes(clean)) {
                        setProfile({
                          ...profile,
                          skills: [...(profile.skills ?? []), clean],
                        });
                      }
                      setNewSkill("");
                    }
                  }}
                  className="flex-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] outline-none focus:border-[#16A34A]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const clean = newSkill.trim();
                    if (clean && !(profile.skills ?? []).includes(clean)) {
                      setProfile({
                        ...profile,
                        skills: [...(profile.skills ?? []), clean],
                      });
                    }
                    setNewSkill("");
                  }}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#16A34A] hover:border-[#16A34A] transition"
                >
                  Add
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => savePreferences()}
                className="rounded-full bg-[#16A34A] text-white px-5 py-2 text-xs font-bold hover:bg-[#15803D] disabled:opacity-60 transition"
              >
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
            </div>
            )}
          </section>

          {/* Preferences & Security Sections */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Account & Matching */}
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border)] overflow-hidden">
              <div className="px-5 py-3.5 bg-[#FAFBFB] text-[11px] font-bold uppercase tracking-wider text-[#6C8575]">
                Profile &amp; Career
              </div>

              <button
                type="button"
                onClick={() => setPrefsOpen(true)}
                className="w-full px-5 py-4 flex items-center justify-between text-xs font-semibold hover:bg-[var(--surface-muted)]/50"
              >
                <span className="flex items-center gap-3">
                  <SlidersHorizontal className="w-4 h-4 text-[#16A34A]" />
                  Edit Matching Preferences
                </span>
                <span className="flex items-center gap-1 text-[var(--foreground-muted)]">
                  {profile.experienceYears} yr(s) <ChevronRight className="w-4 h-4" />
                </span>
              </button>

              <Link
                href="/saved"
                className="w-full px-5 py-4 flex items-center justify-between text-xs font-semibold hover:bg-[var(--surface-muted)]/50"
              >
                <span className="flex items-center gap-3">
                  <Bookmark className="w-4 h-4 text-[#16A34A]" />
                  Saved &amp; Application Tracker
                </span>
                <ChevronRight className="w-4 h-4 text-[var(--foreground-muted)]" />
              </Link>

              <Link
                href="/resources"
                className="w-full px-5 py-4 flex items-center justify-between text-xs font-semibold hover:bg-[var(--surface-muted)]/50"
              >
                <span className="flex items-center gap-3">
                  <BookOpen className="w-4 h-4 text-[#16A34A]" />
                  Career Guides &amp; CV Templates
                </span>
                <ChevronRight className="w-4 h-4 text-[var(--foreground-muted)]" />
              </Link>

              <button
                type="button"
                onClick={async () => {
                  const perm = await requestMobileNotificationPermission();
                  setPushPerm(perm);
                  if (perm !== "granted") {
                    setStatusBanner({
                      tone: "error",
                      text: "Please allow notifications in your phone/browser settings.",
                    });
                    return;
                  }
                  await navigator.serviceWorker?.register("/sw.js").catch(() => null);
                  await savePreferences({
                    ...profile,
                    notificationsEnabled: true,
                  });
                  await showMobileNotification({
                    title: "Mobile Push Alerts Active",
                    body: "You will be alerted whenever new matching positions open or saved items are closing.",
                    url: "/notifications",
                  });
                  setStatusBanner({
                    tone: "success",
                    text: "Mobile push notifications enabled for new open positions.",
                  });
                }}
                className="w-full px-5 py-4 flex items-center justify-between text-xs font-semibold hover:bg-[var(--surface-muted)]/50"
              >
                <span className="flex items-center gap-3">
                  <Bell className="w-4 h-4 text-[#16A34A]" />
                  Mobile Push Alerts
                </span>
                <span
                  className={`text-[11px] font-semibold ${
                    profile.notificationsEnabled && pushPerm === "granted"
                      ? "text-[#16A34A]"
                      : "text-[#64748B]"
                  }`}
                >
                  {profile.notificationsEnabled && pushPerm === "granted"
                    ? "Active"
                    : pushPerm === "denied"
                      ? "Blocked in browser"
                      : "Off · Turn on"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setInstallOpen(true)}
                className="w-full px-5 py-4 flex items-center justify-between text-xs font-semibold hover:bg-[var(--surface-muted)]/50"
              >
                <span className="flex items-center gap-3">
                  <DevicePhoneMobile className="w-4 h-4 text-[#16A34A]" />
                  Install Mobile App (Android / iOS)
                </span>
                <span className="text-[11px] font-semibold text-[#16A34A]">
                  Get App
                </span>
              </button>

              <Link
                href="/onboarding"
                className="w-full px-5 py-4 flex items-center justify-between text-xs font-semibold hover:bg-[var(--surface-muted)]/50"
              >
                <span className="flex items-center gap-3">
                  <CheckCircle className="w-4 h-4 text-[#16A34A]" />
                  Replay Guided Onboarding
                </span>
                <ChevronRight className="w-4 h-4 text-[var(--foreground-muted)]" />
              </Link>
            </div>

            {/* Password, Privacy & Danger Zone */}
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border)] overflow-hidden">
              <div className="px-5 py-3.5 bg-[#FAFBFB] text-[11px] font-bold uppercase tracking-wider text-[#6C8575]">
                Password &amp; Security
              </div>

              <button
                type="button"
                onClick={async () => {
                  if (!user?.email) return;
                  setOtpError("");
                  setOtpCode("");
                  setOtpModalOpen(true);
                  if (!user.emailVerified) {
                    setOtpSending(true);
                    await fetch("/api/auth/email-otp/send-verification-otp", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      credentials: "include",
                      body: JSON.stringify({
                        email: user.email,
                        type: "email-verification",
                      }),
                    }).catch(() => null);
                    setOtpSending(false);
                  }
                }}
                className="w-full px-5 py-4 flex items-center justify-between text-xs font-semibold hover:bg-[var(--surface-muted)]/50"
              >
                <span className="flex items-center gap-3">
                  <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                  2FA &amp; Email Verification (OTP)
                </span>
                <span
                  className={`text-[11px] font-semibold ${
                    user.emailVerified ? "text-[#16A34A]" : "text-amber-600"
                  }`}
                >
                  {user.emailVerified ? "Verified · 2FA Ready" : "Verify now"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPwError("");
                  setPasswordOpen(true);
                }}
                className="w-full px-5 py-4 flex items-center justify-between text-xs font-semibold hover:bg-[var(--surface-muted)]/50"
              >
                <span className="flex items-center gap-3">
                  <Key className="w-4 h-4 text-[#16A34A]" />
                  Change Password
                </span>
                <span className="flex items-center gap-1 text-[var(--foreground-muted)]">
                  Update <ChevronRight className="w-4 h-4" />
                </span>
              </button>

              <Link
                href="/privacy"
                className="w-full px-5 py-4 flex items-center justify-between text-xs font-semibold hover:bg-[var(--surface-muted)]/50"
              >
                <span className="flex items-center gap-3">
                  <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                  Privacy Policy, Data Use &amp; Rules
                </span>
                <ChevronRight className="w-4 h-4 text-[var(--foreground-muted)]" />
              </Link>

              <button
                type="button"
                onClick={deleteAccount}
                className="w-full px-5 py-4 flex items-center justify-between text-xs font-semibold text-red-600 hover:bg-red-50/60"
              >
                <span className="flex items-center gap-3">
                  <Trash2 className="w-4 h-4" />
                  Delete Account &amp; Saved Data
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Matching Preferences Modal */}
      {prefsOpen && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-4 max-h-[88vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Matching Preferences
              </h3>
              <button type="button" onClick={() => setPrefsOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--foreground-secondary)]">
                Qualification Level
              </label>
              <select
                value={profile.level ?? ""}
                onChange={(e) =>
                  setProfile({ ...profile, level: e.target.value || null })
                }
                className="w-full rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] px-3 py-2.5 text-xs"
              >
                <option value="">Any level</option>
                {(reference?.levels ?? []).map((l) => (
                  <option key={l.name} value={l.name}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--foreground-secondary)]">
                Career Field
              </label>
              <select
                value={profile.field ?? ""}
                onChange={(e) =>
                  setProfile({ ...profile, field: e.target.value || null })
                }
                className="w-full rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] px-3 py-2.5 text-xs"
              >
                <option value="">Any field</option>
                {(reference?.fields ?? []).map((f) => (
                  <option key={f.name} value={f.name}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--foreground-secondary)]">
                Preferred District
              </label>
              <select
                value={profile.district ?? ""}
                onChange={(e) =>
                  setProfile({ ...profile, district: e.target.value || null })
                }
                className="w-full rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] px-3 py-2.5 text-xs"
              >
                <option value="">Any district</option>
                {(reference?.districts ?? []).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--foreground-secondary)]">
                  Licence / Permit
                </label>
                <input
                  type="text"
                  placeholder="e.g. Class CE, NMCM"
                  value={profile.licence ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, licence: e.target.value || null })
                  }
                  className="w-full rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] px-3 py-2.5 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[var(--foreground-secondary)]">
                  Licence Level
                </label>
                <input
                  type="text"
                  placeholder="e.g. Grade 1, PSV"
                  value={profile.licenceLevel ?? ""}
                  onChange={(e) =>
                    setProfile({ ...profile, licenceLevel: e.target.value || null })
                  }
                  className="w-full rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] px-3 py-2.5 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--foreground-secondary)]">
                Skills (comma-separated for keyword matching)
              </label>
              <input
                type="text"
                placeholder="e.g. Driving, Accounting, Excel, Plumbing"
                value={(profile.skills ?? []).join(", ")}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    skills: e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                className="w-full rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] px-3 py-2.5 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--foreground-secondary)]">
                Years of Experience
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={profile.experienceYears}
                onChange={(e) =>
                  setProfile({
                    ...profile,
                    experienceYears: Number.parseInt(e.target.value, 10) || 0,
                  })
                }
                className="w-full rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] px-3 py-2.5 text-xs"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--foreground-secondary)]">
              <input
                type="checkbox"
                checked={profile.notificationsEnabled}
                onChange={(e) =>
                  setProfile({ ...profile, notificationsEnabled: e.target.checked })
                }
                className="rounded border-[var(--border)] accent-[#16A34A]"
              />
              Enable job &amp; scholarship deadline alerts
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={() => savePreferences()}
              className="w-full rounded-xl bg-[#16A34A] text-white py-2.5 text-xs font-bold hover:bg-[#15803D]"
            >
              {saving ? "Saving..." : "Save Preferences"}
            </button>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {passwordOpen && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleChangePassword}
            className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LockClosed className="w-4 h-4 text-[#16A34A]" />
                <h3 className="font-display text-base font-bold">Change Password</h3>
              </div>
              <button type="button" onClick={() => setPasswordOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {pwError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-700">
                {pwError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--foreground-secondary)]">
                Current Password
              </label>
              <input
                type="password"
                required
                value={pwForm.currentPassword}
                onChange={(e) =>
                  setPwForm({ ...pwForm, currentPassword: e.target.value })
                }
                className="w-full rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] px-3 py-2.5 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--foreground-secondary)]">
                New Password (min 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={pwForm.newPassword}
                onChange={(e) =>
                  setPwForm({ ...pwForm, newPassword: e.target.value })
                }
                className="w-full rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] px-3 py-2.5 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--foreground-secondary)]">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={pwForm.confirmPassword}
                onChange={(e) =>
                  setPwForm({ ...pwForm, confirmPassword: e.target.value })
                }
                className="w-full rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] px-3 py-2.5 text-xs"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[var(--foreground-secondary)]">
              <input
                type="checkbox"
                checked={pwForm.revokeOtherSessions}
                onChange={(e) =>
                  setPwForm({ ...pwForm, revokeOtherSessions: e.target.checked })
                }
                className="accent-[#16A34A]"
              />
              Sign out of all other devices after changing password
            </label>

            <button
              type="submit"
              disabled={pwSaving}
              className="w-full rounded-xl bg-[#16A34A] text-white py-2.5 text-xs font-bold hover:bg-[#15803D] disabled:opacity-60"
            >
              {pwSaving ? "Updating password..." : "Update Password"}
            </button>
          </form>
        </div>
      )}

      {/* Email Verification & 2FA OTP Modal */}
      {otpModalOpen && user && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                2FA &amp; Email Verification
              </h3>
              <button type="button" onClick={() => setOtpModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            {user.emailVerified ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] p-3.5 text-xs text-[#15803D] font-medium">
                  Your email <strong>{user.email}</strong> is verified. You can sign in
                  anytime using a 6-digit Email OTP code from the Login screen.
                </div>
                <button
                  type="button"
                  onClick={() => setOtpModalOpen(false)}
                  className="w-full rounded-xl bg-[#16A34A] text-white py-2.5 text-xs font-bold"
                >
                  Done
                </button>
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setOtpError("");
                  if (otpCode.trim().length < 6) {
                    setOtpError("Enter the 6-digit code sent to your email.");
                    return;
                  }
                  setOtpVerifying(true);
                  try {
                    const res = await fetch("/api/auth/email-otp/verify-email", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      credentials: "include",
                      body: JSON.stringify({
                        email: user.email,
                        otp: otpCode.trim(),
                      }),
                    });
                    const d = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      throw new Error(d.message || d.error || "Invalid OTP code.");
                    }
                    setUser({ ...user, emailVerified: true });
                    invalidateCache("profile:page:data");
                    setOtpModalOpen(false);
                    setStatusBanner({
                      tone: "success",
                      text: "Email verified! 2FA Email OTP sign-in is now active.",
                    });
                  } catch (err) {
                    setOtpError(
                      err instanceof Error ? err.message : "Verification failed."
                    );
                  } finally {
                    setOtpVerifying(false);
                  }
                }}
                className="space-y-3"
              >
                <p className="text-xs text-[#475569]">
                  {otpSending
                    ? `Sending a 6-digit verification code to ${user.email}...`
                    : `Enter the 6-digit verification code sent to ${user.email}.`}
                </p>

                {otpError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-700">
                    {otpError}
                  </div>
                )}

                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={otpCode}
                  onChange={(e) =>
                    setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  className="w-full text-center font-[family-name:var(--font-mono)] tracking-[0.5em] text-lg font-bold rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] px-4 py-3 outline-none focus:border-[#16A34A]"
                />

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={otpSending}
                    onClick={async () => {
                      setOtpSending(true);
                      await fetch("/api/auth/email-otp/send-verification-otp", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        credentials: "include",
                        body: JSON.stringify({
                          email: user.email,
                          type: "email-verification",
                        }),
                      }).catch(() => null);
                      setOtpSending(false);
                    }}
                    className="flex-1 rounded-xl border border-[var(--border)] py-2.5 text-xs font-semibold"
                  >
                    {otpSending ? "Sending..." : "Resend Code"}
                  </button>
                  <button
                    type="submit"
                    disabled={otpVerifying}
                    className="flex-1 rounded-xl bg-[#16A34A] text-white py-2.5 text-xs font-bold hover:bg-[#15803D] disabled:opacity-60"
                  >
                    {otpVerifying ? "Verifying..." : "Verify & Enable 2FA"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Install Mobile App Modal */}
      {installOpen && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <DevicePhoneMobile className="w-5 h-5 text-[#16A34A]" />
                <h3 className="font-display text-base font-bold">
                  Install Aven Malawi App
                </h3>
              </div>
              <button type="button" onClick={() => setInstallOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#475569] leading-relaxed">
              Install Aven Malawi on your phone for faster access, offline saved
              jobs, and instant push notifications when positions open.
            </p>

            <div className="space-y-2.5">
              <a
                href="https://github.com/AK47GT18/aven/releases/latest/download/aven-malawi.apk"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full rounded-xl bg-[#16A34A] text-white py-3 px-4 text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#15803D] transition"
              >
                <DownloadTray className="w-4 h-4" />
                Download Android App (.apk)
              </a>

              {deferredPrompt ? (
                <button
                  type="button"
                  onClick={async () => {
                    await deferredPrompt.prompt();
                    await deferredPrompt.userChoice;
                    setDeferredPrompt(null);
                    setInstallOpen(false);
                  }}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-3 px-4 text-xs font-bold text-[#0F172A] hover:border-[#16A34A] transition"
                >
                  Install Directly to Home Screen
                </button>
              ) : (
                <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 space-y-1.5 text-[11px] text-[#475569]">
                  <p className="font-bold text-[#0F172A]">
                    Quick Install on iPhone / Chrome:
                  </p>
                  <p>
                    • <strong>Android (Chrome):</strong> Tap menu (⋮) →{" "}
                    <strong>Install app</strong> / <strong>Add to Home screen</strong>.
                  </p>
                  <p>
                    • <strong>iPhone (Safari):</strong> Tap <strong>Share</strong>{" "}
                    → <strong>Add to Home Screen</strong>.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Privacy Modal */}
      {privacyOpen && (
        <div className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-6 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Privacy Policy</h3>
              <button type="button" onClick={() => setPrivacyOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[var(--foreground-secondary)] leading-relaxed">
              Aven Malawi collects only the minimum information needed to match
              you with relevant jobs and scholarships: your name, email, and
              optional qualification level, field, district, and experience.
            </p>
            <p className="text-xs text-[var(--foreground-secondary)] leading-relaxed">
              You can browse all listings without an account, and you can delete
              your account and all saved data at any time from Profile.
            </p>
          </div>
        </div>
      )}
    </AppShell>
  );
}
