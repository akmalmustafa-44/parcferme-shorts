import React, { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { BRAND } from "../lib/theme";
import type { PitState } from "../lib/timeline";
import { CORNERS, gunTip, hubYAt, PIT, type CornerDef } from "../lib/pitSpec";
import { WheelRim } from "./F1Car3D";

/**
 * The pit crew (episode 7+): stylised mechanics in team kit posed with two-bone IK so their
 * hands stay on the wheels, guns and jack handles; wheel guns, front / rear jacks, the loose
 * wheels being carried, "gun done" ticks and highlight rings. Everything is a pure function of
 * PitState (lib/timeline.ts). World frame as in carSpec.ts.
 */

type V3 = [number, number, number];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.sqrt(dot(a, a));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Two-bone IK: joint (elbow / knee) and clamped end for a chain a -> c with bone lengths l1, l2. */
const ik = (a: V3, c: V3, l1: number, l2: number, pole: V3): [V3, V3] => {
  const d0 = sub(c, a);
  const dl = len(d0);
  const u: V3 = dl > 1e-6 ? mul(d0, 1 / dl) : [0, -1, 0];
  const d = Math.min(Math.max(dl, Math.abs(l1 - l2) + 1e-3), l1 + l2 - 1e-4);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  let p = sub(pole, mul(u, dot(pole, u)));
  const pl = len(p);
  p = pl > 1e-6 ? mul(p, 1 / pl) : [1, 0, 0];
  return [add(a, add(mul(u, along), mul(p, h))), add(a, mul(u, d))];
};

const BONE = { thigh: 0.44, shin: 0.43, upper: 0.3, fore: 0.28 };

let geos: ReturnType<typeof buildGeos> | null = null;
const buildGeos = () => ({
  torso: new THREE.CapsuleGeometry(0.15, 0.3, 4, 12),
  thigh: new THREE.CapsuleGeometry(0.075, BONE.thigh, 4, 10),
  shin: new THREE.CapsuleGeometry(0.06, BONE.shin, 4, 10),
  upper: new THREE.CapsuleGeometry(0.058, BONE.upper, 4, 10),
  fore: new THREE.CapsuleGeometry(0.048, BONE.fore, 4, 10),
  ball: new THREE.SphereGeometry(1, 18, 12),
  boot: new THREE.BoxGeometry(0.25, 0.09, 0.11),
  unitCyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  ring: new THREE.RingGeometry(0.44, 0.53, 48),
  disc: new THREE.CircleGeometry(0.53, 48),
});
const G = () => (geos ??= buildGeos());

const Y_UP = new THREE.Vector3(0, 1, 0);
const boneProps = (a: V3, b: V3) => {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const q = new THREE.Quaternion().setFromUnitVectors(Y_UP, dir.normalize());
  return { position: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] as V3, quaternion: q };
};

const Bar: React.FC<{ a: V3; b: V3; r: number; mat: THREE.Material; shadow?: boolean }> = ({ a, b, r, mat, shadow = true }) => {
  const p = boneProps(a, b);
  return <mesh geometry={G().unitCyl} material={mat} position={p.position} quaternion={p.quaternion} scale={[r, len(sub(b, a)), r]} castShadow={shadow} />;
};

interface CrewMats {
  suit: THREE.Material;
  suitDark: THREE.Material;
  helmet: THREE.Material;
  visor: THREE.Material;
  glove: THREE.Material;
}

interface Pose {
  root: V3; // floor point (world)
  yaw: number; // facing: local +X -> world (cos yaw, 0, -sin yaw)
  pelvisY: number;
  lean: number; // radians forward
  kneel: number; // 0 standing feet .. 1 one knee down
  hands: [V3 | null, V3 | null]; // world targets
}

const yawToward = (fx: number, fz: number) => Math.atan2(-fz, fx);

/** World -> mechanic-local (inverse of the yaw rotation about the root). */
const toLocal = (p: V3, root: V3, yaw: number): V3 => {
  const dx = p[0] - root[0];
  const dz = p[2] - root[2];
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return [dx * c - dz * s, p[1], dx * s + dz * c];
};

