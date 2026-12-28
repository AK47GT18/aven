"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { HiOutlineArrowRight as ArrowRight } from "react-icons/hi2";
import { AuthPanel } from "@/components/AuthPanel";

const SLIDES = [
  {
    step: "Step 1 of 3",
    image: "/images/onboard-jobs.jpg?v=3",
    title: "Graduated and wondering where to start?",
    subtitle:
      "Stop chasing broken links. Explore verified Malawi vacancies from JCE & MSCE to Bachelors, Masters, driving & skilled trades in one place.",
  },
  {
    step: "Step 2 of 3",
    image: "/images/onboard-scholarships.jpg?v=3",
    title: "Matched to your skills, licence & district",
    subtitle:
      "Add your qualification, driving or professional licence, and skills to see exact job and scholarship matches immediately.",
  },
  {
    step: "Step 3 of 3",
    image: "/images/onboard-alerts.jpg?v=3",
    title: "Save roles & never miss a closing date",
    subtitle:
      "Bookmark opportunities, track applications from Saved to Interview, and get timely reminders before deadlines close.",
  },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [authView, setAuthView] = useState<"login" | "register">("register");

  function finishOnboarding() {
    localStorage.setItem("aven:onboarding:seen", "1");
    router.replace("/");
  }

  if (step === 3) {
    return (
      <AuthPanel
        fullPage
        initialView={authView}
        onSkip={finishOnboarding}
        onSuccess={({ isNewSignup }) => {
          localStorage.setItem("aven:onboarding:seen", "1");
          router.replace(isNewSignup ? "/profile" : "/");
        }}
      />
    );
  }

  return (
    <div className="min-h-[100dvh] bg-white text-[#0F291A] flex flex-col">
      {/* Top Bar */}
      <header className="mx-auto w-full max-w-2xl px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img
            src="/images/aven-logo.jpg?v=2"
            alt="Aven Malawi"
            className="w-7 h-7 rounded-xl object-cover border border-[#E5EBE7]"
          />
          <span className="font-display font-extrabold text-sm tracking-tight">
            Aven Malawi
          </span>
        </div>
        <button
          type="button"
          onClick={finishOnboarding}
          className="rounded-full bg-[#F4F7F5] px-3 py-1 text-xs font-semibold text-[#3F5C4A] hover:text-[#16A34A] transition"
        >
          Skip
        </button>
      </header>

      {/* Main Centered Card (fits single mobile viewport without scrolling) */}
      <main className="flex-1 mx-auto w-full max-w-md px-5 pb-5 flex flex-col justify-between sm:justify-center gap-4">
        <div className="space-y-4">
          {/* Clean Framed Illustration */}
          <div className="relative w-full h-52 sm:h-64 rounded-3xl overflow-hidden bg-white flex items-center justify-center p-1">
            <img
              src={SLIDES[step].image}
              alt={SLIDES[step].title}
              className="w-full h-full object-contain"
            />
          </div>

          {/* Step Dots */}
          <div className="flex items-center justify-center gap-2">
            {SLIDES.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Go to slide ${i + 1}`}
                onClick={() => setStep(i)}
                className={`h-2 rounded-full transition-all ${
                  i === step ? "w-7 bg-[#16A34A]" : "w-2 bg-[#E5EBE7]"
                }`}
              />
            ))}
          </div>

          {/* Copy */}
          <div className="text-center space-y-1.5 px-1">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#16A34A]">
              {SLIDES[step].step}
            </p>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F291A] leading-snug">
              {SLIDES[step].title}
            </h1>
            <p className="text-xs sm:text-sm text-[#5A7564] leading-relaxed">
              {SLIDES[step].subtitle}
            </p>
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={() => {
              if (step < 2) setStep(step + 1);
              else {
                setAuthView("register");
                setStep(3);
              }
            }}
            className="w-full rounded-full bg-[#16A34A] text-white py-3 text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#15803D] transition shadow-sm"
          >
            {step < 2 ? "Continue" : "Create Free Account"}
            <ArrowRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setAuthView("login");
              setStep(3);
            }}
            className="w-full rounded-full border border-[#E5EBE7] bg-white py-2.5 text-xs font-semibold text-[#3F5C4A] hover:border-[#16A34A] transition"
          >
            Already have an account? <span className="text-[#16A34A] font-bold">Log in</span>
          </button>
        </div>
      </main>
    </div>
  );
}
