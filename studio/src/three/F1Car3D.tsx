import React, { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BRAND } from "../lib/theme";
import { CAR, DEG, drsFlapAttack } from "../lib/carSpec";
import {
  airfoilGeometry,
  extrudeZ,
  loftGeometry,
  polygonShape,
  strutTransform,
  tireGeometry,
  type Section,
} from "./geometry";
import { makeTunnelGlowMaterial, updateTunnelGlow, type TunnelLook } from "./GroundFx";
import { makeHologramMaterial, updateHologram, type HologramLook } from "./hologram";
import { makeContactShadowTexture, makeRadialTexture, makeWordmarkTexture } from "./textures";
import { buildFenceGeometry, buildFloorGeometry, buildTunnelGlowGeometry } from "./underbody";
import { FLOOR } from "../lib/floorSpec";

/**
 * Procedural modern Formula 1 car (+X forward, metres). Every animated part is driven by
 * props so a storyboard beat fully defines the car's state:
 *  - drsOpen 0..1: rear upper flap rotates about its trailing-edge pivot, opening the slot gap
 *  - frontFlapOpen 0..1: 2026-style active-aero front flaps flatten
 *  - tireColor: Pirelli-style sidewall stripe colour (Soft red / Medium yellow / Hard white ...)
 *  - brakeGlow 0..1: carbon discs glow orange and light the rims
 *  - wheelAngle: cumulative wheel rotation (radians)
 */
export interface F1Car3DProps {
  drsOpen: number;
  frontFlapOpen?: number;
  tireColor: string;
  tirePulse?: number;
  brakeGlow: number;
  wheelAngle: number;
  contactShadowOpacity?: number;
  liveryColor?: string;
  /** Render as a see-through hologram (the VSC "ghost" car) instead of painted carbon. */
  hologram?: HologramLook;
  /** Body (everything but the wheels) offset in metres: ride height / porpoising. */
  bodyY?: number;
  /** Body pitch in radians (+ = nose up). */
  bodyPitch?: number;
  /** 0 = 2022-25 Venturi floor .. 1 = flatter 2026 floor (morph). */
  floorFlat?: number;
  /** 0..1 the plank glows red (worn too thin). */
  plankWarn?: number;
  /** X-ray: keep the painted parts only where x > clipX (the hologram twin draws the rest). */
  clipX?: number | null;
  /** Skip the floor, plank and tunnels (the X-ray hologram twin). */
  hideUnderbody?: boolean;
  /** Glowing flow inside the Venturi tunnels. */
  tunnel?: TunnelLook;
  /** Pit stop: jack lift of the whole car (m, nose-up pitch in radians). */
  lift?: { y: number; pitch: number };
  /** Pit stop, per corner FR, FL, RR, RL: which wheel is on the hub and its nut angle. */
  pitWheels?: { rim: ("old" | "new" | "none")[]; nut: number[] };
  /** Sidewall stripe of the new tyres fitted in a pit stop. */
  newTireColor?: string;
}

// ---------------------------------------------------------------------------------------
// Static geometry (built once per module).
// ---------------------------------------------------------------------------------------

const PAINT = 0;
const CARBON = 1;
const ACCENT = 2;
const DARK = 3;

const TUB: Section[] = [
  { x: 2.92, hw: 0.03, yTop: 0.245, yBot: 0.19, nTop: 2, nBot: 2 },
  { x: 2.75, hw: 0.075, yTop: 0.305, yBot: 0.18, nTop: 2.4, nBot: 3 },
  { x: 2.4, hw: 0.12, yTop: 0.4, yBot: 0.19, nTop: 2.6, nBot: 4 },
  { x: 2.0, hw: 0.165, yTop: 0.53, yBot: 0.205, nTop: 2.8, nBot: 4 },
  { x: 1.55, hw: 0.22, yTop: 0.645, yBot: 0.16, nTop: 3, nBot: 5 },
  { x: 1.05, hw: 0.28, yTop: 0.71, yBot: 0.08, nTop: 3, nBot: 5 },
  { x: 0.55, hw: 0.34, yTop: 0.735, yBot: 0.07, nTop: 3, nBot: 6 },
  { x: 0.0, hw: 0.37, yTop: 0.745, yBot: 0.07, nTop: 3, nBot: 6 },
  { x: -0.5, hw: 0.36, yTop: 0.74, yBot: 0.07, nTop: 3, nBot: 6 },
  { x: -1.0, hw: 0.3, yTop: 0.66, yBot: 0.08, nTop: 3, nBot: 5 },
  { x: -1.5, hw: 0.2, yTop: 0.53, yBot: 0.12, nTop: 2.8, nBot: 4 },
  { x: -2.0, hw: 0.1, yTop: 0.43, yBot: 0.18, nTop: 2.6, nBot: 3 },
  { x: -2.26, hw: 0.05, yTop: 0.36, yBot: 0.25, nTop: 2.2, nBot: 2.2 },
];

