import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { emailOTP } from "better-auth/plugins";
import { expo } from "@better-auth/expo";
import nodemailer from "nodemailer";
import { prisma } from "./prisma";

async function dispatchOtpEmail(email: string, otp: string, type: string) {
  const smtpHost = process.env.EMAIL_HOST?.trim();
  const smtpPort = Number(process.env.EMAIL_PORT || "587");
  const smtpUser = process.env.EMAIL_USER?.trim();
  const smtpPass = process.env.EMAIL_PASS?.trim();
  const resendKey = process.env.RESEND_API_KEY?.trim();

  const subjectMap: Record<string, string> = {
    "sign-in": "Your Aven Malawi sign-in code",
    "email-verification": "Verify your Aven Malawi email",
    "forget-password": "Reset your Aven Malawi password",
    "change-email": "Confirm your Aven Malawi email change",
  };
  const subject = subjectMap[type] ?? "Your Aven Malawi verification code";
  const textBody = `Your 6-digit verification code is: ${otp}\n\nThis code expires in 10 minutes.`;

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
      });
      await transporter.sendMail({
        from: process.env.EMAIL_FROM || `Aven Malawi <${smtpUser}>`,
        to: email,
        subject,
        text: textBody,
      });
      return;
    } catch (err) {
      console.error("[Aven OTP] SMTP email delivery failed:", err);
    }
  }

  if (resendKey) {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM || "Aven Malawi <onboarding@resend.dev>",
        to: [email],
        subject,
        text: textBody,
      }),
    }).catch((err) => {
      console.error("[Aven OTP] Resend email delivery failed:", err);
    });
    return;
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(`\n[Aven OTP] (${type}) for ${email}: ${otp}\n`);
  }
}

export const auth = betterAuth({
  baseURL:
    process.env.BETTER_AUTH_URL ||
    (process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000"),
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "user",
        input: false, // Prevent users from setting their own role on sign-up
      },
    },
  },
  trustedOrigins: [
    "aven://",
    "exp://",
    "https://aven-theta-lemon.vercel.app",
    "http://localhost:3000",
  ],
  plugins: [
    expo(),
    emailOTP({
      otpLength: 6,
      expiresIn: 600,
      allowedAttempts: 5,
      storeOTP: "hashed",
      async sendVerificationOTP({ email, otp, type }) {
        await dispatchOtpEmail(email, otp, type);
      },
    }),
    nextCookies(),
  ],
});
