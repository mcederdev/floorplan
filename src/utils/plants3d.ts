import * as THREE from 'three';
import type { BedPlant } from './garden';
import { noise, shade, type Piece, type Vec3 } from './piece3d';

type TreeKind = 'hedge' | 'birch' | 'pine' | 'fruit-tree' | 'cherry' | 'maple';

const UP = new THREE.Vector3(0, 1, 0);

/** Branch between two points, thinner at its far end */
function addBranch(p: Piece, color: string, from: Vec3, to: Vec3, r0: number, r1: number) {
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const dir = b.clone().sub(a);
  const geometry = new THREE.CylinderGeometry(r1, r0, dir.length(), 7);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()));
  const mid = a.add(b).multiplyScalar(0.5);
  p.add(geometry, color, [mid.x, mid.y, mid.z]);
}

interface Crown {
  height: number;
  /** Where the leaves begin, as a share of the height */
  from: number;
  lumps: number;
  size: number;
  colors: string[];
  bark: string;
  trunk: number;
  /** Width of the crown at a level between 0 (bottom) and 1 (top) */
  shape: (level: number) => number;
}

/** Trees with a crown of leaves; heights are for a crown one metre wide */
const CROWNS: Record<Exclude<TreeKind, 'hedge' | 'pine'>, Crown> = {
  birch: {
    height: 2.1,
    from: 0.32,
    lumps: 26,
    size: 0.16,
    colors: ['#86A85C', '#769B52', '#9AB86C'],
    bark: '#E4E1D9',
    trunk: 0.034,
    shape: (t) => Math.sin(Math.PI * (0.16 + t * 0.8)) * 0.92,
  },
  'fruit-tree': {
    height: 1.15,
    from: 0.36,
    lumps: 22,
    size: 0.19,
    colors: ['#6B8F4A', '#7A9C55', '#5E8243'],
    bark: '#6E5946',
    trunk: 0.036,
    shape: (t) => Math.sqrt(Math.max(0, 1 - (t * 1.7 - 0.7) ** 2)),
  },
  cherry: {
    height: 1.2,
    from: 0.36,
    lumps: 26,
    size: 0.18,
    colors: ['#E9A9BD', '#F2C4D0', '#DD93AC'],
    bark: '#5C4840',
    trunk: 0.036,
    shape: (t) => Math.sqrt(Math.max(0, 1 - (t * 1.6 - 0.6) ** 2)),
  },
  maple: {
    height: 1.15,
    from: 0.38,
    lumps: 20,
    size: 0.18,
    colors: ['#A33B2E', '#B94B34', '#8E2F2B'],
    bark: '#5A463B',
    trunk: 0.026,
    shape: (t) => 1 - t * 0.55,
  },
};

