/**
 * Pit-stop layout and wheel-swap kinematics (episode 7+): the pit box on the floor, the crew's
 * working spots, jacks, the overhead release light and the timing of a tyre change. Pure
 * functions of time, shared by lib/timeline.ts (state), three/PitCrew.tsx (drawing) and the
 * callout anchors. Car frame as in carSpec.ts: +X = forward, +Y = up, +Z = the car's right.
 */
import { CAR } from "./carSpec";

export type TyreState = "old" | "off" | "new";

export interface CornerDef {
  id: "FR" | "FL" | "RR" | "RL";
  front: boolean;
  side: 1 | -1;
  hubX: number;
  trackZ: number;
  width: number;
  /** Seconds this corner lags the others (no crew is perfectly in sync). */
  stagger: number;
}

export const CORNERS: CornerDef[] = [
  { id: "FR", front: true, side: 1, hubX: CAR.frontAxleX, trackZ: CAR.frontTrackZ, width: CAR.frontTireWidth, stagger: 0 },
  { id: "FL", front: true, side: -1, hubX: CAR.frontAxleX, trackZ: CAR.frontTrackZ, width: CAR.frontTireWidth, stagger: 0.05 },
  { id: "RR", front: false, side: 1, hubX: CAR.rearAxleX, trackZ: CAR.rearTrackZ, width: CAR.rearTireWidth, stagger: 0.03 },
  { id: "RL", front: false, side: -1, hubX: CAR.rearAxleX, trackZ: CAR.rearTrackZ, width: CAR.rearTireWidth, stagger: 0.08 },
];

export const PIT = {
  /** Jack lift at each axle (m) and how long a lift takes (s). */
  liftM: 0.085,
  jackSec: 0.16,
  swap: { loosen: 0.2, pull: 0.22, carry: 0.35, gap: 0.05, slide: 0.14, push: 0.2, tighten: 0.2 },
  /** Old wheel: pulled straight off, then carried back and out (m from the hub / outer track). */
  pullOut: 0.42,
  carryBack: -0.66,
  carryOut: 0.86,
  /** New wheel held ready ahead of the hub, slid across, then pushed on. */
  holdDx: 0.8,
  holdOut: 0.58,
  slideOut: 0.5,
  holdY: CAR.rideY + 0.07,
  carryY: CAR.rideY + 0.05,
  /** How far out the crew wait before they pounce (m). */
  waitOut: 1.45,
  nutTurns: 24,
  box: { x0: -3.2, x1: 3.8, hz: 1.66 },
  lane: { fastZ: 2.9, garageZ: -2.35 },
  frontJack: { headX: 2.93, baseX: 3.32, gripX: 4.05, manX: 4.5 },
  /** Front jack swung clear after the drop: pivot at the grip, yaw (rad), slide (m), timing (s). */
  jackClear: { yaw: -0.85, dx: 0.25, dz: -2.1, delay: 0.1, sec: 0.42 },
  rearJack: { headX: -2.3, baseX: -2.72, gripX: -3.62, manX: -4.08 },
  gantry: { x: 2.3, postZ: -2.6, topY: 3.25, lightY: 2.6 },
} as const;

export const PIT_LIGHT_COLORS = { red: "#FF2B2B", green: "#22E36B", warn: "#FF2B2B", off: "#000000" } as const;

