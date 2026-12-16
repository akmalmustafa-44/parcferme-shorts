import React, { useLayoutEffect, useMemo } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { ThemeColors } from "../lib/theme";
import { makeGridTexture } from "./textures";

/**
 * Infinite seamless studio: the floor shares the background colour (fogged to it), with a
 * theme-coloured technical grid that scrolls with the wheels, a shadow catcher, and a
 * procedural RoomEnvironment for clean reflections. `theme` is the blended light/carbon set.
 */
export const StudioBackdrop: React.FC<{
  theme: ThemeColors;
  themeMix: number;
  distance: number;
  camDist?: number;
  camY?: number;
}> = ({ theme, themeMix, distance, camDist = 12, camY = 1 }) => {
  // Below the floor plane the studio floor reads as glass: its grid is drawn over the car's
  // underside and a soft fill light comes up from below.
  const under = Math.min(1, Math.max(0, (0.02 - camY) / 0.3));
  const { gl, scene } = useThree();

  const envMap = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const tex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return tex;
  }, [gl]);

  const grid = useMemo(() => {
    const tex = makeGridTexture();
    tex.repeat.set(160, 160);
    return tex;
  }, []);

  const gridMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: theme.grid,
        alphaMap: grid,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [grid],
  );
  const shadowMat = useMemo(() => new THREE.ShadowMaterial({ opacity: 0.2, transparent: true }), []);

  useLayoutEffect(() => {
    if (!(scene.background instanceof THREE.Color)) scene.background = new THREE.Color();
    (scene.background as THREE.Color).set(theme.bg);
    if (!(scene.fog instanceof THREE.Fog)) scene.fog = new THREE.Fog(theme.bg, 13, 34);
    else scene.fog.color.set(theme.bg);
    // Far cameras (helicopter / telephoto shots) push the fog out so the subject stays clear.
    scene.fog.near = Math.max(13, camDist * 0.78);
    scene.fog.far = Math.max(34, camDist * 2.0);
    scene.environment = envMap;
    scene.environmentIntensity = theme.envIntensity;
    gridMat.color.set(theme.grid);
    gridMat.opacity = (0.55 + 0.25 * themeMix) * (1 - 0.45 * under);
    grid.offset.set(distance % 1, 0);
    shadowMat.opacity = theme.shadowOpacity;
  }, [scene, envMap, theme, themeMix, distance, camDist, grid, gridMat, shadowMat, under]);

  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} material={gridMat} renderOrder={under > 0.5 ? 20 : -1}>
        <planeGeometry args={[160, 160]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]} material={shadowMat} receiveShadow>
        <planeGeometry args={[40, 40]} />
      </mesh>

      <hemisphereLight args={["#ffffff", "#5a5f69", 0.35 - themeMix * 0.15]} />
      <directionalLight
        position={[4.5, 9, 6]}
        intensity={3.2 - themeMix * 0.6}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-4.5}
        shadow-camera-right={4.5}
        shadow-camera-top={4.5}
        shadow-camera-bottom={-4.5}
        shadow-camera-near={1}
        shadow-camera-far={30}
        shadow-radius={4}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      <directionalLight position={[-7, 4.5, -4]} intensity={1.0 + themeMix * 1.4} color="#DDE8FF" />
      <directionalLight position={[6, 2, -6]} intensity={0.5 + themeMix * 0.6} color="#FFFFFF" />
      <directionalLight position={[1.5, -7, 3]} intensity={under * (2.4 - themeMix * 0.4)} color="#EAF2FF" />
    </group>
  );
};
