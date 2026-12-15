import { spring, type SpringConfig } from "remotion";
import type { Beat, Episode, LightPanelMode, TireCompound } from "../types";
import { COMPOUND_COLORS, mixHex } from "./theme";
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

const BASE_WHEEL_RATE = 7.5; // rad/s at speed 1 (kept well under the 10-spoke aliasing limit)
const cumulativeCache = new Map<string, { wheel: Float64Array; flow: Float64Array }>();

const speedAt = (episode: Episode, frame: number, fps: number): number => {
  const ctx = getBeatContext(episode, frame);
  const cur = ctx.beat.speed ?? 1;
  const prev = ctx.beat.speedFrom ?? ctx.prev?.speed ?? cur;
  const delay = Math.round((ctx.beat.speedDelaySec ?? 0) * fps);
  return springBetween(prev, cur, ctx.local, fps, { damping: 24, stiffness: 70, mass: 1 }, delay);
};

const getCumulative = (episode: Episode, fps: number) => {
  const key = `${episode.slug}:${episode.durationInFrames}:${episode.beats.length}:${episode.beats
    .map((b) => `${b.startFrame}-${b.speed ?? 1}-${b.speedFrom ?? ""}-${b.speedDelaySec ?? 0}`)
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

  const fromCompound = prev?.tireCompound ?? beat.tireCompound;
  const changed = fromCompound !== beat.tireCompound;
  const swap = changed ? spring({ frame: local - 6, fps, config: { damping: 20, stiffness: 200 } }) : 1;
  const tireColor = mixHex(COMPOUND_COLORS[fromCompound], COMPOUND_COLORS[beat.tireCompound], swap);
  const tirePulse = changed ? Math.max(0, Math.sin(Math.min(1, Math.max(0, (local - 6) / 18)) * Math.PI)) : 0;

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
    tireCompound: beat.tireCompound,
    tirePulse,
    wheelAngle: cum.wheel[f],
    flowTime: cum.flow[f],
    wheel: getWheelState(ctx, frame, fps),
    panel: getPanelState(ctx, frame, fps),
    ghost: getGhostState(ctx, frame, fps),
    pack: getPackState(ctx, fps),
  };
};
