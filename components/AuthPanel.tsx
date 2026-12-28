"use client";

import React, { useState } from "react";
import {
  LuChevronLeft as ChevronLeft,
  LuEye as Eye,
  LuEyeOff as EyeOff,
  LuInfo as Info,
  LuLoaderCircle as Loader,
  LuLock as Lock,
  LuMail as Mail,
  LuUser as User,
} from "react-icons/lu";

type AuthView =
  | "login"
  | "register"
  | "otp-request"
  | "otp-verify"
  | "verify-signup-otp"
  | "forgot-email"
  | "forgot-reset";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function AuthPanel({
  initialView = "login",
  fullPage = false,
  onSuccess,
  onSkip,
}: {
  initialView?: "login" | "register";
  fullPage?: boolean;
  onSuccess: (ctx: { isNewSignup: boolean }) => void | Promise<void>;
  onSkip?: () => void;
}) {
  const [view, setView] = useState<AuthView>(initialView);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [signupLevel, setSignupLevel] = useState("");
  const [signupLicence, setSignupLicence] = useState("");
  const [signupLicenceLevel, setSignupLicenceLevel] = useState("");
  const [signupSkills, setSignupSkills] = useState("");
  const [otp, setOtp] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const triggerError = (message: string) => {
    setError(message);
    setShakeKey((k) => k + 1);
  };

  const switchView = (next: AuthView) => {
    setError(null);
    setInfo(null);
    setView(next);
  };

  const validEmail = () => {
    const clean = email.trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) {
      triggerError("Please enter a valid email address.");
      return null;
    }
    return clean;
  };

  async function postAuth(path: string, body: Record<string, unknown>) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20_000);
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        signal: controller.signal,
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || data.error || "Authentication failed");
      }
      return data;
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw new Error(
          "Sign-in timed out after 20s. Please check your database/network connection and try again."
        );
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanEmail = validEmail();
    if (!cleanEmail) return;
    if (password.length < 8) {
      triggerError("Password must be at least 8 characters.");
      return;
    }
    setSubmitting(true);
    try {
      await postAuth("/api/auth/sign-in/email", {
        email: cleanEmail,
        password,
      });
      await onSuccess({ isNewSignup: false });
    } catch (err) {
      triggerError(err instanceof Error ? err.message : "Invalid credentials");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      triggerError("Please enter your full name.");
      return;
    }
    const cleanEmail = validEmail();
    if (!cleanEmail) return;
    if (password.length < 8) {
      triggerError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      triggerError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await postAuth("/api/auth/sign-up/email", {
        name: name.trim(),
        email: cleanEmail,
        password,
      });
      await postAuth("/api/auth/email-otp/send-verification-otp", {
        email: cleanEmail,
        type: "email-verification",
      }).catch(() => {});
      setOtp("");
      setInfo(
        `We sent a 6-digit verification code to ${cleanEmail}. (In local dev, check the server terminal.)`
      );
      setView("verify-signup-otp");
    } catch (err) {
      triggerError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifySignupOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanEmail = validEmail();
    if (!cleanEmail) return;
    if (otp.trim().length !== 6) {
      triggerError("Enter the 6-digit code.");
      return;
    }
    setSubmitting(true);
    try {
      await postAuth("/api/auth/email-otp/verify-email", {
        email: cleanEmail,
        otp: otp.trim(),
      });
      if (signupLevel || signupLicence.trim() || signupLicenceLevel.trim() || signupSkills.trim()) {
        await fetch("/api/profile", {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            level: signupLevel || null,
            licence: signupLicence.trim() || null,
            licenceLevel: signupLicenceLevel.trim() || null,
            skills: signupSkills
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
            experienceYears: 0,
            notificationsEnabled: true,
          }),
        }).catch(() => {});
      }
      await onSuccess({ isNewSignup: true });
    } catch (err) {
      triggerError(
        err instanceof Error ? err.message : "Invalid or expired code."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendOtpLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanEmail = validEmail();
    if (!cleanEmail) return;
    setSubmitting(true);
    try {
      await postAuth("/api/auth/email-otp/send-verification-otp", {
        email: cleanEmail,
        type: "sign-in",
      });
      setOtp("");
      setInfo(
        `A 6-digit login code was sent to ${cleanEmail}. (In local dev, check the server terminal.)`
      );
      setView("otp-verify");
    } catch (err) {
      triggerError(err instanceof Error ? err.message : "Could not send code.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtpLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanEmail = validEmail();
    if (!cleanEmail) return;
    if (otp.trim().length !== 6) {
      triggerError("Enter the 6-digit code.");
      return;
    }
    setSubmitting(true);
    try {
      await postAuth("/api/auth/sign-in/email-otp", {
        email: cleanEmail,
        otp: otp.trim(),
      });
      await onSuccess({ isNewSignup: false });
    } catch (err) {
      triggerError(
        err instanceof Error ? err.message : "Invalid or expired code."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendResetOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanEmail = validEmail();
    if (!cleanEmail) return;
    setSubmitting(true);
    try {
      await postAuth("/api/auth/email-otp/request-password-reset", {
        email: cleanEmail,
      });
      setOtp("");
      setPassword("");
      setConfirmPassword("");
      setInfo(
        `Password reset code sent to ${cleanEmail}. (In local dev, check the server terminal.)`
      );
      setView("forgot-reset");
    } catch (err) {
      triggerError(
        err instanceof Error ? err.message : "Could not send reset code."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanEmail = validEmail();
    if (!cleanEmail) return;
    if (otp.trim().length !== 6) {
      triggerError("Enter the 6-digit reset code.");
      return;
    }
    if (password.length < 8) {
      triggerError("New password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      triggerError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await postAuth("/api/auth/email-otp/reset-password", {
        email: cleanEmail,
        otp: otp.trim(),
        password,
      });
      setInfo("Password updated! Sign in with your new password.");
      setPassword("");
      setConfirmPassword("");
      setView("login");
    } catch (err) {
      triggerError(err instanceof Error ? err.message : "Reset failed.");
    } finally {
      setSubmitting(false);
    }
  }

  const submitHandler =
    view === "login"
      ? handleLogin
      : view === "register"
        ? handleRegister
        : view === "otp-request"
          ? handleSendOtpLogin
          : view === "otp-verify"
            ? handleVerifyOtpLogin
            : view === "verify-signup-otp"
              ? handleVerifySignupOtp
              : view === "forgot-email"
                ? handleSendResetOtp
                : handleResetPassword;

  return (
    <div
      className={`w-full bg-white grid grid-cols-1 md:grid-cols-[1.15fr_1fr] overflow-hidden ${
        fullPage
          ? "min-h-screen"
          : "mx-auto max-w-5xl rounded-[28px] border border-[#E5E9E7] shadow-xl min-h-[600px]"
      }`}
    >
      {/* Mobile Curved Botanical Header (Matches Mobile Reference) */}
      <div className="md:hidden relative w-full">
        {view === "login" ? (
          <div className="relative h-48 w-full overflow-hidden bg-[#0B2919]">
            <img
              src="/images/auth-leaves.jpg?v=2"
              alt="Aven Malawi"
              className="h-full w-full object-cover opacity-90"
            />
            <div className="absolute inset-0 bg-[#052E16]/35 flex items-center justify-center pb-5">
              <img
                src="/images/aven-logo.jpg?v=2"
                alt="Aven Malawi"
                className="w-14 h-14 rounded-2xl border-2 border-white/80 object-cover shadow-lg"
              />
            </div>
            <svg
              viewBox="0 0 1440 120"
              preserveAspectRatio="none"
              className="absolute bottom-0 left-0 w-full h-10 text-white fill-current"
            >
              <path d="M0,64 C360,120 1080,0 1440,64 L1440,120 L0,120 Z" />
            </svg>
          </div>
        ) : (
          <div className="px-6 pt-6 flex items-center justify-between">
            <button
              type="button"
              onClick={() => switchView("login")}
              aria-label="Back to Login"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F4F7F5] text-[#14532D]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <img
              src="/images/aven-logo.jpg?v=2"
              alt="Aven Malawi"
              className="w-8 h-8 rounded-xl object-cover"
            />
          </div>
        )}
      </div>

      {/* LEFT (~54% Desktop Only): Pure Botanical Image + Glowing White Editorial Text + 45° Diagonal Cut */}
      <div className="hidden md:flex relative min-h-full flex-col justify-between p-12 pr-28 overflow-hidden [clip-path:polygon(0_0,100%_0,80%_100%,0_100%)]">
        <img
          src="/images/auth-leaves.jpg?v=2"
          alt="Aven Malawi botanical backdrop"
          className="absolute inset-0 w-full h-full object-cover"
        />
        {/* Subtle bottom-only readability scrim so text shines without washing out the leaves */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#052E16]/85 via-[#052E16]/25 to-transparent" />

        {/* Top Brand */}
        <div className="relative z-10 flex items-center gap-3">
          <img
            src="/images/aven-logo.jpg?v=2"
            alt="Aven Malawi"
            className="w-10 h-10 rounded-2xl border border-white/30 object-cover shadow-md"
          />
          <span className="font-[family-name:var(--font-dm-sans)] font-extrabold text-lg tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
            Aven Malawi
          </span>
        </div>

        {/* Bottom Shining Editorial Headline */}
        <div className="relative z-10 mt-auto pt-12 space-y-3 max-w-sm">
          <h2 className="font-[family-name:var(--font-dm-sans)] text-3xl sm:text-4xl font-extrabold leading-[1.12] tracking-tight text-white drop-shadow-[0_2px_16px_rgba(255,255,255,0.22)]">
            Your next opportunity in Malawi starts here.
          </h2>
          <p className="text-sm text-white/90 leading-relaxed drop-shadow-[0_1px_8px_rgba(0,0,0,0.4)]">
            Verified jobs across 28 districts, local &amp; international
            scholarships, and timely closing reminders.
          </p>
          <p className="pt-2 text-xs font-semibold tracking-wide text-[#BBF7D0] drop-shadow-sm">
            11+ Job Portals · 5+ Scholarship Sources · Updated Daily
          </p>
        </div>
      </div>

      {/* RIGHT (~46% on desktop, full clean white card on mobile) */}
      <div className="px-6 py-6 sm:p-14 flex flex-col justify-center bg-white text-[#14532D]">
        <div
          key={shakeKey}
          className={`mx-auto w-full max-w-md ${
            shakeKey > 0 ? "animate-auth-shake" : ""
          }`}
        >
          {view !== "login" && view !== "register" && (
            <button
              type="button"
              onClick={() => switchView("login")}
              className="mb-5 inline-flex items-center gap-1 text-xs font-semibold text-[#4A6355] hover:text-[#16A34A]"
            >
              <ChevronLeft className="w-4 h-4" /> Back to Log in
            </button>
          )}

          <div className="space-y-1 mb-6 text-center md:text-left">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14532D]">
              {view === "login"
                ? "Welcome back"
                : view === "register"
                  ? "Register"
                  : view === "otp-request" || view === "otp-verify"
                    ? "Sign in with OTP"
                    : view === "verify-signup-otp"
                      ? "Verify your email"
                      : "Reset password"}
            </h1>
            <p className="text-xs sm:text-sm text-[#6C8575]">
              {view === "login"
                ? "Login to your account"
                : view === "register"
                  ? "Create your new account"
                  : view === "otp-request"
                    ? "We'll send a 6-digit one-time code to your email."
                    : view === "otp-verify" || view === "verify-signup-otp"
                      ? "Enter the 6-digit verification code sent to your email."
                      : view === "forgot-email"
                        ? "Enter your email to receive a 6-digit reset code."
                        : "Enter the 6-digit code and confirm your new password."}
            </p>
          </div>

          {info && (
            <div className="mb-4 flex items-start gap-2 rounded-xl bg-[#DCFCE7] border border-[#BBF7D0] p-3 text-xs font-medium text-[#15803D]">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          <form onSubmit={submitHandler} noValidate className="space-y-4">
            {view === "register" && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#4A6355]">
                  Full Name
                </label>
                <div
                  className={`flex items-center gap-2.5 rounded-xl bg-[#F8FAFC] border px-3.5 py-2.5 transition-all focus-within:bg-white focus-within:ring-2 focus-within:ring-[#16A34A]/20 focus-within:border-[#16A34A] ${
                    error ? "border-red-400" : "border-[#E2E8F0]"
                  }`}
                >
                  <User className="w-4 h-4 text-[#7A9184] shrink-0" />
                  <input
                    type="text"
                    placeholder="Your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full bg-transparent text-sm text-[#14532D] placeholder:text-[#7A9184] outline-none"
                  />
                </div>
              </div>
            )}

            {(view === "login" ||
              view === "register" ||
              view === "otp-request" ||
              view === "forgot-email") && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#4A6355]">
                  Email
                </label>
                <div
                  className={`flex items-center gap-2.5 rounded-xl bg-[#F8FAFC] border px-3.5 py-2.5 transition-all focus-within:bg-white focus-within:ring-2 focus-within:ring-[#16A34A]/20 focus-within:border-[#16A34A] ${
                    error ? "border-red-400" : "border-[#E2E8F0]"
                  }`}
                >
                  <Mail className="w-4 h-4 text-[#7A9184] shrink-0" />
                  <input
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-transparent text-sm text-[#14532D] placeholder:text-[#7A9184] outline-none"
                  />
                </div>
              </div>
            )}

            {(view === "otp-verify" ||
              view === "verify-signup-otp" ||
              view === "forgot-reset") && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#4A6355]">
                  6-Digit OTP Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={otp}
                  onChange={(e) =>
                    setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  className={`w-full text-center font-[family-name:var(--font-mono)] tracking-[0.5em] text-lg font-bold rounded-xl bg-[#F8FAFC] text-[#14532D] border px-4 py-2.5 outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#16A34A]/20 focus:border-[#16A34A] ${
                    error ? "border-red-400" : "border-[#E2E8F0]"
                  }`}
                />
              </div>
            )}

            {view === "register" && (
              <div className="space-y-2.5 pt-1 border-t border-[#EEF2F0]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6C8575]">
                  Skills &amp; Licence (for Job Matching)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={signupLevel}
                    onChange={(e) => setSignupLevel(e.target.value)}
                    className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#14532D] outline-none focus:border-[#16A34A]"
                  >
                    <option value="">Qualification</option>
                    {["JCE", "MSCE", "Certificate", "Diploma", "Bachelors", "Masters", "PhD"].map(
                      (l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      )
                    )}
                  </select>
                  <input
                    type="text"
                    placeholder="Licence (e.g. Class CE)"
                    value={signupLicence}
                    onChange={(e) => setSignupLicence(e.target.value)}
                    className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#14532D] placeholder:text-[#7A9184] outline-none focus:border-[#16A34A]"
                  />
                  <input
                    type="text"
                    placeholder="Licence level / grade"
                    value={signupLicenceLevel}
                    onChange={(e) => setSignupLicenceLevel(e.target.value)}
                    className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#14532D] placeholder:text-[#7A9184] outline-none focus:border-[#16A34A]"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Skills (comma-separated, e.g. Driving, Excel, Plumbing)"
                  value={signupSkills}
                  onChange={(e) => setSignupSkills(e.target.value)}
                  className="w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#14532D] placeholder:text-[#7A9184] outline-none focus:border-[#16A34A]"
                />
              </div>
            )}

            {view === "login" && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#4A6355]">
                  Password
                </label>
                <div
                  className={`flex items-center gap-2.5 rounded-xl bg-[#F8FAFC] border px-3.5 py-2.5 transition-all focus-within:bg-white focus-within:ring-2 focus-within:ring-[#16A34A]/20 focus-within:border-[#16A34A] ${
                    error ? "border-red-400" : "border-[#E2E8F0]"
                  }`}
                >
                  <Lock className="w-4 h-4 text-[#7A9184] shrink-0" />
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder="Password (min 8 chars)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-transparent text-sm text-[#14532D] placeholder:text-[#7A9184] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-[#7A9184] hover:text-[#14532D]"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            )}

            {(view === "register" || view === "forgot-reset") && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#4A6355]">
                    {view === "forgot-reset" ? "New Password" : "Password"}
                  </label>
                  <div
                    className={`flex items-center gap-2 rounded-xl bg-[#F8FAFC] border px-3 py-2.5 transition-all focus-within:bg-white focus-within:ring-2 focus-within:ring-[#16A34A]/20 focus-within:border-[#16A34A] ${
                      error ? "border-red-400" : "border-[#E2E8F0]"
                    }`}
                  >
                    <Lock className="w-4 h-4 text-[#7A9184] shrink-0" />
                    <input
                      type={showPassword ? "text" : "password"}
                      placeholder="Min 8 chars"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-transparent text-sm text-[#14532D] placeholder:text-[#7A9184] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="text-[#7A9184] hover:text-[#14532D]"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#4A6355]">
                    Confirm
                  </label>
                  <div
                    className={`flex items-center gap-2 rounded-xl bg-[#F8FAFC] border px-3 py-2.5 transition-all focus-within:bg-white focus-within:ring-2 focus-within:ring-[#16A34A]/20 focus-within:border-[#16A34A] ${
                      error ? "border-red-400" : "border-[#E2E8F0]"
                    }`}
                  >
                    <Lock className="w-4 h-4 text-[#7A9184] shrink-0" />
                    <input
                      type={showConfirm ? "text" : "password"}
                      placeholder="Repeat"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full bg-transparent text-sm text-[#14532D] placeholder:text-[#7A9184] outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="text-[#7A9184] hover:text-[#14532D]"
                    >
                      {showConfirm ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {view === "register" && (
              <div className="space-y-2.5 pt-1 border-t border-[#EEF2F0]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#6C8575]">
                  Skills &amp; Licence (for Job Matching)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={signupLevel}
                    onChange={(e) => setSignupLevel(e.target.value)}
                    className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#14532D] outline-none focus:border-[#16A34A]"
                  >
                    <option value="">Qualification</option>
                    {["JCE", "MSCE", "Certificate", "Diploma", "Bachelors", "Masters", "PhD"].map(
                      (l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      )
                    )}
                  </select>
                  <input
                    type="text"
                    placeholder="Licence (e.g. Class CE)"
                    value={signupLicence}
                    onChange={(e) => setSignupLicence(e.target.value)}
                    className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#14532D] placeholder:text-[#7A9184] outline-none focus:border-[#16A34A]"
                  />
                  <input
                    type="text"
                    placeholder="Licence level / grade"
                    value={signupLicenceLevel}
                    onChange={(e) => setSignupLicenceLevel(e.target.value)}
                    className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#14532D] placeholder:text-[#7A9184] outline-none focus:border-[#16A34A]"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Skills (comma-separated, e.g. Driving, Excel, Plumbing)"
                  value={signupSkills}
                  onChange={(e) => setSignupSkills(e.target.value)}
                  className="w-full rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#14532D] placeholder:text-[#7A9184] outline-none focus:border-[#16A34A]"
                />
              </div>
            )}

            {view === "login" && (
              <div className="flex items-center justify-between text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => switchView("otp-request")}
                  className="text-[#16A34A] hover:underline"
                >
                  Sign in with OTP
                </button>
                <button
                  type="button"
                  onClick={() => switchView("forgot-email")}
                  className="text-[#D97706] hover:text-[#B45309] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#16A34A] text-white py-3.5 text-xs font-bold tracking-wider uppercase shadow-sm hover:bg-[#15803D] disabled:opacity-70 transition-all active:scale-[0.99] flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader className="w-4 h-4 animate-spin" />
                  <span>
                    {view === "login"
                      ? "SIGNING IN..."
                      : view === "register"
                        ? "CREATING ACCOUNT..."
                        : view === "otp-request" || view === "forgot-email"
                          ? "SENDING CODE..."
                          : view === "forgot-reset"
                            ? "UPDATING..."
                            : "VERIFYING..."}
                  </span>
                </>
              ) : view === "login" ? (
                "LOGIN"
              ) : view === "register" ? (
                "SIGN UP"
              ) : view === "otp-request" || view === "forgot-email" ? (
                "SEND 6-DIGIT CODE"
              ) : view === "forgot-reset" ? (
                "UPDATE PASSWORD"
              ) : (
                "VERIFY & CONTINUE"
              )}
            </button>
          </form>

          {view === "verify-signup-otp" && (
            <button
              type="button"
              onClick={() => onSuccess({ isNewSignup: true })}
              className="mt-3 w-full text-center text-xs font-semibold text-[#4A6355] hover:underline"
            >
              Verify later &amp; continue
            </button>
          )}

          {(view === "login" || view === "register") && (
            <p className="mt-6 text-center text-xs text-[#4A6355]">
              {view === "login"
                ? "Don't have an account? "
                : "Already have an account? "}
              <button
                type="button"
                onClick={() =>
                  switchView(view === "login" ? "register" : "login")
                }
                className="font-bold text-[#16A34A] hover:underline"
              >
                {view === "login" ? "Sign up" : "Log in"}
              </button>
            </p>
          )}

          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              className="mt-3 w-full text-center text-xs font-semibold text-[#7A9184] hover:text-[#14532D] hover:underline"
            >
              Continue browsing as guest
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
