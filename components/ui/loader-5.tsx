"use client";

import React from "react";

export default function Loader({
  label,
  className = "",
}: {
  label?: string;
  className?: string;
}) {
  return (
    <div
      className={`inline-flex flex-col items-center justify-center gap-3 ${className}`}
      role="status"
      aria-live="polite"
      aria-label={label || "Loading"}
    >
      <div className="flex items-end gap-1.5 h-7">
        {[0, 1, 2, 3, 4].map((i) => (
          <span
            key={i}
            className="w-1.5 rounded-full bg-[#16A34A] animate-[loaderBar_0.9s_ease-in-out_infinite]"
            style={{
              height: "100%",
              animationDelay: `${i * 110}ms`,
            }}
          />
        ))}
      </div>
      {label && (
        <span className="text-xs font-semibold tracking-wide text-[#4A6355]">
          {label}
        </span>
      )}
      <style jsx>{`
        @keyframes loaderBar {
          0%,
          100% {
            transform: scaleY(0.35);
            opacity: 0.45;
          }
          50% {
            transform: scaleY(1);
            opacity: 1;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          span {
            animation: none !important;
            transform: scaleY(0.7);
            opacity: 0.85;
          }
        }
      `}</style>
    </div>
  );
}
