import * as THREE from "three";

/**
 * Procedural geometry helpers for the F1 car: lofted bodies from superellipse
 * cross-sections, NACA-style airfoils for wings, and extruded side profiles.
 */

export interface Section {
  x: number;
  hw: number; // half width (z)
  yTop: number;
  yBot: number;
  zc?: number; // lateral centre
  nTop?: number; // superellipse exponent, upper half (2 = ellipse, higher = boxier)
  nBot?: number; // lower half
}

const catmull = (p0: number, p1: number, p2: number, p3: number, t: number) => {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
};

const sampleSections = (sections: Section[], perSegment: number): Required<Section>[] => {
  const full = sections.map((s) => ({ zc: 0, nTop: 2.4, nBot: 5, ...s }));
  const keys: (keyof Required<Section>)[] = ["x", "hw", "yTop", "yBot", "zc", "nTop", "nBot"];
  const out: Required<Section>[] = [];
  for (let i = 0; i < full.length - 1; i++) {
    const p0 = full[Math.max(0, i - 1)];
    const p1 = full[i];
    const p2 = full[i + 1];
    const p3 = full[Math.min(full.length - 1, i + 2)];
    for (let s = 0; s < perSegment; s++) {
      const t = s / perSegment;
      const o = {} as Required<Section>;
      for (const k of keys) o[k] = catmull(p0[k], p1[k], p2[k], p3[k], t);
      o.hw = Math.max(0.001, o.hw);
      out.push(o);
    }
  }
  out.push(full[full.length - 1]);
  return out;
};

const se = (v: number, n: number) => Math.sign(v) * Math.pow(Math.abs(v), 2 / n);

/**
 * Loft a closed body through cross-sections ordered along X.
 * `materialOf(theta, x)` assigns each face to a material group (theta: 0 = +Z side,
 * PI/2 = top, PI = -Z side, 3PI/2 = bottom), so one mesh can carry paint + carbon + stripes.
 */
export const loftGeometry = (
  sections: Section[],
  opts: {
    radial?: number;
    perSegment?: number;
    capStart?: boolean;
    capEnd?: boolean;
    materialOf?: (theta: number, x: number) => number;
    groups?: number;
  } = {},
): THREE.BufferGeometry => {
  const radial = opts.radial ?? 48;
  const stations = sampleSections(sections, opts.perSegment ?? 8);
  const positions: number[] = [];
  const uvs: number[] = [];
  for (let i = 0; i < stations.length; i++) {
    const s = stations[i];
    const yc = (s.yTop + s.yBot) / 2;
    const hh = (s.yTop - s.yBot) / 2;
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * Math.PI * 2;
      const c = Math.cos(th);
      const sn = Math.sin(th);
      const n = sn >= 0 ? s.nTop : s.nBot;
      positions.push(s.x, yc + hh * se(sn, n), s.zc + s.hw * se(c, n));
      uvs.push(j / radial, i / (stations.length - 1));
    }
  }
  const groupCount = opts.groups ?? 1;
  const groupIdx: number[][] = Array.from({ length: groupCount }, () => []);
  const row = radial + 1;
  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const g = opts.materialOf
        ? Math.min(groupCount - 1, opts.materialOf(((j + 0.5) / radial) * Math.PI * 2, stations[i].x))
        : 0;
      // Winding so normals point outwards for sections ordered front (+X) to back (-X).
      groupIdx[g].push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const addCap = (stationIndex: number, flip: boolean) => {
    const s = stations[stationIndex];
    const centre = positions.length / 3;
    positions.push(s.x, (s.yTop + s.yBot) / 2, s.zc);
    uvs.push(0.5, stationIndex === 0 ? 0 : 1);
    const g = opts.materialOf ? Math.min(groupCount - 1, opts.materialOf(Math.PI * 1.5, s.x)) : 0;
    for (let j = 0; j < radial; j++) {
      const a = stationIndex * row + j;
      if (flip) groupIdx[g].push(centre, a + 1, a);
      else groupIdx[g].push(centre, a, a + 1);
    }
  };
  if (opts.capStart !== false) addCap(0, true);
  if (opts.capEnd !== false) addCap(stations.length - 1, false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  const index: number[] = [];
  let start = 0;
  groupIdx.forEach((list, g) => {
    index.push(...list);
    geo.addGroup(start, list.length, g);
    start += list.length;
  });
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
};