const clamp01 = (u: number) => Math.min(1, Math.max(0, u));
export const smooth01 = (u: number) => {
  const c = clamp01(u);
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** A loose wheel relative to its corner: dx along the car, out = metres beyond the track, y absolute. */
export interface LooseWheel {
  dx: number;
  out: number;
  y: number;
}

export interface CornerPit {
  /** Which wheel is bolted to the hub. */
  attached: "old" | "new" | "none";
  oldNut: number; // radians the old wheel's nut has turned
  newNut: number;
  old: LooseWheel | null; // off the car (null = on the car)
  nu: LooseWheel | null; // held / moving (null = on the car)
  /** Gun tip distance beyond the tyre's outer face (m): 0 = on the nut. */
  gunOut: number;
  buzz: number; // 0..1 gun running (vibration)
  /** Seconds since the new wheel was tightened (-1 = not yet). */
  doneSince: number;
  /** The on-man lets go once the new wheel is tight. */
  onRelease: number;
}

/** Key times (s after the corner's swap starts) for a transition between tyre states. */
export const swapTimes = (from: TyreState, to: TyreState) => {
  const s = PIT.swap;
  const offPart = from === "old" && to !== "old";
  const onPart = to === "new" && from !== "new";
  const pull = s.loosen;
  const carry = pull + s.pull;
  const carryEnd = carry + s.carry;
  const slide = offPart ? carry + s.gap : 0;
  const push = slide + s.slide;
  const tighten = push + s.push;
  const done = tighten + s.tighten;
  return { offPart, onPart, pull, carry, carryEnd, slide, push, tighten, done };
};

/**
 * One corner at time t (s since its swap started; t < 0 = before). hubY is the hub height now
 * (jacks), wait the crew's extra distance out while they stand back.
 */
export const cornerPit = (from: TyreState, to: TyreState, t: number, hubY: number, wait: number): CornerPit => {
  const k = swapTimes(from, to);
  const s = PIT.swap;
  const spin = PIT.nutTurns;
  const carried: LooseWheel = { dx: PIT.carryBack, out: PIT.carryOut + wait, y: PIT.carryY };
  const held: LooseWheel = { dx: PIT.holdDx, out: PIT.holdOut + wait, y: PIT.holdY };

  // Old wheel.
  let old: LooseWheel | null = null;
  let oldNut = 0;
  let oldOn = from === "old";
  if (from === "old" && k.offPart) {
    oldNut = -spin * clamp01(t / s.loosen);
    if (t >= k.pull) {
      oldOn = false;
      if (t < k.carry) old = { dx: 0, out: PIT.pullOut * smooth01((t - k.pull) / s.pull), y: hubY };
      else {
        const e = smooth01((t - k.carry) / s.carry);
        old = { dx: PIT.carryBack * e, out: lerp(PIT.pullOut, carried.out, e), y: lerp(hubY, carried.y, e) };
      }
    }
  } else if (from !== "old") {
    old = carried;
  }

  // New wheel.
  let nu: LooseWheel | null = null;
  let newNut = 0;
  let newOn = from === "new";
  if (k.onPart) {
    if (t < k.slide) nu = held;
    else if (t < k.push) {
      const e = smooth01((t - k.slide) / s.slide);
      nu = { dx: lerp(held.dx, 0, e), out: lerp(held.out, PIT.slideOut, e), y: lerp(held.y, hubY, e) };
    } else if (t < k.tighten) {
      nu = { dx: 0, out: PIT.slideOut * (1 - smooth01((t - k.push) / s.push)), y: hubY };
    } else {
      newOn = true;
      newNut = spin * clamp01((t - k.tighten) / s.tighten);
    }
  } else if (from !== "new") {
    nu = held;
  }

  // The gun hovers just off the nut, engages to loosen / tighten and backs off while wheels move.
  const win = (a: number, b: number) => smooth01((t - a + 0.1) / 0.1) * (1 - smooth01((t - b) / 0.12));
  let engaged = 0;
  if (k.offPart) engaged = Math.max(engaged, win(-0.02, k.pull + 0.02));
  if (k.onPart) engaged = Math.max(engaged, win(k.push + 0.06, k.done + 0.04));
  let face = 0;
  if (old && old.dx > -0.05) face = Math.max(face, old.out);
  if (nu && nu.dx < 0.05 && !newOn) face = Math.max(face, nu.out);
  const hover = from === to ? 0.16 : 0.3;
  const gunOut = Math.max(face + 0.03, lerp(hover, 0.0, engaged)) + wait;
  const buzz =
    (k.offPart && t >= 0 && t < k.pull ? 1 : 0) || (k.onPart && t >= k.tighten && t < k.done ? 1 : 0);

  return {
    attached: newOn ? "new" : oldOn ? "old" : "none",
    oldNut,
    newNut,
    old,
    nu,
    gunOut,
    buzz,
    doneSince: k.onPart && t >= k.done ? t - k.done : from === "new" ? 99 : -1,
    onRelease: from === "new" ? 1 : k.onPart ? smooth01((t - k.done - 0.1) / 0.3) : 0,
  };
};

/** Hub height of a corner given the car's jack lift. */
export const hubYAt = (hubX: number, liftY: number, pitch: number) => CAR.rideY + liftY + Math.tan(pitch) * hubX;

/** World point of a car-frame point under the jack lift (rotation about Z, then lift). */
export const liftPoint = (p: [number, number, number], liftY: number, pitch: number): [number, number, number] => {
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c + liftY, p[2]];
};

/** Gun tip (on the nut side) and the outward unit direction along the gun body. */
export const gunTip = (c: CornerDef, cp: CornerPit, hubY: number, boxX: number): [number, number, number] => [
  boxX + c.hubX,
  hubY,
  c.side * (c.trackZ + c.width / 2 + 0.035 + cp.gunOut),
];

export interface PitAnchorState {
  boxX: number;
  liftY: number;
  pitch: number;
  wait: number;
  corners: CornerPit[];
  rivalX: number;
  rivalZ: number;
}

/** World anchor for a pit callout target on the camera side (side = +1 / -1), or null. */
export const getPitAnchor = (target: string, s: PitAnchorState, side: number): [number, number, number] | null => {
  const ci = side >= 0 ? 0 : 1; // front corner on the camera side
  const c = CORNERS[ci];
  const hubY = hubYAt(c.hubX, s.liftY, s.pitch);
  switch (target) {
    case "wheel_nut":
      return [c.hubX, hubY, c.side * (c.trackZ + c.width / 2 + 0.02)];
    case "wheel_gun": {
      const tip = gunTip(c, s.corners[ci], hubY, s.boxX);
      return [tip[0], tip[1] + 0.09, tip[2] + c.side * 0.2];
    }
    case "pit_crew":
      return [s.boxX + c.hubX + 0.12, 1.02, c.side * (c.trackZ + c.width / 2 + 0.62 + s.wait)];
    case "front_jack":
      return [s.boxX + PIT.frontJack.gripX - 0.25, 0.72, 0.0];
    case "rear_jack":
      return [s.boxX + PIT.rearJack.gripX + 0.25, 0.72, 0.0];
    case "pit_light":
      return [s.boxX + PIT.gantry.x, PIT.gantry.lightY + 0.18, 0.32 * Math.sign(side || 1)];
    case "pit_box":
      return [s.boxX + PIT.box.x1 - 0.4, 0.01, PIT.box.hz * Math.sign(side || 1)];
    case "rival_car":
      return [s.rivalX + 0.4, 0.98, s.rivalZ];
    default:
      return null;
  }
};

export const PIT_TARGETS = ["wheel_nut", "wheel_gun", "pit_crew", "front_jack", "rear_jack", "pit_light", "pit_box", "rival_car"];
export const isPitTarget = (target: string) => PIT_TARGETS.includes(target);
