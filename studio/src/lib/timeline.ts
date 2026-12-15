import { spring, type SpringConfig } from "remotion";
import type { Beat, Episode, TireCompound } from "../types";
import { COMPOUND_COLORS, mixHex } from "./theme";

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
}

const BASE_WHEEL_RATE = 7.5; // rad/s at speed 1 (kept well under the 10-spoke aliasing limit)
const cumulativeCache = new Map<string, { wheel: Float64Array; flow: Float64Array }>();

const speedAt = (episode: Episode, frame: number, fps: number): number => {
  const ctx = getBeatContext(episode, frame);
  const cur = ctx.beat.speed ?? 1;
  const prev = ctx.prev?.speed ?? cur;
  return springBetween(prev, cur, ctx.local, fps);
};

const getCumulative = (episode: Episode, fps: number) => {
  const key = `${episode.slug}:${episode.durationInFrames}:${episode.beats.length}:${episode.beats
    .map((b) => `${b.startFrame}-${b.speed ?? 1}`)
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
  };
};
