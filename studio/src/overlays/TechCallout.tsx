import React from "react";
import { interpolate, spring } from "remotion";
import { FONT_DISPLAY, SAFE, withAlpha, type ThemeColors } from "../lib/theme";

/**
 * Animated technical callout: pulsing anchor dot on the 3D part, a pointer line that draws
 * itself (diagonal + horizontal elbow), then a bold label chip. The anchor is re-projected
 * every frame, so the pointer stays glued to the part while the camera moves.
 */
export interface TechCalloutProps {
  label: string;
  anchor: { x: number; y: number; visible: boolean };
  local: number; // frames since the callout appeared
  remaining: number; // frames until the beat ends
  fps: number;
  theme: ThemeColors;
  accent: string;
  captionPosition: "top" | "bottom";
  /** Optional explicit vertical leg in px (+ = label below the anchor), e.g. to clear a close-up. */
  dyOverride?: number | null;
}

const CHAR_W = 23.5; // approx advance of Titillium 700 @ 40px, uppercase

export const TechCallout: React.FC<TechCalloutProps> = ({
  label,
  anchor,
  local,
  remaining,
  fps,
  theme,
  accent,
  captionPosition,
  dyOverride,
}) => {
  if (local < 0 || !anchor.visible) return null;

  const dotIn = spring({ frame: local, fps, config: { damping: 12, stiffness: 220 } });
  const lineIn = interpolate(local, [3, 15], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const boxIn = spring({ frame: local - 11, fps, config: { damping: 15, stiffness: 180 } });
  const out = interpolate(remaining, [0, 7], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const ax = anchor.x;
  const ay = anchor.y;

  // Route the label away from the caption block and towards the roomier side.
  const preferDown = captionPosition === "top";
  const D = 220;
  let dy = preferDown ? D : -D;
  if (ay + dy > SAFE.bottom - 70) dy = -D;
  if (ay + dy < SAFE.top + 380 && captionPosition === "top") dy = D;
  if (ay + dy < SAFE.top + 60) dy = D;
  if (dyOverride != null) dy = dyOverride;
  const dir = ax < (SAFE.left + SAFE.right) / 2 ? 1 : -1;
  const ex = ax + dir * 110;
  const ey = Math.min(SAFE.bottom - 60, Math.max(SAFE.top + 60, ay + dy));

  const boxW = label.length * CHAR_W + 58;
  const boxH = 70;
  let boxX = dir > 0 ? ex + 46 : ex - 46 - boxW;
  boxX = Math.min(SAFE.right - boxW, Math.max(SAFE.left, boxX));
  const legEnd = dir > 0 ? boxX : boxX + boxW;

  const seg1 = Math.hypot(ex - ax, ey - ay);
  const seg2 = Math.abs(legEnd - ex);
  const total = seg1 + seg2;
  const path = `M ${ax} ${ay} L ${ex} ${ey} L ${legEnd} ${ey}`;
  const pulse = (local % 40) / 40;

  return (
    <div style={{ position: "absolute", inset: 0, opacity: out }}>
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <path
          d={path}
          fill="none"
          stroke={theme.text}
          strokeWidth={4.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={total}
          strokeDashoffset={total * (1 - lineIn)}
        />
        <circle cx={ax} cy={ay} r={14 + pulse * 26} fill="none" stroke={accent} strokeWidth={3} opacity={(1 - pulse) * 0.8 * dotIn} />
        <circle cx={ax} cy={ay} r={15 * dotIn} fill={withAlpha(theme.bg, 0.9)} stroke={accent} strokeWidth={5} />
        <circle cx={ax} cy={ay} r={6 * dotIn} fill={theme.text} />
      </svg>
      <div
        style={{
          position: "absolute",
          left: boxX,
          top: ey - boxH / 2,
          height: boxH,
          width: boxW,
          transform: `scaleX(${boxIn})`,
          transformOrigin: dir > 0 ? "left center" : "right center",
          background: theme.panel,
          borderRadius: 10,
          display: "flex",
          alignItems: "center",
          overflow: "hidden",
          boxShadow: `0 10px 30px ${withAlpha("#000000", 0.25)}`,
        }}
      >
        <div style={{ width: 10, alignSelf: "stretch", background: accent }} />
        <div
          style={{
            flex: 1,
            textAlign: "center",
            fontFamily: FONT_DISPLAY,
            fontWeight: 700,
            fontSize: 40,
            letterSpacing: 1,
            color: theme.panelText,
            whiteSpace: "nowrap",
            opacity: interpolate(boxIn, [0.4, 1], [0, 1], { extrapolateLeft: "clamp" }),
            transform: `translateY(${(1 - boxIn) * 14}px)`,
          }}
        >
          {label}
        </div>
      </div>
    </div>
  );
};
