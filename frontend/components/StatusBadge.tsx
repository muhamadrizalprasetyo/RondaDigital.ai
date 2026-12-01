"use client";

import React from "react";

interface StatusBadgeProps {
  status: "NORMAL" | "WARNING" | "CRITICAL" | "AMAN" | "WASPADA" | "BAHAYA" | string;
  pulse?: boolean;
  size?: "sm" | "md" | "lg";
  customText?: string;
  showDot?: boolean;
}

export default function StatusBadge({
  status,
  pulse = false,
  size = "md",
  customText,
  showDot = true,
}: StatusBadgeProps) {
  const s = (status || "UNKNOWN").toUpperCase();

  const isCritical = s === "CRITICAL" || s === "BAHAYA" || s === "DANGER";
  const isWarning = s === "WARNING" || s === "WASPADA";

  const gapClass = size === "sm" ? "gap-1.5 text-xs" : size === "lg" ? "gap-2.5 text-sm" : "gap-2 text-xs";
  const dotSize = size === "sm" ? "w-1.5 h-1.5" : "w-2 h-2";
  const pulseClass = pulse ? "animate-pulse" : "";

  if (isCritical) {
    const text = customText || (s === "CRITICAL" ? "Bahaya" : s);
    return (
      <span className={`inline-flex items-center font-semibold text-rose-600 ${gapClass}`}>
        {showDot && (
          <span className={`inline-block ${dotSize} ${pulseClass} bg-rose-500 rounded-sm`} />
        )}
        <span>{text}</span>
      </span>
    );
  }

  if (isWarning) {
    const text = customText || (s === "WARNING" ? "Waspada" : s);
    return (
      <span className={`inline-flex items-center font-medium text-amber-600 ${gapClass}`}>
        {showDot && <span className={`inline-block ${dotSize} ${pulseClass} bg-amber-500 rounded-sm`} />}
        <span>{text}</span>
      </span>
    );
  }

  if (s !== "NORMAL" && s !== "AMAN") {
    return (
      <span className={`inline-flex items-center font-medium text-slate-500 ${gapClass}`}>
        {showDot && <span className={`inline-block ${dotSize} ${pulseClass} bg-slate-400 rounded-sm`} />}
        <span>{customText || (s === "UNKNOWN" ? "Tidak diketahui" : s)}</span>
      </span>
    );
  }

  // Normal / Aman
  const text = customText || (s === "NORMAL" ? "Aman" : s === "AMAN" ? "Aman" : s);
  return (
    <span className={`inline-flex items-center font-medium text-emerald-600 ${gapClass}`}>
      {showDot && <span className={`inline-block ${dotSize} ${pulseClass} bg-emerald-500 rounded-sm`} />}
      <span>{text}</span>
    </span>
  );
}


