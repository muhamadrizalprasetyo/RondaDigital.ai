"use client";

import React from "react";

interface GaugeMeterProps {
  value: number | null;
  min?: number;
  max?: number;
  warningThreshold?: number;
  criticalThreshold?: number;
  unit?: string;
  label?: string;
  size?: number;
}

function getColor(value: number, warning: number, critical: number): string {
  if (value >= critical) return "#DC2626"; // Red 600
  if (value >= warning)  return "#D97706"; // Amber 600
  return "#0284C7";                        // Sky 600
}

export default function GaugeMeter({
  value,
  min = 0,
  max = 5000,
  warningThreshold = 1500,
  criticalThreshold = 2500,
  unit = "PPM",
  label = "Pembacaan MQ-2 (estimasi LPG)",
  size = 190,
}: GaugeMeterProps) {
  const numericValue = typeof value === "number" && Number.isFinite(value) ? value : null;
  const clampedValue = numericValue === null ? min : Math.min(Math.max(numericValue, min), max);
  const pct          = (clampedValue - min) / (max - min);

  // Arc: 220° sweep, starting at 160° (bottom-left)
  const startAngle  = 160;
  const sweepAngle  = 220;
  const angle       = startAngle + pct * sweepAngle;

  const cx = size / 2;
  const cy = size / 2;
  const r  = size * 0.38;
  const strokeWidth = size * 0.08;

  function polarToXY(deg: number, radius: number) {
    const rad = (deg * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    };
  }

  function arcPath(startDeg: number, endDeg: number, radius: number) {
    const start    = polarToXY(startDeg, radius);
    const end      = polarToXY(endDeg,   radius);
    const largeArc = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y}`;
  }

  const color      = numericValue === null ? "#94A3B8" : getColor(numericValue, warningThreshold, criticalThreshold);
  const needleEnd  = polarToXY(angle, r * 0.75);
  const isCritical = numericValue !== null && numericValue >= criticalThreshold;
  const isWarning  = numericValue !== null && numericValue >= warningThreshold;

  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size * 0.78} viewBox={`0 0 ${size} ${size * 0.78}`}>
        {/* Track background */}
        <path
          d={arcPath(startAngle, startAngle + sweepAngle, r)}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />

        {/* Progress Arc */}
        {pct > 0 && (
          <path
            d={arcPath(startAngle, angle, r)}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            style={{
              transition: "all 0.5s ease-out",
            }}
          />
        )}

        {/* Needle */}
        <line
          x1={cx} y1={cy}
          x2={needleEnd.x} y2={needleEnd.y}
          stroke={color}
          strokeWidth={3.5}
          strokeLinecap="round"
          style={{ transition: "all 0.5s ease-out" }}
        />
        <circle cx={cx} cy={cy} r={6} fill={color} stroke="#FFFFFF" strokeWidth={2} />

        {/* Center Text Value */}
        <text
          x={cx} y={cy + size * 0.18}
          textAnchor="middle"
          fontSize={size * 0.16}
          fontWeight="800"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fill="#0F172A"
        >
          {numericValue === null ? "—" : numericValue.toLocaleString()}
        </text>
        <text
          x={cx} y={cy + size * 0.28}
          textAnchor="middle"
          fontSize={size * 0.07}
          fontWeight="600"
          fontFamily="Plus Jakarta Sans, sans-serif"
          fill="#64748B"
        >
          {unit}
        </text>

        {/* Min / Max Labels */}
        <text x={cx - r - strokeWidth / 2} y={cy + r * 0.38}
          textAnchor="end" fontSize={size * 0.06} fontWeight="700" fill="#94A3B8">{min}</text>
        <text x={cx + r + strokeWidth / 2} y={cy + r * 0.38}
          textAnchor="start" fontSize={size * 0.06} fontWeight="700" fill="#94A3B8">{max}</text>
      </svg>

      {/* Label */}
      <div className="text-center mt-1.5 flex flex-col items-center gap-1">
        <div className="text-xs font-semibold text-slate-500">{label}</div>
        {numericValue === null ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <span className="w-1.5 h-1.5 rounded-sm bg-slate-400" />
            Data sensor tidak tersedia
          </span>
        ) : isCritical ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600">
            <span className="w-1.5 h-1.5 rounded-sm bg-rose-500" />
            Melebihi ambang kritis
          </span>
        ) : isWarning ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600">
            <span className="w-1.5 h-1.5 rounded-sm bg-amber-500" />
            Melebihi ambang waspada
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600">
            <span className="w-1.5 h-1.5 rounded-sm bg-emerald-500" />
            Di bawah ambang waspada
          </span>
        )}
      </div>
    </div>
  );
}
