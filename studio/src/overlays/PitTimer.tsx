import React from "react";
import { spring } from "remotion";
import { FONT_DISPLAY, SAFE, SAFE_CENTER_X, withAlpha, type ThemeColors } from "../lib/theme";

/**
 * Pit-stop stopwatch: a broadcast-style timer pill at the bottom of the safe zone. It runs while
 * the crew works and freezes on the release (green flash), so the "under two seconds" is seen.
 */
export const PitTimer: React.FC<{
  value: number;
  running: boolean;
  doneSince: number;
  local: number;
  fps: number;
  theme: ThemeColors;
}> = ({ value, running, doneSince, local, fps }) => {
  const enter = spring({ frame: local, fps, config: { damping: 16, stiffness: 180 } });
  const done = doneSince >= 0;
  const flash = done ? Math.max(0, 1 - doneSince / 0.5) : 0;
  const stopPop = done ? 1 + 0.12 * Math.exp(-doneSince * 7) * Math.cos(doneSince * 22) : 1;
  const accent = done ? "#16C75A" : "#E10600";
  const W = 430;
  const H = 128;
  const top = SAFE.bottom - H - 40;
  const text = value.toFixed(2);
  return (
    <div
      style={{
        position: "absolute",
        left: SAFE_CENTER_X - W / 2,
        top,
        width: W,
        height: H,
        transform: `translateY(${(1 - enter) * 60}px) scale(${(0.85 + 0.15 * enter) * stopPop})`,
        opacity: enter,
        borderRadius: 22,
        background: "#0B0D12",
        boxShadow: `0 14px 40px rgba(0,0,0,0.35), 0 0 0 4px ${withAlpha(accent, 0.85)}${flash > 0 ? `, 0 0 ${60 * flash}px ${withAlpha(accent, 0.9)}` : ""}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        fontFamily: FONT_DISPLAY,
      }}
    >
      <svg width={58} height={58} viewBox="-50 -50 100 100">
        <circle r={40} fill="none" stroke="#F4F1EA" strokeWidth={8} />
        <rect x={-9} y={-58} width={18} height={12} rx={3} fill="#F4F1EA" />
        <line x1={0} y1={0} x2={0} y2={-28} stroke={accent} strokeWidth={8} strokeLinecap="round" transform={`rotate(${(value % 1) * 360 * (running ? 1 : 1)})`} />
      </svg>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
        <span style={{ fontSize: 92, fontWeight: 900, color: done ? "#22E36B" : "#F4F1EA", fontVariantNumeric: "tabular-nums", letterSpacing: 1, lineHeight: 1 }}>
          {text}
        </span>
        <span style={{ fontSize: 44, fontWeight: 900, color: withAlpha("#F4F1EA", 0.7), lineHeight: 1 }}>s</span>
      </div>
    </div>
  );
};
