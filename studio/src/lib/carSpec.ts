/**
 * Shared dimensions of the procedural car (metres; +X = forward, +Y = up, +Z = car's right
 * side as seen by the default cameras). Used by F1Car3D and by the 2D callout anchors.
 */
export const DEG = Math.PI / 180;

export const CAR = {
  wheelRadius: 0.36,
  rimRadius: 0.235,
  frontAxleX: 1.8,
  rearAxleX: -1.8,
  frontTrackZ: 0.8,
  rearTrackZ: 0.78,
  frontTireWidth: 0.305,
  rearTireWidth: 0.405,
  rideY: 0.36,
  frontWing: {
    leX: 2.98,
    y: 0.075,
    chord: 0.3,
    halfSpan: 0.93,
    flaps: [
      { leX: 2.72, y: 0.13, chord: 0.17, attack: 16 },
      { leX: 2.6, y: 0.19, chord: 0.15, attack: 27 },
      { leX: 2.5, y: 0.255, chord: 0.12, attack: 38 },
    ],
    flapInnerZ: 0.2,
    activeAeroDelta: 13, // degrees the flaps flatten in "straight mode"
  },
  rearWing: {
    mainLeX: -2.12,
    mainY: 0.8,
    mainChord: 0.34,
    mainAttack: 10,
    halfSpan: 0.5,
    flapPivot: [-2.617, 1.044] as const,
    flapChord: 0.25,
    flapClosed: 38, // degrees of attack, closed (max downforce)
    flapOpen: 12, // degrees of attack, open (DRS / straight mode)
  },
} as const;

export const drsFlapAttack = (open: number) =>
  CAR.rearWing.flapClosed + (CAR.rearWing.flapOpen - CAR.rearWing.flapClosed) * open;

/** World-space anchor points for TechCallout targets (right-hand side; mirrored to face the camera). */
export const getAnchor = (target: string, drsOpen: number): [number, number, number] => {
  const W = CAR.wheelRadius;
  switch (target) {
    case "tire_fl":
      return [CAR.frontAxleX + 0.17, CAR.rideY + 0.2, CAR.frontTrackZ + CAR.frontTireWidth / 2 + 0.01];
    case "tire_rl":
      return [CAR.rearAxleX + 0.17, CAR.rideY + 0.2, CAR.rearTrackZ + CAR.rearTireWidth / 2 + 0.01];
    case "brake_fl":
      return [CAR.frontAxleX, CAR.rideY, CAR.frontTrackZ + 0.02];
    case "front_wing":
      return [2.72, 0.2, 0.62];
    case "front_wing_endplate":
      return [2.74, 0.22, CAR.frontWing.halfSpan];
    case "nose":
      return [2.45, 0.38, 0.0];
    case "halo":
      return [0.42, 0.97, 0.14];
    case "cockpit":
      return [0.05, 0.86, 0.0];
    case "sidepod":
      return [0.4, 0.58, 0.62];
    case "airbox":
      return [-0.22, 0.93, 0.0];
    case "engine_cover_fin":
      return [-1.3, 0.86, 0.0];
    case "rear_wing":
      return [-2.3, 0.82, 0.32];
    case "drs_flap": {
      const a = drsFlapAttack(drsOpen) * DEG;
      const [px, py] = CAR.rearWing.flapPivot;
      const c = CAR.rearWing.flapChord * 0.5;
      return [px + c * Math.cos(a), py - c * Math.sin(a), 0.3];
    }
    case "floor":
      return [0.1, 0.05, 0.84];
    case "diffuser":
      return [-2.25, 0.22, 0.32];
    case "front_suspension":
      return [CAR.frontAxleX + 0.02, 0.44, 0.48];
    case "rear_suspension":
      return [CAR.rearAxleX, 0.45, 0.48];
    default:
      return [0, W, 0];
  }
};
