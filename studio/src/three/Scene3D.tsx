import React from "react";
import { ThreeCanvas } from "@remotion/three";
import * as THREE from "three";
import type { CameraState } from "../lib/camera";
import type { SceneState } from "../lib/timeline";
import { CAR } from "../lib/carSpec";
import { mixHex, type ThemeColors } from "../lib/theme";
import { FLOOR } from "../lib/floorSpec";
import { GHOST, PACK } from "../lib/trackSpec";
import { Airflow } from "./Airflow";
import { CameraRig } from "./CameraRig";
import { F1Car3D } from "./F1Car3D";
import { GapMarkers } from "./GapMarkers";
import { DownforceArrows, PressureField, RideGauge, Sparks } from "./GroundFx";
import { LightPanel3D } from "./LightPanel3D";
import { PitBox } from "./PitBox";
import { PitCrew } from "./PitCrew";
import { SteeringWheel3D } from "./SteeringWheel3D";
import { StudioBackdrop } from "./StudioBackdrop";

export const Scene3D: React.FC<{
  scene: SceneState;
  camera: CameraState;
  theme: ThemeColors;
  width: number;
  height: number;
}> = ({ scene, camera, theme, width, height }) => {
  const g = scene.ground;
  const light = 1 - scene.themeMix;
  // X-ray sweep: painted parts survive ahead of the edge, the hologram twin draws behind it.
  const xrayEdge = -2.8 + 6.3 * g.xray;
  const camSide = Math.sign(camera.position[2] - camera.target[2]) || 1;
  const pit = scene.pit;
  const inPit = pit.box > 0.5;
  return (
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
      gl.localClippingEnabled = true;
    }}
  >
    <CameraRig state={camera} width={width} height={height} />
    <StudioBackdrop
      theme={theme}
      themeMix={scene.themeMix}
      distance={scene.wheelAngle * CAR.wheelRadius}
      camDist={Math.hypot(...camera.position.map((v, i) => v - camera.target[i]))}
      camY={camera.position[1]}
    />
    <F1Car3D
      drsOpen={scene.drsOpen}
      frontFlapOpen={scene.frontFlapOpen}
      tireColor={scene.tireColor}
      tirePulse={scene.tirePulse}
      brakeGlow={scene.brakeGlow}
      wheelAngle={scene.wheelAngle}
      contactShadowOpacity={theme.contactShadowOpacity}
      bodyY={g.bodyY}
      bodyPitch={g.pitch}
      floorFlat={g.flat}
      plankWarn={g.plankWarn}
      clipX={g.xray > 0.001 ? xrayEdge : null}
      tunnel={{ opacity: g.tunnel, time: scene.flowTime, stall: g.stall, depth: 1, light, xray: g.xray }}
      lift={inPit ? { y: pit.liftY, pitch: pit.pitch } : undefined}
      pitWheels={inPit ? { rim: pit.corners.map((c) => c.attached), nut: pit.corners.map((c) => (c.attached === "new" ? c.newNut : c.oldNut)) } : undefined}
      newTireColor={inPit ? pit.newColor : undefined}
    />
    <PitBox pit={pit} themeMix={scene.themeMix} />
    <PitCrew pit={pit} light={light} />
    {pit.rival ? (
      <group position={[pit.rival.x, 0, pit.rival.z]}>
        <F1Car3D
          drsOpen={0}
          tireColor={pit.rival.color}
          brakeGlow={0}
          wheelAngle={scene.wheelAngle * 0.93}
          contactShadowOpacity={theme.contactShadowOpacity}
          liveryColor={PACK.liveries[0]}
        />
      </group>
    ) : null}
    {g.xray > 0.001 ? (
      <F1Car3D
        drsOpen={scene.drsOpen}
        frontFlapOpen={scene.frontFlapOpen}
        tireColor={scene.tireColor}
        brakeGlow={0}
        wheelAngle={scene.wheelAngle}
        bodyY={g.bodyY}
        bodyPitch={g.pitch}
        hideUnderbody
        hologram={{ reveal: g.xray, originX: 0, color: light > 0.5 ? "#5F7FA3" : "#8FB0D0", time: g.time, light, fade: 0.42 }}
      />
    ) : null}
    <PressureField strength={g.pressure} stall={g.stall} flat={g.flat} time={scene.flowTime} light={light} />
    <DownforceArrows
      amount={g.arrows}
      strength={g.arrowStrength}
      sinceOn={g.arrowsSince}
      time={g.time}
      bodyY={g.bodyY}
      light={light}
    />
    <Sparks events={g.sparks} time={g.time} bodyY={g.bodyY} light={light} />
    <RideGauge amount={g.gauge} floorY={FLOOR.bottomY + g.bodyY} light={light} side={camSide} />
    {g.xray < 0.5 ? <SteeringWheel3D state={scene.wheel} /> : null}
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
    <Airflow
      opacity={scene.airflow}
      time={scene.flowTime}
      drsOpen={scene.drsOpen}
      themeMix={scene.themeMix}
      floorDy={g.bodyY}
      floorFlat={g.flat}
    />
  </ThreeCanvas>
  );
};
