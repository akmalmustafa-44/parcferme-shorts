import React, { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FLOOR, floorHalfWidth, tunnelCentreZ, tunnelHalfZ, tunnelSpeed, type SparkEvents } from "../lib/floorSpec";

/**
 * Ground-effect visual layer (episode 6+): glowing flow inside the Venturi tunnels, the
 * low-pressure field on the track under the floor, downforce arrows, sparks from the titanium
 * skids and a ride-height gauge. All of it is a pure function of the props (frame-derived).
 */

// ---------------------------------------------------------------------------------------
// Tunnel flow glow (drawn on the strip from three/underbody.ts, inside the car's body group).
// ---------------------------------------------------------------------------------------

export const makeTunnelGlowMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uStall: { value: 0 },
      uDepth: { value: 1 },
      uLight: { value: 0 },
      uColor: { value: new THREE.Color("#22D3FF") },
      uHot: { value: new THREE.Color("#E9FDFF") },
      uStallColor: { value: new THREE.Color("#FF3B30") },
    },
    vertexShader: /* glsl */ `
      attribute float aFlow;
      attribute float aSpeed;
      attribute float aLane;
      attribute float aLift;
      uniform float uDepth;
      varying float vFlow;
      varying float vSpeed;
      varying float vLane;
      void main() {
        vec3 p = position;
        p.y += aLift * (uDepth - 1.0);
        vFlow = aFlow;
        vSpeed = aSpeed;
        vLane = aLane;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uStall;
      uniform float uLight;
      uniform vec3 uColor;
      uniform vec3 uHot;
      uniform vec3 uStallColor;
      varying float vFlow;
      varying float vSpeed;
      varying float vLane;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        float lanes = 5.0;
        float lane = floor(vLane * lanes);
        float ph = vFlow * 2.2 - uTime * 2.2 + hash(lane + 1.0) * 3.0;
        float s = fract(ph);
        float dash = smoothstep(0.0, 0.025, s) * pow(1.0 - smoothstep(0.025, 0.62, s), 1.6);
        float laneMid = 1.0 - abs(fract(vLane * lanes) - 0.5) * 2.0;
        dash *= smoothstep(0.35, 0.9, laneMid);
        float edge = smoothstep(0.0, 0.12, vLane) * (1.0 - smoothstep(0.88, 1.0, vLane));
        float spd = clamp(vSpeed, 0.0, 1.0);
        // Stalled flow: streaks break up into flickering, slow, separated patches.
        float n = hash(floor(vFlow * 7.0) * 3.1 + lane * 17.0 + floor(uTime * 13.0));
        float broken = mix(1.0, step(0.62, n) * 0.9, uStall);
        float base = (0.16 + 0.34 * spd) * (1.0 - 0.6 * uStall);
        float a = (base + dash * (0.55 + 0.6 * spd) * broken) * edge * uOpacity;
        vec3 col = mix(uColor, uHot, clamp((spd - 0.55) * 1.8, 0.0, 1.0) * dash);
        col = mix(col, uStallColor, uStall);
        if (uLight > 0.5) col *= 0.72;
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

export interface TunnelLook {
  opacity: number;
  time: number;
  stall: number;
  depth: number;
  light: number; // 1 = light studio
  xray: number; // > 0.5: drawn through the (solid) floor so the tunnels read from above
}

export const updateTunnelGlow = (mat: THREE.ShaderMaterial, look: TunnelLook) => {
  mat.uniforms.uTime.value = look.time;
  mat.uniforms.uOpacity.value = look.opacity * (1 + 0.6 * look.xray);
  mat.uniforms.uStall.value = look.stall;
  mat.uniforms.uDepth.value = look.depth;
  mat.uniforms.uLight.value = look.light;
  const blending = look.light > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending;
  const depthTest = look.xray < 0.5;
  if (mat.blending !== blending || mat.depthTest !== depthTest) {
    mat.blending = blending;
    mat.depthTest = depthTest;
    mat.needsUpdate = true;
  }
};

// ---------------------------------------------------------------------------------------
// Low-pressure field on the track under the floor.
// ---------------------------------------------------------------------------------------

const PF = { x0: -3.3, x1: 2.5, hz: 1.7, nx: 180, nz: 100 };

/** Suction strength 0..1 at a ground point for a tunnel depth (1 = 2022 floor). */
const suctionAt = (x: number, z: number, depth: number) => {
  const az = Math.abs(z);
  const inFloor = x <= FLOOR.frontX && x >= FLOOR.diffuserX;
  const w = inFloor ? floorHalfWidth(Math.min(FLOOR.frontX, Math.max(FLOOR.diffuserX, x))) : 0;
  // Outside the footprint the low pressure fades over ~0.25 m.
  const dz = Math.max(0, az - w);
  const dx = x > FLOOR.frontX ? x - FLOOR.frontX : x < FLOOR.diffuserX ? FLOOR.diffuserX - x : 0;
  const fall = Math.exp(-Math.hypot(dx, dz) / 0.38);
  const xc = Math.min(FLOOR.frontX, Math.max(FLOOR.diffuserX, x));
  const v = Math.min(1.15, tunnelSpeed(xc, Math.max(0.3, depth)));
  const tz = Math.abs(az - tunnelCentreZ(xc)) / Math.max(0.05, tunnelHalfZ(xc));
  const tunnel = Math.exp(-tz * tz * 1.6);
  const keel = az < FLOOR.keelZ + 0.05 ? 0.55 : 0.35;
  const core = Math.max(tunnel, keel) * (0.25 + 0.75 * v ** 1.6);
  // A soft halo leaks out beyond the floor edges so the suction reads from outside the car.
  const halo = (0.3 + 0.45 * v) * fall * (inFloor && dz === 0 ? 0.6 : 1);
  return Math.min(1, Math.max(core * fall, halo) * (0.55 + 0.45 * depth));
};

const buildPressureGeometry = () => {
  const g = new THREE.PlaneGeometry(PF.x1 - PF.x0, PF.hz * 2, PF.nx - 1, PF.nz - 1);
  g.rotateX(-Math.PI / 2);
  g.translate((PF.x0 + PF.x1) / 2, 0, 0);
  const pos = g.getAttribute("position");
  const p1: number[] = [];
  const pf: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    p1.push(suctionAt(x, z, 1));
    pf.push(suctionAt(x, z, FLOOR.FLAT_DEPTH));
  }
  g.setAttribute("aP1", new THREE.Float32BufferAttribute(p1, 1));
  g.setAttribute("aPf", new THREE.Float32BufferAttribute(pf, 1));
  return g;
};

const makePressureMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStrength: { value: 0 },
      uStall: { value: 0 },
      uFlat: { value: 0 },
      uColor: { value: new THREE.Color("#3AA0FF") },
      uDeep: { value: new THREE.Color("#1D5BFF") },
    },
    vertexShader: /* glsl */ `
      attribute float aP1;
      attribute float aPf;
      uniform float uFlat;
      varying float vP;
      varying vec2 vXZ;
      void main() {
        vP = mix(aP1, aPf, uFlat);
        vXZ = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uStrength;
      uniform float uStall;
      uniform vec3 uColor;
      uniform vec3 uDeep;
      varying float vP;
      varying vec2 vXZ;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      void main() {
        float p = vP;
        // Isobars that keep contracting towards the throat: the "suction".
        float f = fract(p * 4.5 - uTime * 0.55);
        float line = smoothstep(0.80, 0.92, f) * (1.0 - smoothstep(0.92, 1.0, f));
        float n = hash(floor(vXZ.x * 5.0) * 7.3 + floor(vXZ.y * 5.0) * 13.1 + floor(uTime * 11.0));
        float stall = mix(1.0, 0.18 + 0.55 * step(0.55, n), uStall);
        float a = uStrength * stall * (p * 0.55 + line * (0.25 + 0.75 * p) * 0.8);
        vec3 col = mix(uColor, uDeep, smoothstep(0.2, 0.9, p));
        gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

export const PressureField: React.FC<{ strength: number; stall: number; flat: number; time: number; light: number }> = ({
  strength,
  stall,
  flat,
  time,
  light,
}) => {
  const geo = useMemo(buildPressureGeometry, []);
  const mat = useMemo(makePressureMaterial, []);
  useLayoutEffect(() => {
    mat.uniforms.uTime.value = time;
    mat.uniforms.uStrength.value = strength * (light > 0.5 ? 1.35 : 1.0);
    mat.uniforms.uStall.value = stall;
    mat.uniforms.uFlat.value = flat;
    const blending = light > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending;
    mat.uniforms.uColor.value.set(light > 0.5 ? "#2F86F6" : "#3AA0FF");
    mat.uniforms.uDeep.value.set(light > 0.5 ? "#0B43C9" : "#2266FF");
    if (mat.blending !== blending) {
      mat.blending = blending;
      mat.needsUpdate = true;
    }
  }, [mat, strength, stall, flat, time, light]);
  if (strength < 0.005) return null;
  return <mesh geometry={geo} material={mat} position={[0, 0.0045, 0]} renderOrder={4} />;
};

// ---------------------------------------------------------------------------------------
// Downforce arrows pressing the car into the track.
// ---------------------------------------------------------------------------------------

const ARROWS: { x: number; tipY: number }[] = [
  { x: 2.05, tipY: 0.78 },
  { x: 1.05, tipY: 1.0 },
  { x: 0.0, tipY: 1.18 },
  { x: -1.0, tipY: 1.16 },
  { x: -1.95, tipY: 1.3 },
];

export const DownforceArrows: React.FC<{
  amount: number; // 0..1 visibility
  strength: number; // size / push multiplier (~0.6 .. 1.5)
  sinceOn: number; // seconds since they appeared (slam-in)
  time: number;
  bodyY: number;
  light: number;
}> = ({ amount, strength, sinceOn, time, bodyY, light }) => {
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#E10600", transparent: true, depthWrite: false, toneMapped: false }),
    [],
  );
  const shaft = useMemo(() => new THREE.CylinderGeometry(0.045, 0.045, 1, 16), []);
  const head = useMemo(() => new THREE.ConeGeometry(0.14, 0.26, 24), []);
  useLayoutEffect(() => {
    mat.opacity = 0.93 * Math.min(1, amount * 1.4);
    mat.color.set(light > 0.5 ? "#E10600" : "#FF2A1F");
  }, [mat, amount, light]);
  if (amount < 0.01) return null;
  // Slam in from above with an overshoot, then keep pushing in a staggered rhythm.
  const slam = sinceOn < 0 ? 1 : 1 - Math.exp(-sinceOn * 9) * Math.cos(sinceOn * 14);
  const s = 0.95 + 0.45 * strength;
  return (
    <group>
      {ARROWS.map((a, i) => {
        const push = 0.05 * Math.max(0, Math.sin(time * 9 - i * 0.9)) * strength;
        const drop = (1 - slam) * 1.4;
        const tip = a.tipY + bodyY + 0.06 - push + drop;
        const shaftLen = 0.5 * s;
        return (
          <group key={i} position={[a.x, tip, 0]} scale={[s, s, s]}>
            <mesh geometry={head} material={mat} position={[0, 0.12, 0]} rotation={[Math.PI, 0, 0]} />
            <mesh geometry={shaft} material={mat} position={[0, 0.24 + shaftLen / (2 * s), 0]} scale={[1, shaftLen / s, 1]} />
          </group>
        );
      })}
    </group>
  );
};

// ---------------------------------------------------------------------------------------
// Sparks from the titanium skids.
// ---------------------------------------------------------------------------------------

const MAX_SPARKS = 420;
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

interface Spark {
  born: number;
  seed: number;
}

const liveSparks = (ev: SparkEvents, t: number): Spark[] => {
  const out: Spark[] = [];
  const maxLife = 0.7;
  ev.contacts.forEach((c, ci) => {
    if (t < c || t > c + maxLife + 0.1) return;
    for (let k = 0; k < 80; k++) {
      const born = c + hash(ci * 97 + k) * 0.06;
      if (born <= t) out.push({ born, seed: ci * 1000 + k });
    }
  });
  const RATE = 260;
  ev.streams.forEach(([s0, s1], si) => {
    const from = Math.max(s0, t - maxLife);
    const to = Math.min(s1, t);
    if (to <= from) return;
    for (let i = Math.floor((from - s0) * RATE); i <= Math.ceil((to - s0) * RATE); i++) {
      const born = s0 + i / RATE;
      if (born > t || born < s0 || born > s1) continue;
      // Bursty showers: the plank bottoms out over bumps, not at a steady rate.
      const dens = 0.25 + 0.75 * Math.max(0, Math.sin(born * 9.1 + si) * Math.sin(born * 3.7 + 1.3));
      if (hash(i * 7 + si * 131) > dens) continue;
      out.push({ born, seed: 50000 + si * 20000 + i });
    }
  });
  return out.slice(-MAX_SPARKS);
};

export const Sparks: React.FC<{ events: SparkEvents; time: number; bodyY: number; light: number }> = ({
  events,
  time,
  bodyY,
  light,
}) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const lightRef = useRef<THREE.PointLight>(null);
  const geo = useMemo(() => {
    const g = new THREE.BoxGeometry(1, 1, 1);
    g.translate(0.5, 0, 0); // streak extends from the head backwards along -velocity
    return g;
  }, []);
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#ffffff",
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const blending = light > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending;
    if (mat.blending !== blending) {
      mat.blending = blending;
      mat.needsUpdate = true;
    }
    const sparks = liveSparks(events, time);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const dir = new THREE.Vector3();
    const xAxis = new THREE.Vector3(1, 0, 0);
    const col = new THREE.Color();
    let n = 0;
    let young = 0;
    for (const sp of sparks) {
      const h = (k: number) => hash(sp.seed * 13 + k);
      const life = 0.26 + 0.38 * h(4);
      const age = time - sp.born;
      if (age < 0 || age > life) continue;
      const skid = FLOOR.skidsX[Math.floor(h(1) * FLOOR.skidsX.length) % FLOOR.skidsX.length];
      const x0 = skid + (h(2) - 0.5) * 0.12;
      const z0 = (h(3) - 0.5) * 0.22;
      let vx = -(5 + 10 * h(5));
      let vy = 0.5 + 2.4 * h(6);
      const vz = (h(7) - 0.5) * 3.2;
      // Ballistic with one damped bounce on the track.
      const tHit = (2 * vy) / 9.81;
      let x: number;
      let y: number;
      if (age < tHit) {
        x = x0 + vx * age;
        y = vy * age - 4.905 * age * age;
      } else {
        const a2 = age - tHit;
        x = x0 + vx * tHit + vx * 0.55 * a2;
        const vy2 = vy * 0.3;
        y = Math.max(0, vy2 * a2 - 4.905 * a2 * a2);
        vx *= 0.55;
        vy = vy2 - 9.81 * a2;
      }
      const vyNow = age < tHit ? vy - 9.81 * age : vy;
      const z = z0 + vz * age;
      dir.set(vx, vyNow, vz);
      const speed = dir.length();
      dir.normalize();
      q.setFromUnitVectors(xAxis, dir.clone().multiplyScalar(-1));
      const k = age / life;
      const len = Math.min(0.7, speed * 0.036) * (1 - 0.4 * k);
      const r = 0.0085 * (1 - 0.5 * k);
      m4.compose(new THREE.Vector3(x, y + 0.004, z), q, new THREE.Vector3(len, r, r));
      mesh.setMatrixAt(n, m4);
      // White-hot -> orange -> deep red as it cools.
      if (k < 0.25) col.setRGB(1, 0.95 - k * 0.6, 0.75 - k * 2.2);
      else col.setRGB(1, Math.max(0.18, 0.8 - (k - 0.25) * 1.1), Math.max(0.02, 0.2 - k * 0.2));
      const fade = 1 - k * k;
      col.multiplyScalar((light > 0.5 ? 1.0 : 2.0) * fade);
      mesh.setColorAt(n, col);
      if (age < 0.12) young++;
      n++;
      if (n >= MAX_SPARKS) break;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (lightRef.current) lightRef.current.intensity = Math.min(3.5, young * 0.07) * (light > 0.5 ? 0.5 : 1);
  }, [events, time, bodyY, light, mat]);

  return (
    <group>
      <instancedMesh ref={ref} args={[geo, mat, MAX_SPARKS]} frustumCulled={false} renderOrder={6} />
      <pointLight ref={lightRef} color="#FF8A2A" intensity={0} distance={3.2} decay={2} position={[-0.6, 0.06, 0]} />
    </group>
  );
};

