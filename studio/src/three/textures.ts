import * as THREE from "three";

/** Canvas-generated textures (no external image assets needed). */

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return { c, ctx };
};

/** Soft rounded-rectangle contact shadow (car footprint, seen from above). */
export const makeContactShadowTexture = () => {
  const { c, ctx } = canvas(512, 256);
  ctx.filter = "blur(18px)";
  ctx.fillStyle = "rgba(0,0,0,1)";
  const r = 60;
  const x = 60;
  const y = 52;
  const w = 392;
  const h = 152;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

/** Small round blob for under each tyre contact patch. */
export const makeRadialTexture = (inner = "rgba(255,255,255,1)", outer = "rgba(255,255,255,0)") => {
  const { c, ctx } = canvas(256, 256);
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, inner.replace(/[\d.]+\)$/, "0.55)"));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

/**
 * Tileable studio floor grid used as an alpha map (white = line), so the line colour can
 * follow the light/carbon theme. One tile = 1 m with 25 cm minor lines.
 */
export const makeGridTexture = () => {
  const size = 512;
  const { c, ctx } = canvas(size, size);
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = "rgba(255,255,255,0.38)";
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    const p = (i / 4) * size;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 6;
  ctx.strokeRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

/** Transparent wordmark decal (e.g. PARC FERMÉ on the engine-cover fin). Aspect 10:1. */
export const makeWordmarkTexture = (text: string, color: string, accent: string) => {
  const { c, ctx } = canvas(1280, 128);
  ctx.clearRect(0, 0, 1280, 128);
  ctx.font = "italic 900 104px 'Titillium Web', 'Inter', 'DejaVu Sans', sans-serif";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = accent;
  ctx.fillRect(8, 22, 18, 84);
  ctx.fillStyle = color;
  ctx.fillText(text, 48, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
};
