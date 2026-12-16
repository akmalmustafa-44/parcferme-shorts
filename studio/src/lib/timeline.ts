import { spring, type SpringConfig } from "remotion";
import type { Beat, Episode, LightPanelMode, PitLightMode, PitRole, PitTyres, TireCompound } from "../types";
import { CAR } from "./carSpec";
import { CORNERS, cornerPit, hubYAt, PIT, smooth01, type CornerPit } from "./pitSpec";
import { COMPOUND_COLORS, mixHex } from "./theme";
import { FLOOR, type SparkEvents } from "./floorSpec";
import { GHOST, PACK } from "./trackSpec";
import { wheelPose, type WheelPose } from "./wheelSpec";

/**
 * Everything animated in the video is a pure function of (episode, frame), so the 3D
 * scene, the 2D overlays and the audio mixer (which reads the same frame numbers from
 * the storyboard timeline) always stay in sync.
 */

export const TRANSITION_SPRING: Partial<SpringConfig> = { damping: 16, stiffness: 120, mass: 0.85 };
const SOFT_SPRING: Partial<SpringConfig> = { damping: 22, stiffness: 90, mass: 1 };

export const getBeatIndex = (episode: Episode, frame: number): number => {
  const { beats } = episode;
  for (let i = beats.length - 1; i >= 0; i--) {
    if (frame >= beats[i].startFrame) return i;
  }
  return 0;
};

export interface BeatContext {
  index: number;
  beat: Beat;
  prev: Beat | null;
  next: Beat | null;
  local: number; // frames since beat start
  length: number; // beat length in frames
}

export const getBeatContext = (episode: Episode, frame: number): BeatContext => {
  const index = getBeatIndex(episode, frame);
  const beat = episode.beats[index];
  return {
    index,
    beat,
    prev: index > 0 ? episode.beats[index - 1] : null,
    next: index < episode.beats.length - 1 ? episode.beats[index + 1] : null,
    local: frame - beat.startFrame,
    length: Math.max(1, beat.endFrame - beat.startFrame),
  };
};

/** Spring from the previous beat's value to this beat's value, starting at the cut. */
/** Default frames between a cut and the flaps moving (build_audio.py FLAP_DELAY_FRAMES). */
export const FLAP_DELAY_FRAMES = 7;

export const springBetween = (
  from: number,
  to: number,
  local: number,
  fps: number,
  config: Partial<SpringConfig> = SOFT_SPRING,
  delay = 0,
): number => {
  if (from === to) return to;
  const p = spring({ frame: local - delay, fps, config });
  return from + (to - from) * p;
};

const themeValue = (episode: Episode, beat: Beat | null) =>
  (beat?.theme ?? episode.theme) === "carbon" ? 1 : 0;

export interface SceneState {
  ctx: BeatContext;
  themeMix: number; // 0 = light studio, 1 = carbon studio
  drsOpen: number; // 0..1
  frontFlapOpen: number; // 0..1
  brakeGlow: number; // 0..1
  airflow: number; // 0..1 opacity
  tireColor: string;
  tireCompound: TireCompound;
  tirePulse: number; // 0..1 flash when the compound changes
  wheelAngle: number; // radians, cumulative
  flowTime: number; // seconds of airflow animation (speed-scaled)
  wheel: WheelState;
  panel: PanelState;
  ghost: GhostState;
  pack: PackState;
  ground: GroundState;
  pit: PitState;
}

/** Pit stop (episode 7+): box + crew position, jacks, the four corners, release light, stopwatch. */
export interface PitState {
  box: number; // 0 no pit box / crew .. 1 shown
  boxX: number; // world x of the box frame (0 = the car sits on its marks)
  lane: number; // pit-lane lines
  laneShift: number; // metres travelled (dashes scroll with the car)
  crewIn: number; // 0 standing back .. 1 at the car
  wait: number; // metres the crew stand further out
  moving: number; // 0 parked .. 1 car moving relative to the box (crew let go)
  frontLift: number;
  rearLift: number;
  /** 0..1 the front jack man swinging the jack out of the car's path (after the drop). */
  frontClear: number;
  liftY: number;
  pitch: number;
  corners: CornerPit[]; // FR, FL, RR, RL (lib/pitSpec.ts CORNERS)
  oldColor: string;
  newColor: string;
  light: PitLightMode;
  lightT: number; // seconds since the light last changed
  ticks: number[]; // per corner: seconds since the gun signalled done (-1 = not yet)
  spots: { role: PitRole; since: number }[];
  timer: { value: number; running: boolean; doneSince: number } | null;
  rival: { x: number; z: number; color: string } | null;
  time: number;
}
/** Ground-effect layer (episode 6+): ride height, porpoising, X-ray, tunnel flow, suction, sparks. */
export interface GroundState {
  rideMm: number; // floor-to-track gap incl. porpoise hops
  bodyY: number; // metres the body sits below (-) / above (+) its static height
  pitch: number; // radians, + = nose up
  xray: number; // 0 painted .. 1 hologram bodywork (sweep rear -> front)
  tunnel: number; // tunnel-flow opacity
  stall: number; // 0 attached .. 1 stalled flow
  pressure: number; // low-pressure field strength (ride height + stall applied)
  arrows: number; // downforce arrow visibility
  arrowsSince: number; // seconds since the arrows slammed in this beat (-1 = settled)
  arrowStrength: number;
  gauge: number; // ride-height gauge visibility
  flat: number; // 0 2022 floor .. 1 flatter 2026 floor
  plankWarn: number; // 0..1 red pulse
  sparks: SparkEvents;
  time: number; // global seconds
}

