"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  LuArrowLeft as ArrowLeft,
  LuCircleCheck as CheckCircle2,
  LuEye as Eye,
  LuEyeOff as EyeOff,
  LuLoaderCircle as Loader,
  LuLock as Lock,
  LuMail as Mail,
  LuShieldCheck as ShieldCheck,
} from "react-icons/lu";
import { invalidateCache } from "@/lib/client-cache";
import {
  evaluatePassword,
  validateEmail,
  validateOtp,
} from "@/lib/auth-validation";

type OtpMode = "email-verification" | "sign-in" | "reset-password";

const STORAGE_KEY = "aven:pending-otp";

function VerifyOtpInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [mode, setMode] = useState<OtpMode>("email-verification");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [touched, setTouched] = useState<{
    email?: boolean;
    otp?: boolean;
    password?: boolean;
    confirmPassword?: boolean;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(45);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const qpMode = searchParams.get("mode") as OtpMode | null;
    const qpEmail = searchParams.get("email") || "";
    const validModes: OtpMode[] = [
      "email-verification",
      "sign-in",
      "reset-password",
    ];

    if (qpMode && validModes.includes(qpMode) && qpEmail) {
      setMode(qpMode);
      setEmail(qpEmail.trim().toLowerCase());
      try {
        sessionStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ mode: qpMode, email: qpEmail.trim().toLowerCase() })
        );
      } catch {}
      return;
    }

    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { mode?: OtpMode; email?: string };
        if (parsed.mode && validModes.includes(parsed.mode)) setMode(parsed.mode);
        if (parsed.email) setEmail(parsed.email);
      }
    } catch {}
  }, [searchParams]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const emailCheck = useMemo(() => validateEmail(email), [email]);
  const otpCheck = useMemo(() => validateOtp(otp), [otp]);
  const passwordEval = useMemo(() => evaluatePassword(password), [password]);
  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;

  async function postJson(path: string, body: Record<string, unknown>) {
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
        throw new Error(data.message || data.error || "Verification failed");
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  async function handleResend() {
    setError(null);
    setInfo(null);
    if (!emailCheck.valid) {
      setTouched((t) => ({ ...t, email: true }));
      setError(emailCheck.error || "Enter a valid email address.");
      return;
    }
    setResending(true);
    try {
      if (mode === "reset-password") {
        await postJson("/api/auth/email-otp/request-password-reset", {
          email: email.trim().toLowerCase(),
        });
      } else {
        await postJson("/api/auth/email-otp/send-verification-otp", {
          email: email.trim().toLowerCase(),
          type: mode === "sign-in" ? "sign-in" : "email-verification",
        });
      }
      setInfo(`A fresh 6-digit code was sent to ${email.trim().toLowerCase()}.`);
      setCooldown(60);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not resend verification code."
      );
    } finally {
      setResending(false);
    }
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setTouched({
      email: true,
      otp: true,
      password: mode === "reset-password",
      confirmPassword: mode === "reset-password",
    });

    if (!emailCheck.valid) {
      setError(emailCheck.error || "Enter a valid email address.");
      return;
    }
    if (!otpCheck.valid) {
      setError(otpCheck.error || "Enter the exact 6-digit numeric code.");
      return;
    }
    if (mode === "reset-password") {
      if (!passwordEval.valid) {
        setError(
          "Password must be 8+ chars with uppercase, lowercase, number, special character, and no spaces."
        );
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    const cleanEmail = email.trim().toLowerCase();
    setSubmitting(true);
    try {
      if (mode === "email-verification") {
        await postJson("/api/auth/email-otp/verify-email", {
          email: cleanEmail,
          otp: otp.trim(),
        });
        try {
          sessionStorage.removeItem(STORAGE_KEY);
        } catch {}
        invalidateCache();
        router.replace("/jobs");
      } else if (mode === "sign-in") {
        await postJson("/api/auth/sign-in/email-otp", {
          email: cleanEmail,
          otp: otp.trim(),
        });
        try {
          sessionStorage.removeItem(STORAGE_KEY);
        } catch {}
        invalidateCache();
        router.replace("/jobs");
      } else {
        await postJson("/api/auth/email-otp/reset-password", {
          email: cleanEmail,
          otp: otp.trim(),
          password,
        });
        try {
          sessionStorage.removeItem(STORAGE_KEY);
        } catch {}
        router.replace("/onboarding?mode=login");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Invalid or expired OTP code."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const heading =
    mode === "email-verification"
      ? "Verify your email"
      : mode === "sign-in"
        ? "Sign in with OTP"
        : "Reset your password";

  const subtitle =
    mode === "email-verification"
      ? "Enter the 6-digit verification code sent to your email so your profile is verified."
      : mode === "sign-in"
        ? "Enter the 6-digit sign-in code sent to your email."
        : "Enter the 6-digit reset code from your email and choose a strong new password.";

  return (
    <div className="min-h-[100dvh] w-full bg-[#F2F8F5] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-[28px] bg-white border border-[#E2ECE6] shadow-[0_20px_50px_rgba(15,41,26,0.08)] overflow-hidden">
        <div className="bg-[#0B2919] px-6 py-6 text-white">
          <div className="flex items-center justify-between">
            <Link
              href="/onboarding"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/80 hover:text-white"
            >
              <ArrowLeft className="w-4 h-4" /> Back
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80]" />
              Secure Verification
            </span>
          </div>
          <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight">
            {heading}
          </h1>
          <p className="mt-1 text-xs text-white/80 leading-relaxed">
            {subtitle}
          </p>
        </div>

        <form onSubmit={handleVerify} noValidate className="p-6 space-y-4">
          {info && (
            <div className="flex items-start gap-2 rounded-xl bg-[#DCFCE7] border border-[#BBF7D0] p-3 text-xs font-medium text-[#15803D]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          {/* Email */}
          <div className="space-y-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#6C8575]">
              Email Address
            </label>
            <div
              className={`flex items-center gap-3 rounded-2xl bg-[#EFF3F1] border px-4 py-3 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                touched.email && !emailCheck.valid
                  ? "border-red-400 bg-red-50/40"
                  : emailCheck.valid
                    ? "border-[#16A34A]"
                    : "border-transparent"
              }`}
            >
              <Mail className="w-4 h-4 text-[#6C8575] shrink-0" />
              <input
                type="email"
                name="email"
                autoComplete="email"
                spellCheck={false}
                maxLength={254}
                placeholder="name@example.com"
                value={email}
                onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                onChange={(e) => setEmail(e.target.value.replace(/\s/g, ""))}
                className="w-full bg-transparent text-sm text-[#0F291A] placeholder:text-[#7A9184] outline-none"
              />
            </div>
            {touched.email && !emailCheck.valid && (
              <p className="px-2 text-[11px] font-medium text-red-600">
                {emailCheck.error}
              </p>
            )}
          </div>

          {/* 6-digit OTP */}
          <div className="space-y-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#6C8575]">
              6-Digit Verification Code
            </label>
            <input
              type="text"
              name="otp"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              placeholder="000000"
              value={otp}
              onBlur={() => setTouched((t) => ({ ...t, otp: true }))}
              onChange={(e) =>
                setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
              }
              className={`w-full text-center font-[family-name:var(--font-mono)] tracking-[0.45em] text-xl font-bold rounded-2xl bg-[#EFF3F1] text-[#0F291A] border px-4 py-3.5 outline-none transition-all focus:bg-white focus:border-[#16A34A] ${
                touched.otp && !otpCheck.valid
                  ? "border-red-400 bg-red-50/40"
                  : otpCheck.valid
                    ? "border-[#16A34A]"
                    : "border-transparent"
              }`}
            />
            {touched.otp && !otpCheck.valid && (
              <p className="px-2 text-[11px] font-medium text-red-600">
                {otpCheck.error}
              </p>
            )}
          </div>

          {/* New Password (Reset mode) */}
          {mode === "reset-password" && (
            <>
              <div className="space-y-1.5">
                <div
                  className={`flex items-center gap-3 rounded-2xl bg-[#EFF3F1] border px-4 py-3 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                    touched.password && !passwordEval.valid
                      ? "border-red-400 bg-red-50/40"
                      : password.length > 0 && passwordEval.valid
                        ? "border-[#16A34A]"
                        : "border-transparent"
                  }`}
                >
                  <Lock className="w-4 h-4 text-[#6C8575] shrink-0" />
                  <input
                    type={showPassword ? "text" : "password"}
                    name="new-password"
                    autoComplete="new-password"
                    spellCheck={false}
                    maxLength={128}
                    placeholder="New Password"
                    value={password}
                    onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-transparent text-sm text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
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
                {(password.length > 0 || touched.password) && (
                  <div className="px-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] font-medium">
                    {[
                      { ok: passwordEval.checks.length, label: "8+ chars" },
                      { ok: passwordEval.checks.upper, label: "A–Z" },
                      { ok: passwordEval.checks.lower, label: "a–z" },
                      { ok: passwordEval.checks.number, label: "0–9" },
                      { ok: passwordEval.checks.special, label: "Symbol" },
                      { ok: passwordEval.checks.noSpaces, label: "No spaces" },
                    ].map((rule) => (
                      <span
                        key={rule.label}
                        className={rule.ok ? "text-[#16A34A]" : "text-[#94A3B8]"}
                      >
                        {rule.ok ? "✓" : "•"} {rule.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div
                  className={`flex items-center gap-3 rounded-2xl bg-[#EFF3F1] border px-4 py-3 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                    (touched.confirmPassword || confirmPassword.length > 0) &&
                    !passwordsMatch
                      ? "border-red-400 bg-red-50/40"
                      : passwordsMatch
                        ? "border-[#16A34A]"
                        : "border-transparent"
                  }`}
                >
                  <Lock className="w-4 h-4 text-[#6C8575] shrink-0" />
                  <input
                    type={showConfirm ? "text" : "password"}
                    name="confirm-password"
                    autoComplete="new-password"
                    spellCheck={false}
                    maxLength={128}
                    placeholder="Confirm new password"
                    value={confirmPassword}
                    onBlur={() =>
                      setTouched((t) => ({ ...t, confirmPassword: true }))
                    }
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full bg-transparent text-sm text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                  />
                  <button
                    type="button"
                    aria-label={showConfirm ? "Hide password" : "Show password"}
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
                {(touched.confirmPassword || confirmPassword.length > 0) && (
                  <p
                    className={`px-2 text-[11px] font-medium ${
                      passwordsMatch ? "text-[#16A34A]" : "text-red-600"
                    }`}
                  >
                    {passwordsMatch
                      ? "Passwords match"
                      : "Passwords do not match"}
                  </p>
                )}
              </div>
            </>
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
            className="w-full rounded-full bg-[#16A34A] text-white py-3.5 text-sm font-bold shadow-sm hover:bg-[#15803D] disabled:opacity-70 transition-all flex items-center justify-center gap-2"
          >
            {submitting ? (
              <>
                <Loader className="w-4 h-4 animate-spin" />
                <span>Verifying...</span>
              </>
            ) : mode === "reset-password" ? (
              "Verify & Update Password"
            ) : (
              "Verify & Continue"
            )}
          </button>

          <div className="flex items-center justify-between pt-1 text-xs">
            <button
              type="button"
              disabled={resending || cooldown > 0}
              onClick={handleResend}
              className="font-semibold text-[#16A34A] hover:underline disabled:text-[#94A3B8] disabled:no-underline"
            >
              {resending
                ? "Sending..."
                : cooldown > 0
                  ? `Resend code in ${cooldown}s`
                  : "Resend 6-digit code"}
            </button>

            {mode === "email-verification" && (
              <Link
                href="/jobs"
                className="font-medium text-[#64748B] hover:text-[#0F291A] hover:underline"
              >
                Verify later
              </Link>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export default function VerifyOtpPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] bg-[#F2F8F5] flex items-center justify-center">
          <Loader className="w-6 h-6 animate-spin text-[#16A34A]" />
        </div>
      }
    >
      <VerifyOtpInner />
    </Suspense>
  );
}
