import React from "react";
import { interpolate, spring } from "remotion";
import { FONT_DISPLAY, luminance, SAFE, SAFE_CENTER_X, withAlpha, type ThemeColors } from "../lib/theme";

/**
 * 2-4 word bold kinetic caption. Words pop in one after another (scale + lift + tilt),
 * *starred* words get a highlight pill. Positioned inside the TikTok/Reels safe zone.
 */
export interface KineticCaptionProps {
  words: string[];
  position: "top" | "bottom";
  local: number;
  remaining: number;
  fps: number;
  theme: ThemeColors;
  highlightColor: string;
}

const WORD_STAGGER = 4;

export const KineticCaption: React.FC<KineticCaptionProps> = ({
  words,
  position,
  local,
  remaining,
  fps,
  theme,
  highlightColor,
}) => {
  const clean = words.map((w) => w.replace(/\*/g, ""));
  // Width-aware sizing: one line up to ~14 characters, two balanced lines beyond that.
  const chars = clean.join(" ").length + words.filter((w) => w.startsWith("*")).length * 0.6;
  const perLine = chars <= 14 ? chars : Math.ceil(chars / 2) + 1;
  const fontSize = Math.round(Math.max(84, Math.min(124, 860 / (0.6 * perLine + 0.4))));
  const out = interpolate(remaining, [0, 5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const hiText = luminance(highlightColor) > 0.45 ? "#111318" : "#F4F1EA";

  const blockStyle: React.CSSProperties =
    position === "top"
      ? { top: SAFE.top + 70 }
      : { bottom: 1920 - SAFE.bottom + 50 };

  return (
    <div
      style={{
        position: "absolute",
        left: SAFE_CENTER_X - 440,
        width: 880,
        ...blockStyle,
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        alignItems: "center",
        columnGap: fontSize * 0.24,
        rowGap: fontSize * 0.02,
        opacity: out,
        transform: `scale(${0.96 + 0.04 * out})`,
      }}
    >
      {words.map((raw, i) => {
        const hi = raw.startsWith("*") && raw.endsWith("*") && raw.length > 2;
        const word = clean[i];
        const s = spring({ frame: local - i * WORD_STAGGER, fps, config: { damping: 11, stiffness: 210, mass: 0.6 } });
        const appear = interpolate(local - i * WORD_STAGGER, [0, 3], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              fontFamily: FONT_DISPLAY,
              fontWeight: 900,
              fontSize,
              lineHeight: 1.08,
              letterSpacing: -1,
              textTransform: "uppercase",
              color: hi ? hiText : theme.text,
              background: hi ? highlightColor : "transparent",
              padding: hi ? `0 ${fontSize * 0.16}px` : 0,
              borderRadius: hi ? fontSize * 0.14 : 0,
              boxShadow: hi && luminance(highlightColor) > 0.8 ? `inset 0 0 0 4px ${theme.text}` : undefined,
              // Soft studio-coloured halo keeps plain words legible over busy 3D close-ups.
              textShadow: hi ? undefined : `0 0 5px ${withAlpha(theme.bg, 0.8)}, 0 0 16px ${withAlpha(theme.bg, 0.65)}`,
              opacity: appear,
              transform: `translateY(${(1 - s) * 46}px) scale(${0.55 + 0.45 * s}) rotate(${(1 - s) * (hi ? -9 : -5) + (hi ? -2 : 0)}deg)`,
              transformOrigin: "50% 80%",
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
};
