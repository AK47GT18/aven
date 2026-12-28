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

function LeafAccent({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 80 80"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M68 14C46 14 28 28 24 48C44 48 62 34 68 14Z"
        fill="#4D7C42"
      />
      <path
        d="M68 14C52 28 38 40 24 48"
        stroke="#2E5227"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M36 52C22 46 12 34 10 20C24 22 36 34 36 52Z"
        fill="#6B9E5A"
      />
      <path
        d="M10 20C20 32 28 42 36 52"
        stroke="#3B6431"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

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
  const [showExtras, setShowExtras] = useState(false);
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
          "Sign-in timed out after 20s. Please check your connection and try again."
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

      const skills = signupSkills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      if (
        signupLevel ||
        signupLicence.trim() ||
        signupLicenceLevel.trim() ||
        skills.length > 0
      ) {
        await fetch("/api/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            level: signupLevel || null,
            licence: signupLicence.trim() || null,
            licenceLevel: signupLicenceLevel.trim() || null,
            skills,
            experienceYears: 0,
            notificationsEnabled: true,
          }),
        }).catch(() => null);
      }

      try {
        const settingsRes = await fetch("/api/admin/settings");
        const settingsData = settingsRes.ok
          ? await settingsRes.json().catch(() => null)
          : null;
        if (settingsData?.settings?.requireEmailOtp) {
          await postAuth("/api/auth/email-otp/send-verification-otp", {
            email: cleanEmail,
            type: "email-verification",
          });
          setInfo(
            `Account created! We sent a 6-digit verification code to ${cleanEmail}.`
          );
          setOtp("");
          setView("verify-signup-otp");
          return;
        }
      } catch {
        // Proceed if OTP check is unavailable
      }

      await onSuccess({ isNewSignup: true });
    } catch (err) {
      triggerError(
        err instanceof Error ? err.message : "Could not create account"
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
      setInfo(`We sent a 6-digit sign-in code to ${cleanEmail}.`);
      setOtp("");
      setView("otp-verify");
    } catch (err) {
      triggerError(
        err instanceof Error ? err.message : "Failed to send OTP code."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtpLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanEmail = validEmail();
    if (!cleanEmail) return;
    if (otp.trim().length < 6) {
      triggerError("Enter the 6-digit code from your email.");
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
        err instanceof Error ? err.message : "Invalid or expired OTP code."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifySignupOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanEmail = validEmail();
    if (!cleanEmail) return;
    if (otp.trim().length < 6) {
      triggerError("Enter the 6-digit verification code.");
      return;
    }
    setSubmitting(true);
    try {
      await postAuth("/api/auth/email-otp/verify-email", {
        email: cleanEmail,
        otp: otp.trim(),
      });
      await onSuccess({ isNewSignup: true });
    } catch (err) {
      triggerError(
        err instanceof Error ? err.message : "Invalid verification code."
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
      setInfo(`If ${cleanEmail} exists, a 6-digit reset code has been sent.`);
      setOtp("");
      setPassword("");
      setConfirmPassword("");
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
    if (otp.trim().length < 6) {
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
      triggerError(
        err instanceof Error ? err.message : "Invalid or expired reset code."
      );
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
      className={`w-full bg-[#F2F8F5] flex items-center justify-center ${
        fullPage ? "min-h-[100dvh] md:p-6" : "p-2 sm:p-4 rounded-3xl"
      }`}
    >
      {/* Responsive Hybrid: 1-to-1 Mobile Phone Layout + Left-Image Curved Desktop Split */}
      <div
        className={`relative w-full bg-white overflow-hidden grid grid-cols-1 md:grid-cols-[1.1fr_1fr] ${
          fullPage
            ? "min-h-[100dvh] md:min-h-[600px] md:max-w-5xl md:rounded-[32px] md:shadow-[0_24px_60px_rgba(15,41,26,0.10)] md:border md:border-[#E2ECE6]"
            : "max-w-5xl rounded-[32px] shadow-[0_24px_60px_rgba(15,41,26,0.10)] border border-[#E2ECE6] md:min-h-[580px]"
        }`}
      >
        {/* DESKTOP LEFT PANEL: Full Botanical Leaves + Smooth Curved White Edge */}
        <div className="hidden md:flex relative min-h-full flex-col justify-between p-12 pr-24 overflow-hidden bg-[#0B2919]">
          <img
            src="/images/auth-leaves.jpg?v=2"
            alt="Aven Malawi botanical backdrop"
            className="absolute inset-0 w-full h-full object-cover opacity-90"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#052E16]/85 via-[#052E16]/30 to-[#052E16]/25" />

          {/* Smooth Vertical S-Curve White Cutout */}
          <svg
            viewBox="0 0 120 1000"
            preserveAspectRatio="none"
            className="absolute top-0 -right-px h-full w-20 text-white fill-current z-10 pointer-events-none"
          >
            <path d="M90,0 C10,240 120,540 20,1000 L120,1000 L120,0 Z" />
          </svg>

          <div className="relative z-10 flex items-center gap-3">
            <svg
              viewBox="0 0 64 64"
              fill="none"
              className="w-10 h-10 drop-shadow-md"
            >
              <path
                d="M32 10L14 50H23L27 40H37L41 50H50L32 10ZM29.2 33.5L32 26.2L34.8 33.5H29.2Z"
                fill="#FFFFFF"
              />
            </svg>
            <span className="font-display font-extrabold text-xl tracking-tight text-white">
              Aven Malawi
            </span>
          </div>

          <div className="relative z-10 mt-auto space-y-2.5 max-w-sm">
            <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-white">
              Your next opportunity in Malawi starts here.
            </h2>
            <p className="text-sm text-white/85 leading-relaxed">
              Verified jobs across 28 districts, local &amp; international
              scholarships, and timely closing reminders.
            </p>
          </div>
        </div>

        {/* RIGHT PANEL (Mobile full screen / Desktop form column) */}
        <div className="relative flex flex-col bg-white">
          {/* MOBILE TOP SECTION: Curved Botanical Leaves on Login / Clean Back on Register */}
          <div className="md:hidden">
            {view === "login" ? (
              <div className="relative h-48 w-full overflow-hidden bg-[#0B2919] shrink-0">
                <img
                  src="/images/auth-leaves.jpg?v=2"
                  alt="Aven Malawi"
                  className="h-full w-full object-cover opacity-90"
                />
                <div className="absolute inset-0 bg-[#052E16]/25 flex items-center justify-center pb-8">
                  <svg
                    viewBox="0 0 64 64"
                    fill="none"
                    className="w-14 h-14 drop-shadow-[0_4px_12px_rgba(0,0,0,0.4)]"
                  >
                    <path
                      d="M32 10L14 50H23L27 40H37L41 50H50L32 10ZM29.2 33.5L32 26.2L34.8 33.5H29.2Z"
                      fill="#FFFFFF"
                    />
                  </svg>
                </div>
                {/* Deep Curved Wave matching reference image */}
                <svg
                  viewBox="0 0 1440 220"
                  preserveAspectRatio="none"
                  className="absolute -bottom-px left-0 w-full h-20 text-white fill-current"
                >
                  <path d="M0,125 C280,235 760,210 1440,30 L1440,220 L0,220 Z" />
                </svg>
              </div>
            ) : (
              <div className="relative px-6 pt-5 pb-1 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => switchView("login")}
                  aria-label="Back to Login"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F1F5F3] text-[#14532D] hover:bg-[#E2ECE6] transition"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Decorative Leaf Accent on Right Edge (exact reference detail) */}
          <LeafAccent
            className={`pointer-events-none absolute right-[-10px] w-16 h-16 opacity-90 ${
              view === "login"
                ? "top-[180px] md:top-6"
                : "top-6"
            }`}
          />

          {/* FORM BODY */}
          <div
            key={shakeKey}
            className={`mx-auto w-full max-w-sm px-6 pb-6 pt-2 sm:px-8 md:py-10 flex-1 flex flex-col justify-center ${
              shakeKey > 0 ? "animate-auth-shake" : ""
            }`}
          >
          <div className="text-center space-y-1 mb-5">
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#14532D]">
              {view === "login"
                ? "Welcome back"
                : view === "register"
                  ? "Register"
                  : view === "otp-request" || view === "otp-verify"
                    ? "Sign in with OTP"
                    : view === "verify-signup-otp"
                      ? "Verify email"
                      : "Reset password"}
            </h1>
            <p className="text-xs text-[#6C8575]">
              {view === "login"
                ? "login to your account"
                : view === "register"
                  ? "Create your new account"
                  : view === "otp-request"
                    ? "We'll send a 6-digit code to your email"
                    : view === "otp-verify" || view === "verify-signup-otp"
                      ? "Enter the 6-digit code sent to your email"
                      : view === "forgot-email"
                        ? "Enter your email to receive a reset code"
                        : "Enter the 6-digit code and new password"}
            </p>
          </div>

          {info && (
            <div className="mb-3 flex items-start gap-2 rounded-xl bg-[#DCFCE7] border border-[#BBF7D0] p-2.5 text-xs font-medium text-[#15803D]">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          <form onSubmit={submitHandler} noValidate className="space-y-3">
            {view === "register" && (
              <div
                className={`flex items-center gap-3 rounded-xl bg-[#EFF3F1] border px-3.5 py-2.5 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                  error ? "border-red-400" : "border-transparent"
                }`}
              >
                <User className="w-4 h-4 text-[#6C8575] shrink-0" />
                <input
                  type="text"
                  placeholder="Full Name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-transparent text-sm text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                />
              </div>
            )}

            {(view === "login" ||
              view === "register" ||
              view === "otp-request" ||
              view === "forgot-email") && (
              <div
                className={`flex items-center gap-3 rounded-xl bg-[#EFF3F1] border px-3.5 py-2.5 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                  error ? "border-red-400" : "border-transparent"
                }`}
              >
                <Mail className="w-4 h-4 text-[#6C8575] shrink-0" />
                <input
                  type="email"
                  placeholder="Enter Email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-transparent text-sm text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                />
              </div>
            )}

            {(view === "otp-verify" ||
              view === "verify-signup-otp" ||
              view === "forgot-reset") && (
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="6-Digit OTP"
                value={otp}
                onChange={(e) =>
                  setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                className={`w-full text-center font-[family-name:var(--font-mono)] tracking-[0.45em] text-base font-bold rounded-xl bg-[#EFF3F1] text-[#0F291A] border px-4 py-2.5 outline-none transition-all focus:bg-white focus:border-[#16A34A] ${
                  error ? "border-red-400" : "border-transparent"
                }`}
              />
            )}

            {view === "login" && (
              <div
                className={`flex items-center gap-3 rounded-xl bg-[#EFF3F1] border px-3.5 py-2.5 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                  error ? "border-red-400" : "border-transparent"
                }`}
              >
                <Lock className="w-4 h-4 text-[#6C8575] shrink-0" />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-transparent text-sm text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="text-[#6C8575] hover:text-[#0F291A]"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            )}

            {(view === "register" || view === "forgot-reset") && (
              <>
                <div
                  className={`flex items-center gap-3 rounded-xl bg-[#EFF3F1] border px-3.5 py-2.5 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                    error ? "border-red-400" : "border-transparent"
                  }`}
                >
                  <Lock className="w-4 h-4 text-[#6C8575] shrink-0" />
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder={
                      view === "forgot-reset" ? "New Password" : "Password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-transparent text-sm text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-[#6C8575] hover:text-[#0F291A]"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <div
                  className={`flex items-center gap-3 rounded-xl bg-[#EFF3F1] border px-3.5 py-2.5 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                    error ? "border-red-400" : "border-transparent"
                  }`}
                >
                  <Lock className="w-4 h-4 text-[#6C8575] shrink-0" />
                  <input
                    type={showConfirm ? "text" : "password"}
                    placeholder="Confirm password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full bg-transparent text-sm text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    className="text-[#6C8575] hover:text-[#0F291A]"
                  >
                    {showConfirm ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </>
            )}

            {view === "register" && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowExtras((v) => !v)}
                  className="text-[11px] font-semibold text-[#16A34A] hover:underline"
                >
                  {showExtras
                    ? "Hide qualification & skills"
                    : "+ Add qualification, licence & skills (optional)"}
                </button>

                {showExtras && (
                  <div className="mt-2 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={signupLevel}
                        onChange={(e) => setSignupLevel(e.target.value)}
                        className="rounded-xl bg-[#EFF3F1] px-3 py-2 text-xs text-[#0F291A] outline-none focus:ring-1 focus:ring-[#16A34A]"
                      >
                        <option value="">Qualification</option>
                        {[
                          "JCE",
                          "MSCE",
                          "Certificate",
                          "Diploma",
                          "Bachelors",
                          "Masters",
                          "PhD",
                        ].map((l) => (
                          <option key={l} value={l}>
                            {l}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="Licence (e.g. Class CE)"
                        value={signupLicence}
                        onChange={(e) => setSignupLicence(e.target.value)}
                        className="rounded-xl bg-[#EFF3F1] px-3 py-2 text-xs text-[#0F291A] placeholder:text-[#7A9184] outline-none focus:ring-1 focus:ring-[#16A34A]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        placeholder="Grade / level"
                        value={signupLicenceLevel}
                        onChange={(e) => setSignupLicenceLevel(e.target.value)}
                        className="rounded-xl bg-[#EFF3F1] px-3 py-2 text-xs text-[#0F291A] placeholder:text-[#7A9184] outline-none focus:ring-1 focus:ring-[#16A34A]"
                      />
                      <input
                        type="text"
                        placeholder="Skills (e.g. Driving, Excel)"
                        value={signupSkills}
                        onChange={(e) => setSignupSkills(e.target.value)}
                        className="rounded-xl bg-[#EFF3F1] px-3 py-2 text-xs text-[#0F291A] placeholder:text-[#7A9184] outline-none focus:ring-1 focus:ring-[#16A34A]"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {view === "login" && (
              <div className="flex items-center justify-between text-xs font-medium pt-0.5">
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
                  className="text-[#6C8575] hover:text-[#14532D] hover:underline"
                >
                  Forgot Password?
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
              className="w-full rounded-full bg-[#16A34A] text-white py-3 text-sm font-bold shadow-sm hover:bg-[#15803D] disabled:opacity-70 transition-all active:scale-[0.99] flex items-center justify-center gap-2 mt-1"
            >
              {submitting ? (
                <>
                  <Loader className="w-4 h-4 animate-spin" />
                  <span>
                    {view === "login"
                      ? "Signing in..."
                      : view === "register"
                        ? "Creating account..."
                        : view === "otp-request" || view === "forgot-email"
                          ? "Sending code..."
                          : view === "forgot-reset"
                            ? "Updating..."
                            : "Verifying..."}
                  </span>
                </>
              ) : view === "login" ? (
                "Login"
              ) : view === "register" ? (
                "Sign Up"
              ) : view === "otp-request" || view === "forgot-email" ? (
                "Send 6-Digit Code"
              ) : view === "forgot-reset" ? (
                "Update Password"
              ) : (
                "Verify & Continue"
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
            <p className="mt-5 text-center text-xs text-[#6C8575]">
              {view === "login"
                ? "Don't have an account? "
                : "Already have an account? "}
              <button
                type="button"
                onClick={() =>
                  switchView(view === "login" ? "register" : "login")
                }
                className="font-bold text-[#16A34A] underline underline-offset-2"
              >
                {view === "login" ? "Signup" : "Log in"}
              </button>
            </p>
          )}

          {onSkip && (
            <button
              type="button"
              onClick={onSkip}
              className="mt-2.5 w-full text-center text-[11px] font-medium text-[#7A9184] hover:text-[#14532D] hover:underline"
            >
              Continue browsing as guest
            </button>
          )}
          </div>
        </div>
      </div>
    </div>
  );
}
