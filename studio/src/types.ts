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
  | "wheel_hub"
  // Episode 5+: VSC / race-situation angles (light panel, hologram ghost car, rival cars ahead).
  | "panel_hook"
  | "chase_high"
  | "nose_ground"
  | "twin_lanes"
  | "cockpit_shoulder"
  | "lanes_top"
  | "cockpit_shoulder_left"
  | "tcam"
  | "helicopter"
  | "gap_tele"
  | "rear_low_center"
  | "sweep_low"
  | "pack_front"
  | "panel_low"
  | "finale_wide"
  // Episode 6+: ground-effect angles (floor level, under a glass floor, X-ray, diffuser, sparks).
  | "suck_hook"
  | "under_glass"
  | "xray_high"
  | "tunnel_mouth"
  | "ground_side_tele"
  | "crane_high"
  | "diffuser_low"
  | "ride_gauge"
  | "under_rear"
  | "porpoise_tele"
  | "chase_bounce"
  | "spark_rear_low"
  | "plank_macro"
  | "xray_side"
  | "finale_crane"
  // Episode 7+: pit-stop angles (pit box, crew, jacks, wheel guns, release light, pit lane).
  | "pit_hook"
  | "limiter_cam"
  | "pitlane_low"
  | "box_top"
  | "jack_side"
  | "corner_three"
  | "nut_macro"
  | "front_axle_high"
  | "box_rear_high"
  | "gantry_low"
  | "release_chase"
  | "compound_rear"
  | "undercut_side"
  | "finale_pit"
  // Episode 8+: safety-car / race-breakdown angles (safety car, the bunched train, timing tower).
  | "sc_hook"
  | "sc_beauty"
  | "card_left_low"
  | "pitlane_high_side"
  | "slow_side_tele"
  | "train_overhead"
  | "card_rear_low"
  | "stop_left_high"
  | "rejoin_high"
  | "lane_drop_top"
  | "sc_nose_on"
  | "lightbar_macro"
  | "restart_chase"
  | "finale_train";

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
  | "wheel_hub"
  // Scene props (lib/trackSpec.ts).
  | "light_panel"
  | "ghost_car"
  | "pack_gap"
  | "safety_car"
  | "sc_lights"
  // Ground-effect underbody (lib/floorSpec.ts; follow the ride height).
  | "venturi"
  | "throat"
  | "underfloor"
  | "plank"
  | "skid"
  | "ride_height"
  | "low_pressure"
  // Pit stop (lib/pitSpec.ts): crew, equipment and the release light around the pit box.
  | "wheel_nut"
  | "wheel_gun"
  | "pit_crew"
  | "front_jack"
  | "rear_jack"
  | "pit_light"
  | "pit_box"
  | "rival_car";

export type CaptionPosition = "top" | "bottom";

/** One row of the timing-tower overlay (episode 8+): a 3-letter code, team colour, tyre, note. */
export interface TowerRow {
  code: string;
  color: string;
  tyre?: TireCompound;
  /** Small right-hand text: gap, "PIT", "▼2" (a drop shows in red, "▲" in green). */
  note?: string;
}

export type InfoCard =
  | { type: "compound_compare"; highlight?: TireCompound }
  | { type: "stat"; value: string; label: string }
  /** Two relative bars (no numbers), e.g. pit-stop time lost under green vs under the VSC. */
  | { type: "bar_compare"; title: string; bars: { label: string; value: number; color?: string }[] };

/** Trackside LED marshal panel: dot-matrix text or a full-colour field. */
export type LightPanelMode = "vsc" | "sc" | "green" | "yellow" | "red" | "off";