const Mechanic: React.FC<{ pose: Pose; mats: CrewMats }> = ({ pose, mats }) => {
  const g = G();
  const { pelvisY, lean, kneel } = pose;
  const dir: V3 = [Math.sin(lean), Math.cos(lean), 0];
  const P: V3 = [0, pelvisY, 0];
  const chest = add(P, mul(dir, 0.42));
  const head = add(add(P, mul(dir, 0.68)), [0.02, 0, 0]);

  // Legs: feet planted (standing) or one knee down (kneeling), knees solved by IK.
  const footL: V3 = [lerp(0.04, 0.42, kneel), 0.09, lerp(-0.13, -0.16, kneel)];
  const footR: V3 = [lerp(0.02, -0.33, kneel), 0.09, lerp(0.13, 0.17, kneel)];
  const hipL = add(P, [0, -0.04, -0.1]);
  const hipR = add(P, [0, -0.04, 0.1]);
  const [kneeL, ankleL] = ik(hipL, footL, BONE.thigh, BONE.shin, [1, 0.4 * kneel, 0]);
  const [kneeR, ankleR] = ik(hipR, footR, BONE.thigh, BONE.shin, [1, -0.8 * kneel, 0]);

  // Arms reach the hand targets (or hang at the sides).
  const shL = add(add(P, mul(dir, 0.4)), [0, 0, -0.2]);
  const shR = add(add(P, mul(dir, 0.4)), [0, 0, 0.2]);
  const tL = pose.hands[0] ? toLocal(pose.hands[0], pose.root, pose.yaw) : add(shL, [0.14, -0.5, -0.06]);
  const tR = pose.hands[1] ? toLocal(pose.hands[1], pose.root, pose.yaw) : add(shR, [0.14, -0.5, 0.06]);
  const [elL, hL] = ik(shL, tL, BONE.upper, BONE.fore, [-0.35, -0.6, -0.8]);
  const [elR, hR] = ik(shR, tR, BONE.upper, BONE.fore, [-0.35, -0.6, 0.8]);

  const torso = boneProps(add(P, mul(dir, 0.06)), chest);
  const limb = (a: V3, b: V3, geo: THREE.BufferGeometry, mat: THREE.Material, key: string) => {
    const p = boneProps(a, b);
    return <mesh key={key} geometry={geo} material={mat} position={p.position} quaternion={p.quaternion} castShadow />;
  };

  return (
    <group position={pose.root} rotation={[0, pose.yaw, 0]}>
      <mesh geometry={g.torso} material={mats.suit} position={torso.position} quaternion={torso.quaternion} scale={[1, 1, 1.32]} castShadow />
      <mesh geometry={g.ball} material={mats.suitDark} position={P} scale={[0.14, 0.12, 0.18]} castShadow />
      <mesh geometry={g.ball} material={mats.helmet} position={head} scale={0.135} castShadow />
      <mesh geometry={g.ball} material={mats.visor} position={add(head, [0.05, 0.008, 0])} scale={[0.098, 0.072, 0.118]} />
      {limb(hipL, kneeL, g.thigh, mats.suitDark, "tl")}
      {limb(kneeL, ankleL, g.shin, mats.suitDark, "sl")}
      {limb(hipR, kneeR, g.thigh, mats.suitDark, "tr")}
      {limb(kneeR, ankleR, g.shin, mats.suitDark, "sr")}
      {limb(shL, elL, g.upper, mats.suit, "ul")}
      {limb(elL, hL, g.fore, mats.suit, "fl")}
      {limb(shR, elR, g.upper, mats.suit, "ur")}
      {limb(elR, hR, g.fore, mats.suit, "fr")}
      <mesh geometry={g.ball} material={mats.glove} position={hL} scale={0.05} />
      <mesh geometry={g.ball} material={mats.glove} position={hR} scale={0.05} />
      <mesh geometry={g.boot} material={mats.glove} position={add(ankleL, [0.06, -0.04, 0])} castShadow />
      <mesh geometry={g.boot} material={mats.glove} position={add(ankleR, [0.06, -0.04, 0])} castShadow />
    </group>
  );
};

