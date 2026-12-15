import React, { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import type { PanelState } from "../lib/timeline";
import { PANEL, PANEL_COLORS } from "../lib/trackSpec";
import type { LightPanelMode } from "../types";
import { makeRadialTexture } from "./textures";

/**
 * Trackside LED marshal light panel (original design, FIA-style): a dot-matrix face on a pole
 * that shows "VSC" / "SC" in amber LEDs, or a full green / yellow / red field. Pure function of
 * PanelState: it pops in and out with `visible`, flashes on a fixed cycle, and blinks white for
 * an instant whenever its mode changes.
 */

const COLS = 64;
const ROWS = 35;
const CELL = 8;
const TEX_W = COLS * CELL;
const TEX_H = ROWS * CELL;

const TEXT: Partial<Record<LightPanelMode, string>> = { vsc: "VSC", sc: "SC" };

/** Low-res mask of the lit LEDs for a mode (0..1 per cell). */
const ledMask = (mode: LightPanelMode): Float32Array => {
  const out = new Float32Array(COLS * ROWS);
  const text = TEXT[mode];
  if (!text) {
    if (mode !== "off") out.fill(1);
    return out;
  }
  const c = document.createElement("canvas");
  c.width = COLS;
  c.height = ROWS;
  const ctx = c.getContext("2d");
  if (!ctx) return out;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, COLS, ROWS);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `900 ${Math.round(ROWS * 0.86)}px 'Titillium Web', sans-serif`;
  ctx.fillText(text, COLS / 2, ROWS * 0.56, COLS - 6);
  const px = ctx.getImageData(0, 0, COLS, ROWS).data;
  for (let i = 0; i < COLS * ROWS; i++) out[i] = Math.min(1, (px[i * 4] / 255) * 1.35);
  return out;
};

/** On/off flash cycle per mode (full fields hold steady; text blinks). */
const lit = (mode: LightPanelMode, t: number) => {
  if (mode === "off") return 0;
  if (mode === "vsc" || mode === "sc") return t % 1.0 < 0.72 ? 1 : 0.08;
  return 1;
};

export const LightPanel3D: React.FC<{ state: PanelState }> = ({ state }) => {
  const canvas = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = TEX_W;
    c.height = TEX_H;
    return c;
  }, []);
  const tex = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [canvas]);
  const masks = useMemo(() => new Map<LightPanelMode, Float32Array>(), []);
  const radial = useMemo(() => makeRadialTexture(), []);
  const mats = useMemo(
    () => ({
      face: new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      housing: new THREE.MeshStandardMaterial({ color: "#0C0D10", roughness: 0.55, metalness: 0.35 }),
      metal: new THREE.MeshStandardMaterial({ color: "#5B606A", roughness: 0.35, metalness: 0.8 }),
      stripe: new THREE.MeshStandardMaterial({ color: "#E10600", roughness: 0.5 }),
      glow: new THREE.MeshBasicMaterial({
        map: radial,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      floor: new THREE.MeshBasicMaterial({
        map: radial,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    }),
    [tex, radial],
  );

  const { mode, modeT, time } = state;
  const on = lit(mode, time);
  const flash = modeT < 0.22 ? 1 - modeT / 0.22 : 0;
  const key = `${mode}:${on}:${Math.round(flash * 8)}`;

  useLayoutEffect(() => {
    if (canvas.dataset.key === key) return;
    canvas.dataset.key = key;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let mask = masks.get(mode);
    if (!mask) {
      mask = ledMask(mode);
      masks.set(mode, mask);
    }
    const col = new THREE.Color(PANEL_COLORS[mode]);
    const white = new THREE.Color("#FFFFFF");
    ctx.fillStyle = "#050608";
    ctx.fillRect(0, 0, TEX_W, TEX_H);
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const v = mask[y * COLS + x] * on;
        const c = col.clone().lerp(white, flash * 0.85);
        const k = Math.max(v, flash * 0.9);
        // Unlit LEDs stay faintly visible, like the real dot matrix.
        const r = Math.round(26 + (c.r * 255 - 26) * k);
        const g = Math.round(28 + (c.g * 255 - 28) * k);
        const b = Math.round(32 + (c.b * 255 - 32) * k);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        ctx.beginPath();
        ctx.arc(x * CELL + CELL / 2, y * CELL + CELL / 2, CELL * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    tex.needsUpdate = true;
  }, [canvas, key, mode, on, flash, masks, tex]);

  useLayoutEffect(() => {
    const c = new THREE.Color(PANEL_COLORS[mode]).lerp(new THREE.Color("#FFFFFF"), flash * 0.6);
    const amount = Math.max(on * (mode === "vsc" || mode === "sc" ? 0.6 : 1), flash);
    mats.glow.color.copy(c);
    mats.glow.opacity = 0.42 * amount;
    mats.floor.color.copy(c);
    mats.floor.opacity = 0.34 * amount;
  }, [mats, mode, on, flash]);

  const s = Math.max(0, state.visible);
  if (s < 0.01) return null;
  const faceY = PANEL.y;
  const poleTop = faceY - PANEL.h / 2;
  return (
    <group position={PANEL.pos} rotation={[0, PANEL.yaw, 0]} scale={[s, s, s]}>
      {/* Base plate + pole */}
      <mesh material={mats.metal} position={[0, 0.02, -0.1]} castShadow receiveShadow>
        <boxGeometry args={[0.55, 0.04, 0.42]} />
      </mesh>
      <mesh material={mats.metal} position={[0, poleTop / 2, -0.1]} castShadow>
        <cylinderGeometry args={[0.05, 0.06, poleTop, 20]} />
      </mesh>
      {/* Housing with a red marshal stripe and a sun visor */}
      <mesh material={mats.housing} position={[0, faceY, -0.08]} castShadow>
        <boxGeometry args={[PANEL.w + 0.14, PANEL.h + 0.14, 0.15]} />
      </mesh>
      <mesh material={mats.stripe} position={[0, faceY - PANEL.h / 2 - 0.1, -0.08]}>
        <boxGeometry args={[PANEL.w + 0.14, 0.06, 0.155]} />
      </mesh>
      <mesh material={mats.housing} position={[0, faceY + PANEL.h / 2 + 0.07, 0.06]} rotation={[0.35, 0, 0]}>
        <boxGeometry args={[PANEL.w + 0.16, 0.025, 0.3]} />
      </mesh>
      {/* LED face + bloom */}
      <mesh material={mats.face} position={[0, faceY, 0.002]}>
        <planeGeometry args={[PANEL.w, PANEL.h]} />
      </mesh>
      <mesh material={mats.glow} position={[0, faceY, 0.03]} renderOrder={2}>
        <planeGeometry args={[PANEL.w * 2.1, PANEL.h * 2.6]} />
      </mesh>
      <mesh material={mats.floor} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.008, 1.1]} renderOrder={1}>
        <planeGeometry args={[4.4, 3.2]} />
      </mesh>
    </group>
  );
};
