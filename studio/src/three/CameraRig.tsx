import React, { useLayoutEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { CameraState } from "../lib/camera";

/** Applies the pure, frame-derived camera state to the R3F camera before each render. */
export const CameraRig: React.FC<{ state: CameraState; width: number; height: number }> = ({ state, width, height }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    applyCamera(camera, state, width, height);
  }, [camera, state, width, height]);
  return null;
};

export const applyCamera = (cam: THREE.PerspectiveCamera, state: CameraState, width: number, height: number) => {
  cam.position.set(...state.position);
  cam.up.set(0, 1, 0);
  cam.lookAt(new THREE.Vector3(...state.target));
  if (state.roll) cam.rotateZ((state.roll * Math.PI) / 180);
  cam.fov = state.fov;
  cam.aspect = width / height;
  cam.near = 0.05;
  cam.far = 200;
  cam.setViewOffset(width, height, 0, -state.shiftY, width, height);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
};

/** Project a world point to composition pixels using the same camera maths as the 3D view. */
export const projectToScreen = (
  point: [number, number, number],
  state: CameraState,
  width: number,
  height: number,
): { x: number; y: number; visible: boolean } => {
  const cam = new THREE.PerspectiveCamera(state.fov, width / height, 0.05, 200);
  applyCamera(cam, state, width, height);
  const v = new THREE.Vector3(...point).project(cam);
  return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, visible: v.z < 1 && v.z > -1 };
};
