import * as THREE from "three";
import { FLOOR, floorHalfWidth, roofY, tunnelOuterZ, tunnelSpeed, underY } from "../lib/floorSpec";

/**
 * Procedural ground-effect underbody (see lib/floorSpec.ts): the floor with its two Venturi
 * tunnels and diffuser, the inlet fences + diffuser strakes, and the strip that carries the
 * glowing tunnel flow. Every geometry has one morph target: the flatter 2026 floor
 * (FLOOR.FLAT_DEPTH), so `morphTargetInfluences[0]` flattens the tunnels on screen.
 */

type PosFn = (depth: number) => number[];

/** Builds an indexed geometry for depth 1 with a morph target for the flat floor. */
const withFlatMorph = (positions: PosFn, index: number[], extra?: (g: THREE.BufferGeometry) => void) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions(1), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const flat = new THREE.BufferGeometry();
  flat.setAttribute("position", new THREE.Float32BufferAttribute(positions(FLOOR.FLAT_DEPTH), 3));
  flat.setIndex(index);
  flat.computeVertexNormals();
  g.morphAttributes.position = [flat.getAttribute("position")];
  g.morphAttributes.normal = [flat.getAttribute("normal")];
  g.morphTargetsRelative = false;
  extra?.(g);
  g.computeBoundingSphere();
  return g;
};

const NX = 150; // stations front -> rear
const NV = 76; // across the floor

const xAt = (i: number) => FLOOR.frontX + (FLOOR.diffuserX - FLOOR.frontX) * (i / (NX - 1));

/** Floor solid: underside heightfield + top surface + side / front / rear walls. */
export const buildFloorGeometry = () => {
  const index: number[] = [];
  // Vertex blocks: 0 bottom grid, 1 top grid, 2 side walls (2 x NX x 2), 3 front/rear walls (2 x NV x 2).
  const nGrid = NX * NV;
  const bot = (i: number, j: number) => i * NV + j;
  const top = (i: number, j: number) => nGrid + i * NV + j;
  for (let i = 0; i < NX - 1; i++) {
    for (let j = 0; j < NV - 1; j++) {
      // Bottom faces down, top faces up (see winding notes in the commit).
      index.push(bot(i, j), bot(i, j + 1), bot(i + 1, j), bot(i + 1, j), bot(i, j + 1), bot(i + 1, j + 1));
      index.push(top(i, j), top(i + 1, j), top(i, j + 1), top(i + 1, j), top(i + 1, j + 1), top(i, j + 1));
    }
  }
  const sideBase = 2 * nGrid;
  // Side walls: for edge e (0: z = -W, 1: z = +W), vertices (i, bottom/top).
  const side = (e: number, i: number, k: number) => sideBase + (e * NX + i) * 2 + k;
  for (let i = 0; i < NX - 1; i++) {
    const [b0, t0, b1, t1] = [side(1, i, 0), side(1, i, 1), side(1, i + 1, 0), side(1, i + 1, 1)];
    index.push(b0, t0, b1, t0, t1, b1); // +z outward
    const [c0, u0, c1, u1] = [side(0, i, 0), side(0, i, 1), side(0, i + 1, 0), side(0, i + 1, 1)];
    index.push(c0, c1, u0, u0, c1, u1); // -z outward
  }
  const endBase = sideBase + 2 * NX * 2;
  const end = (e: number, j: number, k: number) => endBase + (e * NV + j) * 2 + k;
  for (let j = 0; j < NV - 1; j++) {
    const [b0, t0, b1, t1] = [end(0, j, 0), end(0, j, 1), end(0, j + 1, 0), end(0, j + 1, 1)];
    index.push(b0, t0, b1, t0, t1, b1); // front: +x outward
    const [c0, u0, c1, u1] = [end(1, j, 0), end(1, j, 1), end(1, j + 1, 0), end(1, j + 1, 1)];
    index.push(c0, c1, u0, u0, c1, u1); // rear: -x outward
  }

  const positions: PosFn = (depth) => {
    const p: number[] = [];
    const zAt = (i: number, j: number) => (-1 + (2 * j) / (NV - 1)) * floorHalfWidth(xAt(i));
    const yb = (i: number, j: number) => underY(xAt(i), zAt(i, j), depth);
    const yt = (i: number, j: number) => Math.max(FLOOR.topY, yb(i, j) + 0.018);
    for (let i = 0; i < NX; i++) for (let j = 0; j < NV; j++) p.push(xAt(i), yb(i, j), zAt(i, j));
    for (let i = 0; i < NX; i++) for (let j = 0; j < NV; j++) p.push(xAt(i), yt(i, j), zAt(i, j));
    for (let e = 0; e < 2; e++) {
      const j = e === 0 ? 0 : NV - 1;
      for (let i = 0; i < NX; i++) {
        p.push(xAt(i), yb(i, j), zAt(i, j));
        p.push(xAt(i), yt(i, j), zAt(i, j));
      }
    }
    for (let e = 0; e < 2; e++) {
      const i = e === 0 ? 0 : NX - 1;
      for (let j = 0; j < NV; j++) {
        p.push(xAt(i), yb(i, j), zAt(i, j));
        p.push(xAt(i), yt(i, j), zAt(i, j));
      }
    }
    return p;
  };
  return withFlatMorph(positions, index);
};

