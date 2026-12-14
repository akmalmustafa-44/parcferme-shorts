import { spring } from "remotion";
import type { Beat, CameraPreset, Episode } from "../types";
import { DEG } from "./carSpec";
import { getBeatContext, TRANSITION_SPRING } from "./timeline";

/**
 * Camera presets in spherical form around a target. Azimuth is measured from the car's nose
 * (+X) towards its right side (+Z); elevation from the floor plane. Each preset drifts
 * (orbit + dolly) for the whole beat, so the frame is never static, and the cut to the next
 * beat is a spring-interpolated move in spherical space (no clipping through the car).
 */
export interface CamParams {
  az: number; // degrees
  el: number; // degrees
  dist: number; // metres
  target: [number, number, number];
  fov: number; // vertical, degrees
  driftAz: number; // degrees per second
  driftEl: number; // degrees per second
  dolly: number; // fractional distance change over the beat (-0.1 = 10% push-in)
  panX?: number; // metres the target tracks along the car over the beat (tracking shot)
}

export const CAMERA_PRESETS: Record<CameraPreset, CamParams> = {
  hero_3q: { az: 36, el: 15, dist: 13.2, target: [0.45, 0.42, 0], fov: 40, driftAz: 3.2, driftEl: 0.3, dolly: -0.07 },
  top_down: { az: 180, el: 76, dist: 15.6, target: [0.1, 0.1, 0], fov: 40, driftAz: 3.5, driftEl: 0, dolly: -0.06 },
  side_aero: { az: 78, el: 9, dist: 11.8, target: [0.5, 0.5, 0], fov: 40, driftAz: -2.5, driftEl: 0.25, dolly: -0.04, panX: -1.0 },
  rear_drs_closeup: { az: 152, el: 17, dist: 3.5, target: [-2.42, 0.92, 0], fov: 38, driftAz: 4, driftEl: 0.4, dolly: -0.08 },
  front_wing_closeup: { az: 32, el: 14, dist: 4.0, target: [2.45, 0.28, 0.5], fov: 38, driftAz: -4, driftEl: 0.3, dolly: -0.08 },
  wheel_tire_closeup: { az: 66, el: 8, dist: 3.2, target: [1.72, 0.4, 0.8], fov: 38, driftAz: 4.5, driftEl: 0.3, dolly: -0.07 },
  rear_3q: { az: 142, el: 14, dist: 11.8, target: [-0.35, 0.42, 0], fov: 38, driftAz: -3, driftEl: 0.3, dolly: -0.06 },
  cockpit_halo: { az: 48, el: 34, dist: 7.4, target: [0.2, 0.65, 0], fov: 38, driftAz: 4, driftEl: 0.3, dolly: -0.08 },
  low_front: { az: 12, el: 4, dist: 9.5, target: [0.4, 0.42, 0], fov: 38, driftAz: 3, driftEl: 0.4, dolly: -0.08 },
};

export interface CameraState {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  /** Vertical content shift in px (+ = car lower in frame), applied as a view offset. */
  shiftY: number;
}

const paramsAt = (beat: Beat, local: number, length: number, fps: number): CamParams => {
  const base = CAMERA_PRESETS[beat.cameraPreset] ?? CAMERA_PRESETS.hero_3q;
  const t = local / fps;
  const u = Math.min(1, Math.max(0, local / length));
  const zoomOut = beat.infoCard ? 1.18 : 1; // leave room for the info card
  return {
    ...base,
    az: base.az + base.driftAz * t,
    el: base.el + base.driftEl * t,
    dist: base.dist * zoomOut * (1 + base.dolly * u),
    target: [base.target[0] + (base.panX ?? 0) * u, base.target[1], base.target[2]],
  };
};

/** Where the car should sit vertically, given where the caption / info card live. */
const shiftFor = (beat: Beat): number => {
  if (beat.infoCard) return -190;
  return beat.captionPosition === "bottom" ? -150 : 110;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number) => {
  let d = ((b - a + 540) % 360) - 180;
  if (d < -180) d += 360;
  return a + d * t;
};

export const getCameraState = (episode: Episode, frame: number, fps: number): CameraState => {
  const ctx = getBeatContext(episode, frame);
  const cur = paramsAt(ctx.beat, ctx.local, ctx.length, fps);
  let p = cur;
  let shiftY = shiftFor(ctx.beat);

  if (ctx.prev) {
    const prevLen = Math.max(1, ctx.prev.endFrame - ctx.prev.startFrame);
    const from = paramsAt(ctx.prev, prevLen, prevLen, fps);
    const k = spring({ frame: ctx.local, fps, config: TRANSITION_SPRING });
    p = {
      ...cur,
      az: lerpAngle(from.az, cur.az, k),
      el: lerp(from.el, cur.el, k),
      dist: Math.exp(lerp(Math.log(from.dist), Math.log(cur.dist), k)),
      fov: lerp(from.fov, cur.fov, k),
      target: [0, 1, 2].map((i) => lerp(from.target[i], cur.target[i], k)) as [number, number, number],
    };
    shiftY = lerp(shiftFor(ctx.prev), shiftY, k);
  }

  // Subtle handheld float so even the hold frames breathe.
  const t = frame / fps;
  const az = (p.az + Math.sin(t * 0.9) * 0.35 + Math.sin(t * 2.3) * 0.12) * DEG;
  const el = (p.el + Math.sin(t * 1.3 + 1.1) * 0.25) * DEG;
  const [tx, ty, tz] = p.target;
  const position: [number, number, number] = [
    tx + p.dist * Math.cos(el) * Math.cos(az),
    Math.max(0.06, ty + p.dist * Math.sin(el)),
    tz + p.dist * Math.cos(el) * Math.sin(az),
  ];
  return { position, target: p.target, fov: p.fov, shiftY };
};