const AIRBOX: Section[] = [
  { x: -0.1, hw: 0.11, yTop: 0.93, yBot: 0.7, nTop: 2.2, nBot: 3 },
  { x: -0.3, hw: 0.14, yTop: 0.985, yBot: 0.66, nTop: 2.4, nBot: 3 },
  { x: -0.65, hw: 0.13, yTop: 0.955, yBot: 0.62, nTop: 2.4, nBot: 3 },
  { x: -1.1, hw: 0.09, yTop: 0.82, yBot: 0.56, nTop: 2.4, nBot: 3 },
  { x: -1.6, hw: 0.05, yTop: 0.66, yBot: 0.45, nTop: 2.2, nBot: 3 },
  { x: -1.95, hw: 0.02, yTop: 0.53, yBot: 0.42, nTop: 2, nBot: 2 },
];

const SIDEPOD: Section[] = [
  { x: 0.82, zc: 0.55, hw: 0.17, yTop: 0.59, yBot: 0.3, nTop: 3.4, nBot: 3 },
  { x: 0.62, zc: 0.56, hw: 0.2, yTop: 0.6, yBot: 0.2, nTop: 3.2, nBot: 2.6 },
  { x: 0.2, zc: 0.555, hw: 0.2, yTop: 0.58, yBot: 0.15, nTop: 3, nBot: 2.6 },
  { x: -0.35, zc: 0.5, hw: 0.175, yTop: 0.51, yBot: 0.12, nTop: 2.8, nBot: 3 },
  { x: -0.95, zc: 0.38, hw: 0.13, yTop: 0.42, yBot: 0.12, nTop: 2.6, nBot: 3 },
  { x: -1.45, zc: 0.26, hw: 0.07, yTop: 0.32, yBot: 0.14, nTop: 2.4, nBot: 3 },
  { x: -1.75, zc: 0.2, hw: 0.025, yTop: 0.27, yBot: 0.18, nTop: 2, nBot: 2 },
];

const inRange = (th: number, a: number, b: number) => th >= a && th <= b;

