import React, { useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { PACK } from "../lib/trackSpec";

/**
 * Floor gap markers between our car and each rival ahead: a measuring line that draws itself
 * from nose to gearbox with end ticks, in the hologram accent (cyan on carbon, deep blue on light).
 */
export const GapMarkers: React.FC<{ xs: number[]; opacity: number; themeMix: number }> = ({ xs, opacity, themeMix }) => {
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: "#38D9FF", transparent: true, depthWrite: false, toneMapped: false }),
    [],
  );
  useLayoutEffect(() => {
    mat.color.set(themeMix > 0.5 ? "#38D9FF" : "#0A6FD6");
    mat.opacity = Math.min(1, Math.max(0, opacity)) * 0.95;
  }, [mat, opacity, themeMix]);
  if (opacity < 0.01) return null;

  const draw = Math.min(1, Math.max(0, opacity));
  const segs: [number, number][] = [];
  let prevNose = PACK.noseX;
  for (const x of xs) {
    segs.push([prevNose + 0.1, x + PACK.tailX - 0.1]);
    prevNose = x + PACK.noseX;
  }
  return (
    <group position={[0, 0.007, 0]}>
      {segs.map(([x0, x1], i) => {
        const len = Math.max(0.01, (x1 - x0) * draw);
        return (
          <group key={i}>
            <mesh material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[x0 + len / 2, 0, 0]} renderOrder={3}>
              <planeGeometry args={[len, 0.07]} />
            </mesh>
            {[x0, x0 + len].map((x, j) => (
              <mesh key={j} material={mat} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0, 0]} renderOrder={3}>
                <planeGeometry args={[0.07, 1.1]} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
};