/** Overhead pit release light: red (hold), green (go), warn (flashing red: unsafe release). */
export type PitLightMode = "red" | "green" | "warn" | "off";
export type PitBoxMode = "arrive" | "parked" | "leave";
export type PitTyres = "old" | "off" | "new";
export type PitRole = "gun" | "off" | "on" | "jack";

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
  /** VSC delta on the wheel screen (wheelDisplay "vsc"): [from, to] seconds, + = slower than the target. */
  vscDelta?: number[];
  /** Beat-local [start, end] seconds of the vscDelta move (default: whole beat). */
  vscDeltaSec?: number[];
  /** Speed at the start of the beat (default: the previous beat's), to slow down / launch on screen. */
  speedFrom?: number;
  /** Seconds after the cut before the speed change starts (default 0). */
  speedDelaySec?: number;
  /** Trackside LED light panel mode; absent/null hides the panel (it pops in/out). */
  lightPanel?: LightPanelMode | null;
  lightPanelFrom?: LightPanelMode | null;
  /** Seconds after the cut before the panel switches from lightPanelFrom (default 0.12). */
  panelDelaySec?: number;
  /** Hologram "ghost" car (the virtual car / target pace): materialises / dissolves with a scan sweep. */
  ghostCar?: boolean;
  ghostCarFrom?: boolean;
  /** Seconds after the cut before the ghost sweeps in / out (default 0.12). */
  ghostDelaySec?: number;
  /** Beat-local seconds at which a shown ghost dissolves again (e.g. on "there's no car"). */
  ghostOutSec?: number;
  /** Ghost position relative to the real car: x metres ahead (+) / behind (-), z lane (default -2.7). */
  ghostX?: number;
  ghostXFrom?: number;
  ghostZ?: number;
  /** Seconds after the cut before ghostX moves (default 0.3). */
  ghostMoveDelaySec?: number;
  /** Rival cars ahead in the same lane (0-2), spaced packGap metres apart (default 9.5). */
  packCars?: number;
  packGap?: number;
  /** Seconds after the cut before the rivals drive in / away (default 0). */
  packDelaySec?: number;
  /** Floor gap markers between the rival cars. */
  showGaps?: boolean;
  /** X-ray: the bodywork turns into a hologram (scan sweep), the ground-effect floor stays solid. */
  xray?: boolean;
  xrayFrom?: boolean;
  xrayDelaySec?: number;
  /** Glowing airflow inside the Venturi tunnels (speeds up through the throat). */
  tunnelFlow?: boolean;
  tunnelFlowFrom?: boolean;
  tunnelDelaySec?: number;
  /** The underfloor flow chokes and stalls: tunnel flow turns red and breaks up, suction collapses. */
  stall?: boolean;
  stallFrom?: boolean;
  stallDelaySec?: number;
  /** Blue low-pressure field on the track under the floor. */
  pressureMap?: boolean;
  pressureMapFrom?: boolean;
  pressureDelaySec?: number;
  /** Downforce arrows pressing the car into the track (slam in from above). */
  downforceArrows?: boolean;
  downforceArrowsFrom?: boolean;
  arrowsDelaySec?: number;
  /** Floor-to-track gap in mm (default 50 = static); the body lowers / rises, wheels stay put. */
  rideHeight?: number;
  rideHeightFrom?: number;
  rideDelaySec?: number;
  /** Measuring bracket between the track and the floor edge (callout target ride_height). */
  showRideGauge?: boolean;
  /** Porpoising: the body hops and slams the plank into the track (sparks + thump each contact). */
  porpoise?: boolean;
  /** Beat-local seconds the plank hits the track (default: every porpoisePeriodSec from porpoiseDelaySec). */
  porpoiseSec?: number[];
  porpoiseDelaySec?: number;
  porpoisePeriodSec?: number;
  /** Continuous spark showers from the titanium skids (bursts also come with every porpoise contact). */
  sparks?: boolean;
  /** Flatter 2026 floor (the tunnels morph shallower on screen). */
  floorFlat?: boolean;
  floorFlatFrom?: boolean;
  floorFlatDelaySec?: number;
  /** Plank glows red (worn too thin). */
  plankWarn?: boolean;
  plankWarnDelaySec?: number;
  /** When the tyre stripes switch to a new tireCompound (beat-local s, default 0.1; time it to the word; 0 = hard cut, no flash). */
  tireSwapDelaySec?: number;
  /** Speed change as a smooth ramp over this many seconds instead of the spring (e.g. braking into the box). */
  speedEaseSec?: number;
  /** Pit box + crew + release light: arrive (box slides in as the car brakes), parked, leave (car launches out). */
  pitBox?: PitBoxMode | null;
  /** Pit-lane lines on the floor (also drawn with the box). */
  pitLane?: boolean;
  /** Crew at their working spots (true) or standing back waiting (false); they pounce on the change. */
  crewIn?: boolean;
  crewInFrom?: boolean;
  crewDelaySec?: number;
  /** Jacks up (car lifted) or down; the rear jack follows jackRearDelaySec; jacksDownSec drops both again. */
  jacks?: boolean;
  jacksFrom?: boolean;
  jacksDelaySec?: number;
  jackRearDelaySec?: number;
  jacksDownSec?: number;
  /** Wheels: old (worn, tireCompound) on, off (bare hubs) or new (newCompound) on; animates from tyresFrom. */
  tyres?: PitTyres;
  tyresFrom?: PitTyres;
  tyresDelaySec?: number;
  /** Compound of the new tyres (default tireCompound). */
  newCompound?: TireCompound;
  /** Beat-local seconds each wheel gun signals "done" (green tick above FR, FL, RR, RL). */
  gunChecksSec?: number[];
  /** Overhead release light. */
  pitLight?: PitLightMode | null;
  pitLightFrom?: PitLightMode | null;
  pitLightDelaySec?: number;
  /** Floor rings under the front-right crew, one per role, at crewSpotSec. */
  crewSpot?: PitRole[];
  crewSpotSec?: number[];
  /** On-screen stopwatch: beat-local [start, stop] seconds; it shows the elapsed time. */
  pitTimer?: number[];
  /** Painted rival car in another lane (the undercut): x ahead (+) / behind (-), lane z (default -2.7). */
  rival?: boolean;
  rivalX?: number;
  rivalXFrom?: number;
  rivalZ?: number;
  rivalMoveDelaySec?: number;
  rivalCompound?: TireCompound;
  /** Livery of the rival car (default the yellow pack livery). */
  rivalLivery?: string;
  /** Stopwatch speed: the pitTimer shows elapsed seconds x this (e.g. 20 s of pit loss in 2.25 s). */
  pitTimerScale?: number;
  /** Rivals at the start of the beat (default: the previous beat's packCars), e.g. 2 = already there. */
  packCarsFrom?: number;
  /** Gap at the start of the beat (default: the previous beat's); the pack closes up / spreads on screen. */
  packGapFrom?: number;
  packGapDelaySec?: number;
  /** Safety car (episode 8+): leads the pack with its roof light bar flashing; slides in from ahead / leaves. */
  safetyCar?: boolean;
  safetyCarFrom?: boolean;
  scDelaySec?: number;
  /** Safety-car x ahead of our car (default: one gap ahead of the last rival), lane z (default 0). */
  scX?: number;
  scXFrom?: number;
  scZ?: number;
  scZFrom?: number;
  /** Seconds after the cut before scX / scZ move (default 0.3), e.g. peeling off into the pit lane. */
  scMoveDelaySec?: number;
  /** Roof light bar on (default true); switch off on screen with scLightsFrom + scLightsDelaySec. */
  scLights?: boolean;
  scLightsFrom?: boolean;
  scLightsDelaySec?: number;
  /** Timing tower overlay rows (P1 first); rows re-order on screen from towerFrom at towerSwapSec. */
  tower?: TowerRow[] | null;
  towerFrom?: TowerRow[] | null;
  towerSwapSec?: number;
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