const buildStatic = () => {
  const tub = loftGeometry(TUB, {
    radial: 56,
    perSegment: 8,
    groups: 3,
    materialOf: (th, x) => {
      if (x > 1.2 && inRange(th, 0.45 * Math.PI, 0.55 * Math.PI)) return ACCENT;
      return th <= 1.12 * Math.PI || th >= 1.88 * Math.PI ? PAINT : CARBON;
    },
  });
  const airbox = loftGeometry(AIRBOX, {
    radial: 40,
    perSegment: 8,
    groups: 4,
    materialOf: (th, x) => (x > -0.105 ? DARK : inRange(th, 0.46 * Math.PI, 0.54 * Math.PI) ? ACCENT : PAINT),
  });
  const sidepod = loftGeometry(SIDEPOD, {
    radial: 44,
    perSegment: 8,
    groups: 4,
    materialOf: (th, x) => (x > 0.815 ? DARK : th <= 1.05 * Math.PI ? PAINT : CARBON),
  });

  // Ground-effect underbody (three/underbody.ts): Venturi floor, fences, tunnel-flow strip.
  const floor = buildFloorGeometry();
  const fences = buildFenceGeometry();
  const tunnelGlow = buildTunnelGlowGeometry();
  const plank = new THREE.BoxGeometry(FLOOR.plank.x1 - FLOOR.plank.x0, FLOOR.plank.thick, FLOOR.plank.halfZ * 2);
  plank.translate((FLOOR.plank.x1 + FLOOR.plank.x0) / 2, FLOOR.bottomY - FLOOR.plank.thick / 2, 0);
  const skid = new THREE.BoxGeometry(0.13, 0.004, 0.055);

  // Front wing.
  const fw = CAR.frontWing;
  const fwMain = airfoilGeometry(fw.chord, -fw.halfSpan, fw.halfSpan, 0.1, -0.06);
  const fwFlaps = fw.flaps.map((f) => airfoilGeometry(f.chord, fw.flapInnerZ, fw.halfSpan - 0.004, 0.1, -0.07));
  const fwEndplate = extrudeZ(
    polygonShape(
      [
        [3.0, 0.03],
        [3.03, 0.14],
        [2.93, 0.245],
        [2.72, 0.33],
        [2.46, 0.36],
        [2.39, 0.3],
        [2.42, 0.12],
        [2.56, 0.03],
      ],
      true,
    ),
    fw.halfSpan,
    fw.halfSpan + 0.012,
  );

  // Rear wing.
  const rw = CAR.rearWing;
  const rwMain = airfoilGeometry(rw.mainChord, -rw.halfSpan + 0.01, rw.halfSpan - 0.01, 0.14, -0.08);
  const rwFlap = airfoilGeometry(rw.flapChord, -rw.halfSpan + 0.012, rw.halfSpan - 0.012, 0.12, -0.08);
  rwFlap.translate(rw.flapChord, 0, 0); // trailing edge at the origin -> rotate about the TE pivot
  const rwEndplate = extrudeZ(
    polygonShape(
      [
        [-2.05, 0.42],
        [-2.05, 0.97],
        [-2.13, 1.07],
        [-2.42, 1.11],
        [-2.68, 1.09],
        [-2.72, 0.98],
        [-2.72, 0.56],
        [-2.56, 0.42],
      ],
      true,
    ),
    rw.halfSpan,
    rw.halfSpan + 0.014,
  );
  const beamWing = airfoilGeometry(0.2, -rw.halfSpan + 0.01, rw.halfSpan - 0.01, 0.12, -0.06);
  const pylon = extrudeZ(polygonShape([[-2.08, 0.34], [-2.3, 0.34], [-2.36, 0.79], [-2.2, 0.8]]), -0.016, 0.016);

  // Engine cover fin.
  const fin = extrudeZ(
    polygonShape([
      [-0.62, 0.9],
      [-0.7, 0.985],
      [-1.6, 0.965],
      [-2.06, 0.915],
      [-2.06, 0.47],
      [-1.6, 0.6],
      [-1.1, 0.76],
      [-0.75, 0.87],
    ]),
    -0.006,
    0.006,
  );

  // Halo + central pillar.
  const haloRing = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      [
        [-0.3, 0.745, 0.29],
        [-0.12, 0.865, 0.305],
        [0.12, 0.935, 0.275],
        [0.36, 0.958, 0.17],
        [0.48, 0.962, 0.0],
        [0.36, 0.958, -0.17],
        [0.12, 0.935, -0.275],
        [-0.12, 0.865, -0.305],
        [-0.3, 0.745, -0.29],
      ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    ),
    96,
    0.024,
    12,
    false,
  );
  const haloPillar = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      [
        [0.48, 0.962, 0],
        [0.58, 0.905, 0],
        [0.66, 0.81, 0],
        [0.73, 0.725, 0],
      ].map(([x, y, z]) => new THREE.Vector3(x, y, z)),
    ),
    24,
    0.026,
    10,
    false,
  );

  // Wheels.
  const frontTire = tireGeometry(CAR.wheelRadius, CAR.rimRadius, CAR.frontTireWidth);
  const rearTire = tireGeometry(CAR.wheelRadius, CAR.rimRadius, CAR.rearTireWidth);
  const stripeArcs = [0.35, 0.35 + Math.PI].map((s) => new THREE.RingGeometry(0.287, 0.317, 48, 1, s, Math.PI * 0.8));
  const stripeThin = new THREE.RingGeometry(0.252, 0.259, 72, 1);
  const rimBarrel = new THREE.CylinderGeometry(CAR.rimRadius - 0.002, CAR.rimRadius - 0.002, 1, 48, 1, true);
  rimBarrel.rotateX(Math.PI / 2);
  const rimLip = new THREE.TorusGeometry(CAR.rimRadius - 0.004, 0.009, 8, 64);
  const spoke = new THREE.BoxGeometry(0.17, 0.024, 0.02);
  const hub = new THREE.CylinderGeometry(0.06, 0.07, 0.07, 24);
  hub.rotateX(Math.PI / 2);
  const disc = new THREE.CylinderGeometry(0.17, 0.17, 0.034, 48);
  disc.rotateX(Math.PI / 2);
  const discBell = new THREE.CylinderGeometry(0.095, 0.095, 0.05, 32);
  discBell.rotateX(Math.PI / 2);
  // Centre-lock wheel nut (hexagonal, so a spinning nut reads) and the bare axle stub.
  const nutHex = new THREE.CylinderGeometry(0.036, 0.036, 0.05, 6);
  nutHex.rotateX(Math.PI / 2);
  const axleStub = new THREE.CylinderGeometry(0.04, 0.045, 0.16, 16);
  axleStub.rotateX(Math.PI / 2);

  const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  return {
    tub,
    airbox,
    sidepod,
    floor,
    fences,
    tunnelGlow,
    plank,
    skid,
    fwMain,
    fwFlaps,
    fwEndplate,
    rwMain,
    rwFlap,
    rwEndplate,
    beamWing,
    pylon,
    fin,
    haloRing,
    haloPillar,
    frontTire,
    rearTire,
    stripeArcs,
    stripeThin,
    rimBarrel,
    rimLip,
    spoke,
    hub,
    disc,
    discBell,
    nutHex,
    axleStub,
    unitCyl,
  };
};