/** Wheel gun with its tip at the origin and the body running out along +Z (mirrored for the left). */
const WheelGun: React.FC<{ tip: V3; side: number; hubY: number; mats: { body: THREE.Material; steel: THREE.Material; accent: THREE.Material; hose: THREE.Material } }> = ({
  tip,
  side,
  hubY,
  mats,
}) => {
  const g = G();
  return (
    <group position={tip} scale={[1, 1, side]}>
      <mesh geometry={g.unitCyl} material={mats.steel} position={[0, 0, 0.035]} rotation={[Math.PI / 2, 0, 0]} scale={[0.03, 0.07, 0.03]} />
      <mesh geometry={g.unitCyl} material={mats.body} position={[0, 0, 0.17]} rotation={[Math.PI / 2, 0, 0]} scale={[0.052, 0.21, 0.052]} castShadow />
      <mesh geometry={g.unitCyl} material={mats.accent} position={[0, 0, 0.1]} rotation={[Math.PI / 2, 0, 0]} scale={[0.055, 0.035, 0.055]} />
      <mesh material={mats.body} position={[0, -0.075, 0.25]} castShadow>
        <boxGeometry args={[0.035, 0.14, 0.045]} />
      </mesh>
      <mesh material={mats.body} position={[0, 0.07, 0.15]}>
        <boxGeometry args={[0.03, 0.03, 0.12]} />
      </mesh>
      <Bar a={[0, -0.03, 0.29]} b={[0, -hubY + 0.01, 0.62]} r={0.014} mat={mats.hose} shadow={false} />
    </group>
  );
};

