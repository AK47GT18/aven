"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LuChevronLeft as ChevronLeft,
  LuEye as Eye,
  LuEyeOff as EyeOff,
  LuGraduationCap as GradCap,
  LuInfo as Info,
  LuLoaderCircle as Loader,
  LuLock as Lock,
  LuMail as Mail,
  LuTruck as Truck,
  LuUser as User,
  LuX as X,
} from "react-icons/lu";
import { invalidateCache } from "@/lib/client-cache";
import {
  evaluatePassword,
  sanitizeNameInput,
  validateEmail,
  validateName,
  validateOtp,
} from "@/lib/auth-validation";

type AuthView =
  | "login"
  | "register"
  | "otp-request"
  | "otp-verify"
  | "verify-signup-otp"
  | "forgot-email"
  | "forgot-reset";

interface ReferenceProgramme {
  id: string;
  institution: string;
  levelName: string;
  programme: string;
  fieldName: string;
}

interface ReferenceField {
  id: string;
  name: string;
  relatedFields: string[];
}

const LEVELS = [
  "JCE",
  "MSCE",
  "Certificate",
  "Diploma",
  "Bachelors",
  "Masters",
  "PhD",
];
const DRIVING_CLASSES = [
  "Class A (Motorcycle)",
  "Class B (Light Vehicle)",
  "Class C1 (Medium Truck)",
  "Class C (Heavy Truck)",
  "Class CE (Articulated / Trailer)",
  "Class PSV (Passenger Service)",
  "Class D (Earthmoving / Plant)",
];

/**
 * Checks if a typed qualification/paper is obvious rubbish (e.g. "asdf", "12345", "xxxxxx", no vowels).
 */
