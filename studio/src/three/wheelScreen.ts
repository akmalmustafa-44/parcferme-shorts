import type { WheelState } from "../lib/timeline";
import { ROTARIES, WHEEL_BUTTONS } from "../lib/wheelSpec";

/**
 * Canvas drawing for the steering wheel: the live LCD (redrawn every frame from the pure
 * WheelState) and the static face decal (button labels, rotary scales, wordmark).
 */

export const SCREEN_W = 480;
export const SCREEN_H = 274;

const F = "'Titillium Web', 'Inter', sans-serif";

const text = (
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = "center",
  weight = 900,
) => {
  ctx.font = `${weight} ${size}px ${F}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(s, x, y);
};

const bar = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: number, color: string) => {
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  if (w > h) ctx.fillRect(x, y, w * fill, h);
  else ctx.fillRect(x, y + h * (1 - fill), w, h * fill);
};

const lapTime = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, "0")}`;
};

export const drawScreen = (ctx: CanvasRenderingContext2D, s: WheelState) => {
  const W = SCREEN_W;
  const H = SCREEN_H;
  const t = s.displayT;
  ctx.fillStyle = "#04060A";
  ctx.fillRect(0, 0, W, H);

  const gearBlock = (cx: number, size: number) => text(ctx, s.gear >= 1 ? String(s.gear) : "N", cx, H * 0.53, size, "#FFFFFF");

  switch (s.display) {
    case "pit": {
      const on = Math.floor(t / 0.22) % 2 === 0;
      ctx.fillStyle = on ? "#FFC21A" : "#04060A";
      ctx.fillRect(0, 0, W, H);
      const fg = on ? "#0A0B0D" : "#FFC21A";
      text(ctx, "PIT", W / 2, H * 0.44, 150, fg);
      text(ctx, "LIMITER ON", W / 2, H * 0.83, 40, fg, "center", 700);
      break;
    }
    case "radio": {
      ctx.fillStyle = "#0B1E46";
      ctx.fillRect(0, 0, W, H);
      text(ctx, "RADIO", W / 2, H * 0.27, 70, "#FFFFFF");
      for (let i = 0; i < 13; i++) {
        const a = 0.25 + 0.75 * Math.abs(Math.sin(s.time * 9 + i * 1.7) * Math.sin(s.time * 3.3 + i * 0.6));
        const h = 16 + 92 * a;
        ctx.fillStyle = "#4A90FF";
        ctx.fillRect(60 + i * 28, H * 0.72 - h / 2, 16, h);
      }
      break;
    }
    case "drink": {
      ctx.fillStyle = "#06281B";
      ctx.fillRect(0, 0, W, H);
      text(ctx, "DRINK", W / 2, H * 0.3, 74, "#FFFFFF");
      bar(ctx, 50, H * 0.62, W - 100, 46, Math.max(0.1, 1 - t * 0.18), "#19C37D");
      text(ctx, "PUMP ON", W / 2, H * 0.88, 30, "#7CF0B8", "center", 700);
      break;
    }
    case "bbal": {
      const v = 56 + 0.5 * (s.clicks.rotary_left ?? 0);
      text(ctx, "BRAKE BAL", W / 2, H * 0.2, 42, "#FF9A4A", "center", 700);
      text(ctx, `${v.toFixed(1)}%`, W / 2, H * 0.56, 118, "#FFFFFF");
      bar(ctx, 60, H * 0.86, W - 120, 14, (v - 50) / 12, "#FF7A1A");
      break;
    }
    case "diff": {
      const v = 6 + (s.clicks.rotary_right ?? 0);
      text(ctx, "DIFF ENTRY", W / 2, H * 0.2, 42, "#6FE3FF", "center", 700);
      text(ctx, String(v), W / 2, H * 0.58, 140, "#FFFFFF");
      break;
    }
    case "overtake": {
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, "#3A0A5E");
      g.addColorStop(1, "#14031F");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      text(ctx, "OVERTAKE", W / 2, H * 0.27, 76, "#FFFFFF");
      bar(ctx, 46, H * 0.56, W - 92, 40, Math.min(1, 0.15 + t * 0.9), "#D45CFF");
      text(ctx, "+ ELECTRIC POWER", W / 2, H * 0.85, 30, "#E9B8FF", "center", 700);
      break;
    }
    case "dash": {
      text(ctx, lapTime(91.274 + Math.max(0, t)), W / 2, H * 0.13, 40, "#FFFFFF", "center", 700);
      text(ctx, "LAP", 14, H * 0.13, 24, "#8A93A3", "left", 700);
      gearBlock(W / 2, 140);
      text(ctx, "-0.214", 16, H * 0.5, 34, "#2BE36F", "left", 700);
      text(ctx, "DELTA", 16, H * 0.36, 20, "#8A93A3", "left", 700);
      text(ctx, "P3", W - 16, H * 0.5, 40, "#FFFFFF", "right", 900);
      // The warning banner pops on its cue (cue_warning), or straight away without one.
      const wt = s.cues.cue_warning ?? t;
      if (wt >= 0) {
        const warn = Math.floor(wt / 0.25) % 2 === 0 || wt < 0.4;
        ctx.fillStyle = warn ? "#FFB000" : "#3A2A00";
        ctx.fillRect(20, H * 0.78, W - 40, 50);
        text(ctx, "! BRAKE TEMP HIGH", W / 2, H * 0.78 + 26, 32, warn ? "#0A0B0D" : "#FFB000", "center", 900);
      }
      break;
    }
    case "vsc": {
      // Virtual Safety Car: amber VSC banner + live delta to the FIA reference
      // (+ = slower than the target = safe; - = too fast, flashes red).
      const d = s.delta;
      const neg = d < 0;
      if (neg && Math.floor(s.time / 0.24) % 2 === 0) {
        ctx.fillStyle = "#3A0508";
        ctx.fillRect(0, 0, W, H);
      }
      ctx.fillStyle = "#FFC21A";
      ctx.fillRect(0, 0, W, H * 0.27);
      text(ctx, "VSC", W * 0.25, H * 0.14, 60, "#0A0B0D");
      text(ctx, "DELTA", W * 0.72, H * 0.14, 36, "#0A0B0D", "center", 900);
      text(ctx, `${neg ? "-" : "+"}${Math.abs(d).toFixed(2)}`, W / 2, H * 0.57, 124, neg ? "#FF3B3B" : "#2BE36F");
      text(ctx, neg ? "SLOW DOWN" : "STAY POSITIVE", W / 2, H * 0.88, 34, neg ? "#FF9A9A" : "#8FF0B6", "center", 900);
      break;
    }
    default: {
      text(ctx, "P3", 16, H * 0.15, 36, "#FFFFFF", "left");
      text(ctx, "LAP 34", W - 16, H * 0.15, 30, "#8A93A3", "right", 700);
      gearBlock(W / 2, 170);
      bar(ctx, 22, H * 0.3, 22, H * 0.6, 0.72, "#12C8EE");
      text(ctx, "ERS", 33, H * 0.95, 20, "#8A93A3", "center", 700);
      bar(ctx, W - 44, H * 0.3, 22, H * 0.6, 0.55, "#2BE36F");
      text(ctx, "BATT", W - 33, H * 0.95, 20, "#8A93A3", "center", 700);
      text(ctx, "-0.214", W / 2, H * 0.92, 30, "#2BE36F", "center", 700);
    }
  }
  if (t >= 0 && t < 0.08) {
    ctx.fillStyle = `rgba(255,255,255,${0.5 * (1 - t / 0.08)})`;
    ctx.fillRect(0, 0, W, H);
  }
  // Subtle LCD scanlines.
  ctx.fillStyle = "rgba(0,0,0,0.12)";
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
};

