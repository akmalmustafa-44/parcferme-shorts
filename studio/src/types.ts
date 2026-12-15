export type CameraPreset =
  | "hero_3q"
  | "top_down"
  | "side_aero"
  | "rear_drs_closeup"
  | "front_wing_closeup"
  | "wheel_tire_closeup"
  // Extra presets for topics beyond aero/tires (halo, cockpit, rear views).
  | "rear_3q"
  | "cockpit_halo"
  | "low_front";

export type TireCompound = "soft" | "medium" | "hard" | "intermediate" | "wet";

export type StudioTheme = "light" | "carbon";

export type CalloutTarget =
  | "tire_fl"
  | "tire_rl"
  | "brake_fl"
  | "front_wing"
  | "front_wing_endplate"
  | "nose"
  | "halo"
  | "cockpit"
  | "sidepod"
  | "airbox"
  | "engine_cover_fin"
  | "rear_wing"
  | "drs_flap"
  | "floor"
  | "diffuser"
  | "front_suspension"
  | "rear_suspension";

export type CaptionPosition = "top" | "bottom";

export type InfoCard =
  | { type: "compound_compare"; highlight?: TireCompound }
  | { type: "stat"; value: string; label: string };

/** One storyboard beat, resolved to frames by scripts/update_episode.py. */
export interface Beat {
  id: number;
  startFrame: number;
  endFrame: number;
  /** Frame at which the callout appears (shared with build_audio.py for the pop SFX). */
  calloutFrame: number;
  cameraPreset: CameraPreset;
  drsOpen: boolean;
  tireCompound: TireCompound;
  showAirflow: boolean;
  glowBrakes: boolean;
  calloutLabel?: string | null;
  calloutTarget?: CalloutTarget | null;
  /** 2-4 words. Wrap a word in *asterisks* to highlight it. */
  captionWords: string[];
  captionPosition?: CaptionPosition;
  highlightColor?: string | null;
  theme?: StudioTheme;
  /** Wheel spin / airflow speed multiplier (1 = cruise). */
  speed?: number;
  /** Optional 2026-style active-aero front flap opening (0 = closed). */
  frontFlapOpen?: boolean;
  /** Flap states at the start of the beat (default: the previous beat's), to animate on screen. */
  drsOpenFrom?: boolean;
  frontFlapOpenFrom?: boolean;
  /** Seconds after the cut before the flaps move (default 7 frames). */
  flapDelaySec?: number;
  infoCard?: InfoCard | null;
  voLine?: string;
}

export interface Episode {
  slug: string;
  title: string;
  topic: string;
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  theme: StudioTheme;
  audioFile: string | null;
  beats: Beat[];
}
