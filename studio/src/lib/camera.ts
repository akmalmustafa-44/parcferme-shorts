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
  roll?: number; // degrees of Dutch tilt (camera rotation about its view axis)
  under?: boolean; // may go below the floor plane (looking up through the glass studio floor)
  shake?: number; // handheld / onboard shake amplitude (degrees), e.g. a bouncing chase cam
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
  // Episode 4+: driver POV, cockpit overhead, fast high orbit, low front-left hero.
  // Driver's eye at ~[0, 1.0, 0]; the target sits 1 m ahead so drift/float rotate the view rather than slide it.
  pov_cockpit: { az: 180, el: 10.25, dist: 1.0, target: [0.984, 0.822, 0], fov: 60, driftAz: 0, driftEl: 0, dolly: -0.03 },
  cockpit_top: { az: 150, el: 50, dist: 2.7, target: [0.42, 0.86, 0], fov: 40, driftAz: 6, driftEl: 0.5, dolly: -0.08 },
  orbit_high: { az: 115, el: 30, dist: 14, target: [0.25, 0.4, 0], fov: 38, driftAz: 16, driftEl: -1, dolly: -0.06 },
  hero_left_low: { az: -38, el: 5, dist: 12, target: [-0.3, 0.5, 0], fov: 38, driftAz: -3.5, driftEl: 0.4, dolly: -0.08 },
  // Steering wheel as a floating 3x hero prop (lib/wheelSpec.ts WHEEL_HERO at [4.6, 1.25, 0], facing +X).
  wheel_face: { az: 0, el: 5, dist: 2.55, target: [4.6, 1.24, 0], fov: 36, driftAz: 3, driftEl: 0.5, dolly: -0.1 },
  wheel_orbit: { az: -40, el: 12, dist: 2.35, target: [4.6, 1.24, 0], fov: 38, driftAz: 20, driftEl: 0.6, dolly: -0.06 },
  wheel_top: { az: 12, el: 40, dist: 1.9, target: [4.62, 1.36, 0], fov: 38, driftAz: -6, driftEl: -2.2, dolly: -0.08 },
  wheel_back: { az: 160, el: 15, dist: 2.65, target: [4.5, 1.24, 0], fov: 38, driftAz: 7, driftEl: 0.6, dolly: -0.08 },
  wheel_under: { az: 212, el: -20, dist: 2.05, target: [4.52, 1.14, -0.05], fov: 40, driftAz: -6, driftEl: 1.4, dolly: -0.07 },
  wheel_macro: { az: 7, el: 4, dist: 1.15, target: [4.66, 1.31, 0], fov: 34, driftAz: -3.5, driftEl: 0.3, dolly: -0.12 },
  wheel_3q_left: { az: 40, el: 10, dist: 1.95, target: [4.6, 1.3, 0.14], fov: 36, driftAz: -5, driftEl: 0.4, dolly: -0.09 },
  wheel_3q_right: { az: -42, el: -6, dist: 1.95, target: [4.6, 1.3, -0.14], fov: 36, driftAz: 5, driftEl: 0.8, dolly: -0.09 },
  wheel_dutch: { az: 16, el: 8, dist: 1.75, target: [4.6, 1.2, 0], fov: 36, driftAz: -4, driftEl: 0.4, dolly: -0.1, roll: 14 },
  wheel_side: { az: -62, el: 14, dist: 1.75, target: [4.56, 1.2, -0.3], fov: 36, driftAz: 7, driftEl: 0.3, dolly: -0.08 },
  wheel_hub: { az: 238, el: 12, dist: 2.15, target: [4.38, 1.22, 0], fov: 36, driftAz: -6, driftEl: 0.4, dolly: -0.1 },
  // Episode 5+: race-situation angles around the LED panel (lib/trackSpec.ts PANEL at x 8, z -2.6),
  // the ghost lane (z -2.7) and rivals ahead (x 9.5, 19).
  panel_hook: { az: 180, el: 4.5, dist: 15.5, target: [4.2, 1.2, -0.4], fov: 32, driftAz: -1.2, driftEl: 0.2, dolly: -0.08 },
  sweep_low: { az: 84, el: 3, dist: 10.5, target: [0.4, 0.5, 0], fov: 44, driftAz: -18, driftEl: 0.3, dolly: -0.1 },
  chase_high: { az: 180, el: 16, dist: 12, target: [4.5, 0.6, 0], fov: 40, driftAz: 0, driftEl: -0.8, dolly: -0.06 },
  nose_ground: { az: -8, el: 1.2, dist: 6.2, target: [1.5, 0.55, 0], fov: 50, driftAz: 3, driftEl: 0.5, dolly: -0.1 },
  twin_lanes: { az: 25, el: 28, dist: 17.5, target: [0.8, 0.3, -1.35], fov: 40, driftAz: 4, driftEl: 0.3, dolly: -0.07 },
  cockpit_shoulder: { az: 152, el: 22, dist: 0.58, target: [0.44, 0.8, 0], fov: 38, driftAz: 0, driftEl: 0, dolly: -0.08 },
  lanes_top: { az: 200, el: 60, dist: 12.5, target: [0.3, 0.2, -1.35], fov: 40, driftAz: 5, driftEl: 0, dolly: -0.06 },
  cockpit_shoulder_left: { az: 208, el: 22, dist: 0.58, target: [0.44, 0.8, 0], fov: 38, driftAz: 0, driftEl: 0, dolly: -0.08 },
  tcam: { az: 180, el: 7.5, dist: 1.0, target: [0.7, 1.12, 0], fov: 55, driftAz: 0, driftEl: 0, dolly: -0.03 },
  helicopter: { az: 166, el: 42, dist: 31, target: [8.3, 0.3, 0], fov: 44, driftAz: 3, driftEl: 0.3, dolly: -0.05 },
  gap_tele: { az: 80, el: 14, dist: 24, target: [4.96, 0.45, 0], fov: 36, driftAz: -1.5, driftEl: 0.2, dolly: -0.06 },
  rear_low_center: { az: 180, el: 2.5, dist: 7.5, target: [0, 0.55, 0], fov: 46, driftAz: 3, driftEl: 0.3, dolly: -0.08 },
  pack_front: { az: 26, el: 10, dist: 14, target: [5.6, 0.5, 0], fov: 40, driftAz: -3, driftEl: 0.3, dolly: -0.07 },
  panel_low: { az: 175.1, el: -4.9, dist: 14.1, target: [8, 1.9, -2.4], fov: 40, driftAz: -1.0, driftEl: 0.3, dolly: -0.1 },
  finale_wide: { az: 20, el: 28, dist: 19.5, target: [0.6, 0.4, -1.3], fov: 38, driftAz: 7, driftEl: -0.4, dolly: -0.06 },
  // Episode 6+: ground-effect angles: floor level, under the glass studio floor (under: true),
  // X-ray views of the Venturi floor, the diffuser, the ride-height gap and the sparks.
  suck_hook: { az: 30, el: 2.5, dist: 8.5, target: [0.3, 0.75, 0], fov: 42, driftAz: -3, driftEl: 0.4, dolly: -0.1 },
  under_glass: { az: 200, el: -58, dist: 5.6, target: [0.1, 0.06, 0], fov: 50, driftAz: 6, driftEl: 1.2, dolly: -0.08, under: true },
  xray_high: { az: -35, el: 36, dist: 10.5, target: [0.0, 0.15, 0], fov: 40, driftAz: -5, driftEl: -0.6, dolly: -0.07 },
  tunnel_mouth: { az: 48, el: 9, dist: 7.2, target: [0.3, 0.12, 0.2], fov: 40, driftAz: -6, driftEl: 0.3, dolly: -0.1 },
  ground_side_tele: { az: 72, el: 17, dist: 17.5, target: [-0.1, 0.2, 0], fov: 32, driftAz: -1.5, driftEl: 0.2, dolly: -0.05 },
  crane_high: { az: 10, el: 52, dist: 11, target: [0.2, 0.4, 0], fov: 42, driftAz: 3, driftEl: -3, dolly: -0.12 },
  diffuser_low: { az: 188, el: 4, dist: 3.4, target: [-2.0, 0.2, 0], fov: 46, driftAz: -4, driftEl: 0.4, dolly: -0.1 },
  ride_gauge: { az: 32, el: 2.2, dist: 6.5, target: [0.1, 0.2, 0.55], fov: 30, driftAz: 2, driftEl: 0.15, dolly: -0.1 },
  under_rear: { az: 215, el: -38, dist: 4.8, target: [-0.6, 0.06, 0], fov: 48, driftAz: -5, driftEl: -1, dolly: -0.08, under: true },
  porpoise_tele: { az: 18, el: 2, dist: 11, target: [0.2, 0.45, 0], fov: 26, driftAz: -0.8, driftEl: 0.05, dolly: -0.05 },
  chase_bounce: { az: 180, el: 7, dist: 7.5, target: [0.0, 0.55, 0], fov: 40, driftAz: 2, driftEl: 0.2, dolly: -0.06, shake: 0.45 },
  spark_rear_low: { az: 172, el: 2, dist: 5.4, target: [-1.0, 0.5, 0], fov: 50, driftAz: 3, driftEl: 0.2, dolly: -0.08, shake: 0.2 },
  plank_macro: { az: 120, el: -42, dist: 2.2, target: [0.0, 0.04, 0], fov: 44, driftAz: -6, driftEl: 0.8, dolly: -0.1, under: true },
  xray_side: { az: 93, el: 4, dist: 8, target: [-0.8, 0.2, 0], fov: 36, driftAz: -1.5, driftEl: 0.2, dolly: -0.05, panX: 0.8 },
  finale_crane: { az: 50, el: 24, dist: 13.5, target: [0.2, 0.45, 0], fov: 40, driftAz: 12, driftEl: -1, dolly: -0.08 },
  // Episode 7+: pit stop (box + crew around the car; the car sits still while the box slides).
  pit_hook: { az: 32, el: 33, dist: 12.5, target: [0.3, 0.35, 0], fov: 40, driftAz: 4, driftEl: -0.8, dolly: -0.08 },
  limiter_cam: { az: 180, el: 40, dist: 0.8, target: [0.44, 0.78, 0], fov: 46, driftAz: 4, driftEl: -0.8, dolly: -0.1 },
  pitlane_low: { az: -22, el: 4, dist: 8, target: [0.3, 0.36, 0], fov: 34, driftAz: -2.5, driftEl: 0.2, dolly: -0.08 },
  box_top: { az: 180, el: 86, dist: 14, target: [0.3, 0.2, 0], fov: 40, driftAz: 9, driftEl: 0, dolly: -0.06 },
  jack_side: { az: 40, el: 26, dist: 12.5, target: [0.4, 0.35, 0], fov: 42, driftAz: -3, driftEl: 0.3, dolly: -0.07 },
  corner_three: { az: 62, el: 56, dist: 6.9, target: [1.8, 0.2, 1.35], fov: 46, driftAz: -5, driftEl: 0.4, dolly: -0.08 },
  nut_macro: { az: 42, el: 16, dist: 1.35, target: [1.8, 0.45, 0.98], fov: 40, driftAz: 6, driftEl: 0.3, dolly: -0.12 },
  front_axle_high: { az: 8, el: 42, dist: 8.8, target: [1.3, 0.3, 0], fov: 42, driftAz: -6, driftEl: 0.4, dolly: -0.1 },
  box_rear_high: { az: 215, el: 38, dist: 12, target: [-0.2, 0.4, 0], fov: 40, driftAz: -4, driftEl: -0.5, dolly: -0.06 },
  gantry_low: { az: 24, el: 5, dist: 7.5, target: [1.4, 1.25, 0], fov: 50, driftAz: -3, driftEl: 0.3, dolly: -0.08 },
  release_chase: { az: 196, el: 28, dist: 11, target: [1.0, 0.6, 0], fov: 42, driftAz: 3, driftEl: -0.5, dolly: -0.06, shake: 0.25 },
  compound_rear: { az: 120, el: 12, dist: 3.4, target: [-1.8, 0.38, 0.85], fov: 42, driftAz: 5, driftEl: 0.3, dolly: -0.08 },
  undercut_side: { az: 180, el: 48, dist: 13.5, target: [0.4, 0.3, -1.35], fov: 40, driftAz: 3, driftEl: -0.4, dolly: -0.06 },
  finale_pit: { az: -140, el: 30, dist: 14, target: [0.3, 0.5, 0], fov: 40, driftAz: -8, driftEl: -0.6, dolly: -0.08 },
  // Episode 8: safety car / race breakdown (first-pass values, still to be checked with stills).
  sc_hook: { az: 160, el: 6, dist: 11, target: [6, 0.7, 0], fov: 34, driftAz: 3, driftEl: 0.3, dolly: -0.06 },
  sc_beauty: { az: 35, el: 8, dist: 7, target: [8, 0.6, 0], fov: 40, driftAz: 6, driftEl: 0.3, dolly: -0.08 },
  card_left_low: { az: -18, el: 5, dist: 10, target: [0.2, 0.5, 0], fov: 40, driftAz: -4, driftEl: 0.3, dolly: -0.05 },
  pitlane_high_side: { az: 75, el: 38, dist: 11, target: [0.2, 0.3, 0], fov: 40, driftAz: 5, driftEl: -0.4, dolly: -0.06 },
  slow_side_tele: { az: 100, el: 7, dist: 26, target: [5, 0.6, 0], fov: 30, driftAz: 3, driftEl: 0.2, dolly: -0.04 },
  train_overhead: { az: 180, el: 70, dist: 22, target: [8, 0, 0], fov: 40, driftAz: 4, driftEl: -0.5, dolly: -0.05 },
  card_rear_low: { az: 200, el: 6, dist: 11, target: [0.5, 0.6, 0], fov: 40, driftAz: 4, driftEl: 0.3, dolly: -0.05 },
  stop_left_high: { az: -55, el: 42, dist: 12.5, target: [0.3, 0.3, 0], fov: 40, driftAz: -5, driftEl: -0.4, dolly: -0.06 },
  rejoin_high: { az: 115, el: 35, dist: 13, target: [-2.4, 0.3, 1.2], fov: 40, driftAz: 5, driftEl: -0.4, dolly: -0.06 },
  lane_drop_top: { az: 205, el: 50, dist: 14, target: [0.5, 0.3, -1.3], fov: 40, driftAz: 4, driftEl: -0.4, dolly: -0.05 },
  sc_nose_on: { az: 0, el: 3, dist: 8, target: [16.5, 0.7, 0], fov: 30, driftAz: 3, driftEl: 0.2, dolly: -0.05 },
  lightbar_macro: { az: 150, el: 18, dist: 2.4, target: [20.5, 1.42, 0], fov: 40, driftAz: 6, driftEl: 0.4, dolly: -0.06 },
  restart_chase: { az: 188, el: 9, dist: 13, target: [8, 0.7, 0], fov: 36, driftAz: 3, driftEl: 0.3, dolly: -0.05 },
  finale_train: { az: 130, el: 28, dist: 22, target: [6, 0.4, 0], fov: 40, driftAz: 14, driftEl: -0.5, dolly: -0.08 },
};

