import React, { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BRAND } from "../lib/theme";

/**
 * Animated aero streamlines: cyan for the flow over the wings/bodywork, red for the
 * accelerated underfloor (ground-effect) flow. Each stream is a faint guide line plus
 * streak particles travelling along it. The over-body streams bend with the DRS flap.
 */

type V3 = [number, number, number];
interface StreamDef {
  color: "cyan" | "red";
  closed: V3[];
  open?: V3[]; // shape when the DRS flap is open
  phase: number;
}

const topStream = (z: number, phase: number): StreamDef => {
  const front: V3[] = [
    [5.2, 0.34, z],
    [3.1, 0.32, z],
    [2.4, 0.52, z],
    [1.5, 0.76, z],
    [0.6, 0.95, z],
    [-0.1, 1.1, z],
    [-0.8, 1.13, z],
    [-1.6, 1.09, z],
    [-2.2, 1.12, z],
  ];
  return {
    color: "cyan",
    phase,
    closed: [...front, [-2.75, 1.32, z], [-3.6, 1.62, z], [-6.5, 1.9, z]],
    open: [...front, [-2.75, 1.16, z], [-3.6, 1.25, z], [-6.5, 1.36, z]],
  };
};

const wingStream = (z: number, phase: number): StreamDef => ({
  color: "cyan",
  phase,
  closed: [
    [5.2, 0.1, z],
    [3.15, 0.09, z],
    [2.75, 0.22, z],
    [2.45, 0.42, z * 1.05],
    [2.0, 0.66, z * 1.18],
    [1.6, 0.82, z * 1.25],
    [1.0, 0.78, z * 1.2],
    [0.2, 0.68, z * 1.1],
    [-0.8, 0.6, z],
    [-1.8, 0.68, z * 0.95],
    [-3, 0.8, z * 0.9],
    [-6.5, 0.9, z * 0.9],
  ],
});

// Keel streams pass under the plank; tunnel streams climb into the Venturi inlet, squeeze
// through the throat and rise out of the diffuser (lib/floorSpec.ts).
const floorStream = (z: number, phase: number): StreamDef =>
  Math.abs(z) < 0.3
    ? {
        color: "red",
        phase,
        closed: [
          [5.2, 0.05, z],
          [3.2, 0.045, z],
          [1.6, 0.032, z],
          [0.5, 0.026, z],
          [-0.8, 0.026, z],
          [-1.45, 0.03, z],
          [-1.9, 0.1, z],
          [-2.4, 0.24, z],
          [-3.2, 0.45, z],
          [-6.5, 0.72, z],
        ],
      }
    : {
        color: "red",
        phase,
        closed: [
          [5.2, 0.05, z],
          [3.2, 0.045, z],
          [2.2, 0.05, z * 0.95],
          [1.6, 0.1, z * 0.9],
          [1.2, 0.125, z * 0.88],
          [0.6, 0.085, z * 0.95],
          [0.0, 0.064, z],
          [-0.7, 0.071, z],
          [-1.3, 0.1, z * 0.92],
          [-1.9, 0.15, z * 0.72],
          [-2.4, 0.2, z * 0.62],
          [-3.2, 0.42, z * 0.6],
          [-6.5, 0.72, z * 0.6],
        ],
      };

const sideStream = (s: number, phase: number): StreamDef => ({
  color: "cyan",
  phase,
  closed: [
    [5.2, 0.42, 1.05 * s],
    [2.6, 0.42, 1.08 * s],
    [1.8, 0.45, 1.16 * s],
    [1.1, 0.42, 1.0 * s],
    [0.6, 0.36, 0.88 * s],
    [0.0, 0.27, 0.87 * s],
    [-0.7, 0.25, 0.72 * s],
    [-1.2, 0.27, 0.52 * s],
    [-1.8, 0.31, 0.46 * s],
    [-2.4, 0.4, 0.46 * s],
    [-3.2, 0.55, 0.52 * s],
    [-6.5, 0.7, 0.6 * s],
  ],
});

const STREAMS: StreamDef[] = [
  topStream(0, 0.0),
  topStream(0.17, 0.33),
  topStream(-0.17, 0.66),
  wingStream(0.45, 0.12),
  wingStream(-0.45, 0.62),
  wingStream(0.74, 0.41),
  wingStream(-0.74, 0.88),
  floorStream(0.16, 0.2),
  floorStream(-0.16, 0.7),
  floorStream(0.47, 0.45),
  floorStream(-0.47, 0.95),
  sideStream(1, 0.27),
  sideStream(-1, 0.77),
];

const PARTICLES_PER_STREAM = 9;
const STREAK_LENGTH = 0.32;
const STREAK_RADIUS = 0.016;

const blendPts = (a: V3[], b: V3[] | undefined, t: number): THREE.Vector3[] =>
  a.map((p, i) => {
    const q = b ? b[i] : p;
    return new THREE.Vector3(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t);
  });

