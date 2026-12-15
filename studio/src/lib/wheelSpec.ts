import * as THREE from "three";

/**
 * Procedural F1 steering wheel (original Parc Fermé design), in its own local frame:
 * metres, face towards +Z (the driver), +Y up, +X to the right as the driver sees it.
 * The wheel lives either in the cockpit (driving pose) or as a 3x "hero" prop floating in
 * front of the nose for the close-up camera presets. Everything here is pure maths shared
 * by the 3D model (SteeringWheel3D), the scene state and the 2D callout anchors.
 */

/** Z of the carbon face plate (front surface). */
export const WHEEL_FACE_Z = 0.017;

export type WheelControl =
  | "btn_radio"
  | "btn_drink"
  | "btn_neutral"
  | "btn_pit"
  | "btn_overtake"
  | "btn_mark"
  | "rotary_left"
  | "rotary_right"
  | "paddle_shift"
  | "paddle_clutch"
  | "shift_lights"
  | "quick_release";

export interface ButtonSpec {
  id: WheelControl;
  pos: [number, number];
  r: number;
  color: string;
  label: string;
}

export const WHEEL_BUTTONS: ButtonSpec[] = [
  { id: "btn_radio", pos: [-0.068, 0.036], r: 0.0085, color: "#2F7BFF", label: "RADIO" },
  { id: "btn_drink", pos: [-0.068, 0.008], r: 0.0085, color: "#19C37D", label: "DRINK" },
  { id: "btn_neutral", pos: [-0.068, -0.02], r: 0.0068, color: "#E8EAEE", label: "N" },
  { id: "btn_pit", pos: [0.068, 0.036], r: 0.0085, color: "#FFC21A", label: "PIT" },
  { id: "btn_overtake", pos: [0.068, 0.008], r: 0.0105, color: "#C04BFF", label: "OT" },
  { id: "btn_mark", pos: [0.068, -0.02], r: 0.0068, color: "#E8EAEE", label: "MARK" },
];

export const ROTARIES: { id: WheelControl; pos: [number, number]; label: string; accent: string }[] = [
  { id: "rotary_left", pos: [-0.03, -0.027], label: "BBAL", accent: "#FF7A1A" },
  { id: "rotary_right", pos: [0.03, -0.027], label: "DIFF", accent: "#2FD3FF" },
];

export const SHIFT_LEDS = 15;
export const SHIFT_LED_Y = 0.061;
export const LED_COLORS = [
  ...Array(5).fill("#2BE36F"),
  ...Array(5).fill("#FF2B2B"),
  ...Array(5).fill("#4A86FF"),
] as string[];
export const ledX = (i: number) => -0.07 + (0.14 * i) / (SHIFT_LEDS - 1);

/** Display (LCD) rectangle on the face: centre + size. */
export const DISPLAY = { x: 0, y: 0.021, w: 0.084, h: 0.048 };

/** Poses: cockpit (driving) and hero (floating 3x prop in front of the nose). */
export const WHEEL_COCKPIT = { pos: [0.44, 0.79, 0] as [number, number, number], yaw: -Math.PI / 2, tilt: 0.32, scale: 1 };
export const WHEEL_HERO = { pos: [4.6, 1.25, 0] as [number, number, number], yaw: Math.PI / 2, tilt: 0, scale: 3 };

export interface WheelPose {
  pos: [number, number, number];
  yaw: number;
  tilt: number;
  scale: number;
}

/**
 * Pose for a hero mix (0 cockpit .. 1 hero, may overshoot with the spring), a quick-release
 * lift (0..1) and the time in seconds (idle float while it is out of the car).
 */
export const wheelPose = (hero: number, lift: number, t: number): WheelPose => {
  const c = WHEEL_COCKPIT;
  const h = WHEEL_HERO;
  const k = hero;
  const kc = Math.min(1, Math.max(0, k));
  const arc = 0.85 * Math.sin(Math.PI * kc);
  const idle = kc * kc;
  const pos: [number, number, number] = [
    c.pos[0] + (h.pos[0] - c.pos[0]) * k - 0.07 * lift,
    c.pos[1] + (h.pos[1] - c.pos[1]) * k + arc + 0.34 * lift + idle * 0.018 * Math.sin(t * 1.7),
    c.pos[2] + (h.pos[2] - c.pos[2]) * k,
  ];
  return {
    pos,
    yaw: c.yaw + (h.yaw - c.yaw) * k + idle * 0.035 * Math.sin(t * 0.95 + 0.6),
    tilt: c.tilt + (h.tilt - c.tilt) * k + 0.45 * lift + idle * 0.02 * Math.sin(t * 1.3),
    scale: Math.exp(Math.log(c.scale) + (Math.log(h.scale) - Math.log(c.scale)) * k),
  };
};

/** Matrix of a pose: T * Ry(yaw) * Rx(tilt) * S (same nesting as the 3D groups). */
export const poseMatrix = (p: WheelPose): THREE.Matrix4 => {
  const m = new THREE.Matrix4().makeTranslation(...p.pos);
  m.multiply(new THREE.Matrix4().makeRotationY(p.yaw));
  m.multiply(new THREE.Matrix4().makeRotationX(p.tilt));
  m.multiply(new THREE.Matrix4().makeScale(p.scale, p.scale, p.scale));
  return m;
};

/** Local anchor points for the wheel callout targets. */
export const WHEEL_ANCHORS: Record<string, [number, number, number]> = {
  wheel_display: [DISPLAY.x + 0.03, DISPLAY.y + 0.012, WHEEL_FACE_Z + 0.004],
  wheel_shift_lights: [0.035, SHIFT_LED_Y, WHEEL_FACE_Z + 0.003],
  btn_pit: [0.068, 0.036, WHEEL_FACE_Z + 0.006],
  btn_radio: [-0.068, 0.036, WHEEL_FACE_Z + 0.006],
  btn_drink: [-0.068, 0.008, WHEEL_FACE_Z + 0.006],
  btn_overtake: [0.068, 0.008, WHEEL_FACE_Z + 0.006],
  rotary_left: [-0.03, -0.027, WHEEL_FACE_Z + 0.012],
  rotary_right: [0.03, -0.027, WHEEL_FACE_Z + 0.012],
  paddle_shift: [0.15, 0.024, -0.031],
  paddle_clutch: [0.14, -0.034, -0.039],
  wheel_grip: [0.132, -0.03, 0.012],
  wheel_hub: [0, 0.004, -0.07],
};

export const isWheelTarget = (target: string) => target in WHEEL_ANCHORS;

export const getWheelAnchor = (target: string, pose: WheelPose): [number, number, number] => {
  const local = WHEEL_ANCHORS[target] ?? [0, 0, 0];
  const v = new THREE.Vector3(...local).applyMatrix4(poseMatrix(pose));
  return [v.x, v.y, v.z];
};
