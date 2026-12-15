/**
 * Scene props around the car for race-situation episodes (VSC, safety car, pit stops):
 * a trackside LED marshal light panel, a hologram "ghost" car (the virtual car / target pace)
 * in the next lane, and rival cars ahead in the same lane with gap markers on the floor.
 * World frame as in carSpec.ts: +X = forward, +Y = up, +Z = the car's right (camera side).
 */
import type { LightPanelMode } from "../types";

export const PANEL = {
  /** Base of the pole on the floor. */
  pos: [8.0, 0, -2.6] as [number, number, number],
  /** Yaw (radians): the face (+Z) turns towards the approaching car (-X) and the track (+Z). */
  yaw: (-45 * Math.PI) / 180,
  poleH: 1.5,
  w: 1.9,
  h: 1.05,
  /** Centre height of the LED face. */
  y: 2.05,
};

export const PANEL_COLORS: Record<LightPanelMode, string> = {
  vsc: "#FFC21A",
  sc: "#FFC21A",
  green: "#22E36B",
  yellow: "#FFC21A",
  red: "#FF2B2B",
  off: "#000000",
};

export const GHOST = {
  laneZ: -2.7,
  color: "#38D9FF",
  warn: "#FF3B3B",
  /** Seconds a materialise / dissolve sweep takes. */
  sweepSec: 0.75,
};

export const PACK = {
  defaultGap: 9.5,
  liveries: ["#E8B10A", "#2E9E5B"],
  /** Car extents along X (nose tip, gearbox / rear wing end). */
  noseX: 3.05,
  tailX: -2.62,
};

/** Centre of the LED face in world space. */
export const panelCenter = (): [number, number, number] => [PANEL.pos[0], PANEL.y, PANEL.pos[2]];

/** Floor gap segments [x0, x1] between our car and each rival ahead (gap = spacing). */
export const gapSegments = (count: number, gap: number): [number, number][] => {
  const segs: [number, number][] = [];
  for (let i = 0; i < count; i++) segs.push([gap * i + PACK.noseX + 0.08, gap * (i + 1) + PACK.tailX - 0.08]);
  return segs;
};

export interface PropAnchorState {
  ghostX: number;
  ghostZ: number;
  packGap: number;
}

/** World anchor for a scene-prop callout target, or null if the target is not a prop. */
export const getPropAnchor = (target: string, s: PropAnchorState): [number, number, number] | null => {
  switch (target) {
    case "light_panel": {
      const [x, , z] = PANEL.pos;
      // Upper-left corner of the face, so the label clears the LEDs.
      const c = Math.cos(PANEL.yaw);
      const sn = Math.sin(PANEL.yaw);
      const dx = -PANEL.w * 0.32;
      return [x + dx * c, PANEL.y + PANEL.h * 0.34, z - dx * sn];
    }
    case "ghost_car":
      return [s.ghostX + 0.42, 0.98, s.ghostZ];
    case "pack_gap": {
      const [x0, x1] = gapSegments(1, s.packGap)[0];
      return [(x0 + x1) / 2, 0.03, 0];
    }
    default:
      return null;
  }
};

export const isPropTarget = (target: string) => target === "light_panel" || target === "ghost_car" || target === "pack_gap";
