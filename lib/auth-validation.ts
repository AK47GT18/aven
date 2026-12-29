export const NAME_RE = /^[\p{L}][\p{L}\s'.-]{0,78}[\p{L}.]$/u;

export const EMAIL_RE =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export const OTP_RE = /^\d{6}$/;

export const PASSWORD_RULES = {
  minLength: 8,
  maxLength: 128,
  upper: /[A-Z]/,
  lower: /[a-z]/,
  number: /\d/,
  special: /[^A-Za-z0-9\s]/,
  noSpaces: /^\S+$/,
} as const;

export function sanitizeNameInput(value: string): string {
  return value.replace(/[<>/{}[\]\\]/g, "").replace(/\s{2,}/g, " ");
}

export function validateName(value: string): { valid: boolean; error: string | null } {
  const clean = value.trim();
  if (clean.length < 2) {
    return { valid: false, error: "Full name must be at least 2 characters." };
  }
  if (clean.length > 80) {
    return { valid: false, error: "Full name must be 80 characters or fewer." };
  }
  if (!NAME_RE.test(clean)) {
    return {
      valid: false,
      error: "Use letters only (spaces, hyphens, and apostrophes allowed).",
    };
  }
  return { valid: true, error: null };
}

export function validateEmail(value: string): { valid: boolean; error: string | null } {
  const clean = value.trim().toLowerCase();
  if (!clean) {
    return { valid: false, error: "Email address is required." };
  }
  if (clean.length > 254 || !EMAIL_RE.test(clean)) {
    return { valid: false, error: "Enter a valid email address (e.g. name@example.com)." };
  }
  return { valid: true, error: null };
}

export function evaluatePassword(value: string) {
  const checks = {
    length:
      value.length >= PASSWORD_RULES.minLength &&
      value.length <= PASSWORD_RULES.maxLength,
    upper: PASSWORD_RULES.upper.test(value),
    lower: PASSWORD_RULES.lower.test(value),
    number: PASSWORD_RULES.number.test(value),
    special: PASSWORD_RULES.special.test(value),
    noSpaces: value.length > 0 && PASSWORD_RULES.noSpaces.test(value),
  };

  const passedCount = [
    checks.length,
    checks.upper,
    checks.lower,
    checks.number,
    checks.special,
  ].filter(Boolean).length;

  const valid =
    checks.length &&
    checks.upper &&
    checks.lower &&
    checks.number &&
    checks.special &&
    checks.noSpaces;

  return {
    valid,
    checks,
    score: passedCount,
    label:
      passedCount <= 2
        ? "Weak"
        : passedCount <= 4
          ? "Fair"
          : checks.noSpaces
            ? "Strong"
            : "Invalid",
  };
}

export function validateOtp(value: string): { valid: boolean; error: string | null } {
  const clean = value.trim();
  if (!OTP_RE.test(clean)) {
    return { valid: false, error: "Enter the exact 6-digit numeric code." };
  }
  return { valid: true, error: null };
}