export interface AirflowProps {
  opacity: number; // 0..1
  time: number; // seconds (speed-scaled)
  drsOpen: number; // 0..1
  themeMix: number; // 0 light .. 1 carbon
  floorDy?: number; // body offset (ride height / porpoising): the underfloor streams follow the floor
  floorFlat?: number; // 0..1 flatter 2026 floor: tunnel streams run lower
}

export const Airflow: React.FC<AirflowProps> = ({ opacity, time, drsOpen, themeMix, floorDy = 0, floorFlat = 0 }) => {
  const drsKey = Math.round(drsOpen * 40) / 40;
  const dyKey = Math.round(floorDy * 400) / 400;
  const flatKey = Math.round(floorFlat * 20) / 20;
  const curves = useMemo(
    () =>
      STREAMS.map((s) => {
        let pts = blendPts(s.closed, s.open, drsKey);
        if (s.color === "red") {
          // Under the floor (x -2.4 .. 1.6) the stream rides with the body and the tunnel depth.
          pts = pts.map((p) => {
            const w = Math.min(1, Math.max(0, Math.min((1.9 - p.x) / 0.6, (p.x + 2.9) / 0.6)));
            const lift = Math.max(0, p.y - 0.05) * (1 - (1 - 0.35) * flatKey * w);
            return new THREE.Vector3(p.x, (p.y > 0.05 ? 0.05 + lift : p.y) + dyKey * w, p.z);
          });
        }
        return new THREE.CatmullRomCurve3(pts, false, "centripetal");
      }),
    [drsKey, dyKey, flatKey],
  );
  const lineGeos = useMemo(() => curves.map((c) => new THREE.TubeGeometry(c, 180, 0.0055, 5, false)), [curves]);

  const mats = useMemo(() => {
    const mk = (color: string) => new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, toneMapped: false });
    return {
      cyanLine: mk(BRAND.airCyan),
      redLine: mk(BRAND.airRed),
      cyan: mk(BRAND.airCyan),
      red: mk(BRAND.airRed),
    };
  }, []);

  const streakGeo = useMemo(() => new THREE.SphereGeometry(1, 10, 6), []);
  const cyanCount = STREAMS.filter((s) => s.color === "cyan").length * PARTICLES_PER_STREAM;
  const redCount = STREAMS.filter((s) => s.color === "red").length * PARTICLES_PER_STREAM;
  const cyanRef = useRef<THREE.InstancedMesh>(null);
  const redRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    // On the light studio the flow reads as solid ink; on carbon it glows.
    const lineAlpha = (0.32 + 0.18 * themeMix) * opacity;
    mats.cyanLine.opacity = lineAlpha;
    mats.redLine.opacity = lineAlpha;
    mats.cyan.opacity = 0.95 * opacity;
    mats.red.opacity = 0.95 * opacity;
    const blending = themeMix > 0.5 ? THREE.AdditiveBlending : THREE.NormalBlending;
    Object.values(mats).forEach((m) => {
      if (m.blending !== blending) {
        m.blending = blending;
        m.needsUpdate = true;
      }
    });

    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const xAxis = new THREE.Vector3(1, 0, 0);
    const scale = new THREE.Vector3();
    let ci = 0;
    let ri = 0;
    STREAMS.forEach((s, si) => {
      const curve = curves[si];
      for (let k = 0; k < PARTICLES_PER_STREAM; k++) {
        const u = (((time * 0.3 + s.phase + k / PARTICLES_PER_STREAM) % 1) + 1) % 1;
        const pos = curve.getPointAt(u);
        const tan = curve.getTangentAt(u).normalize();
        q.setFromUnitVectors(xAxis, tan.multiplyScalar(-1));
        const fade = Math.sin(Math.PI * u) ** 0.6 * opacity;
        scale.set(STREAK_LENGTH * fade, STREAK_RADIUS * fade, STREAK_RADIUS * fade);
        m4.compose(pos, q, scale);
        if (s.color === "cyan") cyanRef.current?.setMatrixAt(ci++, m4);
        else redRef.current?.setMatrixAt(ri++, m4);
      }
    });
    if (cyanRef.current) cyanRef.current.instanceMatrix.needsUpdate = true;
    if (redRef.current) redRef.current.instanceMatrix.needsUpdate = true;
  }, [curves, time, opacity, themeMix, mats]);

  return (
    <group visible={opacity > 0.01}>
      {lineGeos.map((g, i) => (
        <mesh key={i} geometry={g} material={STREAMS[i].color === "cyan" ? mats.cyanLine : mats.redLine} renderOrder={2} />
      ))}
      <instancedMesh ref={cyanRef} args={[streakGeo, mats.cyan, cyanCount]} renderOrder={3} frustumCulled={false} />
      <instancedMesh ref={redRef} args={[streakGeo, mats.red, redCount]} renderOrder={3} frustumCulled={false} />
    </group>
  );
};
