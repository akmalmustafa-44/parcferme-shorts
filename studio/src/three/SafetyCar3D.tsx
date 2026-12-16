import React, { useMemo } from "react";
import * as THREE from "three";
import { SC } from "../lib/trackSpec";
import { loftGeometry, tireGeometry, type Section } from "./geometry";
import { makeContactShadowTexture, makeRadialTexture } from "./textures";

/**
 * Original safety car (episode 8+): a generic front-engined GT coupe in silver with a brand-red
 * stripe and canvas "SAFETY CAR" decals, and a roof light bar whose amber lamps alternate left /
 * right (~3 Hz) with additive halos. Not modelled on any real car. +X = forward, metres, the
 * body centred on its own origin (x = 0 midway between the axles); `lights` 0..1 fades the bar.
 */

/** Upper body: shoulders sit over the wheels like fenders (the lower body is narrower). */
const BODY: Section[] = [
  { x: 2.36, hw: 0.6, yTop: 0.56, yBot: 0.22, nTop: 2.2, nBot: 3 },
  { x: 2.2, hw: 0.86, yTop: 0.72, yBot: 0.16, nTop: 2.6, nBot: 4 },
  { x: 1.9, hw: 0.94, yTop: 0.8, yBot: 0.44, nTop: 3.0, nBot: 3 },
  { x: 1.45, hw: 0.96, yTop: 0.83, yBot: 0.5, nTop: 3.2, nBot: 3 },
  { x: 0.9, hw: 0.96, yTop: 0.86, yBot: 0.5, nTop: 3.4, nBot: 3 },
  { x: 0.0, hw: 0.95, yTop: 0.86, yBot: 0.5, nTop: 3.4, nBot: 3 },
  { x: -0.9, hw: 0.97, yTop: 0.88, yBot: 0.5, nTop: 3.4, nBot: 3 },
  { x: -1.45, hw: 0.97, yTop: 0.9, yBot: 0.5, nTop: 3.2, nBot: 3 },
  { x: -1.95, hw: 0.93, yTop: 0.9, yBot: 0.44, nTop: 3.0, nBot: 3 },
  { x: -2.2, hw: 0.84, yTop: 0.86, yBot: 0.22, nTop: 2.6, nBot: 4 },
  { x: -2.32, hw: 0.6, yTop: 0.72, yBot: 0.3, nTop: 2.2, nBot: 3 },
];

/** Lower body / floor pan between the wheels. */
const LOWER: Section[] = [
  { x: 2.28, hw: 0.68, yTop: 0.52, yBot: 0.14, nTop: 4, nBot: 4 },
  { x: 0.0, hw: 0.74, yTop: 0.56, yBot: 0.13, nTop: 4, nBot: 5 },
  { x: -2.26, hw: 0.68, yTop: 0.56, yBot: 0.16, nTop: 4, nBot: 4 },
];

/** Greenhouse (cabin): windscreen from x 0.75 back to the fastback at -1.7. */
const CABIN: Section[] = [
  { x: 0.82, hw: 0.7, yTop: 0.84, yBot: 0.78, nTop: 2.6, nBot: 6 },
  { x: 0.35, hw: 0.72, yTop: 1.2, yBot: 0.78, nTop: 3.0, nBot: 6 },
  { x: -0.15, hw: 0.7, yTop: 1.31, yBot: 0.78, nTop: 3.2, nBot: 6 },
  { x: -0.75, hw: 0.68, yTop: 1.27, yBot: 0.78, nTop: 3.0, nBot: 6 },
  { x: -1.35, hw: 0.64, yTop: 1.06, yBot: 0.8, nTop: 2.6, nBot: 6 },
  { x: -1.85, hw: 0.56, yTop: 0.9, yBot: 0.82, nTop: 2.4, nBot: 6 },
];

const makeDecal = (text: string, flip: boolean) => {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 160;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 1024, 160);
    ctx.save();
    if (flip) {
      ctx.translate(1024, 0);
      ctx.scale(-1, 1);
    }
    ctx.fillStyle = "#E10600";
    ctx.beginPath();
    ctx.moveTo(30, 18);
    ctx.lineTo(994, 18);
    ctx.lineTo(964, 142);
    ctx.lineTo(0, 142);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "italic 900 104px 'Titillium Web', 'Inter', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 512, 84, 900);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

const WHEEL_X = [1.45, -1.42];
const WHEEL_Z = 0.86;
const R = 0.35;

export interface SafetyCarLook {
  /** 0 off .. 1 lamps running. */
  lights: number;
  /** Global seconds (drives the alternating flash). */
  time: number;
  /** Cumulative wheel angle (radians). */
  wheelAngle: number;
  contactShadowOpacity?: number;
  /** 0 light studio .. 1 carbon (glows stronger on carbon). */
  themeMix: number;
}