// ---------------------------------------------------------------------------------------
// Ride-height gauge: a measuring bracket between the track and the floor's edge.
// ---------------------------------------------------------------------------------------

export const RideGauge: React.FC<{ amount: number; floorY: number; light: number; side: number }> = ({
  amount,
  floorY,
  light,
  side,
}) => {
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#14C8FF", transparent: true, depthWrite: false, toneMapped: false }),
    [],
  );
  useLayoutEffect(() => {
    mat.opacity = Math.min(1, amount * 1.3);
    mat.color.set(light > 0.5 ? "#0A6FD6" : "#22D3FF");
  }, [mat, amount, light]);
  if (amount < 0.01) return null;
  const x = 0.3;
  const z = side * (floorHalfWidth(x) + 0.05);
  const h = Math.max(0.004, floorY);
  const grow = Math.min(1, amount * 1.2);
  return (
    <group position={[x, 0, z]}>
      <mesh material={mat} position={[0, h / 2, 0]} scale={[0.02, h * grow, 0.02]}>
        <boxGeometry args={[1, 1, 1]} />
      </mesh>
      <mesh material={mat} position={[0, 0.004, 0]} scale={[0.5 * grow, 0.01, 0.02]}>
        <boxGeometry args={[1, 1, 1]} />
      </mesh>
      <mesh material={mat} position={[0, h, 0]} scale={[0.5 * grow, 0.01, 0.02]}>
        <boxGeometry args={[1, 1, 1]} />
      </mesh>
    </group>
  );
};
