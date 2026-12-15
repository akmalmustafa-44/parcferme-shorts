import React from "react";
import { ThreeCanvas } from "@remotion/three";
import * as THREE from "three";
import type { CameraState } from "../lib/camera";
import type { SceneState } from "../lib/timeline";
import { CAR } from "../lib/carSpec";
import type { ThemeColors } from "../lib/theme";
import { Airflow } from "./Airflow";
import { CameraRig } from "./CameraRig";
import { F1Car3D } from "./F1Car3D";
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
    <StudioBackdrop theme={theme} themeMix={scene.themeMix} distance={scene.wheelAngle * CAR.wheelRadius} />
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
    <Airflow opacity={scene.airflow} time={scene.flowTime} drsOpen={scene.drsOpen} themeMix={scene.themeMix} />
  </ThreeCanvas>
);