let STATIC: ReturnType<typeof buildStatic> | null = null;
const getStatic = () => {
  if (!STATIC) STATIC = buildStatic();
  return STATIC;
};

type V3 = [number, number, number];

const FRONT_SUSPENSION: [V3, V3][] = [
  [[2.05, 0.56, 0.18], [1.83, 0.55, 0.66]],
  [[1.55, 0.585, 0.22], [1.83, 0.55, 0.66]],
  [[2.1, 0.27, 0.14], [1.8, 0.2, 0.68]],
  [[1.5, 0.24, 0.22], [1.8, 0.2, 0.68]],
  [[1.95, 0.37, 0.16], [1.93, 0.34, 0.68]],
  [[1.8, 0.23, 0.64], [1.72, 0.58, 0.23]],
];
const REAR_SUSPENSION: [V3, V3][] = [
  [[-1.55, 0.56, 0.24], [-1.82, 0.56, 0.62]],
  [[-2.05, 0.52, 0.16], [-1.82, 0.56, 0.62]],
  [[-1.5, 0.22, 0.24], [-1.8, 0.18, 0.64]],
  [[-2.1, 0.24, 0.14], [-1.8, 0.18, 0.64]],
  [[-2.05, 0.34, 0.16], [-1.95, 0.34, 0.64]],
  [[-1.82, 0.54, 0.6], [-1.75, 0.22, 0.2]],
];

// ---------------------------------------------------------------------------------------

const Strut: React.FC<{ a: V3; b: V3; r: number; geo: THREE.BufferGeometry; mat: THREE.Material }> = ({
  a,
  b,
  r,
  geo,
  mat,
}) => {
  const t = useMemo(() => strutTransform(a, b), [a, b]);
  return <mesh geometry={geo} material={mat} position={t.position} quaternion={t.quaternion} scale={[r, t.length, r]} />;
};

export interface RimMats {
  rubber: THREE.Material;
  rim: THREE.Material;
  nut: THREE.Material;
}

/** The removable part of a wheel: tyre, sidewall stripes, rim, spokes and the centre-lock nut. */
export const WheelRim: React.FC<{
  width: number;
  front: boolean;
  stripe: THREE.Material;
  mats: RimMats;
  pulse?: number;
  nut?: number;
  shadows?: boolean;
}> = ({ width, front, stripe, mats, pulse = 0, nut = 0, shadows = false }) => {
  const S = getStatic();
  const w = width / 2;
  const stripeScale = 1 + pulse * 0.06;
  return (
    <group>
      <mesh geometry={front ? S.frontTire : S.rearTire} material={mats.rubber} castShadow={shadows} />
      <group position={[0, 0, w + 0.0115]} scale={[stripeScale, stripeScale, 1]}>
        {S.stripeArcs.map((g, i) => (
          <mesh key={i} geometry={g} material={stripe} />
        ))}
        <mesh geometry={S.stripeThin} material={stripe} />
      </group>
      <mesh geometry={S.rimBarrel} material={mats.rim} scale={[1, 1, width - 0.03]} />
      <mesh geometry={S.rimLip} material={mats.rim} position={[0, 0, w - 0.012]} />
      {Array.from({ length: 10 }).map((_, k) => {
        const a = (k / 10) * Math.PI * 2;
        return (
          <mesh
            key={k}
            geometry={S.spoke}
            material={mats.rim}
            position={[Math.cos(a) * 0.145, Math.sin(a) * 0.145, w - 0.04]}
            rotation={[0, 0, a]}
          />
        );
      })}
      <mesh geometry={S.hub} material={mats.rim} position={[0, 0, w - 0.04]} />
      <mesh geometry={S.nutHex} material={mats.nut} position={[0, 0, w - 0.004]} rotation={[0, 0, nut]} />
    </group>
  );
};

interface WheelProps {
  width: number;
  front: boolean;
  angle: number;
  glow: number;
  pulse: number;
  showGlowLight: boolean;
  mats: ReturnType<typeof useMaterials>;
  rim?: "old" | "new" | "none";
  nut?: number;
}

