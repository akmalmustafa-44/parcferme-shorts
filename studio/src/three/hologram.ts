import * as THREE from "three";

/**
 * Hologram material for the "ghost" car (the virtual car / target pace): fresnel rim glow,
 * moving scanlines and a materialise sweep along X. Fragments ahead of uEdgeX are discarded,
 * with a bright band at the edge, so the car builds from the gearbox to the nose (reveal 0 -> 1)
 * and dissolves back.
 */
export const makeHologramMaterial = () =>
  new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color("#38D9FF") },
      uOpacity: { value: 1 },
      uTime: { value: 0 },
      uEdgeX: { value: 10 },
      uLight: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      varying vec3 vNormalV;
      varying vec3 vViewV;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vViewV = -mv.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      uniform float uEdgeX;
      uniform float uLight;
      varying vec3 vWorld;
      varying vec3 vNormalV;
      varying vec3 vViewV;
      void main() {
        if (vWorld.x > uEdgeX) discard;
        vec3 n = normalize(vNormalV);
        if (!gl_FrontFacing) n = -n;
        float fr = 1.0 - abs(dot(n, normalize(vViewV)));
        fr = pow(fr, 1.5);
        float scan = smoothstep(0.6, 1.0, 0.5 + 0.5 * sin(vWorld.y * 95.0 - uTime * 6.0));
        float edge = 1.0 - smoothstep(0.0, 0.22, uEdgeX - vWorld.x);
        float a = 0.08 + 0.7 * fr + 0.16 * scan + 0.85 * edge;
        // Dark studio: glowing additive cyan. Light studio: deeper ink with normal blending.
        vec3 ink = mix(uColor, uColor * 0.55, uLight);
        vec3 col = ink * (0.5 + 0.9 * fr + 0.35 * scan) + vec3(0.75) * edge;
        gl_FragColor = vec4(col, clamp(a * uOpacity * mix(1.0, 1.25, uLight), 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

export interface HologramLook {
  /** 0 gone .. 1 fully built. */
  reveal: number;
  /** World x of the car's origin (the sweep runs over [x - 2.8, x + 3.3]). */
  originX: number;
  color: string;
  time: number;
  /** 0 carbon studio .. 1 light studio. */
  light: number;
  /** Opacity multiplier (the X-ray bodywork stays faint so the floor reads through it). */
  fade?: number;
}

export const updateHologram = (mat: THREE.ShaderMaterial, look: HologramLook) => {
  const u = mat.uniforms;
  (u.uColor.value as THREE.Color).set(look.color);
  u.uTime.value = look.time;
  u.uEdgeX.value = look.originX - 2.8 + 6.3 * Math.min(1, Math.max(0, look.reveal));
  u.uLight.value = look.light;
  u.uOpacity.value = (0.25 + 0.75 * Math.min(1, look.reveal * 1.5)) * (look.fade ?? 1);
  const blending = look.light > 0.5 ? THREE.NormalBlending : THREE.AdditiveBlending;
  if (mat.blending !== blending) mat.blending = blending;
};
