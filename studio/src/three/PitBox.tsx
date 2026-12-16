import React, { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { BRAND, mixHex } from "../lib/theme";
import type { PitState } from "../lib/timeline";
import { CAR } from "../lib/carSpec";
import { PIT, PIT_LIGHT_COLORS } from "../lib/pitSpec";
import { makeRadialTexture } from "./textures";

/**
 * Pit box and pit lane (episode 7+): the painted box with wheel marks and a stop line, the
 * pit-lane lines (dashes scroll with the car), and the overhead release light on its gantry
 * (red = hold, green = go, warn = flashing red). The box frame slides with PitState.boxX.
 */

const BOX_LEN = PIT.box.x1 - PIT.box.x0;
const BOX_W = PIT.box.hz * 2;
const PX = 200; // px per metre

const makeBoxLines = () => {
  const c = document.createElement("canvas");
  c.width = Math.round(BOX_LEN * PX);
  c.height = Math.round(BOX_W * PX);
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  const X = (x: number) => (x - PIT.box.x0) * PX;
  const Z = (z: number) => (z + PIT.box.hz) * PX;
  ctx.fillStyle = "#FFFFFF";
  const lw = 0.07 * PX;
  ctx.fillRect(0, 0, c.width, lw);
  ctx.fillRect(0, c.height - lw, c.width, lw);
  ctx.fillRect(0, 0, lw, c.height);
  ctx.fillRect(c.width - lw, 0, lw, c.height);
  // Wheel marks: a bar across each tyre's stopping point, outside the tyre.
  for (const [x, tz] of [
    [CAR.frontAxleX, CAR.frontTrackZ],
    [CAR.rearAxleX, CAR.rearTrackZ],
  ]) {
    for (const s of [1, -1]) {
      const z0 = s * (tz + 0.3);
      const z1 = s * (tz + 0.78);
      ctx.fillRect(X(x) - 0.03 * PX, Math.min(Z(z0), Z(z1)), 0.06 * PX, Math.abs(Z(z1) - Z(z0)));
      ctx.fillRect(X(x) - 0.18 * PX, Z(z1) - 0.03 * PX, 0.36 * PX, 0.06 * PX);
    }
  }
  // Nose stop line.
  ctx.fillRect(X(3.28), Z(-0.62), 0.07 * PX, 1.24 * PX);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
};

const makeDashTexture = () => {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 8;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, 150, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(80 / 2.4, 1);
  return tex;
};

export const PitBox: React.FC<{ pit: PitState; themeMix: number }> = ({ pit, themeMix }) => {
  const mats = useMemo(() => {
    const radial = makeRadialTexture("rgba(255,255,255,1)", "rgba(255,255,255,0)");
    return {
      fill: new THREE.MeshBasicMaterial({ color: BRAND.livery, transparent: true, depthWrite: false, toneMapped: false }),
      lines: new THREE.MeshBasicMaterial({ map: makeBoxLines(), transparent: true, depthWrite: false, toneMapped: false }),
      dash: new THREE.MeshBasicMaterial({ map: makeDashTexture(), transparent: true, depthWrite: false, toneMapped: false }),
      solid: new THREE.MeshBasicMaterial({ color: "#FFFFFF", transparent: true, depthWrite: false, toneMapped: false }),
      steel: new THREE.MeshStandardMaterial({ color: "#2A2E36", roughness: 0.4, metalness: 0.7 }),
      housing: new THREE.MeshStandardMaterial({ color: "#0C0E12", roughness: 0.5, metalness: 0.3 }),
      lamp: new THREE.MeshStandardMaterial({ color: "#1A1C20", emissive: new THREE.Color("#000000"), emissiveIntensity: 2.2, toneMapped: false }),
      halo: new THREE.SpriteMaterial({ map: radial, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    };
  }, []);

  const light = 1 - themeMix;
  let lampColor: string = PIT_LIGHT_COLORS[pit.light];
  let lampOn = pit.light !== "off" ? 1 : 0;
  if (pit.light === "warn") lampOn = Math.floor(pit.lightT / 0.16) % 2 === 0 ? 1 : 0.15;
  // A switch lands with a brief white-hot flash.
  const flash = pit.lightT < 0.12 ? 1 - pit.lightT / 0.12 : 0;
  if (flash > 0 && lampOn) lampColor = mixHex(lampColor, "#FFFFFF", flash * 0.6);

  useLayoutEffect(() => {
    mats.fill.opacity = lerp(0.1, 0.2, themeMix);
    mats.lines.color.set(mixHex("#1733D6", "#F4F1EA", themeMix));
    mats.lines.opacity = lerp(0.85, 0.8, themeMix);
    mats.dash.color.set(mixHex("#8E95A3", "#F4F1EA", themeMix));
    mats.dash.opacity = pit.lane * lerp(0.9, 0.75, themeMix);
    mats.solid.color.set(mixHex("#8E95A3", "#F4F1EA", themeMix));
    mats.solid.opacity = pit.lane * lerp(0.9, 0.7, themeMix);
    mats.dash.map!.offset.set(((pit.laneShift / 2.4) % 1 + 1) % 1, 0);
    mats.lamp.color.set(lampOn ? lampColor : "#1A1C20");
    mats.lamp.emissive.set(lampOn ? lampColor : "#000000");
    mats.lamp.emissiveIntensity = 2.4 * lampOn;
    mats.halo.color.set(lampColor);
    mats.halo.opacity = lampOn * lerp(0.75, 0.95, themeMix);
  }, [mats, themeMix, pit.lane, pit.laneShift, lampColor, lampOn]);

  if (pit.lane < 0.01 && pit.box < 0.5) return null;
  const g = PIT.gantry;
  const bx = pit.boxX;
  return (
    <group>
      {pit.lane > 0.01 ? (
        <group position={[0, 0.0035, 0]}>
          <mesh material={mats.dash} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, PIT.lane.fastZ]} renderOrder={2}>
            <planeGeometry args={[80, 0.12]} />
          </mesh>
          <mesh material={mats.solid} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, PIT.lane.garageZ]} renderOrder={2}>
            <planeGeometry args={[80, 0.1]} />
          </mesh>
        </group>
      ) : null}
      {pit.box > 0.5 ? (
        <group position={[bx, 0, 0]}>
          <mesh material={mats.fill} rotation={[-Math.PI / 2, 0, 0]} position={[(PIT.box.x0 + PIT.box.x1) / 2, 0.0025, 0]} renderOrder={1}>
            <planeGeometry args={[BOX_LEN, BOX_W]} />
          </mesh>
          <mesh material={mats.lines} rotation={[-Math.PI / 2, 0, 0]} position={[(PIT.box.x0 + PIT.box.x1) / 2, 0.003, 0]} renderOrder={2}>
            <planeGeometry args={[BOX_LEN, BOX_W]} />
          </mesh>
          {/* Release light gantry: post on the garage side, boom over the car, light box ahead of the cockpit. */}
          <mesh material={mats.steel} position={[g.x, g.topY / 2, g.postZ]} castShadow>
            <boxGeometry args={[0.12, g.topY, 0.12]} />
          </mesh>
          <mesh material={mats.steel} position={[g.x, g.topY, (g.postZ + 0.2) / 2]} castShadow>
            <boxGeometry args={[0.1, 0.1, Math.abs(g.postZ) + 0.2]} />
          </mesh>
          <mesh material={mats.steel} position={[g.x, (g.topY + g.lightY) / 2, 0]}>
            <boxGeometry args={[0.05, g.topY - g.lightY, 0.05]} />
          </mesh>
          <mesh material={mats.housing} position={[g.x, g.lightY, 0]} castShadow>
            <boxGeometry args={[0.15, 0.26, 0.7]} />
          </mesh>
          {[-0.21, 0, 0.21].map((z) => (
            <group key={z}>
              <mesh material={mats.lamp} position={[g.x, g.lightY, z]} scale={[0.1, 0.085, 0.085]}>
                <sphereGeometry args={[1, 20, 14]} />
              </mesh>
              <sprite material={mats.halo} position={[g.x, g.lightY, z]} scale={[0.62, 0.62, 1]} renderOrder={11} />
            </group>
          ))}
          <pointLight color={lampColor} intensity={(light > 0.5 ? 2.5 : 4) * lampOn} distance={4.5} decay={2} position={[g.x - 0.2, g.lightY - 0.35, 0]} />
        </group>
      ) : null}
    </group>
  );
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