/**
 * NACA 4-digit style airfoil as a 2D shape. Leading edge at (0,0), chord pointing to -X
 * (backwards on the car). `camber` < 0 gives an inverted (downforce) profile.
 */
export const airfoilShape = (chord: number, thickness = 0.12, camber = -0.06, camberPos = 0.45, n = 22) => {
  const upper: [number, number][] = [];
  const lower: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const beta = (i / n) * Math.PI;
    const xc = (1 - Math.cos(beta)) / 2; // cosine spacing
    const yt =
      5 * thickness * (0.2969 * Math.sqrt(xc) - 0.126 * xc - 0.3516 * xc ** 2 + 0.2843 * xc ** 3 - 0.1036 * xc ** 4);
    const m = camber;
    const p = camberPos;
    const yc = xc < p ? (m / p ** 2) * (2 * p * xc - xc ** 2) : (m / (1 - p) ** 2) * (1 - 2 * p + 2 * p * xc - xc ** 2);
    upper.push([-xc * chord, (yc + yt) * chord]);
    lower.push([-xc * chord, (yc - yt) * chord]);
  }
  const shape = new THREE.Shape();
  shape.moveTo(upper[n][0], upper[n][1]);
  for (let i = n - 1; i >= 0; i--) shape.lineTo(upper[i][0], upper[i][1]);
  for (let i = 1; i <= n; i++) shape.lineTo(lower[i][0], lower[i][1]);
  shape.closePath();
  return shape;
};

/** Extrude a 2D (XY) shape along Z, centred on z = 0 (or between z0 and z1). */
export const extrudeZ = (shape: THREE.Shape, z0: number, z1: number, bevel = 0) => {
  const depth = Math.abs(z1 - z0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
    curveSegments: 16,
  });
  geo.translate(0, 0, Math.min(z0, z1));
  geo.computeVertexNormals();
  return geo;
};

export const airfoilGeometry = (chord: number, z0: number, z1: number, thickness = 0.12, camber = -0.06) =>
  extrudeZ(airfoilShape(chord, thickness, camber), z0, z1);

export const polygonShape = (pts: [number, number][], smooth = false) => {
  const shape = new THREE.Shape();
  if (smooth) {
    const curve = new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const sampled = curve.getPoints(pts.length * 8);
    shape.moveTo(sampled[0].x, sampled[0].y);
    sampled.slice(1).forEach((p) => shape.lineTo(p.x, p.y));
  } else {
    shape.moveTo(pts[0][0], pts[0][1]);
    pts.slice(1).forEach(([x, y]) => shape.lineTo(x, y));
  }
  shape.closePath();
  return shape;
};

/** Tyre: lathe of a rounded section; axis along Z. */
export const tireGeometry = (outerR: number, innerR: number, width: number) => {
  const w = width / 2;
  const prof: [number, number][] = [
    [innerR, -w + 0.012],
    [innerR + 0.02, -w - 0.002],
    [(innerR + outerR) / 2, -w - 0.009],
    [outerR - 0.03, -w - 0.002],
    [outerR - 0.008, -w + 0.02],
    [outerR, -w + 0.05],
    [outerR, w - 0.05],
    [outerR - 0.008, w - 0.02],
    [outerR - 0.03, w + 0.002],
    [(innerR + outerR) / 2, w + 0.009],
    [innerR + 0.02, w + 0.002],
    [innerR, w - 0.012],
  ];
  const pts = new THREE.SplineCurve(prof.map(([r, y]) => new THREE.Vector2(r, y)))
    .getPoints(64)
    .map((p) => new THREE.Vector2(p.x, p.y));
  const geo = new THREE.LatheGeometry(pts, 72);
  geo.rotateX(Math.PI / 2); // lathe axis Y -> Z (axle)
  geo.computeVertexNormals();
  return geo;
};

/** Position + orientation for a cylinder spanning two points (Y-up unit cylinder). */
export const strutTransform = (a: [number, number, number], b: [number, number, number]) => {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = new THREE.Vector3().subVectors(vb, va);
  const length = dir.length();
  const mid = new THREE.Vector3().addVectors(va, vb).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return { position: mid, quaternion: quat, length };
};
