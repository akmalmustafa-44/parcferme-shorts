import type { StudioTheme, TireCompound } from "../types";

export const CANVAS = { width: 1080, height: 1920 } as const;

/**
 * TikTok / Reels / Shorts safe zone: keep text out of the top 220px (status bar + tabs),
 * bottom 380px (caption, audio ticker, buttons) and right 140px (like/comment/share rail).
 */
export const SAFE = {
  top: 220,
  bottom: CANVAS.height - 380,
  left: 60,
  right: CANVAS.width - 140,
} as const;
export const SAFE_CENTER_X = (SAFE.left + SAFE.right) / 2;

export interface ThemeColors {
  bg: string;
  floor: string;
  grid: string;
  text: string;
  subtext: string;
  panel: string;
  panelText: string;
  shadowOpacity: number;
  contactShadowOpacity: number;
  envIntensity: number;
}

export const THEMES: Record<StudioTheme, ThemeColors> = {
  light: {
    bg: "#F3F4F6",
    floor: "#F3F4F6",
    grid: "#C9CDD4",
    text: "#111318",
    subtext: "#4A505C",
    panel: "#111318",
    panelText: "#F4F1EA",
    shadowOpacity: 0.32,
    contactShadowOpacity: 0.7,
    envIntensity: 0.6,
  },
  carbon: {
    bg: "#111318",
    floor: "#111318",
    grid: "#2A2F38",
    text: "#F4F1EA",
    subtext: "#A3A8B3",
    panel: "#F4F1EA",
    panelText: "#111318",
    shadowOpacity: 0.6,
    contactShadowOpacity: 0.9,
    envIntensity: 0.55,
  },
};

export const COMPOUND_COLORS: Record<TireCompound, string> = {
  soft: "#E10600",
  medium: "#FFD700",
  hard: "#F4F1EA",
  intermediate: "#43B02A",
  wet: "#0067FF",
};

export const COMPOUND_NAMES: Record<TireCompound, string> = {
  soft: "SOFT",
  medium: "MEDIUM",
  hard: "HARD",
  intermediate: "INTER",
  wet: "WET",
};

export const BRAND = {
  red: "#E10600",
  airCyan: "#12C8EE",
  airRed: "#FF2A3D",
  brakeOrange: "#FF6A00",
  livery: "#1733D6",
  liveryAccent: "#F4F1EA",
  carbon: "#16181D",
} as const;

export const FONT_DISPLAY = "'Titillium Web', 'Inter', system-ui, sans-serif";
export const FONT_UI = "'Inter', system-ui, sans-serif";

// --- tiny colour helpers (CSS side) ---------------------------------------
const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

export const mixHex = (a: string, b: string, t: number): string => {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const k = Math.min(1, Math.max(0, t));
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * k));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
};

export const withAlpha = (hex: string, alpha: number): string => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
};

/** Relative luminance, used to pick dark/light text on top of a colour. */
export const luminance = (hex: string): number => {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Blend all theme colours by t (0 = light, 1 = carbon). */
export const blendTheme = (t: number): ThemeColors => {
  const a = THEMES.light;
  const b = THEMES.carbon;
  const lerp = (x: number, y: number) => x + (y - x) * t;
  return {
    bg: mixHex(a.bg, b.bg, t),
    floor: mixHex(a.floor, b.floor, t),
    grid: mixHex(a.grid, b.grid, t),
    text: mixHex(a.text, b.text, t),
    subtext: mixHex(a.subtext, b.subtext, t),
    panel: mixHex(a.panel, b.panel, t),
    panelText: mixHex(a.panelText, b.panelText, t),
    shadowOpacity: lerp(a.shadowOpacity, b.shadowOpacity),
    contactShadowOpacity: lerp(a.contactShadowOpacity, b.contactShadowOpacity),
    envIntensity: lerp(a.envIntensity, b.envIntensity),
  };
};
