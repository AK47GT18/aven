import { NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";
import {
  evaluatePassword,
  validateEmail,
  validateName,
  validateOtp,
} from "@/lib/auth-validation";
import { enforceRateLimit } from "@/lib/rate-limit";

const handler = toNextJsHandler(auth);

export const GET = handler.GET;

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, {
    keyPrefix: "auth-post",
    limit: 25,
    windowMs: 60_000,
    message: "Too many authentication attempts. Please wait a minute and try again.",
  });
  if (limited) return limited;

  const { pathname } = new URL(request.url);
  if (
    pathname.endsWith("/sign-up/email") ||
    pathname.endsWith("/sign-in/email") ||
    pathname.endsWith("/sign-in/email-otp") ||
    pathname.endsWith("/email-otp/verify-email") ||
    pathname.endsWith("/email-otp/reset-password") ||
    pathname.endsWith("/email-otp/send-verification-otp") ||
    pathname.endsWith("/email-otp/request-password-reset")
  ) {
    const cloned = request.clone();
    const body = (await cloned.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;

    if (body) {
      if (typeof body.email === "string") {
        const emailCheck = validateEmail(body.email);
        if (!emailCheck.valid) {
          return NextResponse.json(
            { error: emailCheck.error, message: emailCheck.error },
            { status: 400 }
          );
        }
      }

      if (pathname.endsWith("/sign-up/email") && typeof body.name === "string") {
        const nameCheck = validateName(body.name);
        if (!nameCheck.valid) {
          return NextResponse.json(
            { error: nameCheck.error, message: nameCheck.error },
            { status: 400 }
          );
        }
      }

      if (
        (pathname.endsWith("/sign-up/email") ||
          pathname.endsWith("/email-otp/reset-password")) &&
        typeof body.password === "string"
      ) {
        const pwCheck = evaluatePassword(body.password);
        if (!pwCheck.valid) {
          const msg =
            "Password must be 8–128 characters with uppercase, lowercase, number, special character, and no spaces.";
          return NextResponse.json({ error: msg, message: msg }, { status: 400 });
        }
      }

      if (
        (pathname.endsWith("/sign-in/email-otp") ||
          pathname.endsWith("/email-otp/verify-email") ||
          pathname.endsWith("/email-otp/reset-password")) &&
        typeof body.otp === "string"
      ) {
        const otpCheck = validateOtp(body.otp);
        if (!otpCheck.valid) {
          return NextResponse.json(
            { error: otpCheck.error, message: otpCheck.error },
            { status: 400 }
          );
        }
      }
    }
  }

  const startedAt = Date.now();
  const res = await handler.POST(request);
  const elapsedMs = Date.now() - startedAt;
  if (elapsedMs > 3000) {
    console.warn(`[Aven Auth] Slow POST ${request.url} (${elapsedMs}ms)`);
  }
  return res;
}