/** Trackside LED light panel (lib/trackSpec.ts PANEL). */
export interface PanelState {
  visible: number; // 0 hidden .. 1 shown (pop spring)
  mode: LightPanelMode;
  modeT: number; // seconds since the mode last changed (drives flashing / switch flash)
  time: number; // global seconds
}

/** Hologram ghost car (the virtual car / target pace). */
export interface GhostState {
  reveal: number; // 0 gone .. 1 fully materialised (scan sweep front to back)
  x: number; // metres ahead of the real car (+) / behind (-)
  z: number; // lane
  warn: number; // 0 cyan .. 1 red (real car ahead of the ghost = too fast)
  time: number;
}

/** Rival cars ahead in the same lane. */
export interface PackState {
  x: number[]; // world x of each visible rival (absent = not drawn)
  gap: number;
  gaps: number; // 0..1 floor gap-marker opacity
}

/** Steering wheel state for one frame (see lib/wheelSpec.ts for the model). */
export interface WheelState {
  pose: WheelPose;
  hero: number; // 0 cockpit .. 1 hero prop
  glow: Record<string, number>; // per button: 0 idle .. ~2.2 flash after a press
  push: Record<string, number>; // per button: 0..1 press-in pulse
  rotary: Record<string, number>; // radians per rotary
  clicks: Record<string, number>; // completed rotary clicks this beat
  paddleShift: number; // 0..1 pull
  paddleClutch: number; // 0..1 pull
  release: number; // 0..1 quick-release: column slides off the hub
  releaseFlash: number; // 0..1 collar flash at the release
  gear: number;
  rpm: number; // 0..1 shift-light fill (>= 1 flashes)
  display: string;
  displayT: number; // seconds since the display mode last changed
  cues: Record<string, number>; // seconds since each cue_* mark (negative = not yet)
  delta: number; // VSC delta in seconds (+ = slower than the target = safe)
  t: number; // beat-local seconds
  time: number; // global seconds
}

const DISPLAY_FOR: Record<string, string> = {
  btn_pit: "pit",
  btn_radio: "radio",
  btn_drink: "drink",
  btn_overtake: "overtake",
  rotary_left: "bbal",
  rotary_right: "diff",
};

const HERO_SPRING: Partial<SpringConfig> = { damping: 15, stiffness: 105, mass: 0.9 };

/** Press times for a beat: explicit wheelPressSec, else 0.45s then every 0.5s. */
export const wheelPressTimes = (beat: Beat): { id: string; at: number }[] =>
  (beat.wheelPress ?? []).map((id, i) => ({ id, at: beat.wheelPressSec?.[i] ?? 0.45 + 0.5 * i }));

const smooth = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
};