/**
 * Vertical fences: curved inlet fences at the tunnel mouths + diffuser strakes. Each runs from
 * the floor's bottom plane up to the tunnel roof (both sides of the car).
 */
export const buildFenceGeometry = () => {
  type Fence = { x0: number; x1: number; z: (x: number) => number };
  const fences: Fence[] = [];
  for (const z0 of [0.29, 0.4, 0.51]) fences.push({ x0: 1.38, x1: 0.5, z: (x) => z0 + 0.13 * ((x - 0.5) / 0.88) });
  for (const z0 of [0.27, 0.36]) fences.push({ x0: -1.5, x1: -2.33, z: () => z0 });
  const N = 40;
  const index: number[] = [];
  let v = 0;
  const quads = fences.length * 2;
  for (let q = 0; q < quads; q++) {
    for (let i = 0; i < N - 1; i++) {
      const a = v + i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    v += N * 2;
  }
  const positions: PosFn = (depth) => {
    const p: number[] = [];
    for (const s of [1, -1]) {
      for (const f of fences) {
        for (let i = 0; i < N; i++) {
          const x = f.x0 + (f.x1 - f.x0) * (i / (N - 1));
          const z = s * Math.min(f.z(x), tunnelOuterZ(x) - 0.02);
          p.push(x, FLOOR.bottomY - 0.002, z);
          p.push(x, Math.max(FLOOR.bottomY + 0.004, underY(x, z, depth) - 0.002), z);
        }
      }
    }
    return p;
  };
  return withFlatMorph(positions, index);
};

/**
 * Strip under each tunnel roof (4 mm below it) that carries the glowing flow. Attributes:
 * aFlow = travel time from the inlet (so streaks speed up through the throat), aSpeed =
 * relative air speed (1 at the throat), aLane = 0..1 across the tunnel, aLift = roof lift above
 * the floor plane at depth 1 (the shader flattens it: y += aLift * (uDepth - 1)).
 */
export const buildTunnelGlowGeometry = () => {
  const NXG = 130;
  const NU = 14;
  const x0 = 1.36;
  const x1 = FLOOR.diffuserX + 0.02;
  const xs = Array.from({ length: NXG }, (_, i) => x0 + (x1 - x0) * (i / (NXG - 1)));
  const flow: number[] = [0];
  for (let i = 1; i < NXG; i++) {
    const dx = Math.abs(xs[i] - xs[i - 1]);
    flow.push(flow[i - 1] + dx / Math.max(0.15, tunnelSpeed((xs[i] + xs[i - 1]) / 2)));
  }
  const index: number[] = [];
  const pos: number[] = [];
  const aFlow: number[] = [];
  const aSpeed: number[] = [];
  const aLane: number[] = [];
  const aLift: number[] = [];
  let base = 0;
  for (const s of [1, -1]) {
    for (let i = 0; i < NXG - 1; i++) {
      for (let j = 0; j < NU - 1; j++) {
        const a = base + i * NU + j;
        const b = a + NU;
        index.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    xs.forEach((x, i) => {
      const za = FLOOR.tunnelInnerZ + 0.03;
      const zb = tunnelOuterZ(x) - 0.03;
      for (let j = 0; j < NU; j++) {
        const z = s * (za + (zb - za) * (j / (NU - 1)));
        const y = underY(x, z, 1);
        pos.push(x, y - 0.004, z);
        aLift.push(y - FLOOR.bottomY);
        aFlow.push(flow[i]);
        aSpeed.push(tunnelSpeed(x));
        aLane.push(j / (NU - 1));
      }
    });
    base += NXG * NU;
  }
  // Vertical ribbon along each tunnel's roof centre line: seen from the side (X-ray) it draws
  // the Venturi profile (high inlet, low throat, rising diffuser) as a glowing line.
  for (const s of [1, -1]) {
    for (let i = 0; i < NXG - 1; i++) {
      const a = base + i * 2;
      index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
    xs.forEach((x, i) => {
      const z = s * ((FLOOR.tunnelInnerZ + tunnelOuterZ(x)) / 2);
      const y = underY(x, z, 1);
      for (const dy of [-0.016, 0.0]) {
        pos.push(x, y - 0.004 + dy, z);
        aLift.push(y - FLOOR.bottomY);
        aFlow.push(flow[i]);
        aSpeed.push(tunnelSpeed(x));
        aLane.push(0.5);
      }
    });
    base += NXG * 2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aFlow", new THREE.Float32BufferAttribute(aFlow, 1));
  g.setAttribute("aSpeed", new THREE.Float32BufferAttribute(aSpeed, 1));
  g.setAttribute("aLane", new THREE.Float32BufferAttribute(aLane, 1));
  g.setAttribute("aLift", new THREE.Float32BufferAttribute(aLift, 1));
  g.setIndex(index);
  g.computeBoundingSphere();
  return g;
};

/** Tunnel roof height used by the underfloor airflow streams (y at station x, tunnel centre). */
export const tunnelStreamY = (x: number) => (roofY(x) + FLOOR.bottomY) / 2;
