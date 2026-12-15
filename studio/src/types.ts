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
  | "low_front"
  // Episode 4+: driver POV, cockpit, orbit and steering-wheel close-ups (wheel = hero prop).
  | "pov_cockpit"
  | "cockpit_top"
  | "orbit_high"
  | "hero_left_low"
  | "wheel_face"
  | "wheel_orbit"
  | "wheel_top"
  | "wheel_back"
  | "wheel_under"
  | "wheel_macro"
  | "wheel_3q_left"
  | "wheel_3q_right"
  | "wheel_dutch"
  | "wheel_side"
  | "wheel_hub";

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
  | "rear_suspension"
  // Steering wheel parts (anchored to the wheel wherever it is).
  | "wheel_display"
  | "wheel_shift_lights"
  | "btn_pit"
  | "btn_radio"
  | "btn_drink"
  | "btn_overtake"
  | "rotary_left"
  | "rotary_right"
  | "paddle_shift"
  | "paddle_clutch"
  | "wheel_grip"
  | "wheel_hub";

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
  /** Vertical px from the anchor to the callout label (+ = below), overriding the auto route. */
  calloutDy?: number | null;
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
  /** Steering wheel out of the cockpit as a floating 3x hero prop (default false). */
  heroWheel?: boolean;
  heroWheelFrom?: boolean;
  /** Quick-release: wheel lifts off the column (cockpit pose only). */
  wheelLift?: boolean;
  /** Seconds after the cut before the wheel moves (hero / lift), default 0. */
  wheelMoveDelaySec?: number;
  /** Seconds after the cut before the quick-release lift (default: wheelMoveDelaySec). */
  wheelLiftDelaySec?: number;
  /** Controls pressed in this beat (buttons glow + click, rotaries turn, paddles pull). */
  wheelPress?: string[];
  /** Beat-local seconds of each press (default 0.45s, then every 0.5s). */
  wheelPressSec?: number[];
  /** Screen mode: gear | dash | pit | radio | drink | bbal | diff | overtake (default: from presses). */
  wheelDisplay?: string;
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
