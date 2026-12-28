"use client";

import React from "react";
import Link from "next/link";
import {
  HiOutlineArrowLeft as ArrowLeft,
  HiOutlineCheckCircle as CheckCircle,
  HiOutlineLockClosed as LockClosed,
  HiOutlineShieldCheck as ShieldCheck,
  HiOutlineTrash as Trash2,
} from "react-icons/hi2";
import { AppShell } from "@/components/AppShell";

export default function PrivacyPolicyPage() {
  return (
    <AppShell
      title="Privacy Policy & Rules"
      subtitle="Data protection, security & community guidelines"
    >
      <div className="max-w-3xl mx-auto space-y-5">
        <Link
          href="/profile"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#16A34A]"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Profile
        </Link>

        {/* Overview Header */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-2.5 shadow-2xs">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#16A34A]">
            <ShieldCheck className="w-4 h-4" />
            Aven Malawi Privacy &amp; Trust
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0F172A]">
            Privacy Policy, Data Use &amp; Platform Rules
          </h2>
          <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
            Aven Malawi is built with a privacy-first approach. You can browse all
            verified Malawi jobs, scholarships, and career guides without creating an
            account. We only collect what is strictly needed when you choose to sign up.
          </p>
        </section>

        {/* 1. Data We Collect */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-3">
          <h3 className="font-display text-base font-bold text-[#0F172A]">
            1. Information We Collect
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm text-[#475569] leading-relaxed">
            <li>
              <strong className="text-[#0F172A]">Account Details:</strong> Your full
              name, email address, and securely hashed password (via Better Auth).
            </li>
            <li>
              <strong className="text-[#0F172A]">Optional Career Profile:</strong>{" "}
              Your qualification level, extra papers/degrees, career field, preferred
              district, driving or professional licence, years of experience, and skills.
            </li>
            <li>
              <strong className="text-[#0F172A]">Profile Photo (Optional):</strong>{" "}
              Compressed client-side to under 165 KB before upload.
            </li>
            <li>
              <strong className="text-[#0F172A]">Saved Items &amp; Alerts:</strong>{" "}
              Bookmarked jobs/scholarships, application stage (`saved`, `applied`,
              `interview`), and push notification tokens if you opt in.
            </li>
          </ul>
        </section>

        {/* 2. How We Use Your Data */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-3">
          <h3 className="font-display text-base font-bold text-[#0F172A]">
            2. How We Use Your Data
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm text-[#475569] leading-relaxed">
            <li className="flex items-start gap-2">
              <CheckCircle className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>
                Match you with exact and related Malawi jobs and scholarships based on
                your qualifications, papers, licences, and district.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>
                Send 6-digit Email OTP codes for email verification, 2FA sign-in, and
                password resets.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
              <span>
                Deliver deadline reminders (7 days and 2 days before saved jobs close;
                30 days and 7 days for saved scholarships) and alerts for newly opened
                positions.
              </span>
            </li>
          </ul>
        </section>

        {/* 3. Security & What We Never Do */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-3">
          <h3 className="inline-flex items-center gap-2 font-display text-base font-bold text-[#0F172A]">
            <LockClosed className="w-4 h-4 text-[#16A34A]" />
            3. Security &amp; What We Never Do
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm text-[#475569] leading-relaxed">
            <li>• We never sell, rent, or share your personal data with advertisers.</li>
            <li>
              • We never ask for your National ID number, bank PIN, Airtel Money, or
              Mpamba details.
            </li>
            <li>
              • All public and authenticated endpoints are rate-limited and validated
              against abuse.
            </li>
          </ul>
        </section>

        {/* 4. Platform Rules & Anti-Scam Policy */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-3">
          <h3 className="font-display text-base font-bold text-[#0F172A]">
            4. Platform Rules &amp; Anti-Scam Policy
          </h3>
          <ul className="space-y-2 text-xs sm:text-sm text-[#475569] leading-relaxed">
            <li>
              <strong className="text-[#0F172A]">Zero Recruitment Fees:</strong>{" "}
              Legitimate employers in Malawi do not charge applicants for interviews,
              processing, or uniforms. Report any listing requesting payment immediately
              using the Report button.
            </li>
            <li>
              <strong className="text-[#0F172A]">Honest Applications:</strong> Never
              submit altered certificates or false information. Use our official CV and
              letter templates truthfully.
            </li>
            <li>
              <strong className="text-[#0F172A]">Respectful &amp; Fair Use:</strong>{" "}
              Automated scraping, spam reporting, or unauthorized access attempts against
              Aven Malawi are strictly prohibited and rate-limited.
            </li>
          </ul>
        </section>

        {/* 5. Account Deletion */}
        <section className="rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-2.5">
          <h3 className="inline-flex items-center gap-2 font-display text-base font-bold text-red-600">
            <Trash2 className="w-4 h-4" />
            5. Your Rights &amp; Account Deletion
          </h3>
          <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
            You can edit your qualifications, pause notifications, or permanently delete
            your account and all saved items at any time from your{" "}
            <Link href="/profile" className="font-semibold text-[#16A34A] underline">
              Profile &amp; Security
            </Link>{" "}
            page. Deletion is immediate and irreversible.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