const getWheelState = (ctx: BeatContext, frame: number, fps: number): WheelState => {
  const { beat, prev, local } = ctx;
  const t = local / fps;
  const b = (v: boolean | undefined) => (v ? 1 : 0);
  const delay = Math.round((beat.wheelMoveDelaySec ?? 0) * fps);
  const hero = springBetween(b(beat.heroWheelFrom ?? prev?.heroWheel ?? beat.heroWheel), b(beat.heroWheel), local, fps, HERO_SPRING, delay);
  const liftDelay = beat.wheelLiftDelaySec != null ? Math.round(beat.wheelLiftDelaySec * fps) : delay;
  const lift = springBetween(b(prev?.wheelLift), b(beat.wheelLift), local, fps, { damping: 14, stiffness: 120, mass: 0.8 }, liftDelay);
  const pose = wheelPose(hero, lift, frame / fps);

  const presses = wheelPressTimes(beat);
  const glow: Record<string, number> = {};
  const push: Record<string, number> = {};
  const rotary: Record<string, number> = {};
  const clicks: Record<string, number> = {};
  let paddleShift = 0;
  let clutchPresses = 0;
  let clutchAt = -1;
  let shifts = 0;
  let display = beat.wheelDisplay ?? "gear";
  let displayAt = 0;
  for (const p of presses) {
    const dt = t - p.at;
    if (p.id.startsWith("btn_")) {
      if (dt >= 0) glow[p.id] = Math.max(glow[p.id] ?? 0, 1 + 1.2 * Math.exp(-dt * 5));
      push[p.id] = Math.max(push[p.id] ?? 0, Math.exp(-(((dt - 0.05) / 0.06) ** 2)));
    } else if (p.id.startsWith("rotary_")) {
      rotary[p.id] = (rotary[p.id] ?? 0) + (Math.PI / 5) * smooth(dt / 0.12);
      if (dt >= 0.06) clicks[p.id] = (clicks[p.id] ?? 0) + 1;
      if (dt >= 0) glow[p.id] = Math.max(glow[p.id] ?? 0, 1 + 1.2 * Math.exp(-dt * 5));
    } else if (p.id === "paddle_shift") {
      // Pull in 0.05s, hold 0.1s, release in 0.12s.
      const pull = dt < 0 ? 0 : dt < 0.05 ? dt / 0.05 : dt < 0.15 ? 1 : Math.max(0, 1 - (dt - 0.15) / 0.12);
      paddleShift = Math.max(paddleShift, pull);
      if (dt >= 0.03) shifts++;
    } else if (p.id === "paddle_clutch") {
      if (dt >= 0) {
        clutchPresses++;
        clutchAt = p.at;
      }
    }
    const mode = DISPLAY_FOR[p.id];
    if (mode && !beat.wheelDisplay && dt >= 0.04) {
      display = mode;
      displayAt = p.at + 0.04;
    }
  }
  let release = 0;
  let releaseFlash = 0;
  for (const p of presses) {
    if (p.id !== "quick_release") continue;
    const dt = t - p.at;
    release = Math.max(release, smooth(dt / 0.28));
    if (dt >= 0) releaseFlash = Math.max(releaseFlash, Math.exp(-dt * 2.5));
  }
  // Clutch toggles: odd presses pull and hold, even presses release.
  const clutchDt = t - clutchAt;
  const paddleClutch = clutchPresses % 2 === 1 ? smooth(clutchDt / 0.09) : clutchAt >= 0 ? 1 - smooth(clutchDt / 0.12) : 0;

  // Shift lights: rise to full at each shift moment, flash, drop on the upshift.
  const speed = beat.speed ?? 1;
  const events: { full: number; drop: number }[] = [];
  for (const p of presses) {
    if (p.id === "paddle_shift") events.push({ full: p.at - 0.1, drop: p.at + 0.03 });
    if (p.id === "shift_lights") events.push({ full: p.at, drop: p.at + 0.75 });
  }
  events.sort((a, c) => a.full - c.full);
  const period = 1.25 / Math.max(0.6, speed);
  let cursor = events.length ? events[events.length - 1].drop : 0.15 * ((beat.id * 7) % 5);
  while (cursor < t + period) {
    cursor += period;
    events.push({ full: cursor - 0.12, drop: cursor });
  }
  let rpm = 0.3;
  let lastDrop = -0.6;
  for (const e of events) {
    if (t < e.full) {
      const span = Math.max(0.15, e.full - lastDrop);
      rpm = 0.32 + 0.68 * Math.min(1, Math.max(0, (t - lastDrop) / span)) ** 0.85;
      break;
    }
    if (t < e.drop) {
      rpm = 1;
      break;
    }
    lastDrop = e.drop;
  }

  // Upshifts climb to the speed-based gear by the end of the beat.
  const baseGear = Math.min(8, Math.max(3, Math.round(3 + speed * 3)));
  const totalShifts = presses.filter((p) => p.id === "paddle_shift").length;
  const gear = Math.min(8, Math.max(1, baseGear - totalShifts + shifts));

  // cue_* presses are silent timing marks for the display (e.g. cue_warning).
  const cues: Record<string, number> = {};
  for (const p of presses) if (p.id.startsWith("cue_")) cues[p.id] = t - p.at;

  // VSC delta: a live value that wobbles, optionally moving between [from, to] over vscDeltaSec.
  const [d0, d1] = beat.vscDelta ?? [0.42, 0.42];
  const [s0, s1] = beat.vscDeltaSec ?? [0, ctx.length / fps];
  const dk = smooth((t - s0) / Math.max(0.05, s1 - s0));
  const delta = d0 + ((d1 ?? d0) - d0) * dk + 0.025 * Math.sin(frame * 0.11) + 0.012 * Math.sin(frame * 0.37);

  return {
    pose,
    hero,
    glow,
    push,
    rotary,
    clicks,
    paddleShift,
    paddleClutch,
    release,
    releaseFlash,
    gear,
    rpm,
    display,
    displayT: t - displayAt,
    cues,
    delta,
    t,
    time: frame / fps,
  };
};