/** Face decal region in wheel-local metres and its pixel density. */
export const DECAL = { x0: -0.105, x1: 0.105, y0: -0.054, y1: 0.074, ppm: 5000 };

export const drawFaceDecal = (ctx: CanvasRenderingContext2D) => {
  const px = (x: number) => (x - DECAL.x0) * DECAL.ppm;
  const py = (y: number) => (DECAL.y1 - y) * DECAL.ppm;
  const m = (v: number) => v * DECAL.ppm;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  for (const b of WHEEL_BUTTONS) {
    const color = b.id === "btn_overtake" ? "#E2A6FF" : b.id === "btn_pit" ? "#FFD666" : "#E9ECF1";
    text(ctx, b.label, px(b.pos[0]), py(b.pos[1] - b.r - 0.0062), m(0.0058), color, "center", 700);
  }
  for (const r of ROTARIES) {
    const cx = px(r.pos[0]);
    const cy = py(r.pos[1]);
    ctx.strokeStyle = "#E9ECF1";
    ctx.lineWidth = m(0.0007);
    for (let i = 0; i < 8; i++) {
      const a = (-135 + (270 * i) / 7) * (Math.PI / 180) - Math.PI / 2;
      const r0 = m(0.0148);
      const r1 = m(i === 0 || i === 7 ? 0.0178 : 0.0168);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
    text(ctx, r.label, cx, py(r.pos[1] - 0.0205), m(0.0048), r.accent, "center", 700);
  }
  // Centre badge between the rotaries.
  ctx.fillStyle = "#E10600";
  const bx = px(0);
  const by = py(-0.024);
  ctx.beginPath();
  ctx.moveTo(bx - m(0.007), by - m(0.0045));
  ctx.lineTo(bx + m(0.007), by - m(0.0045));
  ctx.lineTo(bx + m(0.0045), by + m(0.0045));
  ctx.lineTo(bx - m(0.0045), by + m(0.0045));
  ctx.closePath();
  ctx.fill();
  text(ctx, "PF", bx, by + m(0.0001), m(0.0055), "#FFFFFF", "center", 900);
  text(ctx, "PARC FERMÉ", px(0), py(-0.046), m(0.0042), "#8A93A3", "center", 700);
  // Cobalt accent line under the shift lights.
  ctx.fillStyle = "#1733D6";
  ctx.fillRect(px(-0.076), py(0.0528), m(0.152), m(0.0012));
};
