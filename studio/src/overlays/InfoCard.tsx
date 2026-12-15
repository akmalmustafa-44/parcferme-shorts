import React from "react";
import { interpolate, spring } from "remotion";
import type { InfoCard as InfoCardSpec, TireCompound } from "../types";
import {
  COMPOUND_COLORS,
  COMPOUND_NAMES,
  FONT_DISPLAY,
  luminance,
  SAFE,
  SAFE_CENTER_X,
  withAlpha,
  type ThemeColors,
} from "../lib/theme";

/** Bottom-of-safe-zone explainer cards: compound comparison or a single big stat. */
export interface InfoCardProps {
  card: InfoCardSpec;
  local: number;
  remaining: number;
  fps: number;
  theme: ThemeColors;
  accent: string;
}

const CARD_W = 880;
const CARD_BOTTOM = SAFE.bottom - 30;

const COMPOUND_STATS: Record<"soft" | "medium" | "hard", { grip: number; life: number }> = {
  soft: { grip: 1.0, life: 0.34 },
  medium: { grip: 0.7, life: 0.66 },
  hard: { grip: 0.45, life: 1.0 },
};

const TireIcon: React.FC<{ color: string; size: number; spin: number; outline: string }> = ({ color, size, spin, outline }) => (
  <svg width={size} height={size} viewBox="-100 -100 200 200">
    <circle r={96} fill="#1C1C1F" />
    <g transform={`rotate(${spin})`}>
      <circle r={70} fill="none" stroke={color} strokeWidth={14} strokeDasharray="160 60" />
    </g>
    <circle r={52} fill="#2D3139" />
    <circle r={18} fill="#C8102E" />
    {color.toUpperCase() === "#F4F1EA" ? <circle r={96} fill="none" stroke={outline} strokeWidth={2} /> : null}
  </svg>
);

const Bar: React.FC<{ label: string; value: number; color: string; theme: ThemeColors; progress: number }> = ({
  label,
  value,
  color,
  theme,
  progress,
}) => (
  <div style={{ width: "100%", display: "flex", flexDirection: "column", gap: 4 }}>
    <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 22, letterSpacing: 2, color: withAlpha(theme.panelText, 0.7) }}>
      {label}
    </div>
    <div style={{ height: 14, borderRadius: 7, background: withAlpha(theme.panelText, 0.15), overflow: "hidden" }}>
      <div style={{ width: `${value * progress * 100}%`, height: "100%", borderRadius: 7, background: color }} />
    </div>
  </div>
);

export const InfoCard: React.FC<InfoCardProps> = ({ card, local, remaining, fps, theme, accent }) => {
  const enter = spring({ frame: local - 4, fps, config: { damping: 16, stiffness: 150 } });
  const out = interpolate(remaining, [0, 6], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const shell: React.CSSProperties = {
    position: "absolute",
    left: SAFE_CENTER_X - CARD_W / 2,
    width: CARD_W,
    bottom: 1920 - CARD_BOTTOM,
    background: withAlpha(theme.panel, 0.94),
    borderRadius: 28,
    padding: "28px 30px",
    boxSizing: "border-box",
    opacity: out * enter,
    transform: `translateY(${(1 - enter) * 80}px)`,
    boxShadow: `0 18px 50px ${withAlpha("#000000", 0.28)}`,
  };

  if (card.type === "stat") {
    const pop = spring({ frame: local - 10, fps, config: { damping: 9, stiffness: 160 } });
    return (
      <div style={{ ...shell, display: "flex", alignItems: "center", gap: 30 }}>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            // Multi-character values ("15", "1s", "350") must not shrink under the label.
            fontSize: card.value.length <= 1 ? 210 : card.value.length === 2 ? 180 : 140,
            lineHeight: 0.9,
            color: accent,
            transform: `scale(${0.4 + 0.6 * pop})`,
            minWidth: 170,
            flexShrink: 0,
            textAlign: "center",
          }}
        >
          {card.value}
        </div>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 54,
            lineHeight: 1.02,
            color: theme.panelText,
            textTransform: "uppercase",
          }}
        >
          {card.label}
        </div>
      </div>
    );
  }

  if (card.type === "bar_compare") {
    return (
      <div style={{ ...shell, display: "flex", flexDirection: "column", gap: 20 }}>
        <div
          style={{
            fontFamily: FONT_DISPLAY,
            fontWeight: 900,
            fontSize: 40,
            letterSpacing: 2,
            color: theme.panelText,
            textTransform: "uppercase",
          }}
        >
          {card.title}
        </div>
        {card.bars.map((b, i) => {
          const s = spring({ frame: local - 12 - i * 10, fps, config: { damping: 18, stiffness: 90 } });
          const color = b.color ?? accent;
          return (
            <div key={b.label} style={{ display: "flex", alignItems: "center", gap: 22 }}>
              <div
                style={{
                  width: 250,
                  flexShrink: 0,
                  fontFamily: FONT_DISPLAY,
                  fontWeight: 900,
                  fontSize: 34,
                  color: withAlpha(theme.panelText, 0.85),
                  textTransform: "uppercase",
                }}
              >
                {b.label}
              </div>
              <div style={{ flex: 1, height: 46, borderRadius: 12, background: withAlpha(theme.panelText, 0.12), overflow: "hidden" }}>
                <div style={{ width: `${Math.min(1, b.value) * s * 100}%`, height: "100%", borderRadius: 12, background: color }} />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  const order: ("soft" | "medium" | "hard")[] = ["soft", "medium", "hard"];
  return (
    <div style={{ ...shell, display: "flex", justifyContent: "space-between", gap: 22 }}>
      {order.map((c: TireCompound, i) => {
        const s = spring({ frame: local - 8 - i * 6, fps, config: { damping: 12, stiffness: 170 } });
        const bars = interpolate(local - 16 - i * 6, [0, 22], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const color = COMPOUND_COLORS[c];
        // White (hard) ink would vanish on the light panel of the carbon theme.
        const ink = luminance(color) > 0.75 && luminance(theme.panel) > 0.5 ? theme.panelText : color;
        const dim = card.type === "compound_compare" && card.highlight && card.highlight !== c ? 0.45 : 1;
        return (
          <div
            key={c}
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 12,
              opacity: dim,
              transform: `scale(${0.6 + 0.4 * s})`,
            }}
          >
            <TireIcon color={color} size={150} spin={local * 2.2} outline={withAlpha(theme.panelText, 0.4)} />
            <div style={{ fontFamily: FONT_DISPLAY, fontWeight: 900, fontSize: 40, color: ink, letterSpacing: 1 }}>{COMPOUND_NAMES[c]}</div>
            <Bar label="GRIP" value={COMPOUND_STATS[c as "soft"].grip} color={ink} theme={theme} progress={bars} />
            <Bar label="LIFE" value={COMPOUND_STATS[c as "soft"].life} color={ink} theme={theme} progress={bars} />
          </div>
        );
      })}
    </div>
  );
};