const getPanelState = (ctx: BeatContext, frame: number, fps: number): PanelState => {
  const { beat, prev, local } = ctx;
  const t = local / fps;
  const cur = beat.lightPanel ?? null;
  const from = beat.lightPanelFrom !== undefined ? beat.lightPanelFrom : prev ? prev.lightPanel ?? null : cur;
  const visible = springBetween(from != null ? 1 : 0, cur != null ? 1 : 0, local, fps, { damping: 14, stiffness: 150, mass: 0.7 }, 2);
  const delay = beat.panelDelaySec ?? 0.12;
  const switching = from != null && cur != null && from !== cur;
  let mode: LightPanelMode = cur ?? from ?? "off";
  let modeT = t + 10; // long-settled
  if (switching) {
    mode = t < delay ? from : cur;
    modeT = t < delay ? t + 10 : t - delay;
  } else if (from == null && cur != null) {
    modeT = t;
  }
  return { visible, mode, modeT, time: frame / fps };
};

const getGhostState = (ctx: BeatContext, frame: number, fps: number): GhostState => {
  const { beat, prev, local } = ctx;
  const t = local / fps;
  const b = (v: boolean | undefined) => (v ? 1 : 0);
  // A beat with ghostOutSec ends with the ghost gone.
  const prevEnd = prev ? (prev.ghostOutSec != null ? false : prev.ghostCar) : undefined;
  const from = b(beat.ghostCarFrom ?? prevEnd ?? beat.ghostCar);
  const to = b(beat.ghostCar);
  const delay = beat.ghostDelaySec ?? 0.12;
  let reveal = from + (to - from) * smooth((t - delay) / GHOST.sweepSec);
  if (beat.ghostOutSec != null) reveal *= 1 - smooth((t - beat.ghostOutSec) / GHOST.sweepSec);
  const x0 = beat.ghostXFrom ?? prev?.ghostX ?? beat.ghostX ?? 0;
  const x1 = beat.ghostX ?? 0;
  const moveDelay = Math.round((beat.ghostMoveDelaySec ?? 0.3) * fps);
  const x = springBetween(x0, x1, local, fps, { damping: 20, stiffness: 38, mass: 1 }, moveDelay);
  const z = beat.ghostZ ?? GHOST.laneZ;
  const warn = z !== 0 ? smooth(-x / 0.8) : 0;
  return { reveal, x, z, warn, time: frame / fps };
};

const getPackState = (ctx: BeatContext, fps: number): PackState => {
  const { beat, prev, local } = ctx;
  const t = local / fps;
  const gap = beat.packGap ?? prev?.packGap ?? PACK.defaultGap;
  const count = beat.packCars ?? 0;
  const prevCount = prev ? prev.packCars ?? 0 : count;
  const delay = beat.packDelaySec ?? 0;
  const x: number[] = [];
  for (let i = 0; i < 2; i++) {
    const slot = gap * (i + 1);
    const was = i < prevCount;
    const is = i < count;
    if (!was && !is) continue;
    if (was && is) x.push(slot);
    else if (is) {
      // Catch up to a rival: it slides back into its slot from far ahead.
      const p = spring({ frame: local - Math.round(delay * fps) - i * 4, fps, config: { damping: 18, stiffness: 55, mass: 1 } });
      x.push(slot + (1 - p) * 30);
    } else {
      // Rival launches away (ease-in), e.g. at the green.
      const dt = Math.max(0, t - delay - i * 0.08);
      const off = 32 * Math.min(1, dt / 1.5) ** 2;
      if (off < 31.5) x.push(slot + off);
    }
  }
  const b = (v: boolean | undefined) => (v ? 1 : 0);
  const gaps = springBetween(b(prev?.showGaps ?? beat.showGaps), b(beat.showGaps), local, fps, { damping: 20, stiffness: 90 }, 6);
  return { x, gap, gaps };
};

