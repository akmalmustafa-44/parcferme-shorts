import React from "react";
import { ThreeCanvas } from "@remotion/three";
import * as THREE from "three";
import type { CameraState } from "../lib/camera";
import type { SceneState } from "../lib/timeline";
import { CAR } from "../lib/carSpec";
import { mixHex, type ThemeColors } from "../lib/theme";
import { GHOST, PACK } from "../lib/trackSpec";
import { Airflow } from "./Airflow";
import { CameraRig } from "./CameraRig";
import { F1Car3D } from "./F1Car3D";
import { GapMarkers } from "./GapMarkers";
import { LightPanel3D } from "./LightPanel3D";
import { SteeringWheel3D } from "./SteeringWheel3D";
import { StudioBackdrop } from "./StudioBackdrop";

export const Scene3D: React.FC<{
  scene: SceneState;
  camera: CameraState;
  theme: ThemeColors;
  width: number;
  height: number;
}> = ({ scene, camera, theme, width, height }) => (
  <ThreeCanvas
    width={width}
    height={height}
    dpr={1}
    shadows
    gl={{ antialias: true, preserveDrawingBuffer: true, powerPreference: "high-performance" }}
    camera={{ fov: camera.fov, near: 0.05, far: 200, position: camera.position }}
    onCreated={({ gl }) => {
      gl.toneMapping = THREE.NeutralToneMapping;
      gl.toneMappingExposure = 1.0;
      gl.shadowMap.type = THREE.PCFShadowMap;
    }}
  >
    <CameraRig state={camera} width={width} height={height} />
    <StudioBackdrop
      theme={theme}
      themeMix={scene.themeMix}
      distance={scene.wheelAngle * CAR.wheelRadius}
      camDist={Math.hypot(...camera.position.map((v, i) => v - camera.target[i]))}
    />
    <F1Car3D
      drsOpen={scene.drsOpen}
      frontFlapOpen={scene.frontFlapOpen}
      tireColor={scene.tireColor}
      tirePulse={scene.tirePulse}
      brakeGlow={scene.brakeGlow}
      wheelAngle={scene.wheelAngle}
      contactShadowOpacity={theme.contactShadowOpacity}
    />
    <SteeringWheel3D state={scene.wheel} />
    <LightPanel3D state={scene.panel} />
    {scene.pack.x.map((x, i) => (
      <group key={`rival${i}`} position={[x, 0, 0]}>
        <F1Car3D
          drsOpen={0}
          tireColor={scene.tireColor}
          brakeGlow={0}
          wheelAngle={scene.wheelAngle + i * 0.7}
          contactShadowOpacity={theme.contactShadowOpacity}
          liveryColor={PACK.liveries[i % PACK.liveries.length]}
        />
      </group>
    ))}
    <GapMarkers xs={scene.pack.x} opacity={scene.pack.gaps} themeMix={scene.themeMix} />
    {scene.ghost.reveal > 0.002 ? (
      <group position={[scene.ghost.x, 0, scene.ghost.z]}>
        <F1Car3D
          drsOpen={0}
          tireColor={scene.tireColor}
          brakeGlow={0}
          wheelAngle={scene.wheelAngle}
          hologram={{
            reveal: scene.ghost.reveal,
            originX: scene.ghost.x,
            color: mixHex(GHOST.color, GHOST.warn, scene.ghost.warn),
            time: scene.ghost.time,
            light: 1 - scene.themeMix,
          }}
        />
      </group>
    ) : null}
    <Airflow opacity={scene.airflow} time={scene.flowTime} drsOpen={scene.drsOpen} themeMix={scene.themeMix} />
  </ThreeCanvas>
);