const Wheel: React.FC<WheelProps> = ({ width, front, angle, glow, pulse, showGlowLight, mats, rim = "old", nut = 0 }) => {
  const S = getStatic();
  const w = width / 2;
  return (
    <group>
      <group rotation={[0, 0, -angle]}>
        {rim !== "none" ? (
          <WheelRim
            width={width}
            front={front}
            stripe={rim === "new" ? mats.stripeNew : mats.stripe}
            mats={mats}
            pulse={pulse}
            nut={nut}
          />
        ) : (
          <mesh geometry={S.axleStub} material={mats.rim} position={[0, 0, w - 0.13]} />
        )}
        <mesh geometry={S.disc} material={mats.brake} position={[0, 0, -w + 0.1]} />
        <mesh geometry={S.discBell} material={mats.rim} position={[0, 0, -w + 0.12]} />
      </group>
      {/* Static brake caliper (upper rear of the disc). */}
      <mesh
        material={mats.caliper}
        position={[Math.cos(2.1) * 0.165, Math.sin(2.1) * 0.165, -w + 0.1]}
        rotation={[0, 0, 2.1]}
      >
        <boxGeometry args={[0.045, 0.12, 0.06]} />
      </mesh>
      {/* Glow halo seen through the spokes. */}
      <mesh position={[0, 0, w - 0.06]} material={mats.glow} scale={[0.75 + glow * 0.1, 0.75 + glow * 0.1, 1]} visible={glow > 0.01}>
        <planeGeometry args={[1, 1]} />
      </mesh>
      {showGlowLight ? (
        <pointLight color={BRAND.brakeOrange} intensity={glow * 1.2} distance={1.4} decay={2} position={[0, 0, w + 0.05]} />
      ) : null}
    </group>
  );
};