/** Beat-local seconds at which the plank hits the track (shared with scripts/build_audio.py). */
export const porpoiseContacts = (beat: Beat, lengthSec: number): number[] => {
  if (beat.porpoiseSec?.length) return beat.porpoiseSec;
  if (!beat.porpoise) return [];
  const start = beat.porpoiseDelaySec ?? 0.12;
  const period = beat.porpoisePeriodSec ?? 0.42;
  const out: number[] = [];
  for (let k = 0; start + k * period <= lengthSec - 0.12; k++) out.push(start + k * period);
  return out;
};

const STATIC_RIDE = FLOOR.staticRideMm;

/** Porpoise hop height (m) at beat-local t: hops between contacts, a damped rebound after the last. */
const hopAt = (contacts: number[], t: number) => {
  if (!contacts.length || t < contacts[0]) return 0;
  for (let k = 0; k < contacts.length - 1; k++) {
    const c0 = contacts[k];
    const c1 = contacts[k + 1];
    if (t >= c0 && t < c1) {
      const d = c1 - c0;
      const h = Math.min(0.1, 0.55 * d * d);
      const u = ((t - c0) / d) ** 0.7; // quick rise, slam down
      return h * 4 * u * (1 - u);
    }
  }
  const a = t - contacts[contacts.length - 1];
  return 0.012 * Math.exp(-a * 4) * Math.abs(Math.sin(a * 11));
};

const sparkCache = new Map<string, SparkEvents>();

/** Every spark emission of the episode (porpoise contacts + `sparks` showers), in global seconds. */
export const getSparkEvents = (episode: Episode, fps: number): SparkEvents => {
  const key = `${episode.slug}:${episode.durationInFrames}:${episode.beats
    .map((b) => `${b.startFrame}-${b.endFrame}-${b.porpoise ? 1 : 0}-${(b.porpoiseSec ?? []).join("/")}-${b.porpoiseDelaySec ?? ""}-${b.porpoisePeriodSec ?? ""}-${b.sparks ? 1 : 0}`)
    .join(",")}`;
  const cached = sparkCache.get(key);
  if (cached) return cached;
  const contacts: number[] = [];
  const streams: [number, number][] = [];
  for (const b of episode.beats) {
    const s0 = b.startFrame / fps;
    const len = (b.endFrame - b.startFrame) / fps;
    for (const c of porpoiseContacts(b, len)) contacts.push(s0 + c);
    if (b.sparks) streams.push([s0 + 0.04, s0 + len]);
  }
  const ev = { contacts, streams };
  sparkCache.set(key, ev);
  return ev;
};

const getGroundState = (episode: Episode, ctx: BeatContext, frame: number, fps: number): GroundState => {
  const { beat, prev, local, length } = ctx;
  const t = local / fps;
  const b = (v: boolean | undefined) => (v ? 1 : 0);
  const onOff = (cur: boolean | undefined, from: boolean | undefined, delaySec: number, config: Partial<SpringConfig>) =>
    springBetween(b(from ?? cur), b(cur), local, fps, config, Math.round(delaySec * fps));

  // Ride height (mm) springs to the beat's value; porpoising adds hops on top.
  const rideFrom = beat.rideHeightFrom ?? prev?.rideHeight ?? beat.rideHeight ?? STATIC_RIDE;
  const rideTo = beat.rideHeight ?? STATIC_RIDE;
  const base = springBetween(rideFrom, rideTo, local, fps, { damping: 15, stiffness: 120, mass: 0.8 }, Math.round((beat.rideDelaySec ?? 0.1) * fps));
  const hop = hopAt(porpoiseContacts(beat, length / fps), t);
  const rideMm = base + hop * 1000;

  const xFrom = b(beat.xrayFrom ?? prev?.xray ?? beat.xray);
  const xray = xFrom + (b(beat.xray) - xFrom) * smooth((t - (beat.xrayDelaySec ?? 0.15)) / 0.7);
  const tunnel = onOff(beat.tunnelFlow, beat.tunnelFlowFrom ?? prev?.tunnelFlow, beat.tunnelDelaySec ?? 0.1, { damping: 20, stiffness: 110 });
  const stall = onOff(beat.stall, beat.stallFrom ?? prev?.stall, beat.stallDelaySec ?? 0.1, { damping: 18, stiffness: 170 });
  const pOn = onOff(beat.pressureMap, beat.pressureMapFrom ?? prev?.pressureMap, beat.pressureDelaySec ?? 0.15, { damping: 20, stiffness: 90 });
  const rideFactor = Math.min(1.4, Math.max(0.5, 0.75 + (STATIC_RIDE - Math.min(base, STATIC_RIDE + 20)) / 70));
  const aFrom = b(beat.downforceArrowsFrom ?? prev?.downforceArrows ?? beat.downforceArrows);
  const aDelay = beat.arrowsDelaySec ?? 0.15;
  const arrows = onOff(beat.downforceArrows, beat.downforceArrowsFrom ?? prev?.downforceArrows, aDelay, { damping: 20, stiffness: 160 });
  const arrowsSince = aFrom === 0 && beat.downforceArrows ? t - aDelay : -1;
  const gauge = onOff(beat.showRideGauge, prev?.showRideGauge, 0.2, { damping: 20, stiffness: 110 });
  const fFrom = b(beat.floorFlatFrom ?? prev?.floorFlat ?? beat.floorFlat);
  const flat = fFrom + (b(beat.floorFlat) - fFrom) * smooth((t - (beat.floorFlatDelaySec ?? 0.2)) / 0.9);
  const warnOn = beat.plankWarn ? smooth((t - (beat.plankWarnDelaySec ?? 0.2)) / 0.12) : 0;
  const plankWarn = warnOn * (0.55 + 0.45 * Math.cos((t - (beat.plankWarnDelaySec ?? 0.2)) * 13));

  return {
    rideMm,
    bodyY: (rideMm - STATIC_RIDE) / 1000,
    pitch: hop * 0.35,
    xray,
    tunnel,
    stall,
    pressure: pOn * rideFactor * (1 - 0.8 * stall) * (1 - 0.3 * flat),
    arrows,
    arrowsSince,
    arrowStrength: rideFactor * (1 - 0.75 * stall),
    gauge,
    flat,
    plankWarn,
    sparks: getSparkEvents(episode, fps),
    time: frame / fps,
  };
};