export interface CameraState {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  /** Vertical content shift in px (+ = car lower in frame), applied as a view offset. */
  shiftY: number;
  /** Dutch tilt in degrees. */
  roll: number;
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
  let shake = cur.shake ?? 0;
  // Glass-floor shots may go below the floor plane (also while diving in / climbing out).
  let minY = cur.under ? -60 : 0.06;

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
      roll: lerp(from.roll ?? 0, cur.roll ?? 0, k),
      target: [0, 1, 2].map((i) => lerp(from.target[i], cur.target[i], k)) as [number, number, number],
    };
    shiftY = lerp(shiftFor(ctx.prev), shiftY, k);
    shake = lerp(from.shake ?? 0, cur.shake ?? 0, k);
    if (from.under && k < 0.999) minY = -60;
  }

  // Subtle handheld float so even the hold frames breathe.
  const t = frame / fps;
  const jx = shake * (Math.sin(t * 23.0) * 0.6 + Math.sin(t * 37.0 + 1.3) * 0.4);
  const jy = shake * (Math.sin(t * 29.0 + 0.7) * 0.6 + Math.sin(t * 17.0 + 2.1) * 0.4);
  const az = (p.az + Math.sin(t * 0.9) * 0.35 + Math.sin(t * 2.3) * 0.12 + jx) * DEG;
  const el = (p.el + Math.sin(t * 1.3 + 1.1) * 0.25 + jy) * DEG;
  const [tx, ty, tz] = p.target;
  const position: [number, number, number] = [
    tx + p.dist * Math.cos(el) * Math.cos(az),
    Math.max(minY, ty + p.dist * Math.sin(el)),
    tz + p.dist * Math.cos(el) * Math.sin(az),
  ];
  return { position, target: p.target, fov: p.fov, shiftY, roll: p.roll ?? 0 };
};