const useMaterials = (liveryColor: string) =>
  useMemo(() => {
    const radial = makeRadialTexture("rgba(255,96,10,1)", "rgba(255,60,0,0)");
    const shadowTex = makeContactShadowTexture();
    const blobTex = makeRadialTexture("rgba(0,0,0,1)", "rgba(0,0,0,0)");
    return {
      paint: new THREE.MeshPhysicalMaterial({
        color: liveryColor,
        metalness: 0.55,
        roughness: 0.3,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
      }),
      accent: new THREE.MeshPhysicalMaterial({ color: BRAND.liveryAccent, roughness: 0.35, clearcoat: 0.8 }),
      carbon: new THREE.MeshStandardMaterial({ color: "#121317", roughness: 0.5, metalness: 0.25 }),
      carbonGloss: new THREE.MeshPhysicalMaterial({
        color: "#1A1C22",
        roughness: 0.3,
        metalness: 0.2,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
      }),
      dark: new THREE.MeshStandardMaterial({ color: "#050607", roughness: 0.95 }),
      underbody: new THREE.MeshPhysicalMaterial({
        color: "#1B1E25",
        emissive: new THREE.Color("#2C3E52"),
        emissiveIntensity: 0,
        roughness: 0.42,
        metalness: 0.25,
        clearcoat: 0.7,
        clearcoatRoughness: 0.2,
        side: THREE.DoubleSide,
      }),
      plank: new THREE.MeshStandardMaterial({
        color: "#A8875A",
        roughness: 0.72,
        metalness: 0,
        emissive: new THREE.Color("#FF2A1F"),
        emissiveIntensity: 0,
      }),
      skid: new THREE.MeshStandardMaterial({ color: "#C9CED6", roughness: 0.28, metalness: 0.92 }),
      halo: new THREE.MeshStandardMaterial({ color: "#121419", roughness: 0.38, metalness: 0.5 }),
      rubber: new THREE.MeshStandardMaterial({ color: "#1C1C1F", roughness: 0.86, metalness: 0 }),
      rim: new THREE.MeshStandardMaterial({ color: "#2D3139", roughness: 0.3, metalness: 0.85, side: THREE.DoubleSide }),
      nut: new THREE.MeshStandardMaterial({ color: "#C8102E", roughness: 0.4, metalness: 0.4 }),
      caliper: new THREE.MeshStandardMaterial({ color: "#3A3D44", roughness: 0.4, metalness: 0.6 }),
      stripe: new THREE.MeshStandardMaterial({ color: "#E10600", roughness: 0.55, side: THREE.DoubleSide }),
      stripeNew: new THREE.MeshStandardMaterial({ color: "#FFD700", roughness: 0.55, side: THREE.DoubleSide }),
      brake: new THREE.MeshStandardMaterial({
        color: "#3A3C41",
        roughness: 0.6,
        metalness: 0.2,
        emissive: new THREE.Color(BRAND.brakeOrange),
        emissiveIntensity: 0,
        toneMapped: false,
      }),
      glow: new THREE.MeshBasicMaterial({
        map: radial,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
      helmet: new THREE.MeshPhysicalMaterial({ color: "#F4F1EA", roughness: 0.25, clearcoat: 1 }),
      visor: new THREE.MeshPhysicalMaterial({ color: "#0B0D12", roughness: 0.05, metalness: 0.6, clearcoat: 1 }),
      rainLight: new THREE.MeshBasicMaterial({ color: "#FF2030", toneMapped: false }),
      wordmark: new THREE.MeshBasicMaterial({
        map: makeWordmarkTexture("PARC FERMÉ", "#F4F1EA", BRAND.red),
        transparent: true,
        depthWrite: false,
      }),
      contactShadow: new THREE.MeshBasicMaterial({
        map: shadowTex,
        color: "#000000",
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
      tireBlob: new THREE.MeshBasicMaterial({
        map: blobTex,
        color: "#000000",
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    };
  }, [liveryColor]);

export const F1Car3D: React.FC<F1Car3DProps> = ({
  drsOpen,
  frontFlapOpen = 0,
  tireColor,
  tirePulse = 0,
  brakeGlow,
  wheelAngle,
  contactShadowOpacity = 0.6,
  liveryColor = BRAND.livery,
  hologram,
  bodyY = 0,
  bodyPitch = 0,
  floorFlat = 0,
  plankWarn = 0,
  clipX = null,
  hideUnderbody = false,
  tunnel,
  lift,
  pitWheels,
  newTireColor,
}) => {
  const S = getStatic();
  const base = useMaterials(liveryColor);
  const isHolo = !!hologram;
  const holo = useMemo(() => (isHolo ? makeHologramMaterial() : null), [isHolo]);
  // A hologram draws every part with the one see-through material; decals, glows and shadows go.
  const mats = useMemo(() => {
    if (!holo) return base;
    const hidden = new THREE.MeshBasicMaterial({ visible: false });
    const skip = new Set(["glow", "contactShadow", "tireBlob", "wordmark"]);
    return Object.fromEntries(Object.keys(base).map((k) => [k, skip.has(k) ? hidden : holo])) as unknown as typeof base;
  }, [base, holo]);
  const root = useRef<THREE.Group>(null);
  const floorRef = useRef<THREE.Mesh>(null);
  const fenceRef = useRef<THREE.Mesh>(null);
  const glowMat = useMemo(() => (tunnel ? makeTunnelGlowMaterial() : null), [!!tunnel]);
  const clipPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(1, 0, 0), 0), []);

  // Flatter 2026 floor: one morph target on the floor and its fences.
  useLayoutEffect(() => {
    for (const m of [floorRef.current, fenceRef.current]) {
      if (!m) continue;
      if (!m.morphTargetInfluences) m.updateMorphTargets();
      if (m.morphTargetInfluences) m.morphTargetInfluences[0] = floorFlat;
    }
  }, [floorFlat, hideUnderbody]);

  // X-ray: painted parts are clipped away behind the sweep; the underbody stays solid.
  useLayoutEffect(() => {
    const on = clipX != null;
    clipPlane.constant = -(clipX ?? 0);
    const keep = new Set<THREE.Material>([base.underbody, base.plank, base.skid, base.contactShadow, base.tireBlob]);
    for (const m of Object.values(base) as THREE.Material[]) {
      if (keep.has(m)) continue;
      const has = (m.clippingPlanes?.length ?? 0) > 0;
      if (has !== on) {
        m.clippingPlanes = on ? [clipPlane] : null;
        m.needsUpdate = true;
      }
    }
  }, [base, clipX, clipPlane]);

  useLayoutEffect(() => {
    base.plank.emissiveIntensity = plankWarn * 1.6;
    base.underbody.emissiveIntensity = (tunnel?.xray ?? 0) * 0.9;
    if (glowMat && tunnel) updateTunnelGlow(glowMat, { ...tunnel, depth: 1 - (1 - FLOOR.FLAT_DEPTH) * floorFlat });
  }, [base, plankWarn, glowMat, tunnel, floorFlat]);

  // Per-frame material state.
  useLayoutEffect(() => {
    base.stripe.color.set(tireColor);
    base.stripe.emissive.set(tireColor);
    base.stripe.emissiveIntensity = 0.18 + tirePulse * 0.9;
    base.stripeNew.color.set(newTireColor ?? tireColor);
    base.stripeNew.emissive.set(newTireColor ?? tireColor);
    base.stripeNew.emissiveIntensity = 0.18;
    const flicker = 0.92 + 0.08 * Math.sin(wheelAngle * 3.1);
    base.brake.emissiveIntensity = brakeGlow * 2.4 * flicker;
    base.brake.color.set(brakeGlow > 0.05 ? "#5A2A10" : "#3A3C41");
    base.glow.opacity = brakeGlow * 0.55 * flicker;
    base.contactShadow.opacity = contactShadowOpacity;
    base.tireBlob.opacity = Math.min(1, contactShadowOpacity * 1.1);
    if (holo && hologram) updateHologram(holo, hologram);
  }, [base, holo, hologram, tireColor, newTireColor, tirePulse, brakeGlow, wheelAngle, contactShadowOpacity]);

  useLayoutEffect(() => {
    root.current?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.material !== mats.glow && m.material !== mats.contactShadow && m.material !== mats.tireBlob) {
        m.castShadow = !holo;
      }
    });
  }); // every render: pit-stop wheels mount and unmount mid-shot

  const fw = CAR.frontWing;
  const rw = CAR.rearWing;
  const flapAttack = drsFlapAttack(drsOpen);
  const flapLe: V3 = [
    rw.flapPivot[0] + rw.flapChord * Math.cos(flapAttack * DEG),
    rw.flapPivot[1] - rw.flapChord * Math.sin(flapAttack * DEG),
    0,
  ];
  const mainTe: V3 = [
    rw.mainLeX - rw.mainChord * Math.cos(rw.mainAttack * DEG),
    rw.mainY + rw.mainChord * Math.sin(rw.mainAttack * DEG),
    0,
  ];
  const actuator = strutTransform([mainTe[0] + 0.03, mainTe[1] - 0.005, 0], [flapLe[0] - 0.02, flapLe[1] + 0.005, 0]);

  const bodyMats = [mats.paint, mats.carbon, mats.accent, mats.dark];

  const sideParts = (mirror: boolean) => (
    <group scale={[1, 1, mirror ? -1 : 1]} key={mirror ? "L" : "R"}>
      <mesh geometry={S.sidepod} material={bodyMats} />
      {/* Mirrors */}
      <Strut a={[0.62, 0.73, 0.33]} b={[0.6, 0.8, 0.47]} r={0.012} geo={S.unitCyl} mat={mats.carbon} />
      <mesh material={mats.paint} position={[0.6, 0.815, 0.5]} rotation={[0, 0.1, 0]}>
        <boxGeometry args={[0.05, 0.065, 0.14]} />
      </mesh>
      {/* Front wing flaps + endplate */}
      {fw.flaps.map((f, i) => (
        <mesh
          key={i}
          geometry={S.fwFlaps[i]}
          material={i === 2 ? mats.paint : mats.carbonGloss}
          position={[f.leX, f.y, 0]}
          rotation={[0, 0, -(f.attack - fw.activeAeroDelta * frontFlapOpen * (0.6 + i * 0.2)) * DEG]}
        />
      ))}
      <mesh geometry={S.fwEndplate} material={mats.paint} />
      <mesh geometry={S.rwEndplate} material={mats.paint} />
      {/* Suspension */}
      {FRONT_SUSPENSION.map(([a, b], i) => (
        <Strut key={`f${i}`} a={a} b={b} r={0.0145} geo={S.unitCyl} mat={mats.carbon} />
      ))}
      {REAR_SUSPENSION.map(([a, b], i) => (
        <Strut key={`r${i}`} a={a} b={b} r={0.0145} geo={S.unitCyl} mat={mats.carbon} />
      ))}
      <Strut a={[-1.8, 0.36, 0.12]} b={[-1.8, 0.36, 0.6]} r={0.024} geo={S.unitCyl} mat={mats.rim} />
      {/* Wordmark decal on the fin */}
      <mesh
        material={mats.wordmark}
        position={[-1.25, 0.905, 0.0075]}
        rotation={[0, 0, 0.03]}
        scale={[mirror ? -1 : 1, 1, 1]}
      >
        <planeGeometry args={[0.78, 0.078]} />
      </mesh>
    </group>
  );

  // Corner indices as in lib/pitSpec.ts CORNERS: FR, FL, RR, RL.
  const rimOf = (i: number) => pitWheels?.rim[i] ?? "old";
  const nutOf = (i: number) => pitWheels?.nut[i] ?? 0;
  const lifted = (lift?.y ?? 0) > 0.012;
  const wheelParts = (mirror: boolean) => (
    <group scale={[1, 1, mirror ? -1 : 1]} key={mirror ? "WL" : "WR"}>
      <mesh material={mats.carbon} position={[CAR.frontAxleX, CAR.rideY, 0.66]}>
        <boxGeometry args={[0.09, 0.38, 0.05]} />
      </mesh>
      <mesh material={mats.carbon} position={[CAR.rearAxleX, CAR.rideY, 0.6]}>
        <boxGeometry args={[0.1, 0.38, 0.05]} />
      </mesh>
      {/* Wheels */}
      <group position={[CAR.frontAxleX, CAR.rideY, CAR.frontTrackZ]}>
        <Wheel
          width={CAR.frontTireWidth}
          front
          angle={wheelAngle}
          glow={brakeGlow}
          pulse={tirePulse}
          showGlowLight={!mirror}
          mats={mats}
          rim={rimOf(mirror ? 1 : 0)}
          nut={nutOf(mirror ? 1 : 0)}
        />
      </group>
      <group position={[CAR.rearAxleX, CAR.rideY, CAR.rearTrackZ]}>
        <Wheel
          width={CAR.rearTireWidth}
          front={false}
          angle={wheelAngle}
          glow={brakeGlow * 0.8}
          pulse={tirePulse}
          showGlowLight={false}
          mats={mats}
          rim={rimOf(mirror ? 3 : 2)}
          nut={nutOf(mirror ? 3 : 2)}
        />
      </group>
    </group>
  );
  // Tyre contact blobs stay on the floor (gone while the car is up on its jacks).
  const blobs = (mirror: boolean) => (
    <group scale={[1, 1, mirror ? -1 : 1]} key={mirror ? "BL" : "BR"} visible={!lifted}>
      <mesh material={mats.tireBlob} rotation={[-Math.PI / 2, 0, 0]} position={[CAR.frontAxleX, 0.003, CAR.frontTrackZ]}>
        <planeGeometry args={[0.95, 0.55]} />
      </mesh>
      <mesh material={mats.tireBlob} rotation={[-Math.PI / 2, 0, 0]} position={[CAR.rearAxleX, 0.003, CAR.rearTrackZ]}>
        <planeGeometry args={[0.95, 0.65]} />
      </mesh>
    </group>
  );

  return (
    <group ref={root}>
      {/* Contact shadow */}
      <mesh material={mats.contactShadow} rotation={[-Math.PI / 2, 0, 0]} position={[0.1, 0.002, 0]}>
        <planeGeometry args={[6.6, 2.6]} />
      </mesh>
      {blobs(false)}
      {blobs(true)}
      <group position={[0, lift?.y ?? 0, 0]} rotation={[0, 0, lift?.pitch ?? 0]}>
      {wheelParts(false)}
      {wheelParts(true)}

      <group position={[0, bodyY, 0]} rotation={[0, 0, bodyPitch]}>

      {/* Survival cell, nose and engine cover */}
      <mesh geometry={S.tub} material={bodyMats} />
      <mesh geometry={S.airbox} material={bodyMats} />
      <mesh geometry={S.fin} material={mats.paint} />

      {/* Cockpit opening, driver helmet + visor */}
      <mesh material={mats.dark} position={[0.14, 0.712, 0]} scale={[0.44, 0.07, 0.25]}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>
      <mesh material={mats.helmet} position={[0.03, 0.83, 0]}>
        <sphereGeometry args={[0.125, 32, 24]} />
      </mesh>
      <mesh material={mats.visor} position={[0.03, 0.83, 0]}>
        <sphereGeometry args={[0.1275, 32, 12, Math.PI - 0.95, 1.9, 1.2, 0.42]} />
      </mesh>

      {/* Halo */}
      <mesh geometry={S.haloRing} material={mats.halo} />
      <mesh geometry={S.haloPillar} material={mats.halo} />

      {/* Ground-effect floor: Venturi tunnels + diffuser, fences, plank with titanium skids */}
      {hideUnderbody ? null : (
        <>
          <mesh ref={floorRef} geometry={S.floor} material={mats.underbody} />
          <mesh ref={fenceRef} geometry={S.fences} material={mats.underbody} />
          <mesh geometry={S.plank} material={mats.plank} />
          {FLOOR.skidsX.flatMap((x) =>
            [-1, 1].map((sgn) => (
              <mesh
                key={`skid${x}${sgn}`}
                geometry={S.skid}
                material={mats.skid}
                position={[x, FLOOR.bottomY - FLOOR.plank.thick - 0.0015, sgn * FLOOR.skidHalfZ]}
              />
            )),
          )}
          {glowMat && tunnel && tunnel.opacity > 0.005 ? (
            <mesh geometry={S.tunnelGlow} material={glowMat} renderOrder={tunnel.xray > 0.5 ? 9 : 3} />
          ) : null}
        </>
      )}

      {/* Front wing main plane */}
      <mesh geometry={S.fwMain} material={mats.carbonGloss} position={[fw.leX, fw.y, 0]} rotation={[0, 0, -5 * DEG]} />

      {/* Rear wing: main plane, DRS flap (pivots about its trailing edge), actuator, beam wing, pylon */}
      <mesh geometry={S.rwMain} material={mats.carbonGloss} position={[rw.mainLeX, rw.mainY, 0]} rotation={[0, 0, -rw.mainAttack * DEG]} />
      <group position={[rw.flapPivot[0], rw.flapPivot[1], 0]} rotation={[0, 0, -flapAttack * DEG]}>
        <mesh geometry={S.rwFlap} material={mats.paint} />
      </group>
      <mesh
        geometry={S.unitCyl}
        material={mats.carbon}
        position={actuator.position}
        quaternion={actuator.quaternion}
        scale={[0.016, actuator.length, 0.03]}
      />
      <mesh geometry={S.beamWing} material={mats.carbonGloss} position={[-2.29, 0.4, 0]} rotation={[0, 0, -9 * DEG]} />
      <mesh geometry={S.pylon} material={mats.carbon} />
      <mesh material={mats.rainLight} position={[-2.275, 0.3, 0]}>
        <boxGeometry args={[0.02, 0.05, 0.09]} />
      </mesh>

      {sideParts(false)}
      {sideParts(true)}
      </group>
      </group>
    </group>
  );
};
