import React, { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { WheelState } from "../lib/timeline";
import {
  DISPLAY,
  LED_COLORS,
  ledX,
  ROTARIES,
  SHIFT_LED_Y,
  SHIFT_LEDS,
  WHEEL_BUTTONS,
  WHEEL_FACE_Z as FZ,
} from "../lib/wheelSpec";
import { makeRadialTexture } from "./textures";
import { DECAL, drawFaceDecal, drawScreen, SCREEN_H, SCREEN_W } from "./wheelScreen";

/**
 * Procedural F1 steering wheel (original design): carbon face plate with moulded rubber
 * grips, 15-LED shift-light strip, live LCD, colour-coded buttons, two rotary dials,
 * upper shift paddles + lower clutch paddles behind, and a quick-release hub. Pure function
 * of WheelState (pose, presses, rpm, display mode).
 */

const bodyShape = () => {
  const s = new THREE.Shape();
  s.moveTo(-0.098, 0.074);
  s.lineTo(0.098, 0.074);
  s.quadraticCurveTo(0.128, 0.073, 0.136, 0.05);
  s.lineTo(0.143, -0.052);
  s.quadraticCurveTo(0.145, -0.088, 0.118, -0.09);
  s.quadraticCurveTo(0.096, -0.09, 0.093, -0.07);
  s.lineTo(0.088, -0.05);
  s.quadraticCurveTo(0, -0.056, -0.088, -0.05);
  s.lineTo(-0.093, -0.07);
  s.quadraticCurveTo(-0.096, -0.09, -0.118, -0.09);
  s.quadraticCurveTo(-0.145, -0.088, -0.143, -0.052);
  s.lineTo(-0.136, 0.05);
  s.quadraticCurveTo(-0.128, 0.073, -0.098, 0.074);
  return s;
};

const roundedRect = (w: number, h: number, r: number) => {
  const s = new THREE.Shape();
  s.moveTo(r, -h / 2);
  s.lineTo(w - r, -h / 2);
  s.quadraticCurveTo(w, -h / 2, w, -h / 2 + r);
  s.lineTo(w, h / 2 - r);
  s.quadraticCurveTo(w, h / 2, w - r, h / 2);
  s.lineTo(r, h / 2);
  s.quadraticCurveTo(0, h / 2, 0, h / 2 - r);
  s.lineTo(0, -h / 2 + r);
  s.quadraticCurveTo(0, -h / 2, r, -h / 2);
  return s;
};

const glowMat = (color: string, tex: THREE.Texture) =>
  new THREE.MeshBasicMaterial({
    color,
    map: tex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });

const useWheelAssets = () =>
  useMemo(() => {
    const depth = 0.026;
    const body = new THREE.ExtrudeGeometry(bodyShape(), {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 4,
      curveSegments: 28,
    });
    body.translate(0, 0, -depth / 2);
    const paddleUpper = new THREE.ExtrudeGeometry(roundedRect(0.098, 0.034, 0.009), {
      depth: 0.0035,
      bevelEnabled: true,
      bevelThickness: 0.001,
      bevelSize: 0.001,
      bevelSegments: 2,
    });
    const paddleLower = new THREE.ExtrudeGeometry(roundedRect(0.086, 0.027, 0.008), {
      depth: 0.0035,
      bevelEnabled: true,
      bevelThickness: 0.001,
      bevelSize: 0.001,
      bevelSegments: 2,
    });

    const screenCanvas = document.createElement("canvas");
    screenCanvas.width = SCREEN_W;
    screenCanvas.height = SCREEN_H;
    const screenCtx = screenCanvas.getContext("2d") as CanvasRenderingContext2D;
    const screenTex = new THREE.CanvasTexture(screenCanvas);
    screenTex.colorSpace = THREE.SRGBColorSpace;
    screenTex.anisotropy = 4;

    const decalCanvas = document.createElement("canvas");
    decalCanvas.width = Math.round((DECAL.x1 - DECAL.x0) * DECAL.ppm);
    decalCanvas.height = Math.round((DECAL.y1 - DECAL.y0) * DECAL.ppm);
    drawFaceDecal(decalCanvas.getContext("2d") as CanvasRenderingContext2D);
    const decalTex = new THREE.CanvasTexture(decalCanvas);
    decalTex.colorSpace = THREE.SRGBColorSpace;
    decalTex.anisotropy = 4;

    const radial = makeRadialTexture();
    const mats = {
      body: new THREE.MeshPhysicalMaterial({
        color: "#14161B",
        roughness: 0.34,
        metalness: 0.25,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
      }),
      rubber: new THREE.MeshStandardMaterial({ color: "#2A2C31", roughness: 0.93, metalness: 0 }),
      metal: new THREE.MeshStandardMaterial({ color: "#A7AEB9", roughness: 0.28, metalness: 0.9 }),
      darkMetal: new THREE.MeshStandardMaterial({ color: "#2B2F37", roughness: 0.32, metalness: 0.75 }),
      black: new THREE.MeshStandardMaterial({ color: "#050608", roughness: 0.45 }),
      knob: new THREE.MeshStandardMaterial({ color: "#1B1E24", roughness: 0.38, metalness: 0.6, flatShading: true }),
      pointer: new THREE.MeshStandardMaterial({ color: "#FFFFFF", emissive: "#FFFFFF", emissiveIntensity: 0.4 }),
      paddle: new THREE.MeshPhysicalMaterial({ color: "#1C1F25", roughness: 0.3, metalness: 0.3, clearcoat: 1 }),
      paddleTip: new THREE.MeshStandardMaterial({ color: "#E10600", roughness: 0.4, emissive: "#E10600", emissiveIntensity: 0.15 }),
      clutch: new THREE.MeshStandardMaterial({ color: "#C9CED6", roughness: 0.26, metalness: 0.85 }),
      collar: new THREE.MeshStandardMaterial({ color: "#E10600", roughness: 0.35, metalness: 0.4, emissive: "#FF2A1A", emissiveIntensity: 0 }),
      cobalt: new THREE.MeshStandardMaterial({ color: "#1733D6", roughness: 0.35, metalness: 0.4 }),
      screen: new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false }),
      decal: new THREE.MeshStandardMaterial({
        map: decalTex,
        transparent: true,
        roughness: 0.6,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      leds: LED_COLORS.map(
        (c) => new THREE.MeshStandardMaterial({ color: "#15171B", emissive: c, emissiveIntensity: 0, roughness: 0.3 }),
      ),
      ledGlow: LED_COLORS.map((c) => glowMat(c, radial)),
      buttons: Object.fromEntries(
        WHEEL_BUTTONS.map((b) => [
          b.id,
          new THREE.MeshStandardMaterial({ color: b.color, emissive: b.color, emissiveIntensity: 0.3, roughness: 0.32 }),
        ]),
      ) as Record<string, THREE.MeshStandardMaterial>,
      buttonGlow: Object.fromEntries(WHEEL_BUTTONS.map((b) => [b.id, glowMat(b.color, radial)])) as Record<
        string,
        THREE.MeshBasicMaterial
      >,
      rotaryCap: Object.fromEntries(
        ROTARIES.map((r) => [r.id, new THREE.MeshStandardMaterial({ color: r.accent, emissive: r.accent, emissiveIntensity: 0.3 })]),
      ) as Record<string, THREE.MeshStandardMaterial>,
      rotaryGlow: Object.fromEntries(ROTARIES.map((r) => [r.id, glowMat(r.accent, radial)])) as Record<
        string,
        THREE.MeshBasicMaterial
      >,
    };
    return { body, paddleUpper, paddleLower, screenCtx, screenTex, mats };
  }, []);

const AXIS_Z: [number, number, number] = [Math.PI / 2, 0, 0];

export const SteeringWheel3D: React.FC<{ state: WheelState }> = ({ state }) => {
  const A = useWheelAssets();
  const { mats } = A;
  const root = useRef<THREE.Group>(null);
  const { pose } = state;

  useLayoutEffect(() => {
    drawScreen(A.screenCtx, state);
    A.screenTex.needsUpdate = true;

    // Shift lights: fill left to right with rpm, all flash at the shift point.
    const lit = Math.floor(state.rpm * SHIFT_LEDS + 0.001);
    const flashing = state.rpm >= 1;
    const blinkOn = Math.floor(state.time * 20) % 2 === 0;
    for (let i = 0; i < SHIFT_LEDS; i++) {
      const on = flashing ? (blinkOn ? 1 : 0.1) : i < lit ? 1 : 0;
      mats.leds[i].emissiveIntensity = on * 2.6;
      mats.ledGlow[i].opacity = on * 0.85;
    }
    for (const b of WHEEL_BUTTONS) {
      const g = state.glow[b.id] ?? 0;
      mats.buttons[b.id].emissiveIntensity = 0.32 + g * 1.5;
      mats.buttonGlow[b.id].opacity = Math.min(1, g * 0.55);
    }
    for (const r of ROTARIES) {
      const g = state.glow[r.id] ?? 0;
      mats.rotaryCap[r.id].emissiveIntensity = 0.3 + g * 1.4;
      mats.rotaryGlow[r.id].opacity = Math.min(1, g * 0.45);
    }
    mats.paddleTip.emissiveIntensity = 0.15 + state.paddleShift * 2.2;
    mats.collar.emissiveIntensity = state.releaseFlash * 1.6;
  }, [A, mats, state]);

  useLayoutEffect(() => {
    root.current?.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m.material instanceof THREE.MeshBasicMaterial)) m.castShadow = true;
    });
  }, []);

  const paddle = (side: 1 | -1, lower: boolean) => {
    const pull = lower ? state.paddleClutch : state.paddleShift;
    const hingeX = side * (lower ? 0.062 : 0.064);
    const y = lower ? -0.031 : 0.024;
    const z = lower ? -0.039 : -0.029;
    return (
      <group key={`${side}${lower}`} position={[hingeX, y, z]} rotation={[0, -side * 0.24 * pull, 0]}>
        <group scale={[side, 1, 1]}>
          <mesh geometry={lower ? A.paddleLower : A.paddleUpper} material={lower ? mats.clutch : mats.paddle} position={[0, 0, -0.002]} />
          {lower ? null : (
            <mesh material={mats.paddleTip} position={[0.088, 0, 0.0005]}>
              <boxGeometry args={[0.014, 0.03, 0.0045]} />
            </mesh>
          )}
        </group>
      </group>
    );
  };

  return (
    <group position={pose.pos} rotation={[0, pose.yaw, 0]}>
      <group ref={root} rotation={[pose.tilt, 0, 0]} scale={pose.scale}>
        {/* Face plate + moulded grips */}
        <mesh geometry={A.body} material={mats.body} />
        {[-1, 1].map((sd) => (
          <mesh key={sd} material={mats.rubber} position={[sd * 0.12, -0.022, 0.0]} scale={[1, 1, 1.25]}>
            <capsuleGeometry args={[0.022, 0.09, 8, 20]} />
          </mesh>
        ))}
        <mesh material={mats.decal} position={[(DECAL.x0 + DECAL.x1) / 2, (DECAL.y0 + DECAL.y1) / 2, FZ + 0.0003]}>
          <planeGeometry args={[DECAL.x1 - DECAL.x0, DECAL.y1 - DECAL.y0]} />
        </mesh>

        {/* Display */}
        <mesh material={mats.black} position={[DISPLAY.x, DISPLAY.y, FZ + 0.0015]}>
          <boxGeometry args={[DISPLAY.w + 0.01, DISPLAY.h + 0.008, 0.005]} />
        </mesh>
        <mesh material={mats.screen} position={[DISPLAY.x, DISPLAY.y, FZ + 0.0042]}>
          <planeGeometry args={[DISPLAY.w, DISPLAY.h]} />
        </mesh>

        {/* Shift lights */}
        <mesh material={mats.black} position={[0, SHIFT_LED_Y, FZ + 0.001]}>
          <boxGeometry args={[0.154, 0.0115, 0.004]} />
        </mesh>
        {LED_COLORS.map((_, i) => (
          <group key={i} position={[ledX(i), SHIFT_LED_Y, FZ + 0.003]}>
            <mesh material={mats.leds[i]}>
              <boxGeometry args={[0.0074, 0.0062, 0.0028]} />
            </mesh>
            <mesh material={mats.ledGlow[i]} position={[0, 0, 0.0025]}>
              <planeGeometry args={[0.024, 0.024]} />
            </mesh>
          </group>
        ))}

        {/* Buttons */}
        {WHEEL_BUTTONS.map((b) => {
          const push = state.push[b.id] ?? 0;
          return (
            <group key={b.id} position={[b.pos[0], b.pos[1], FZ]}>
              <mesh material={mats.darkMetal} rotation={AXIS_Z} position={[0, 0, 0.0015]}>
                <cylinderGeometry args={[b.r + 0.0017, b.r + 0.0017, 0.003, 32]} />
              </mesh>
              <mesh material={mats.buttons[b.id]} rotation={AXIS_Z} position={[0, 0, 0.0042 - push * 0.0028]}>
                <cylinderGeometry args={[b.r, b.r * 1.02, 0.0052, 32]} />
              </mesh>
              <mesh material={mats.buttonGlow[b.id]} position={[0, 0, 0.008]}>
                <planeGeometry args={[b.r * 6, b.r * 6]} />
              </mesh>
            </group>
          );
        })}

        {/* Rotary dials */}
        {ROTARIES.map((r) => (
          <group key={r.id} position={[r.pos[0], r.pos[1], FZ]}>
            <mesh material={mats.darkMetal} rotation={AXIS_Z} position={[0, 0, 0.0018]}>
              <cylinderGeometry args={[0.0138, 0.0138, 0.0036, 40]} />
            </mesh>
            <group rotation={[0, 0, -(state.rotary[r.id] ?? 0) + 0.6]}>
              <mesh material={mats.knob} rotation={AXIS_Z} position={[0, 0, 0.0075]}>
                <cylinderGeometry args={[0.0108, 0.0116, 0.009, 18]} />
              </mesh>
              <mesh material={mats.rotaryCap[r.id]} rotation={AXIS_Z} position={[0, 0, 0.0122]}>
                <cylinderGeometry args={[0.0074, 0.0074, 0.0006, 32]} />
              </mesh>
              <mesh material={mats.pointer} position={[0, 0.0062, 0.0124]}>
                <boxGeometry args={[0.0022, 0.0078, 0.0012]} />
              </mesh>
            </group>
            <mesh material={mats.rotaryGlow[r.id]} position={[0, 0, 0.013]}>
              <planeGeometry args={[0.06, 0.06]} />
            </mesh>
          </group>
        ))}

        {/* Paddles (behind the face) */}
        {paddle(1, false)}
        {paddle(-1, false)}
        {paddle(1, true)}
        {paddle(-1, true)}

        {/* Quick-release hub + column stub */}
        <mesh material={mats.metal} rotation={AXIS_Z} position={[0, 0.004, -0.034]}>
          <cylinderGeometry args={[0.021, 0.024, 0.03, 40]} />
        </mesh>
        <mesh material={mats.collar} rotation={AXIS_Z} position={[0, 0.004, -0.053]}>
          <cylinderGeometry args={[0.025, 0.025, 0.009, 40]} />
        </mesh>
        {/* Column side of the quick release: slides off the hub when released. */}
        <group position={[0, 0, -0.085 * state.release]}>
          <mesh material={mats.cobalt} rotation={AXIS_Z} position={[0, 0.004, -0.061]}>
            <cylinderGeometry args={[0.019, 0.019, 0.006, 32]} />
          </mesh>
          <mesh material={mats.darkMetal} rotation={AXIS_Z} position={[0, 0.004, -0.09]}>
            <cylinderGeometry args={[0.0115, 0.0115, 0.055, 24]} />
          </mesh>
        </group>
      </group>
    </group>
  );
};