/** `far` leaves out the loose leaves, for trees that are only seen from a distance */
export function addTree(p: Piece, kind: TreeKind, w: number, d: number, seed: number, far = false) {
  const random = (n: number) => noise(seed, n, kind.length);
  if (kind === 'hedge') {
    const height = 1.55;
    const count = Math.max(2, Math.round(w / 0.5));
    p.box('#3C5A34', [w, height - 0.14, d * 0.72], [0, height / 2 - 0.07, 0], 'leaf');
    for (let i = 0; i < count; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / count;
      for (const [k, y, z] of [[0, 0.4, 0.17], [1, 0.4, -0.17], [2, 1.12, 0.15], [3, 1.12, -0.15]]) {
        p.lump(['#456539', '#4D7041', '#3E5C34'][(i + k) % 3], 0.46, [x + (random(i * 4 + k) - 0.5) * 0.16, y, z * d], [0.86, 0.94, (d / 0.7) * 0.6], i + k, 'leaf', 0.36);
      }
      p.foliage(['#5C8250', '#6A9159', '#527648'][i % 3], 34, 0.075, [x, height * 0.55, 0], [0.42, height * 0.5, d * 0.6], i);
    }
    return;
  }
  if (kind === 'pine') {
    const height = w * 2.15 * (0.92 + random(1) * 0.16);
    p.tube('#5C4632', w * 0.02, w * 0.055, height * 0.9, [0, height * 0.45, 0]);
    const tiers = 8;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1);
      const r = (w / 2) * (1 - t * 0.86);
      const h = height * 0.25 * (1 - t * 0.35);
      const cone = new THREE.ConeGeometry(r, h, 11, 1, true);
      const position = cone.getAttribute('position');
      // Uneven skirt, so the branches do not end in a perfect circle
      for (let v = 0; v < position.count; v++) {
        if (position.getY(v) > 0) continue;
        const k = 0.86 + noise(position.getX(v), position.getZ(v), i, seed) * 0.28;
        position.setXYZ(v, position.getX(v) * k, position.getY(v) - (k - 1) * h * 0.5, position.getZ(v) * k);
      }
      p.add(cone, ['#38573F', '#42644A', '#304E39'][(i + seed) % 3], [0, height * (0.2 + t * 0.7), 0], 'leaf', [0, i * 1.3, 0]);
    }
    return;
  }
  const c = CROWNS[kind];
  const height = w * c.height * (0.94 + random(1) * 0.14);
  const start = height * c.from;
  const lean = (random(2) - 0.5) * w * 0.06;
  const top: Vec3 = [lean, height * 0.82, lean * 0.5];
  addBranch(p, c.bark, [0, 0, 0], top, w * c.trunk, w * c.trunk * 0.35);
  if (kind === 'birch') {
    for (let i = 0; i < 7; i++) {
      const t = 0.05 + i * 0.075;
      const r = w * c.trunk * (1 - t * 0.6);
      p.tube('#3B3D3E', r * 1.03, r * 1.04, 0.03 + random(i) * 0.05, [lean * t, height * t, lean * 0.5 * t]);
    }
  }
  for (let i = 0; i < c.lumps; i++) {
    const t = (i + 0.5) / c.lumps;
    const a = i * 2.39996 + random(3) * 6;
    // Leaves sit on the outside of the crown, with some further in
    const reach = c.shape(t) * (w / 2) * (i % 4 === 3 ? 0.3 : 0.7);
    const at: Vec3 = [
      Math.cos(a) * reach + lean * t,
      start + (height - start) * (0.06 + t * 0.86),
      Math.sin(a) * reach,
    ];
    if (i % 3 === 0 && t < 0.75) {
      addBranch(p, c.bark, [lean * t * 0.6, start * 0.85 + (at[1] - start) * 0.6, 0], at, w * c.trunk * 0.42, w * c.trunk * 0.14);
    }
    const r = w * c.size * (0.85 + random(10 + i) * 0.4) * (1 - t * 0.22);
    const color = c.colors[i % 3];
    p.leaves(shade(color, far ? 0 : -0.22), r * 0.9, at, seed + i, [1, 0.8, 1]);
    if (far) continue;
    p.foliage(color, 46, w * 0.036, at, [r, r * 0.8, r], seed + i);
    p.foliage(shade(color, 0.14), 16, w * 0.034, [at[0], at[1] + r * 0.12, at[2]], [r, r * 0.8, r], seed + i + 40);
    if (kind === 'fruit-tree' && i % 2 === 0) {
      const out = 1 + (w * c.size * 0.75) / Math.max(0.2, reach);
      p.ball('#C2402F', 0.055, [at[0] * out, at[1] - w * 0.04, at[2] * out], 'gloss');
    }
  }
}