const BASE_WHEEL_RATE = 7.5; // rad/s at speed 1 (kept well under the 10-spoke aliasing limit)
const cumulativeCache = new Map<string, { wheel: Float64Array; flow: Float64Array }>();

const speedAt = (episode: Episode, frame: number, fps: number): number => {
  const ctx = getBeatContext(episode, frame);
  const cur = ctx.beat.speed ?? 1;
  const prev = ctx.beat.speedFrom ?? ctx.prev?.speed ?? cur;
  const ease = ctx.beat.speedEaseSec;
  if (ease) {
    // Braking into the box / launching out of it: a steady ramp, so the travel reads clearly.
    const u = (ctx.local / fps - (ctx.beat.speedDelaySec ?? 0)) / ease;
    return prev + (cur - prev) * smooth01(u);
  }
  const delay = Math.round((ctx.beat.speedDelaySec ?? 0) * fps);
  return springBetween(prev, cur, ctx.local, fps, { damping: 24, stiffness: 70, mass: 1 }, delay);
};

const getCumulative = (episode: Episode, fps: number) => {
  const key = `${episode.slug}:${episode.durationInFrames}:${episode.beats.length}:${episode.beats
    .map((b) => `${b.startFrame}-${b.speed ?? 1}-${b.speedFrom ?? ""}-${b.speedDelaySec ?? 0}-${b.speedEaseSec ?? ""}`)
    .join(",")}`;
  const cached = cumulativeCache.get(key);
  if (cached) return cached;
  const n = episode.durationInFrames + 2;
  const wheel = new Float64Array(n);
  const flow = new Float64Array(n);
  for (let f = 1; f < n; f++) {
    const s = speedAt(episode, f - 1, fps);
    wheel[f] = wheel[f - 1] + (BASE_WHEEL_RATE * s) / fps;
    flow[f] = flow[f - 1] + (0.55 + 0.45 * s) / fps;
  }
  const value = { wheel, flow };
  cumulativeCache.set(key, value);
  return value;
};