export const SafetyCar3D: React.FC<{ look: SafetyCarLook }> = ({ look }) => {
  const res = useMemo(() => {
    const body = loftGeometry(BODY, { radial: 56, perSegment: 8 });
    const lower = loftGeometry(LOWER, { radial: 32, perSegment: 6 });
    const cabin = loftGeometry(CABIN, { radial: 48, perSegment: 8 });
    const tyre = tireGeometry(R, 0.24, 0.27);
    const radial = makeRadialTexture();
    const shadow = makeContactShadowTexture();
    const decalR = makeDecal("SAFETY CAR", false);
    const decalL = makeDecal("SAFETY CAR", true);
    const decalTop = makeDecal("SAFETY CAR", false);
    const sprite = () =>
      new THREE.SpriteMaterial({
        map: radial,
        color: SC.amber,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
    const glow = () =>
      new THREE.MeshBasicMaterial({
        map: radial,
        color: SC.amber,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
    return {
      body,
      lower,
      cabin,
      tyre,
      shadow,
      mats: {
        paint: new THREE.MeshPhysicalMaterial({ color: "#C9CDD3", metalness: 0.75, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 }),
        glass: new THREE.MeshPhysicalMaterial({ color: "#0D1117", metalness: 0.4, roughness: 0.08, clearcoat: 1 }),
        black: new THREE.MeshStandardMaterial({ color: "#0E0F12", roughness: 0.6, metalness: 0.2 }),
        rubber: new THREE.MeshStandardMaterial({ color: "#16171A", roughness: 0.85 }),
        rim: new THREE.MeshStandardMaterial({ color: "#2A2D33", metalness: 0.85, roughness: 0.3 }),
        stripe: new THREE.MeshStandardMaterial({ color: "#E10600", roughness: 0.45, metalness: 0.2 }),
        head: new THREE.MeshBasicMaterial({ color: "#EAF4FF", toneMapped: false }),
        tail: new THREE.MeshBasicMaterial({ color: "#FF2020", toneMapped: false }),
        decalR: new THREE.MeshStandardMaterial({ map: decalR, transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
        decalL: new THREE.MeshStandardMaterial({ map: decalL, transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
        decalTop: new THREE.MeshStandardMaterial({ map: decalTop, transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
        lampL: new THREE.MeshBasicMaterial({ color: SC.amber, toneMapped: false }),
        lampR: new THREE.MeshBasicMaterial({ color: SC.amber, toneMapped: false }),
        lens: new THREE.MeshPhysicalMaterial({ color: "#FFFFFF", transparent: true, opacity: 0.25, roughness: 0.05, transmission: 0 }),
        haloL: sprite(),
        haloR: sprite(),
        floorGlow: glow(),
        shadow: new THREE.MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false, opacity: 0.8 }),
      },
    };
  }, []);

  const m = res.mats;
  // Alternating left / right flash: 3 Hz, each lamp ~45% duty with a soft edge.
  const ph = (look.time * SC.flashHz) % 1;
  const pulse = (a: number) => Math.max(0, Math.min(1, (0.45 - Math.abs(((ph - a + 1) % 1) - 0.25)) * 8));
  const on = Math.max(0, Math.min(1, look.lights));
  const l = on * pulse(0);
  const r = on * pulse(0.5);
  const dark = new THREE.Color("#3A2A08");
  const amber = new THREE.Color(SC.amber);
  m.lampL.color.copy(dark).lerp(amber, Math.max(l, on * 0.12));
  m.lampR.color.copy(dark).lerp(amber, Math.max(r, on * 0.12));
  const k = 0.55 + 0.45 * look.themeMix;
  m.haloL.opacity = 0.95 * l * k;
  m.haloR.opacity = 0.95 * r * k;
  m.floorGlow.opacity = 0.22 * on * Math.max(l, r) * k;
  m.shadow.opacity = (look.contactShadowOpacity ?? 0.7) * 0.85;

  const roofY = 1.31;
  return (
    <group>
      <mesh geometry={res.body} material={m.paint} castShadow receiveShadow />
      <mesh geometry={res.cabin} material={m.glass} castShadow />
      <mesh geometry={res.lower} material={m.paint} castShadow receiveShadow />
      {/* Side sills between the wheel arches */}
      {[1, -1].map((s) => (
        <mesh key={`sill${s}`} material={m.black} position={[0.02, 0.3, s * 0.88]}>
          <boxGeometry args={[1.95, 0.26, 0.16]} />
        </mesh>
      ))}
      {/* Red stripe over the bonnet */}
      <mesh material={m.stripe} position={[1.6, 0.83, 0]} rotation={[0, 0, -0.09]}>
        <boxGeometry args={[1.2, 0.012, 0.22]} />
      </mesh>
      {/* SAFETY CAR door decals (red band + white type) and one on the tail */}
      <mesh material={m.decalR} position={[-0.05, 0.68, 0.978]}>
        <planeGeometry args={[2.5, 0.31]} />
      </mesh>
      <mesh material={m.decalL} position={[-0.05, 0.68, -0.978]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[2.5, 0.31]} />
      </mesh>
      <mesh material={m.decalTop} position={[-2.335, 0.56, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[1.05, 0.165]} />
      </mesh>
      {/* Grille, splitter, diffuser, lamps */}
      <mesh material={m.black} position={[2.3, 0.38, 0]}>
        <boxGeometry args={[0.12, 0.2, 1.05]} />
      </mesh>
      <mesh material={m.black} position={[2.2, 0.12, 0]}>
        <boxGeometry args={[0.36, 0.035, 1.6]} />
      </mesh>
      <mesh material={m.black} position={[-2.25, 0.28, 0]}>
        <boxGeometry args={[0.2, 0.12, 1.4]} />
      </mesh>
      {[1, -1].map((s) => (
        <group key={`lp${s}`}>
          <mesh material={m.head} position={[2.23, 0.6, s * 0.62]} rotation={[0, 0, -0.35]}>
            <boxGeometry args={[0.1, 0.05, 0.32]} />
          </mesh>
          <mesh material={m.tail} position={[-2.3, 0.7, s * 0.6]}>
            <boxGeometry args={[0.05, 0.05, 0.42]} />
          </mesh>
        </group>
      ))}
      {/* Rear spoiler */}
      <mesh material={m.black} position={[-2.08, 0.97, 0]}>
        <boxGeometry args={[0.22, 0.025, 1.5]} />
      </mesh>
      {[0.55, -0.55].map((z) => (
        <mesh key={`sp${z}`} material={m.black} position={[-2.02, 0.92, z]}>
          <boxGeometry args={[0.1, 0.1, 0.03]} />
        </mesh>
      ))}
      {/* Roof light bar: black base, two amber lamps under a clear lens, halos */}
      <group position={[-0.2, roofY, 0]}>
        <mesh material={m.black} position={[0, 0.025, 0]}>
          <boxGeometry args={[0.26, 0.05, 1.22]} />
        </mesh>
        <mesh material={m.lampL} position={[0, 0.09, -0.36]}>
          <boxGeometry args={[0.2, 0.08, 0.46]} />
        </mesh>
        <mesh material={m.lampR} position={[0, 0.09, 0.36]}>
          <boxGeometry args={[0.2, 0.08, 0.46]} />
        </mesh>
        <mesh material={m.black} position={[0, 0.09, 0]}>
          <boxGeometry args={[0.21, 0.085, 0.22]} />
        </mesh>
        <mesh material={m.lens} position={[0, 0.095, 0]}>
          <boxGeometry args={[0.24, 0.1, 1.2]} />
        </mesh>
        <sprite material={m.haloL} position={[0.05, 0.1, -0.38]} scale={[1.5, 1.5, 1]} renderOrder={3} />
        <sprite material={m.haloR} position={[0.05, 0.1, 0.38]} scale={[1.5, 1.5, 1]} renderOrder={3} />
      </group>
      <mesh material={m.floorGlow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} renderOrder={1}>
        <planeGeometry args={[7, 5]} />
      </mesh>
      {/* Wheels */}
      {WHEEL_X.map((x) =>
        [1, -1].map((s) => (
          <group key={`w${x}${s}`} position={[x, R, s * WHEEL_Z]} rotation={[0, s < 0 ? Math.PI : 0, 0]}>
            <group rotation={[0, 0, (s < 0 ? 1 : -1) * look.wheelAngle * (0.36 / R)]}>
              <mesh geometry={res.tyre} material={m.rubber} castShadow />
              <mesh material={m.rim} position={[0, 0, 0.1]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.235, 0.235, 0.04, 28]} />
              </mesh>
              {Array.from({ length: 5 }).map((_, i) => (
                <mesh key={i} material={m.black} position={[0, 0, 0.125]} rotation={[0, 0, (i / 5) * Math.PI * 2]}>
                  <boxGeometry args={[0.05, 0.4, 0.01]} />
                </mesh>
              ))}
            </group>
          </group>
        )),
      )}
      <mesh material={m.shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} renderOrder={0}>
        <planeGeometry args={[5.6, 2.6]} />
      </mesh>
    </group>
  );
};
