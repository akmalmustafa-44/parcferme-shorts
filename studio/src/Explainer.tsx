import React, { useEffect, useState } from "react";
import { AbsoluteFill, Html5Audio, staticFile, useCurrentFrame, useDelayRender, useVideoConfig } from "remotion";
import { ensureFonts } from "./fonts";
import { getCameraState } from "./lib/camera";
import { getAnchor } from "./lib/carSpec";
import { FLOOR, getFloorAnchor, isFloorTarget } from "./lib/floorSpec";
import { getPropAnchor, isPropTarget } from "./lib/trackSpec";
import { getPitAnchor, isPitTarget } from "./lib/pitSpec";
import { getWheelAnchor, isWheelTarget } from "./lib/wheelSpec";
import { blendTheme, BRAND, SAFE, withAlpha } from "./lib/theme";
import { getSceneState } from "./lib/timeline";
import { InfoCard } from "./overlays/InfoCard";
import { KineticCaption } from "./overlays/KineticCaption";
import { ParcFermeBadge } from "./overlays/ParcFermeBadge";
import { PitTimer } from "./overlays/PitTimer";
import { TechCallout } from "./overlays/TechCallout";
import { projectToScreen } from "./three/CameraRig";
import { Scene3D } from "./three/Scene3D";
import type { Episode } from "./types";

export interface ExplainerProps extends Record<string, unknown> {
  episode: Episode;
  debugSafeZones?: boolean;
}

const SafeZoneGuides: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: "none" }}>
    <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: SAFE.top, background: withAlpha("#ff00ff", 0.18) }} />
    <div style={{ position: "absolute", left: 0, top: SAFE.bottom, width: 1080, height: 1920 - SAFE.bottom, background: withAlpha("#ff00ff", 0.18) }} />
    <div style={{ position: "absolute", left: SAFE.right, top: 0, width: 1080 - SAFE.right, height: 1920, background: withAlpha("#00ffff", 0.18) }} />
  </AbsoluteFill>
);

export const Explainer: React.FC<ExplainerProps> = ({ episode, debugSafeZones }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const { delayRender, continueRender } = useDelayRender();
  const [fontsReady, setFontsReady] = useState(false);
  const [handle] = useState(() => delayRender("Loading fonts"));

  useEffect(() => {
    ensureFonts().then(() => {
      setFontsReady(true);
      continueRender(handle);
    });
  }, [continueRender, handle]);

  const scene = getSceneState(episode, frame, fps);
  const camera = getCameraState(episode, frame, fps);
  const theme = blendTheme(scene.themeMix);
  const { beat, length, index } = scene.ctx;
  const isLast = index === episode.beats.length - 1;
  // The hook's overlays start a few frames "early" so frame 0 already carries text
  // (first frame = thumbnail / scroll-stopper); the last beat holds instead of fading out.
  const lead = index === 0 ? 9 : 0;
  const local = scene.ctx.local + lead;
  const remaining = isLast ? 999 : beat.endFrame - frame;
  const highlight = beat.highlightColor ?? BRAND.red;
  const captionPosition = beat.captionPosition ?? "top";

  let callout: React.ReactNode = null;
  if (beat.calloutLabel && beat.calloutTarget) {
    let point: [number, number, number];
    if (isWheelTarget(beat.calloutTarget)) {
      // Steering-wheel parts follow the wheel wherever it is (cockpit or hero prop).
      point = getWheelAnchor(beat.calloutTarget, scene.wheel.pose);
    } else if (isPropTarget(beat.calloutTarget)) {
      // Scene props (light panel, ghost car, gap markers) sit at fixed world positions.
      point = getPropAnchor(beat.calloutTarget, { ghostX: scene.ghost.x, ghostZ: scene.ghost.z, packGap: scene.pack.gap }) ?? [0, 0, 0];
    } else if (isPitTarget(beat.calloutTarget)) {
      // Pit crew, equipment and the release light ride with the box (and the jack lift).
      const p = scene.pit;
      // Aimed at one side of the car (a corner): that side, even from an inboard camera.
      const aim = camera.target[2];
      const side = Math.abs(aim) > 0.5 ? Math.sign(aim) : Math.sign(camera.position[2] - aim) || 1;
      point =
        getPitAnchor(
          beat.calloutTarget,
          { boxX: p.boxX, liftY: p.liftY, pitch: p.pitch, wait: p.wait, corners: p.corners, rivalX: p.rival?.x ?? 0, rivalZ: p.rival?.z ?? -2.7 },
          side,
        ) ?? [0, 0, 0];
    } else if (isFloorTarget(beat.calloutTarget)) {
      // Underbody parts ride with the body (ride height / porpoising).
      const depth = 1 - (1 - FLOOR.FLAT_DEPTH) * scene.ground.flat;
      const world = getFloorAnchor(beat.calloutTarget, scene.ground.bodyY, depth) ?? [0, 0, 0];
      const side = Math.sign(camera.position[2] - camera.target[2]) || 1;
      point = [world[0], world[1], Math.abs(world[2]) * side];
    } else {
      const raw = getAnchor(beat.calloutTarget, scene.drsOpen);
      const wheels = beat.calloutTarget.startsWith("tire_") || beat.calloutTarget === "brake_fl";
      const lift = scene.pit.box > 0.5 ? scene.pit.liftY + Math.tan(scene.pit.pitch) * raw[0] : 0;
      const world: [number, number, number] = [raw[0], raw[1] + (wheels ? 0 : scene.ground.bodyY) + lift, raw[2]];
      // Mirror the anchor to whichever side of the car faces the camera.
      const side = Math.sign(camera.position[2] - camera.target[2]) || 1;
      point = [world[0], world[1], Math.abs(world[2]) * side];
    }
    const anchor = projectToScreen(point, camera, width, height);
    callout = (
      <TechCallout
        label={beat.calloutLabel}
        anchor={anchor}
        local={frame - beat.calloutFrame}
        remaining={remaining}
        fps={fps}
        theme={theme}
        accent={highlight}
        captionPosition={captionPosition}
        dyOverride={beat.calloutDy}
      />
    );
  }

  return (
    <AbsoluteFill style={{ background: theme.bg }}>
      {fontsReady ? <Scene3D scene={scene} camera={camera} theme={theme} width={width} height={height} /> : null}
      <AbsoluteFill>
        <ParcFermeBadge frame={frame + 12} fps={fps} theme={theme} topic={episode.topic} />
        {callout}
        {beat.infoCard ? (
          <InfoCard card={beat.infoCard} local={local} remaining={remaining} fps={fps} theme={theme} accent={highlight} />
        ) : null}
        {scene.pit.timer ? (
          <PitTimer
            value={scene.pit.timer.value}
            running={scene.pit.timer.running}
            doneSince={scene.pit.timer.doneSince}
            local={local}
            fps={fps}
            theme={theme}
          />
        ) : null}
        <KineticCaption
          key={beat.id}
          words={beat.captionWords}
          position={captionPosition}
          local={local}
          remaining={Math.min(remaining, length)}
          fps={fps}
          theme={theme}
          highlightColor={highlight}
        />
      </AbsoluteFill>
      {debugSafeZones ? <SafeZoneGuides /> : null}
      {episode.audioFile ? <Html5Audio src={staticFile(episode.audioFile)} /> : null}
    </AbsoluteFill>
  );
};