function isGibberishPaper(raw: string): boolean {
  const clean = raw.trim();
  if (!clean) return false;
  if (clean.length < 3) return true;
  if (!/[a-zA-Z]{2,}/.test(clean)) return true;
  if (/[^a-zA-Z0-9\s&(),.'/-]/.test(clean)) return true;
  if (/(.)\1{3,}/i.test(clean)) return true; // 4+ identical chars in a row
  const lettersOnly = clean.replace(/[^a-zA-Z]/g, "");
  if (lettersOnly.length >= 5 && !/[aeiouAEIOU]/.test(lettersOnly)) return true;
  if (/^(asdf|qwer|zxcv|test|rubbish|blah|none|na|n\/a|xyz)+$/i.test(clean)) {
    return true;
  }
  const tokens = clean.toLowerCase().split(/\s+/).filter(Boolean);
  if (
    tokens.length === 1 &&
    tokens[0].length >= 6 &&
    !/[aeiou]{1}/i.test(tokens[0].slice(0, 5))
  ) {
    return true;
  }
  return false;
}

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
  const router = useRouter();
  const [view, setView] = useState<AuthView>(initialView);
  const [signupStep, setSignupStep] = useState<1 | 2 | 3>(1);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Step 2: Qualification & Paper matching
  const [signupLevel, setSignupLevel] = useState("");
  const [signupProgramme, setSignupProgramme] = useState("");
  const [signupField, setSignupField] = useState("");
  const [refProgrammes, setRefProgrammes] = useState<ReferenceProgramme[]>([]);
  const [refFields, setRefFields] = useState<ReferenceField[]>([]);

  // Step 3: Independent Driving + Other Licences & Skills
  const [hasDriving, setHasDriving] = useState(false);
  const [drivingClass, setDrivingClass] = useState("");
  const [otherLicence, setOtherLicence] = useState("");
  const [skillInput, setSkillInput] = useState("");
  const [skillsList, setSkillsList] = useState<string[]>([]);

  const [otp, setOtp] = useState("");
  const [touched, setTouched] = useState<{
    name?: boolean;
    email?: boolean;
    password?: boolean;
    confirmPassword?: boolean;
    otp?: boolean;
  }>({});
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  useEffect(() => {
    fetch("/api/reference?includeProgrammes=1")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.programmes) setRefProgrammes(data.programmes);
        if (data?.fields) setRefFields(data.fields);
      })
      .catch(() => null);
  }, []);

  const paperEvaluation = useMemo(() => {
    const q = signupProgramme.trim();
    if (!q) {
      return {
        status: "empty" as const,
        matchedProgrammes: [] as ReferenceProgramme[],
        matchedFields: [] as ReferenceField[],
      };
    }
    if (isGibberishPaper(q)) {
      return {
        status: "invalid" as const,
        matchedProgrammes: [] as ReferenceProgramme[],
        matchedFields: [] as ReferenceField[],
      };
    }

    const tokens = q
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);

    const matchedProgrammes = refProgrammes
      .filter((p) => {
        const hay = `${p.programme} ${p.fieldName} ${p.institution}`.toLowerCase();
        return tokens.some((t) => hay.includes(t));
      })
      .slice(0, 5);

    const matchedFields = refFields
      .filter((f) => {
        const hay = `${f.name} ${f.relatedFields.join(" ")}`.toLowerCase();
        return tokens.some((t) => hay.includes(t));
      })
      .slice(0, 4);

    if (matchedProgrammes.length === 0 && matchedFields.length === 0) {
      return {
        status: "not_found" as const,
        matchedProgrammes,
        matchedFields,
      };
    }

    return {
      status: "matched" as const,
      matchedProgrammes,
      matchedFields,
    };
  }, [signupProgramme, refProgrammes, refFields]);

  const nameCheck = useMemo(() => validateName(name), [name]);
  const emailCheck = useMemo(() => validateEmail(email), [email]);
  const passwordEval = useMemo(() => evaluatePassword(password), [password]);
  const otpCheck = useMemo(() => validateOtp(otp), [otp]);
  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;

  const triggerError = (message: string) => {
    setError(message);
    setShakeKey((k) => k + 1);
  };

  const switchView = (next: AuthView) => {
    setError(null);
    setInfo(null);
    setTouched({});
    setSignupStep(1);
    setView(next);
  };

  const validEmail = () => {
    const clean = email.trim().toLowerCase();
    const res = validateEmail(clean);
    if (!res.valid) {
      setTouched((t) => ({ ...t, email: true }));
      triggerError(res.error || "Please enter a valid email address.");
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
      invalidateCache();
      await onSuccess({ isNewSignup: false });
    } catch (err) {
      triggerError(err instanceof Error ? err.message : "Invalid credentials");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterStepSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (signupStep === 1) {
      setTouched((t) => ({
        ...t,
        name: true,
        email: true,
        password: true,
        confirmPassword: true,
      }));
      if (!nameCheck.valid) {
        triggerError(nameCheck.error || "Please enter a valid full name.");
        return;
      }
      if (!validEmail()) return;
      if (!passwordEval.valid) {
        triggerError(
          "Password must be 8+ chars with uppercase, lowercase, number, special character, and no spaces."
        );
        return;
      }
      if (password !== confirmPassword) {
        triggerError("Passwords do not match.");
        return;
      }
      setSignupStep(2);
      return;
    }

    if (signupStep === 2) {
      if (!signupLevel) {
        triggerError("Please select your qualification level.");
        return;
      }
      const needsPaper = !["JCE", "MSCE"].includes(signupLevel);
      if (signupProgramme.trim() && paperEvaluation.status === "invalid") {
        triggerError(
          "Invalid qualification — please type a real degree, diploma, or paper."
        );
        return;
      }
      if (needsPaper && !signupProgramme.trim() && !signupField) {
        triggerError(
          "Enter your degree/paper or select General to continue."
        );
        return;
      }
      if (
        signupProgramme.trim() &&
        paperEvaluation.status === "not_found" &&
        !signupField
      ) {
        setSignupField("General");
      }
      setSignupStep(3);
      return;
    }

    // Step 3: Submit registration + save profile
    const cleanEmail = validEmail();
    if (!cleanEmail) return;
    setSubmitting(true);
    try {
      await postAuth("/api/auth/sign-up/email", {
        name: name.trim(),
        email: cleanEmail,
        password,
      });

      const finalLicence = hasDriving
        ? drivingClass || "Driving Licence"
        : otherLicence.trim() || null;

      await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          level: signupLevel || null,
          programme: signupProgramme.trim() || null,
          field: signupField || null,
          licence: finalLicence,
          licenceLevel:
            hasDriving && otherLicence.trim() ? otherLicence.trim() : null,
          skills: skillsList,
          experienceYears: 0,
          notificationsEnabled: true,
        }),
      }).catch(() => null);

      // Always send email verification OTP on signup and route to dedicated /verify-otp page
      try {
        await postAuth("/api/auth/email-otp/send-verification-otp", {
          email: cleanEmail,
          type: "email-verification",
        });
        try {
          sessionStorage.setItem(
            "aven:pending-otp",
            JSON.stringify({ mode: "email-verification", email: cleanEmail })
          );
        } catch {}
        invalidateCache();
        router.push(
          `/verify-otp?mode=email-verification&email=${encodeURIComponent(cleanEmail)}`
        );
        return;
      } catch {
        // Proceed if OTP dispatch fails transiently
      }

      invalidateCache();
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
      try {
        sessionStorage.setItem(
          "aven:pending-otp",
          JSON.stringify({ mode: "sign-in", email: cleanEmail })
        );
      } catch {}
      router.push(
        `/verify-otp?mode=sign-in&email=${encodeURIComponent(cleanEmail)}`
      );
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
    if (!otpCheck.valid) {
      setTouched((t) => ({ ...t, otp: true }));
      triggerError(otpCheck.error || "Enter the 6-digit code from your email.");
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
    if (!otpCheck.valid) {
      setTouched((t) => ({ ...t, otp: true }));
      triggerError(otpCheck.error || "Enter the 6-digit verification code.");
      return;
    }
    setSubmitting(true);
    try {
      await postAuth("/api/auth/email-otp/verify-email", {
        email: cleanEmail,
        otp: otp.trim(),
      });
      invalidateCache();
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
      try {
        sessionStorage.setItem(
          "aven:pending-otp",
          JSON.stringify({ mode: "reset-password", email: cleanEmail })
        );
      } catch {}
      router.push(
        `/verify-otp?mode=reset-password&email=${encodeURIComponent(cleanEmail)}`
      );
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
    if (!otpCheck.valid) {
      setTouched((t) => ({ ...t, otp: true }));
      triggerError(otpCheck.error || "Enter the 6-digit reset code.");
      return;
    }
    if (!passwordEval.valid) {
      setTouched((t) => ({ ...t, password: true }));
      triggerError(
        "New password must be 8+ chars with uppercase, lowercase, number, special character, and no spaces."
      );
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
        ? handleRegisterStepSubmit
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
      {/* Responsive Hybrid: Curved Botanical Header on Mobile (Login & Register) + Left-Image Curved Desktop Split */}
      <div
        className={`relative w-full bg-white overflow-hidden grid grid-cols-1 md:grid-cols-[1.1fr_1fr] ${
          fullPage
            ? "min-h-[100dvh] md:min-h-[640px] md:max-w-5xl md:rounded-[32px] md:shadow-[0_24px_60px_rgba(15,41,26,0.10)] md:border md:border-[#E2ECE6]"
            : "max-w-5xl rounded-[32px] shadow-[0_24px_60px_rgba(15,41,26,0.10)] border border-[#E2ECE6] md:min-h-[620px]"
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
          {/* MOBILE TOP SECTION: Curved Botanical Leaves on BOTH Login & Register */}
          <div className="md:hidden">
            {view === "login" || view === "register" ? (
              <div className="relative h-44 w-full overflow-hidden bg-[#0B2919] shrink-0">
                <img
                  src="/images/auth-leaves.jpg?v=2"
                  alt="Aven Malawi"
                  className="h-full w-full object-cover opacity-90"
                />
                {view === "register" && (
                  <button
                    type="button"
                    onClick={() => {
                      if (signupStep > 1) setSignupStep((s) => (s - 1) as 1 | 2 | 3);
                      else switchView("login");
                    }}
                    aria-label="Back"
                    className="absolute top-4 left-4 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-[#14532D] shadow-sm"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                )}
                <div className="absolute inset-0 bg-[#052E16]/25 flex items-center justify-center pb-7">
                  <svg
                    viewBox="0 0 64 64"
                    fill="none"
                    className="w-12 h-12 drop-shadow-[0_4px_12px_rgba(0,0,0,0.4)]"
                  >
                    <path
                      d="M32 10L14 50H23L27 40H37L41 50H50L32 10ZM29.2 33.5L32 26.2L34.8 33.5H29.2Z"
                      fill="#FFFFFF"
                    />
                  </svg>
                </div>
                <svg
                  viewBox="0 0 1440 220"
                  preserveAspectRatio="none"
                  className="absolute -bottom-px left-0 w-full h-16 text-white fill-current"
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

          {/* Decorative Leaf Accent on Right Edge */}
          <LeafAccent
            className={`pointer-events-none absolute right-[-10px] w-16 h-16 opacity-90 ${
              view === "login" || view === "register"
                ? "top-[164px] md:top-6"
                : "top-6"
            }`}
          />

          {/* FORM BODY */}
          <div
            key={shakeKey}
            className={`mx-auto w-full max-w-md px-6 pb-6 pt-1 sm:px-8 md:py-8 flex-1 flex flex-col justify-center ${
              shakeKey > 0 ? "animate-auth-shake" : ""
            }`}
          >
            {view === "register" && signupStep > 1 && (
              <button
                type="button"
                onClick={() => setSignupStep((s) => (s - 1) as 1 | 2 | 3)}
                className="hidden md:inline-flex items-center gap-1 text-xs font-semibold text-[#4A6355] hover:text-[#16A34A] mb-2 w-fit"
              >
                <ChevronLeft className="w-4 h-4" /> Back to Step {signupStep - 1}
              </button>
            )}

            <div className="text-center space-y-1 mb-5">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#14532D]">
                {view === "login"
                  ? "Welcome back"
                  : view === "register"
                    ? signupStep === 1
                      ? "Register"
                      : signupStep === 2
                        ? "Your Qualifications"
                        : "Driving & Skills"
                    : view === "otp-request" || view === "otp-verify"
                      ? "Sign in with OTP"
                      : view === "verify-signup-otp"
                        ? "Verify email"
                        : "Reset password"}
              </h1>
              <p className="text-xs sm:text-sm text-[#6C8575]">
                {view === "login"
                  ? "login to your account"
                  : view === "register"
                    ? signupStep === 1
                      ? "Step 1 of 3 · Create your account"
                      : signupStep === 2
                        ? "Step 2 of 3 · Match your papers & field"
                        : "Step 3 of 3 · Driving licence & skills"
                    : view === "otp-request"
                      ? "We'll send a 6-digit code to your email"
                      : view === "otp-verify" || view === "verify-signup-otp"
                        ? "Enter the 6-digit code sent to your email"
                        : view === "forgot-email"
                          ? "Enter your email to receive a reset code"
                          : "Enter the 6-digit code and new password"}
              </p>

              {view === "register" && (
                <div className="flex items-center justify-center gap-1.5 pt-1.5">
                  {[1, 2, 3].map((s) => (
                    <span
                      key={s}
                      className={`h-1.5 rounded-full transition-all ${
                        s === signupStep
                          ? "w-7 bg-[#16A34A]"
                          : s < signupStep
                            ? "w-3 bg-[#16A34A]/50"
                            : "w-3 bg-[#E2ECE6]"
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            {info && (
              <div className="mb-3 flex items-start gap-2 rounded-xl bg-[#DCFCE7] border border-[#BBF7D0] p-3 text-xs font-medium text-[#15803D]">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{info}</span>
              </div>
            )}

            <form onSubmit={submitHandler} noValidate className="space-y-3.5">
              {/* STEP 1 OF REGISTER: Account Details (Larger Inputs + Inline Validation) */}
              {view === "register" && signupStep === 1 && (
                <div className="space-y-1">
                  <div
                    className={`flex items-center gap-3 rounded-2xl bg-[#EFF3F1] border px-4 py-3.5 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                      touched.name && !nameCheck.valid
                        ? "border-red-400 bg-red-50/40"
                        : touched.name && nameCheck.valid
                          ? "border-[#16A34A]"
                          : "border-transparent"
                    }`}
                  >
                    <User className="w-5 h-5 text-[#6C8575] shrink-0" />
                    <input
                      type="text"
                      name="name"
                      autoComplete="name"
                      maxLength={80}
                      placeholder="Full Name"
                      value={name}
                      onBlur={() => setTouched((t) => ({ ...t, name: true }))}
                      onChange={(e) => setName(sanitizeNameInput(e.target.value))}
                      className="w-full bg-transparent text-[15px] text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                    />
                  </div>
                  {touched.name && !nameCheck.valid && (
                    <p className="px-2 text-[11px] font-medium text-red-600">
                      {nameCheck.error}
                    </p>
                  )}
                </div>
              )}

              {(view === "login" ||
                (view === "register" && signupStep === 1) ||
                view === "otp-request" ||
                view === "forgot-email") && (
                <div className="space-y-1">
                  <div
                    className={`flex items-center gap-3 rounded-2xl bg-[#EFF3F1] border px-4 py-3.5 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                      touched.email && !emailCheck.valid
                        ? "border-red-400 bg-red-50/40"
                        : touched.email && emailCheck.valid
                          ? "border-[#16A34A]"
                          : "border-transparent"
                    }`}
                  >
                    <Mail className="w-5 h-5 text-[#6C8575] shrink-0" />
                    <input
                      type="email"
                      name="email"
                      autoComplete="email"
                      spellCheck={false}
                      maxLength={254}
                      placeholder="Enter Email"
                      value={email}
                      onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                      onChange={(e) => setEmail(e.target.value.replace(/\s/g, ""))}
                      className="w-full bg-transparent text-[15px] text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                    />
                  </div>
                  {touched.email && !emailCheck.valid && (
                    <p className="px-2 text-[11px] font-medium text-red-600">
                      {emailCheck.error}
                    </p>
                  )}
                </div>
              )}

              {(view === "otp-verify" ||
                view === "verify-signup-otp" ||
                view === "forgot-reset") && (
                <div className="space-y-1">
                  <input
                    type="text"
                    name="otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="\d{6}"
                    maxLength={6}
                    placeholder="6-Digit OTP"
                    value={otp}
                    onBlur={() => setTouched((t) => ({ ...t, otp: true }))}
                    onChange={(e) =>
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    className={`w-full text-center font-[family-name:var(--font-mono)] tracking-[0.45em] text-lg font-bold rounded-2xl bg-[#EFF3F1] text-[#0F291A] border px-4 py-3.5 outline-none transition-all focus:bg-white focus:border-[#16A34A] ${
                      touched.otp && !otpCheck.valid
                        ? "border-red-400 bg-red-50/40"
                        : touched.otp && otpCheck.valid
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
              )}

              {view === "login" && (
                <div className="space-y-1">
                  <div
                    className={`flex items-center gap-3 rounded-2xl bg-[#EFF3F1] border px-4 py-3.5 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                      touched.password && password.length < 8
                        ? "border-red-400 bg-red-50/40"
                        : "border-transparent"
                    }`}
                  >
                    <Lock className="w-5 h-5 text-[#6C8575] shrink-0" />
                    <input
                      type={showPassword ? "text" : "password"}
                      name="password"
                      autoComplete="current-password"
                      spellCheck={false}
                      maxLength={128}
                      placeholder="Password"
                      value={password}
                      onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full bg-transparent text-[15px] text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((v) => !v)}
                      className="text-[#6C8575] hover:text-[#0F291A]"
                    >
                      {showPassword ? (
                        <EyeOff className="w-5 h-5" />
                      ) : (
                        <Eye className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                  {touched.password && password.length < 8 && (
                    <p className="px-2 text-[11px] font-medium text-red-600">
                      Password must be at least 8 characters.
                    </p>
                  )}
                </div>
              )}

              {((view === "register" && signupStep === 1) ||
                view === "forgot-reset") && (
                <>
                  <div className="space-y-1.5">
                    <div
                      className={`flex items-center gap-3 rounded-2xl bg-[#EFF3F1] border px-4 py-3.5 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                        touched.password && !passwordEval.valid
                          ? "border-red-400 bg-red-50/40"
                          : password.length > 0 && passwordEval.valid
                            ? "border-[#16A34A]"
                            : "border-transparent"
                      }`}
                    >
                      <Lock className="w-5 h-5 text-[#6C8575] shrink-0" />
                      <input
                        type={showPassword ? "text" : "password"}
                        name="new-password"
                        autoComplete="new-password"
                        spellCheck={false}
                        maxLength={128}
                        placeholder={
                          view === "forgot-reset" ? "New Password" : "Password"
                        }
                        value={password}
                        onBlur={() =>
                          setTouched((t) => ({ ...t, password: true }))
                        }
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full bg-transparent text-[15px] text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                      />
                      <button
                        type="button"
                        aria-label={
                          showPassword ? "Hide password" : "Show password"
                        }
                        onClick={() => setShowPassword((v) => !v)}
                        className="text-[#6C8575] hover:text-[#0F291A]"
                      >
                        {showPassword ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <Eye className="w-5 h-5" />
                        )}
                      </button>
                    </div>

                    {(password.length > 0 || touched.password) && (
                      <div className="px-1.5 space-y-1.5">
                        <div className="flex items-center gap-1.5">
                          {[1, 2, 3, 4, 5].map((bar) => (
                            <span
                              key={bar}
                              className={`h-1 flex-1 rounded-full transition-colors ${
                                passwordEval.score >= bar
                                  ? passwordEval.valid
                                    ? "bg-[#16A34A]"
                                    : passwordEval.score >= 3
                                      ? "bg-amber-500"
                                      : "bg-red-500"
                                  : "bg-[#E2E8F0]"
                              }`}
                            />
                          ))}
                          <span className="text-[10px] font-bold text-[#64748B] ml-1">
                            {passwordEval.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 text-[10px] font-medium">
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
                              className={
                                rule.ok ? "text-[#16A34A]" : "text-[#94A3B8]"
                              }
                            >
                              {rule.ok ? "✓" : "•"} {rule.label}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div
                      className={`flex items-center gap-3 rounded-2xl bg-[#EFF3F1] border px-4 py-3.5 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                        (touched.confirmPassword || confirmPassword.length > 0) &&
                        !passwordsMatch
                          ? "border-red-400 bg-red-50/40"
                          : passwordsMatch
                            ? "border-[#16A34A]"
                            : "border-transparent"
                      }`}
                    >
                      <Lock className="w-5 h-5 text-[#6C8575] shrink-0" />
                      <input
                        type={showConfirm ? "text" : "password"}
                        name="confirm-password"
                        autoComplete="new-password"
                        spellCheck={false}
                        maxLength={128}
                        placeholder="Confirm password"
                        value={confirmPassword}
                        onBlur={() =>
                          setTouched((t) => ({ ...t, confirmPassword: true }))
                        }
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="w-full bg-transparent text-[15px] text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                      />
                      <button
                        type="button"
                        aria-label={
                          showConfirm ? "Hide password" : "Show password"
                        }
                        onClick={() => setShowConfirm((v) => !v)}
                        className="text-[#6C8575] hover:text-[#0F291A]"
                      >
                        {showConfirm ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <Eye className="w-5 h-5" />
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

              {/* STEP 2 OF REGISTER: Clean Qualification Pills & Smart Degree/Paper Matching */}
              {view === "register" && signupStep === 2 && (
                <div className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#6C8575]">
                      Highest Qualification Level
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {LEVELS.map((l) => {
                        const active = signupLevel === l;
                        return (
                          <button
                            key={l}
                            type="button"
                            onClick={() => {
                              setSignupLevel(l);
                              setError(null);
                              if (l === "JCE" || l === "MSCE") {
                                setSignupField((prev) => prev || "General");
                              }
                            }}
                            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition ${
                              active
                                ? "bg-[#16A34A] border-[#16A34A] text-white shadow-2xs"
                                : "bg-[#F8FAFC] border-[#E2E8F0] text-[#334155] hover:border-[#16A34A]/60"
                            }`}
                          >
                            {l}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[#6C8575]">
                      Degree, Diploma or Paper{" "}
                      {signupLevel === "JCE" || signupLevel === "MSCE"
                        ? "(optional)"
                        : ""}
                    </label>
                    <div
                      className={`flex items-center gap-3 rounded-2xl bg-[#EFF3F1] border px-4 py-3.5 transition-all focus-within:bg-white focus-within:border-[#16A34A] ${
                        paperEvaluation.status === "invalid"
                          ? "border-red-400 bg-red-50/40"
                          : "border-transparent"
                      }`}
                    >
                      <GradCap className="w-5 h-5 text-[#6C8575] shrink-0" />
                      <input
                        type="text"
                        placeholder="e.g. Computer Engineering, Accounting, Nursing"
                        value={signupProgramme}
                        onChange={(e) => {
                          setSignupProgramme(e.target.value);
                          setError(null);
                        }}
                        className="w-full bg-transparent text-[15px] text-[#0F291A] placeholder:text-[#7A9184] outline-none"
                      />
                      {signupProgramme && (
                        <button
                          type="button"
                          onClick={() => {
                            setSignupProgramme("");
                            setSignupField("");
                          }}
                          aria-label="Clear paper"
                          className="text-[#6C8575] hover:text-[#0F291A]"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Live Validation & Matching Feedback */}
                  {paperEvaluation.status === "invalid" && (
                    <p className="text-xs font-semibold text-red-600 px-1">
                      Invalid qualification — please type a real degree, diploma, or paper.
                    </p>
                  )}

                  {paperEvaluation.status === "matched" && (
                    <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-1.5 max-h-36 overflow-y-auto">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#16A34A]">
                        Matched Papers &amp; Fields (tap to select)
                      </p>
                      {paperEvaluation.matchedProgrammes.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSignupProgramme(p.programme);
                            setSignupField(p.fieldName);
                            if (!signupLevel) setSignupLevel(p.levelName);
                            setError(null);
                          }}
                          className="w-full text-left rounded-xl px-2.5 py-1.5 text-xs hover:bg-[#ECFDF5] transition"
                        >
                          <span className="font-semibold text-[#0F172A] block truncate">
                            {p.programme}
                          </span>
                          <span className="text-[11px] text-[#64748B]">
                            {p.levelName} · {p.fieldName} ({p.institution})
                          </span>
                        </button>
                      ))}
                      {paperEvaluation.matchedFields.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            setSignupField(f.name);
                            setError(null);
                          }}
                          className="w-full text-left rounded-xl px-2.5 py-1.5 text-xs hover:bg-[#ECFDF5] transition"
                        >
                          <span className="font-semibold text-[#15803D]">
                            Field: {f.name}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {paperEvaluation.status === "not_found" && (
                    <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 flex items-center justify-between gap-2">
                      <p className="text-xs text-amber-800">
                        We don&apos;t have that exact paper in our list yet.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setSignupField("General");
                          setError(null);
                        }}
                        className="shrink-0 rounded-full bg-amber-600 text-white px-3 py-1 text-[11px] font-bold hover:bg-amber-700"
                      >
                        Use General
                      </button>
                    </div>
                  )}

                  {signupField ? (
                    <div className="flex items-center justify-between rounded-xl bg-[#ECFDF5] border border-[#BBF7D0] px-3 py-2 text-xs font-semibold text-[#15803D]">
                      <span>Matched Field: {signupField}</span>
                      <button
                        type="button"
                        onClick={() => setSignupField("")}
                        className="text-[11px] underline"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSignupField("General");
                        setError(null);
                      }}
                      className="text-xs font-semibold text-[#64748B] hover:text-[#16A34A] underline"
                    >
                      Or continue with General / All Fields
                    </button>
                  )}
                </div>
              )}

              {/* STEP 3 OF REGISTER: Independent Driving Licence + Other Skills */}
              {view === "register" && signupStep === 3 && (
                <div className="space-y-3">
                  {/* Independent Driving Licence Section */}
                  <div className="rounded-2xl bg-[#EFF3F1] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#0F291A]">
                        <Truck className="w-4 h-4 text-[#16A34A] shrink-0" />
                        Do you have a Driving Licence?
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setHasDriving((v) => !v);
                          if (hasDriving) setDrivingClass("");
                        }}
                        className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold transition ${
                          hasDriving
                            ? "bg-[#16A34A] text-white"
                            : "bg-white text-[#475569] border border-[#CBD5E1]"
                        }`}
                      >
                        {hasDriving ? "Yes, I have one" : "No licence"}
                      </button>
                    </div>

                    {hasDriving && (
                      <select
                        value={drivingClass}
                        onChange={(e) => setDrivingClass(e.target.value)}
                        className="w-full rounded-xl bg-white border border-[#CBD5E1] px-3 py-2.5 text-xs font-medium text-[#0F291A] outline-none focus:border-[#16A34A]"
                      >
                        <option value="">Select Driving Class</option>
                        {DRIVING_CLASSES.map((dc) => (
                          <option key={dc} value={dc}>
                            {dc}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Other Professional Licence */}
                  <input
                    type="text"
                    placeholder="Other licence / board (e.g. NMCM, ICAM, TEVETA)"
                    value={otherLicence}
                    onChange={(e) => setOtherLicence(e.target.value)}
                    className="w-full rounded-2xl bg-[#EFF3F1] px-4 py-3.5 text-[15px] text-[#0F291A] placeholder:text-[#7A9184] outline-none focus:bg-white focus:ring-2 focus:ring-[#16A34A]"
                  />

                  {/* Skills Chips */}
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Add a skill (e.g. Excel, Plumbing, Sales)"
                        value={skillInput}
                        onChange={(e) => setSkillInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            const clean = skillInput.trim();
                            if (clean && !skillsList.includes(clean)) {
                              setSkillsList([...skillsList, clean]);
                            }
                            setSkillInput("");
                          }
                        }}
                        className="flex-1 rounded-2xl bg-[#EFF3F1] px-4 py-3 text-sm text-[#0F291A] placeholder:text-[#7A9184] outline-none focus:bg-white focus:ring-2 focus:ring-[#16A34A]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const clean = skillInput.trim();
                          if (clean && !skillsList.includes(clean)) {
                            setSkillsList([...skillsList, clean]);
                          }
                          setSkillInput("");
                        }}
                        className="rounded-2xl bg-[#16A34A] text-white px-4 text-xs font-bold hover:bg-[#15803D]"
                      >
                        Add
                      </button>
                    </div>
                    {skillsList.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {skillsList.map((sk) => (
                          <span
                            key={sk}
                            className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] text-[#15803D] px-3 py-1 text-xs font-semibold"
                          >
                            {sk}
                            <button
                              type="button"
                              onClick={() =>
                                setSkillsList(skillsList.filter((s) => s !== sk))
                              }
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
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
                className="w-full rounded-full bg-[#16A34A] text-white py-3.5 text-sm font-bold shadow-sm hover:bg-[#15803D] disabled:opacity-70 transition-all active:scale-[0.99] flex items-center justify-center gap-2 mt-1"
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
                  signupStep < 3 ? (
                    "Continue"
                  ) : (
                    "Sign Up"
                  )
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

            <p className="mt-2 text-center text-[10px] text-[#94A3B8]">
              By continuing, you agree to our{" "}
              <a
                href="/privacy"
                className="underline hover:text-[#16A34A]"
              >
                Privacy Policy &amp; Rules
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