export const getSceneState = (episode: Episode, frame: number, fps: number): SceneState => {
  const ctx = getBeatContext(episode, frame);
  const { beat, prev, local } = ctx;
  const b = (v: boolean | undefined) => (v ? 1 : 0);

  const themeMix = springBetween(themeValue(episode, prev ?? beat), themeValue(episode, beat), local, fps, {
    damping: 30,
    stiffness: 140,
  });

  // Flaps move a few frames after the cut so the camera arrives first. A beat can set
  // drsOpenFrom / frontFlapOpenFrom to start from another state (e.g. beat 1 snapping open on
  // screen) and flapDelaySec to time the move to the line (scripts/build_audio.py mirrors this).
  const flapDelay = beat.flapDelaySec != null ? Math.round(beat.flapDelaySec * fps) : FLAP_DELAY_FRAMES;
  const flapSpring = { damping: 13, stiffness: 160, mass: 0.7 };
  const drsOpen = springBetween(
    b(beat.drsOpenFrom ?? prev?.drsOpen ?? beat.drsOpen),
    b(beat.drsOpen),
    local,
    fps,
    flapSpring,
    flapDelay,
  );
  const frontFlapOpen = springBetween(
    b(beat.frontFlapOpenFrom ?? prev?.frontFlapOpen ?? beat.frontFlapOpen),
    b(beat.frontFlapOpen),
    local,
    fps,
    flapSpring,
    flapDelay,
  );
  const glowTarget = b(beat.glowBrakes);
  const glowFrom = b(prev?.glowBrakes ?? beat.glowBrakes);
  const brakeGlow = springBetween(glowFrom, glowTarget, local, fps, { damping: 26, stiffness: 50 }, 4);
  const airflow = springBetween(b(prev?.showAirflow ?? beat.showAirflow), b(beat.showAirflow), local, fps, {
    damping: 24,
    stiffness: 90,
  });

  // After a pit stop the car shows the new compound; pit beats run their own swap (no flash).
  const shown = (b: Beat) => (b.tyres === "new" ? b.newCompound ?? b.tireCompound : b.tireCompound);
  const fromCompound = prev ? shown(prev) : beat.tireCompound;
  // tireSwapDelaySec 0 = a hard cut to the new compound (no flash, e.g. after a flash-forward hook).
  const changed = !beat.pitBox && fromCompound !== shown(beat) && beat.tireSwapDelaySec !== 0;
  const swapAt = beat.tireSwapDelaySec != null ? Math.round(beat.tireSwapDelaySec * fps) : 6;
  const swap = changed ? spring({ frame: local - swapAt, fps, config: { damping: 20, stiffness: 200 } }) : 1;
  const tireColor = beat.pitBox
    ? COMPOUND_COLORS[beat.tireCompound]
    : mixHex(COMPOUND_COLORS[fromCompound], COMPOUND_COLORS[shown(beat)], swap);
  const tirePulse = changed ? Math.max(0, Math.sin(Math.min(1, Math.max(0, (local - swapAt) / 18)) * Math.PI)) : 0;

  const cum = getCumulative(episode, fps);
  const f = Math.max(0, Math.min(cum.wheel.length - 1, Math.floor(frame)));

  return {
    ctx,
    themeMix,
    drsOpen,
    frontFlapOpen,
    brakeGlow,
    airflow,
    tireColor,
    tireCompound: shown(beat),
    tirePulse,
    wheelAngle: cum.wheel[f],
    flowTime: cum.flow[f],
    wheel: getWheelState(ctx, frame, fps),
    panel: getPanelState(ctx, frame, fps),
    ghost: getGhostState(ctx, frame, fps),
    pack: getPackState(ctx, fps),
    ground: getGroundState(episode, ctx, frame, fps),
    pit: getPitState(ctx, frame, fps, cum.wheel),
  };
};

/** Beat-local second the car drops off the jacks in this beat (jacks true -> false, or jacksDownSec). */
export const frontJackDropSec = (beat: Beat, prev: Beat | null | undefined): number | null => {
  const from = beat.jacksFrom ?? prev?.jacks ?? beat.jacks;
  if (beat.jacks && beat.jacksDownSec != null) return beat.jacksDownSec;
  if (from && !beat.jacks) return beat.jacksDelaySec ?? 0.15;
  return null;
};

/** Front jack already cleared when the beat starts: the car is leaving or released (green / warn light). */
const frontJackClearAtStart = (beat: Beat, prev: Beat | null | undefined) => {
  const light = beat.pitLightFrom ?? prev?.pitLight ?? beat.pitLight;
  return beat.pitBox === "leave" || light === "green" || light === "warn";
};