/** One plant in a bed, standing at the origin */
export function addBedPlant(p: Piece, plant: BedPlant) {
  const { kind, size: s, tone } = plant;
  const seed = Math.round(tone * 1000);
  const pick = (colors: string[]) => colors[Math.floor(tone * colors.length) % colors.length];
  const random = (n: number) => noise(seed, n);
  switch (kind) {
    case 'grass': {
      const color = pick(['#A9A56A', '#8FA05F', '#BDAE74']);
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4;
        const h = s * (0.5 + random(i) * 0.45);
        const tilt = 0.12 + (i / 15) * 0.55;
        const blade = new THREE.ConeGeometry(0.014 + s * 0.006, h, 3, 1, true).translate(0, h / 2, 0);
        blade.rotateX(tilt).rotateY(a);
        p.add(blade, i % 3 ? color : shade(color, 0.16), [Math.sin(a) * 0.05, 0, Math.cos(a) * 0.05]);
        if (i % 4 === 0) {
          p.speck('#C7B384', 0.03, [Math.sin(a) * (0.05 + Math.sin(tilt) * h), Math.cos(tilt) * h, Math.cos(a) * (0.05 + Math.sin(tilt) * h)], [0.8, 2.6, 0.8]);
        }
      }
      break;
    }
    case 'lavender': {
      p.leaves('#5F7A5C', 0.2 * s, [0, 0.14 * s, 0], seed, [1.1, 0.8, 1.1]);
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4;
        const r = Math.sqrt((i + 0.5) / 14) * 0.24 * s;
        const h = (0.42 + random(i) * 0.12) * s;
        const spike = new THREE.ConeGeometry(0.026, 0.17 * s, 5).toNonIndexed();
        p.add(spike, i % 2 ? '#7B62A8' : '#9379BE', [Math.cos(a) * r, h, Math.sin(a) * r], 'matte', [Math.sin(a) * r * 1.2, 0, -Math.cos(a) * r * 1.2]);
      }
      break;
    }
    case 'shrub': {
      const color = pick(['#547A45', '#68884F', '#47693F']);
      for (let i = 0; i < 4; i++) {
        const a = i * 2.1 + tone * 6;
        p.leaves(i % 2 ? color : shade(color, 0.08), (0.24 + random(i) * 0.08) * s, [Math.cos(a) * 0.13 * s, (0.24 + i * 0.09) * s, Math.sin(a) * 0.13 * s], seed + i);
        p.foliage(shade(color, 0.12), 14, 0.055 * s, [Math.cos(a) * 0.13 * s, (0.24 + i * 0.09) * s, Math.sin(a) * 0.13 * s], [0.28 * s, 0.24 * s, 0.28 * s], seed + i);
      }
      // Every other shrub is a hydrangea in bloom
      if (tone > 0.45) {
        for (let i = 0; i < 6; i++) {
          const a = i * 2.4;
          const r = (0.12 + (i % 3) * 0.06) * s;
          p.leaves(tone > 0.7 ? '#EDE9DF' : '#C9A9CF', 0.1 * s, [Math.cos(a) * r, (0.68 - r * 0.7) * s, Math.sin(a) * r], seed + i, [1, 0.75, 1]);
        }
      }
      break;
    }
    case 'flower': {
      p.leaves('#5E8349', 0.2 * s, [0, 0.13 * s, 0], seed, [1.15, 0.75, 1.15]);
      const petals = pick(['#D9688A', '#F0E6D2', '#E6A63C', '#B3589B', '#D8553F']);
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4;
        const r = Math.sqrt((i + 0.4) / 8) * 0.24 * s;
        const h = (0.36 + random(i) * 0.2) * s;
        p.add(new THREE.CylinderGeometry(0.006, 0.008, h, 3, 1, true), '#6A8A4F', [Math.cos(a) * r, h / 2, Math.sin(a) * r]);
        p.add(new THREE.CylinderGeometry(0.052, 0.024, 0.032, 7), petals, [Math.cos(a) * r, h, Math.sin(a) * r]);
        p.speck('#C98A2B', 0.018, [Math.cos(a) * r, h + 0.018, Math.sin(a) * r]);
      }
      break;
    }
  }
}