const makeTickTexture = () => {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.fillStyle = "#16C75A";
  ctx.beginPath();
  ctx.arc(64, 64, 58, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = "#FFFFFF";
  ctx.stroke();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 15;
  ctx.beginPath();
  ctx.moveTo(36, 66);
  ctx.lineTo(56, 86);
  ctx.lineTo(93, 44);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
};

export const PitCrew: React.FC<{ pit: PitState; light: number }> = ({ pit, light }) => {
  const mats = useMemo(
    () => ({
      suit: new THREE.MeshStandardMaterial({ color: "#D8130A", roughness: 0.6, metalness: 0.05 }),
      suitDark: new THREE.MeshStandardMaterial({ color: "#1A1D25", roughness: 0.7 }),
      helmet: new THREE.MeshPhysicalMaterial({ color: "#F4F1EA", roughness: 0.25, clearcoat: 1 }),
      visor: new THREE.MeshPhysicalMaterial({ color: "#0B0D12", roughness: 0.05, metalness: 0.6, clearcoat: 1 }),
      glove: new THREE.MeshStandardMaterial({ color: "#0E1014", roughness: 0.8 }),
      gunBody: new THREE.MeshStandardMaterial({ color: "#2A2E36", roughness: 0.35, metalness: 0.7 }),
      steel: new THREE.MeshStandardMaterial({ color: "#C9CED6", roughness: 0.25, metalness: 0.95 }),
      accent: new THREE.MeshStandardMaterial({ color: "#FFC21A", roughness: 0.4, metalness: 0.2 }),
      hose: new THREE.MeshStandardMaterial({ color: "#14161B", roughness: 0.6 }),
      jack: new THREE.MeshStandardMaterial({ color: BRAND.livery, roughness: 0.4, metalness: 0.45 }),
      jackPad: new THREE.MeshStandardMaterial({ color: "#FFC21A", roughness: 0.5 }),
      rubber: new THREE.MeshStandardMaterial({ color: "#1C1C1F", roughness: 0.86 }),
      rim: new THREE.MeshStandardMaterial({ color: "#2D3139", roughness: 0.3, metalness: 0.85, side: THREE.DoubleSide }),
      nut: new THREE.MeshStandardMaterial({ color: "#C8102E", roughness: 0.4, metalness: 0.4 }),
      stripeOld: new THREE.MeshStandardMaterial({ color: "#E10600", roughness: 0.55, side: THREE.DoubleSide }),
      stripeNew: new THREE.MeshStandardMaterial({ color: "#FFD700", roughness: 0.55, side: THREE.DoubleSide }),
      ring: new THREE.MeshBasicMaterial({ color: BRAND.red, transparent: true, depthWrite: false, toneMapped: false }),
      ringFill: new THREE.MeshBasicMaterial({ color: BRAND.red, transparent: true, depthWrite: false, toneMapped: false }),
      tick: new THREE.SpriteMaterial({ map: makeTickTexture(), depthTest: false, toneMapped: false }),
    }),
    [],
  );
  useLayoutEffect(() => {
    for (const [m, c] of [
      [mats.stripeOld, pit.oldColor],
      [mats.stripeNew, pit.newColor],
    ] as const) {
      m.color.set(c);
      m.emissive.set(c);
      m.emissiveIntensity = 0.18;
    }
  }, [mats, pit.oldColor, pit.newColor]);

  if (pit.box < 0.5) return null;
  const { boxX, crewIn, wait, liftY, pitch } = pit;
  const holding = crewIn > 0.6 && pit.moving < 0.5;
  const crew: { key: string; pose: Pose }[] = [];
  const loose: React.ReactNode[] = [];
  const guns: React.ReactNode[] = [];
  const spotsAt: Record<string, V3> = {};
  const t = pit.time;

  CORNERS.forEach((c: CornerDef, i) => {
    const cp = pit.corners[i];
    const side = c.side;
    const hubY = hubYAt(c.hubX, liftY, pitch);
    const outer = c.trackZ + c.width / 2;
    const X0 = boxX + c.hubX;
    const halfW = c.width / 2;

    // Wheel gun + gunner (kneels at the hub, facing the car).
    const tip0 = gunTip(c, cp, hubY, boxX);
    const jit = cp.buzz * 0.004 * Math.sin(t * 95 + i);
    const tip: V3 = [tip0[0] + jit, tip0[1] + jit * 0.6, tip0[2]];
    guns.push(<WheelGun key={`gun${c.id}`} tip={tip} side={side} hubY={hubY} mats={{ body: mats.gunBody, steel: mats.steel, accent: mats.accent, hose: mats.hose }} />);
    const gRoot: V3 = [X0 + 0.14, 0, side * (outer + 0.62 + wait)];
    crew.push({
      key: `g${c.id}`,
      pose: {
        root: gRoot,
        yaw: yawToward(0, -side),
        pelvisY: lerp(0.93, 0.56, crewIn),
        lean: lerp(0.1, 0.4, crewIn),
        kneel: crewIn,
        hands: crewIn > 0.3 ? [add(tip, [0, 0.075, side * 0.15]), add(tip, [0, -0.11, side * 0.25])] : [null, null],
      },
    });
    spotsAt[`gun${c.id}`] = gRoot;

    // Old wheel + off-man (behind the wheel, pulls it off and carries it back).
    const W: V3 = cp.old ? [X0 + cp.old.dx, cp.old.y, side * (c.trackZ + cp.old.out)] : [c.hubX, hubY, side * c.trackZ];
    if (cp.old) {
      loose.push(
        <group key={`old${c.id}`} position={W} scale={[1, 1, side]}>
          <WheelRim width={c.width} front={c.front} stripe={mats.stripeOld} mats={mats} nut={cp.oldNut} shadows />
        </group>,
      );
    }
    const offHold = holding && (cp.old != null || cp.attached === "old");
    const oRoot: V3 = cp.old || offHold ? [W[0] - 0.42, 0, W[2] + side * (halfW + 0.4)] : [X0 - 0.42, 0, side * (outer + 0.4 + wait)];
    crew.push({
      key: `o${c.id}`,
      pose: {
        root: oRoot,
        yaw: offHold ? yawToward(W[0] - oRoot[0], W[2] - oRoot[2]) : yawToward(0, -side),
        pelvisY: lerp(0.93, 0.7, crewIn),
        lean: lerp(0.1, 0.5, crewIn),
        kneel: 0,
        hands: offHold ? [add(W, [-0.27, 0.03, side * (halfW - 0.01)]), add(W, [-0.1, 0.28, side * (halfW - 0.01)])] : [null, null],
      },
    });
    spotsAt[`off${c.id}`] = oRoot;

    // New wheel + on-man (ahead of the hub, slides it across and pushes it on).
    const N: V3 = cp.nu ? [X0 + cp.nu.dx, cp.nu.y, side * (c.trackZ + cp.nu.out)] : [c.hubX, hubY, side * c.trackZ];
    if (cp.nu) {
      loose.push(
        <group key={`new${c.id}`} position={N} scale={[1, 1, side]}>
          <WheelRim width={c.width} front={c.front} stripe={mats.stripeNew} mats={mats} nut={cp.newNut} shadows />
        </group>,
      );
    }
    const rel = cp.onRelease;
    const onHold = holding && rel < 0.5;
    const nRoot: V3 = [N[0] + 0.42 + rel * 0.15, 0, N[2] + side * (halfW + 0.4 + rel * 0.3)];
    const nRootWait: V3 = cp.nu ? nRoot : [X0 + 0.42, 0, side * (outer + 0.4 + wait + rel * 0.3)];
    crew.push({
      key: `n${c.id}`,
      pose: {
        root: cp.nu ? nRoot : nRootWait,
        yaw: onHold ? yawToward(N[0] - nRoot[0], N[2] - nRoot[2]) : yawToward(-0.3, -side),
        pelvisY: lerp(0.93, lerp(0.7, 0.86, rel), crewIn),
        lean: lerp(0.1, lerp(0.5, 0.2, rel), crewIn),
        kneel: 0,
        hands: onHold ? [add(N, [0.27, 0.03, side * (halfW - 0.01)]), add(N, [0.1, 0.28, side * (halfW - 0.01)])] : [null, null],
      },
    });
    spotsAt[`on${c.id}`] = cp.nu ? nRoot : nRootWait;
  });

  // Jacks: the car rides on them while lifted; the men pull the handles down to lift. After the
  // drop the front jack man swings his jack out of the car's path (pivot at the grip).
  const jackOut = wait * 0.8;
  const jacks = (
    [
      { j: PIT.frontJack, lift: pit.frontLift, dirX: 1, padY: 0.065, clear: pit.frontClear },
      { j: PIT.rearJack, lift: pit.rearLift, dirX: -1, padY: 0.24, clear: 0 },
    ] as const
  ).map(({ j, lift, dirX, padY, clear }, k) => {
    const o = boxX + dirX * jackOut;
    const carY = liftY + Math.tan(pitch) * j.headX;
    const headY = crewIn > 0.5 && clear < 0.05 ? padY + Math.max(0, carY) - 0.004 : padY - 0.02;
    const gripY = 0.98 - 0.3 * Math.max(0, Math.min(1, lift));
    const c = PIT.jackClear;
    const yaw = c.yaw * clear;
    const pivot: V3 = [o + j.gripX + c.dx * clear, 0, c.dz * clear];
    // Local coordinates relative to the pivot (the grip), rotated by yaw about Y.
    const toWorld = (v: V3): V3 => {
      const cs = Math.cos(yaw);
      const sn = Math.sin(yaw);
      return [pivot[0] + v[0] * cs + v[2] * sn, v[1], pivot[2] - v[0] * sn + v[2] * cs];
    };
    const head: V3 = [j.headX - j.gripX, headY, 0];
    const base: V3 = [j.baseX - j.gripX, 0.08, 0];
    const grip: V3 = [0, gripY, 0];
    const manRoot = toWorld([j.manX - j.gripX, 0, 0]);
    crew.push({
      key: `jack${k}`,
      pose: {
        root: manRoot,
        yaw: yawToward(-dirX, 0) + yaw,
        pelvisY: lerp(0.93, 0.84, crewIn),
        lean: lerp(0.1, 0.38, crewIn) + 0.12 * Math.sin(Math.PI * clear),
        kneel: 0,
        hands: crewIn > 0.3 ? [toWorld(add(grip, [0, 0, -0.16])), toWorld(add(grip, [0, 0, 0.16]))] : [null, null],
      },
    });
    if (k === 0) spotsAt.jack = manRoot;
    return (
      <group key={`jackgear${k}`} position={pivot} rotation={[0, yaw, 0]}>
        {[-0.17, 0.17].map((z) => (
          <mesh key={z} geometry={G().unitCyl} material={mats.rubber} position={[base[0], 0.05, z]} rotation={[Math.PI / 2, 0, 0]} scale={[0.05, 0.04, 0.05]} />
        ))}
        <Bar a={[base[0], 0.06, -0.17]} b={[base[0], 0.06, 0.17]} r={0.02} mat={mats.jack} />
        <Bar a={base} b={[head[0], headY - 0.035, 0]} r={0.024} mat={mats.jack} />
        <mesh material={mats.jackPad} position={[head[0], headY - 0.02, 0]} castShadow>
          <boxGeometry args={[0.1, 0.035, 0.44]} />
        </mesh>
        <Bar a={[base[0], 0.12, 0]} b={grip} r={0.021} mat={mats.jack} />
        <Bar a={add(grip, [0, 0, -0.22])} b={add(grip, [0, 0, 0.22])} r={0.019} mat={mats.hose} />
      </group>
    );
  });

  // Stabilisers at the sidepods and front-wing men at the endplates.
  for (const side of [1, -1]) {
    const sp = (x: number) => 0.6 + liftY + Math.tan(pitch) * x;
    crew.push({
      key: `stab${side}`,
      pose: {
        root: [boxX + 0.32, 0, side * (1.3 + wait)],
        yaw: yawToward(0, -side),
        pelvisY: lerp(0.93, 0.84, crewIn),
        lean: lerp(0.1, 0.62, crewIn),
        kneel: 0,
        hands: holding ? [[0.18, sp(0.18), side * 0.69], [0.46, sp(0.46), side * 0.69]] : [null, null],
      },
    });
    const ew = (x: number, y: number) => y + liftY + Math.tan(pitch) * x;
    crew.push({
      key: `wing${side}`,
      pose: {
        root: [boxX + 2.64, 0, side * (1.4 + wait)],
        yaw: yawToward(0, -side),
        pelvisY: lerp(0.93, 0.55, crewIn),
        lean: lerp(0.1, 0.32, crewIn),
        kneel: crewIn,
        hands: holding ? [[2.66, ew(2.66, 0.27), side * 0.96], [2.88, ew(2.88, 0.3), side * 0.96]] : [null, null],
      },
    });
  }

  // Highlight rings under the front-right crew as the voiceover names each role.
  const spotKey: Record<string, string> = { gun: "gunFR", off: "offFR", on: "onFR", jack: "jack" };
  const rings = pit.spots
    .filter((s) => s.since >= 0)
    .map((s) => {
      const at = spotsAt[spotKey[s.role]];
      if (!at) return null;
      const pop = Math.min(1, s.since / 0.16);
      const k = pop < 1 ? 0.6 + 0.55 * pop : 1 + 0.05 * Math.sin(s.since * 7);
      return (
        <group key={s.role} position={[at[0], 0.012, at[2]]} rotation={[-Math.PI / 2, 0, 0]} scale={[k, k, 1]}>
          <mesh geometry={G().ring} material={mats.ring} renderOrder={6} />
          <mesh geometry={G().disc} material={mats.ringFill} renderOrder={5} />
        </group>
      );
    });
  mats.ring.opacity = 0.95;
  mats.ringFill.opacity = light > 0.5 ? 0.16 : 0.24;

  // "Gun done" ticks pop above each wheel.
  const ticks = CORNERS.map((c, i) => {
    const since = pit.ticks[i];
    if (since < 0) return null;
    const pop = Math.min(1, since / 0.14);
    const s = 0.3 * (pop < 1 ? pop * 1.25 : 1 + 0.25 * Math.exp(-(since - 0.14) * 9) * Math.cos((since - 0.14) * 20));
    return <sprite key={c.id} material={mats.tick} position={[boxX + c.hubX, 1.1 + liftY, c.side * (c.trackZ + 0.15)]} scale={[s, s, 1]} renderOrder={12} />;
  });

  return (
    <group>
      {crew.map((m) => (
        <Mechanic key={m.key} pose={m.pose} mats={mats} />
      ))}
      {guns}
      {loose}
      {jacks}
      {rings}
      {ticks}
    </group>
  );
};