const getPitState = (ctx: BeatContext, frame: number, fps: number, wheel: Float64Array): PitState => {
  const { beat, prev, local } = ctx;
  const t = local / fps;
  const at = (f: number) => wheel[Math.max(0, Math.min(wheel.length - 1, Math.round(f)))] * CAR.wheelRadius;
  const mode = beat.pitBox ?? null;
  const box = mode ? 1 : 0;
  // The car never moves in world space: the box slides in as it brakes and away as it launches.
  let boxX = 0;
  if (mode === "arrive") boxX = at(beat.endFrame - 1) - at(frame);
  else if (mode === "leave") boxX = at(beat.startFrame) - at(frame);
  const lane = mode || beat.pitLane ? 1 : 0;

  const b = (v: boolean | undefined) => (v ? 1 : 0);
  const crewFrom = b(beat.crewInFrom ?? prev?.crewIn ?? beat.crewIn);
  const crewIn = crewFrom + (b(beat.crewIn) - crewFrom) * smooth01((t - (beat.crewDelaySec ?? 0.15)) / 0.38);
  const wait = (1 - crewIn) * PIT.waitOut;

  // Jacks: quick lift, a drop with a little bounce.
  const jackFrom = b(beat.jacksFrom ?? prev?.jacks ?? beat.jacks);
  const jackTo = b(beat.jacks);
  const jack = (delay: number) => {
    let v = jackFrom;
    if (jackTo !== jackFrom) {
      v = jackTo
        ? smooth01((t - delay) / PIT.jackSec)
        : 1 - spring({ frame: local - Math.round(delay * fps), fps, config: { damping: 9, stiffness: 420, mass: 0.6 } });
    }
    if (beat.jacksDownSec != null && jackTo && t >= beat.jacksDownSec) {
      v = Math.min(v, 1 - spring({ frame: local - Math.round(beat.jacksDownSec * fps), fps, config: { damping: 9, stiffness: 420, mass: 0.6 } }));
    }
    return Math.max(-0.12, v);
  };
  const jDelay = beat.jacksDelaySec ?? 0.15;
  const frontLift = jack(jDelay);
  const rearLift = jack(beat.jackRearDelaySec ?? jDelay + 0.06);
  const liftY = (PIT.liftM * (frontLift + rearLift)) / 2;
  const pitch = Math.atan((PIT.liftM * (frontLift - rearLift)) / (CAR.frontAxleX - CAR.rearAxleX));
  // Once the car is down the front jack swings out of the way, so it is clear before any release.
  const dropAt = frontJackDropSec(beat, prev);
  let frontClear = 0;
  if (dropAt != null) frontClear = smooth01((t - dropAt - PIT.jackClear.delay) / PIT.jackClear.sec);
  else if (!jackFrom && !jackTo && frontJackClearAtStart(beat, prev)) frontClear = 1;

  const tyFrom: PitTyres = beat.tyresFrom ?? prev?.tyres ?? beat.tyres ?? "old";
  const tyTo: PitTyres = beat.tyres ?? tyFrom;
  const tDelay = beat.tyresDelaySec ?? 0.15;
  const corners = CORNERS.map((c) => cornerPit(tyFrom, tyTo, t - tDelay - c.stagger, hubYAt(c.hubX, liftY, pitch), wait));
  const ticks = CORNERS.map((_, i) => {
    const sec = beat.gunChecksSec?.[i];
    if (sec != null) return t >= sec ? t - sec : -1;
    // A full swap on screen ends with each gun signalling done on its own.
    return tyFrom === "old" && tyTo === "new" && corners[i].doneSince >= 0 ? corners[i].doneSince : -1;
  });

  const lightTo: PitLightMode = beat.pitLight ?? "off";
  const lightFrom: PitLightMode = beat.pitLightFrom ?? prev?.pitLight ?? lightTo;
  const lDelay = beat.pitLightDelaySec ?? 0.15;
  const switched = t >= lDelay;
  const light = switched ? lightTo : lightFrom;
  const lightT = switched && lightTo !== lightFrom ? t - lDelay : t + 10;

  const spots = (beat.crewSpot ?? []).map((role, i) => ({ role, since: t - (beat.crewSpotSec?.[i] ?? 0.3 + i * 0.6) }));
  let timer: PitState["timer"] = null;
  if (beat.pitTimer) {
    const [a, z] = beat.pitTimer;
    timer = { value: Math.min(Math.max(0, t - a), z - a), running: t >= a && t < z, doneSince: t - z };
  }
  let rival: PitState["rival"] = null;
  if (beat.rival) {
    const to = beat.rivalX ?? 0;
    const from = beat.rivalXFrom ?? to;
    const x = from + (to - from) * smooth01((t - (beat.rivalMoveDelaySec ?? 0.3)) / 1.5);
    rival = { x, z: beat.rivalZ ?? -2.7, color: COMPOUND_COLORS[beat.rivalCompound ?? "hard"] };
  }

  return {
    box,
    boxX,
    lane,
    laneShift: at(frame),
    crewIn,
    wait,
    moving: Math.min(1, Math.abs(boxX) / 0.25),
    frontLift,
    rearLift,
    frontClear,
    liftY,
    pitch,
    corners,
    oldColor: COMPOUND_COLORS[beat.tireCompound],
    newColor: COMPOUND_COLORS[beat.newCompound ?? beat.tireCompound],
    light,
    lightT,
    ticks,
    spots,
    timer,
    rival,
    time: frame / fps,
  };
};
