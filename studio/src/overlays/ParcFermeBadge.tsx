import React from "react";
import { spring } from "remotion";
import { BRAND, FONT_DISPLAY, SAFE, withAlpha, type ThemeColors } from "../lib/theme";

/** Subtle PARC FERMÉ badge, sitting just inside the top safe-zone line. */
export const ParcFermeBadge: React.FC<{ frame: number; fps: number; theme: ThemeColors; topic?: string }> = ({
  frame,
  fps,
  theme,
  topic,
}) => {
  const s = spring({ frame: frame - 2, fps, config: { damping: 18, stiffness: 140 } });
  return (
    <div
      style={{
        position: "absolute",
        top: SAFE.top + 4,
        left: 0,
        width: 1080,
        display: "flex",
        justifyContent: "center",
        opacity: 0.94 * s,
        transform: `translateY(${(1 - s) * -24}px)`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "8px 22px 8px 16px",
          borderRadius: 999,
          background: withAlpha(theme.panel, 0.9),
          color: theme.panelText,
          fontFamily: FONT_DISPLAY,
        }}
      >
        <div style={{ width: 9, height: 26, background: BRAND.red, transform: "skewX(-18deg)", borderRadius: 2 }} />
        <span style={{ fontWeight: 900, fontStyle: "italic", fontSize: 28, letterSpacing: 3 }}>PARC FERMÉ</span>
        {topic ? (
          <>
            <span style={{ width: 2, height: 22, background: withAlpha(theme.panelText, 0.35) }} />
            <span style={{ fontWeight: 600, fontSize: 24, letterSpacing: 2, opacity: 0.8 }}>{topic}</span>
          </>
        ) : null}
      </div>
    </div>
  );
};
