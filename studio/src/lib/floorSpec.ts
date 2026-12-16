/**
 * Ground-effect underbody of the procedural car (metres, car frame: +X forward, +Z right).
 *
 * The floor sits 50 mm off the ground (static ride height) with a 10 mm plank under the keel.
 * Each side carries a Venturi tunnel: a high inlet mouth at the front of the floor that narrows
 * to a throat under the driver, then rises through the diffuser at the back. `depth` scales the
 * tunnels (1 = 2022-25 ground-effect floor, FLAT_DEPTH = the flatter 2026 floor).
 */

export const FLOOR = {
  bottomY: 0.05, // underside of the floor at the static ride height
  topY: 0.072,
  frontX: 1.42,
  rearX: -1.47, // end of the main floor / start of the diffuser
  diffuserX: -2.34, // diffuser exit
  keelZ: 0.17, // plank / keel half-width (tunnels start outboard of it)
  tunnelInnerZ: 0.2,
  staticRideMm: 50,
  plank: { x0: -1.35, x1: 1.25, halfZ: 0.15, thick: 0.01 },
  /** Titanium skid blocks set into the plank (x positions, both sides of the centreline). */
  skidsX: [1.0, -0.15, -1.2],
  skidHalfZ: 0.075,
  FLAT_DEPTH: 0.35,
} as const;

// Top-view half width of the floor (front -> rear) and of the diffuser.
const HALF: [number, number][] = [
  [1.42, 0.3],
  [1.36, 0.56],
  [1.05, 0.79],
  [0.6, 0.87],
  [-0.4, 0.87],
  [-1.0, 0.8],
  [-1.36, 0.64],
  [-1.47, 0.55],
  [-2.34, 0.55],
];

/** Tunnel roof height (absolute y at the static ride height) along the car. */
const ROOF: [number, number][] = [
  [1.42, 0.25],
  [1.15, 0.2],
  [0.8, 0.14],
  [0.4, 0.097],
  [0.0, 0.08],
  [-0.5, 0.086],
  [-1.0, 0.115],
  [-1.47, 0.17],
  [-1.9, 0.25],
  [-2.34, 0.33],
];

const interp = (pts: [number, number][], x: number) => {
  // pts sorted by descending x; smoothstep between neighbours for a soft profile.
  if (x >= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (x >= x1) {
      const t = (x0 - x) / (x0 - x1);
      const s = t * t * (3 - 2 * t);
      return y0 + (y1 - y0) * (0.5 * t + 0.5 * s);
    }
  }
  return pts[pts.length - 1][1];
};

export const floorHalfWidth = (x: number) => interp(HALF, x);
export const roofY = (x: number) => interp(ROOF, x);

const smoothstep = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Outer wall of the tunnel (inboard of the floor edge). */
export const tunnelOuterZ = (x: number) => floorHalfWidth(x) - 0.09;

/** 0 outside a tunnel .. 1 under its roof, across |z| at station x (U-shaped section). */
export const tunnelMask = (x: number, az: number) => {
  const a = FLOOR.tunnelInnerZ;
  const b = tunnelOuterZ(x);
  return smoothstep(a, a + 0.07, az) * (1 - smoothstep(b - 0.07, b, az));
};

/** Underside height of the floor at (x, z) for a tunnel depth (1 = 2022 floor). */
export const underY = (x: number, z: number, depth = 1) => {
  const m = tunnelMask(x, Math.abs(z));
  return FLOOR.bottomY + (roofY(x) - FLOOR.bottomY) * m * depth;
};

/** Centre line and half width of the tunnel at station x (z > 0 side). */
export const tunnelCentreZ = (x: number) => (FLOOR.tunnelInnerZ + tunnelOuterZ(x)) / 2;
export const tunnelHalfZ = (x: number) => (tunnelOuterZ(x) - FLOOR.tunnelInnerZ) / 2;

/** Relative air speed through the tunnel (continuity: speed ~ 1 / height), 1 at the throat. */
export const tunnelSpeed = (x: number, depth = 1) => {
  const h = (roofY(x) - FLOOR.bottomY) * depth + 0.02;
  const hThroat = (roofY(0) - FLOOR.bottomY) * depth + 0.02;
  return hThroat / h;
};

/** Sparks from the titanium skids (global seconds), resolved per episode by lib/timeline.ts. */
export interface SparkEvents {
  contacts: number[]; // the plank hits the track (burst)
  streams: [number, number][]; // [start, end] of continuous showers
}

/** Body offset (m) for a ride height in mm (floor-to-ground gap). */
export const bodyOffsetForRide = (rideMm: number) => (rideMm - FLOOR.staticRideMm) / 1000;

/** Callout anchors on the underbody (z > 0 side; the caller mirrors to the camera side). */
export const getFloorAnchor = (target: string, bodyY: number, depth = 1): [number, number, number] | null => {
  switch (target) {
    case "venturi":
      return [1.05, underY(1.05, tunnelCentreZ(1.05), depth) - 0.01 + bodyY, tunnelCentreZ(1.05)];
    case "throat":
      return [0.05, underY(0.05, tunnelCentreZ(0.05), depth) - 0.008 + bodyY, tunnelCentreZ(0.05)];
    case "underfloor":
      return [0.45, FLOOR.bottomY + bodyY, 0.62];
    case "plank":
      return [0.35, FLOOR.bottomY - FLOOR.plank.thick + bodyY, 0.1];
    case "skid":
      return [FLOOR.skidsX[2], FLOOR.bottomY - FLOOR.plank.thick + bodyY, 0.05];
    case "ride_height":
      return [0.3, (FLOOR.bottomY + bodyY) / 2, floorHalfWidth(0.3) + 0.04];
    case "low_pressure":
      return [0.1, 0.006, 0.86];
    default:
      return null;
  }
};

export const FLOOR_TARGETS = new Set(["venturi", "throat", "underfloor", "plank", "skid", "ride_height", "low_pressure"]);
export const isFloorTarget = (t: string) => FLOOR_TARGETS.has(t);
