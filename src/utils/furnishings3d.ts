import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { getSeats, type PlacedFurnishing } from './furnishings';

type Vec3 = [number, number, number];
type Finish = 'matte' | 'gloss' | 'metal' | 'glass' | 'glow';

const OAK = '#C49A6C';
const WALNUT = '#7A5638';
const DARK = '#25282D';
const STEEL = '#B9BEC4';
const BRASS = '#C2A062';
const WHITE = '#F3F1EC';
const FRONT = '#59685F';
const STONE = '#E9E6E0';
const LINEN = '#E6E0D5';
const CLAY = '#B9765A';
const LEAVES = ['#4F7347', '#6A8B57', '#3F6240'];
const LIGHT = '#FFE3AE';

const TURN = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 } as const;

/**
 * Collects simple coloured shapes for one piece of furniture. The piece stands with its middle at
 * the origin, its back towards -z and its front towards +z.
 */
class Piece {
  readonly parts: { geometry: THREE.BufferGeometry; color: string; finish: Finish }[] = [];

  add(geometry: THREE.BufferGeometry, color: string, at: Vec3, finish: Finish = 'matte', turn: Vec3 = [0, 0, 0]) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.applyMatrix4(
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at)
    );
    this.parts.push({ geometry: flat, color, finish });
  }
  box(color: string, size: Vec3, at: Vec3, finish?: Finish, turn?: Vec3) {
    this.add(new THREE.BoxGeometry(...size), color, at, finish, turn);
  }
  /** Box with soft edges, for textiles and upholstery */
  soft(color: string, size: Vec3, at: Vec3, turn?: Vec3) {
    const radius = Math.min(0.06, Math.min(...size) * 0.42);
    this.add(new RoundedBoxGeometry(...size, 2, radius), color, at, 'matte', turn);
  }
  tube(color: string, top: number, bottom: number, height: number, at: Vec3, finish?: Finish, turn?: Vec3) {
    this.add(new THREE.CylinderGeometry(top, bottom, height, 16), color, at, finish, turn);
  }
  ball(color: string, radius: number, at: Vec3, finish?: Finish, scale: Vec3 = [1, 1, 1]) {
    this.add(new THREE.SphereGeometry(radius, 12, 9).scale(...scale), color, at, finish);
  }
  legs(color: string, w: number, d: number, height: number, thick = 0.04) {
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        this.box(color, [thick, height, thick], [x * (w / 2 - thick), height / 2, z * (d / 2 - thick)]);
      }
    }
  }
}

const shade = (color: string, amount: number) => {
  const c = new THREE.Color(color);
  return `#${c.lerp(new THREE.Color(amount > 0 ? '#ffffff' : '#000000'), Math.abs(amount)).getHexString()}`;
};

function addChair(p: Piece, x: number, z: number, turn: number) {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const at = (lx: number, y: number, lz: number): Vec3 => [x + lx * cos + lz * sin, y, z - lx * sin + lz * cos];
  const spin: Vec3 = [0, turn, 0];
  p.add(new RoundedBoxGeometry(0.44, 0.06, 0.44, 2, 0.025), '#5F6B66', at(0, 0.45, 0), 'matte', spin);
  p.add(new RoundedBoxGeometry(0.42, 0.28, 0.035, 2, 0.015), OAK, at(0, 0.72, -0.2), 'matte', spin);
  for (const lx of [-0.18, 0.18]) {
    p.add(new THREE.BoxGeometry(0.032, 0.42, 0.032), OAK, at(lx, 0.21, 0.18), 'matte', spin);
    p.add(new THREE.BoxGeometry(0.032, 0.82, 0.032), OAK, at(lx, 0.41, -0.2), 'matte', spin);
  }
}

function addPlant(p: Piece, height: number, spread: number, pot: string) {
  const potH = height * 0.26;
  p.tube(pot, spread * 0.34, spread * 0.25, potH, [0, potH / 2, 0]);
  p.tube('#4A3A2C', spread * 0.3, spread * 0.3, 0.01, [0, potH + 0.002, 0]);
  const stems = height > 1 ? 11 : 8;
  for (let i = 0; i < stems; i++) {
    const a = i * 2.4;
    const t = (i + 1) / stems;
    const reach = spread * (0.16 + 0.24 * (1 - t));
    const y = potH + (height - potH) * (0.25 + 0.66 * t);
    p.tube('#6B5A42', 0.007, 0.01, y - potH, [Math.cos(a) * reach * 0.4, (y + potH) / 2, Math.sin(a) * reach * 0.4]);
    p.ball(LEAVES[i % 3], spread * 0.24, [Math.cos(a) * reach, y, Math.sin(a) * reach], 'matte', [1, 0.62, 1]);
  }
}

function addBooks(p: Piece, from: number, to: number, y: number, z: number, seed: number) {
  const colors = ['#34506E', '#B5674A', '#D8CBB6', '#5E7B50', '#F0EDE6', '#C79A4B', '#3B4048'];
  let x = from;
  for (let i = 0; x < to - 0.05; i++) {
    const r = (seed * 7 + i * 13) % 10;
    // A gap now and then keeps the shelf from looking like a wall of books
    if (r === 3) {
      x += 0.14;
      continue;
    }
    const w = 0.032 + r * 0.004;
    const h = 0.2 + (r % 4) * 0.022;
    p.box(colors[(seed + i) % colors.length], [w - 0.004, h, 0.17], [x + w / 2, y + h / 2, z]);
    x += w;
  }
}

/** Cabinet fronts with a thin gap between the doors, towards +z */
function addFronts(p: Piece, color: string, w: number, d: number, y0: number, y1: number, columns: number, rows = 1) {
  const cw = w / columns;
  const rh = (y1 - y0) / rows;
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      const x = -w / 2 + cw * (c + 0.5);
      const y = y0 + rh * (r + 0.5);
      p.box(color, [cw - 0.008, rh - 0.008, 0.02], [x, y, d / 2 - 0.01]);
      const wide = rows > 1;
      p.box(
        BRASS,
        wide ? [Math.min(0.16, cw * 0.4), 0.012, 0.02] : [0.012, Math.min(0.2, rh * 0.4), 0.02],
        wide ? [x, y + rh * 0.3, d / 2 + 0.012] : [x + (c % 2 ? -1 : 1) * (cw / 2 - 0.045), rh > 1 ? y : y1 - 0.16, d / 2 + 0.012],
        'metal'
      );
    }
  }
}

function addTap(p: Piece, x: number, y: number, z: number) {
  p.tube(BRASS, 0.012, 0.014, 0.28, [x, y + 0.14, z], 'metal');
  p.box(BRASS, [0.02, 0.02, 0.18], [x, y + 0.28, z + 0.08], 'metal');
}

function buildPiece(item: PlacedFurnishing, ceiling: number): Piece {
  const p = new Piece();
  const { width: w, depth: d } = item;
  const color = item.color;
  // Varies patterns between pieces of the same kind, the same way every time
  const seed = Math.abs(Math.round(item.x * 10 + item.y * 7));

  switch (item.kind) {
    // --- Kitchen ---
    case 'worktop':
      p.box(STONE, [w, 0.04, d], [0, 0.92, 0], 'gloss');
      // A deep worktop is seen from both sides: panel under the overhang at the back
      if (d > 0.8) p.box(OAK, [w - 0.04, 0.9, 0.03], [0, 0.45, d / 2 - 0.68]);
      break;
    case 'cabinet':
      p.box(shade(FRONT, -0.35), [w, 0.8, d - 0.04], [0, 0.5, -0.02]);
      p.box(DARK, [w, 0.1, d - 0.1], [0, 0.05, -0.04]);
      addFronts(p, FRONT, w, d, 0.1, 0.9, Math.max(1, Math.round(w / 0.55)), 3);
      break;
    case 'sink':
      p.box(shade(color ?? FRONT, -0.35), [w, 0.8, d - 0.04], [0, 0.5, -0.02]);
      p.box(DARK, [w, 0.1, d - 0.1], [0, 0.05, -0.04]);
      addFronts(p, color ?? FRONT, w, d, 0.1, 0.9, 2);
      for (const [x, bw] of [[-w * 0.16, w * 0.44], [w * 0.245, w * 0.27]]) {
        p.box(STEEL, [bw, 0.008, d * 0.62], [x, 0.943, 0.02], 'metal');
        p.box('#7D838A', [bw - 0.05, 0.006, d * 0.62 - 0.05], [x, 0.947, 0.02], 'metal');
      }
      addTap(p, -w * 0.02, 0.94, -d / 2 + 0.07);
      p.tube('#6E8F78', 0.03, 0.03, 0.16, [w * 0.42, 1.02, -d / 2 + 0.08], 'gloss');
      break;
    case 'hob':
      p.box(shade(FRONT, -0.35), [w, 0.8, d - 0.04], [0, 0.5, -0.02]);
      p.box(DARK, [w, 0.1, d - 0.1], [0, 0.05, -0.04]);
      p.box(FRONT, [w - 0.008, 0.17, 0.02], [0, 0.195, d / 2 - 0.01]);
      // Oven under an induction hob with a built-in fan in the middle
      p.box('#17191C', [w - 0.02, 0.58, 0.03], [0, 0.58, d / 2 - 0.01], 'gloss');
      p.box('#3A2A1C', [w * 0.68, 0.3, 0.006], [0, 0.53, d / 2 + 0.008], 'gloss');
      p.box(STEEL, [w * 0.74, 0.02, 0.03], [0, 0.74, d / 2 + 0.03], 'metal');
      p.box('#7FD0E0', [0.1, 0.03, 0.004], [0, 0.82, d / 2 + 0.007], 'glow');
      p.box('#101214', [w * 0.92, 0.01, d * 0.84], [0, 0.945, 0], 'gloss');
      p.box('#3C4148', [0.11, 0.006, d * 0.7], [0, 0.952, 0], 'metal');
      for (const x of [-0.25, 0.25]) {
        for (const z of [-0.2, 0.2]) {
          p.tube('#4B5058', d * 0.14, d * 0.14, 0.002, [w * x, 0.951, d * z], 'gloss');
        }
      }
      p.tube('#A8452F', 0.11, 0.1, 0.13, [w * 0.25, 1.015, -d * 0.2], 'gloss');
      p.tube('#A8452F', 0.112, 0.112, 0.015, [w * 0.25, 1.087, -d * 0.2], 'gloss');
      p.ball(BRASS, 0.016, [w * 0.25, 1.105, -d * 0.2], 'metal');
      break;
    case 'dishwasher':
      p.box(shade(FRONT, -0.35), [w, 0.8, d - 0.04], [0, 0.5, -0.02]);
      p.box(DARK, [w, 0.1, d - 0.1], [0, 0.05, -0.04]);
      p.box(FRONT, [w - 0.008, 0.79, 0.02], [0, 0.5, d / 2 - 0.01]);
      p.box(BRASS, [0.24, 0.012, 0.02], [0, 0.82, d / 2 + 0.012], 'metal');
      break;
    case 'wine-fridge':
      p.box('#17191C', [w, 0.8, d - 0.04], [0, 0.5, -0.02]);
      p.box(DARK, [w, 0.1, d - 0.1], [0, 0.05, -0.04]);
      p.box('#5A3F28', [w - 0.09, 0.7, 0.01], [0, 0.5, d / 2 - 0.016], 'glow');
      for (let row = 0; row < 5; row++) {
        const y = 0.2 + row * 0.145;
        p.box(OAK, [w - 0.1, 0.012, 0.02], [0, y - 0.045, d / 2 + 0.002]);
        for (let i = 0; i < 5; i++) {
          p.tube(['#3E1720', '#24382A', '#6B5A2A'][(row + i) % 3], 0.036, 0.036, 0.03, [(i - 2) * 0.096, y, d / 2 + 0.004], 'gloss', [Math.PI / 2, 0, 0]);
        }
      }
      for (const s of [-1, 1]) {
        p.box('#17191C', [0.035, 0.79, 0.03], [s * (w / 2 - 0.022), 0.5, d / 2 + 0.01], 'gloss');
        p.box('#17191C', [w - 0.01, 0.035, 0.03], [0, 0.5 + s * 0.377, d / 2 + 0.01], 'gloss');
      }
      p.box(STEEL, [0.018, 0.5, 0.025], [w / 2 - 0.02, 0.5, d / 2 + 0.04], 'metal');
      break;
    case 'fridge':
    case 'freezer':
      p.box('#8E949A', [w, 2.08, d - 0.05], [0, 1.06, -0.025], 'metal');
      p.box(DARK, [w, 0.08, d - 0.1], [0, 0.04, -0.03]);
      p.box(STEEL, [w - 0.01, 2.0, 0.045], [0, 1.09, d / 2 - 0.022], 'metal');
      p.box(DARK, [0.02, 0.9, 0.03], [(item.kind === 'fridge' ? 1 : -1) * (w / 2 - 0.05), 1.15, d / 2 + 0.03], 'metal');
      if (item.kind === 'freezer') p.box('#17191C', [0.2, 0.34, 0.01], [0.02, 1.35, d / 2 + 0.003], 'gloss');
      else p.box('#7FD0E0', [0.1, 0.03, 0.006], [0, 1.72, d / 2 + 0.003], 'glow');
      break;
    case 'oven-tower':
      p.box(shade(FRONT, -0.35), [w, 2.0, d - 0.04], [0, 1.1, -0.02]);
      p.box(DARK, [w, 0.1, d - 0.1], [0, 0.05, -0.04]);
      p.box(FRONT, [w - 0.008, 0.6, 0.02], [0, 0.4, d / 2 - 0.01]);
      p.box(FRONT, [w - 0.008, 0.33, 0.02], [0, 1.935, d / 2 - 0.01]);
      for (const [y, h] of [[1.01, 0.58], [1.54, 0.42]]) {
        p.box('#17191C', [w - 0.02, h, 0.03], [0, y, d / 2 - 0.01], 'gloss');
        p.box('#3A2A1C', [w * 0.62, h * 0.5, 0.006], [0, y - h * 0.08, d / 2 + 0.008], 'gloss');
        p.box(STEEL, [w * 0.74, 0.018, 0.03], [0, y + h * 0.28, d / 2 + 0.03], 'metal');
      }
      break;
    case 'wall-cabinet':
      p.box(shade(color ?? FRONT, -0.2), [w, 0.72, d - 0.02], [0, 1.82, -0.01]);
      addFronts(p, color ?? FRONT, w, d, 1.46, 2.18, Math.max(1, Math.round(w / 0.5)));
      p.box(LIGHT, [w - 0.1, 0.008, 0.03], [0, 1.455, 0], 'glow');
      break;
    case 'barstool':
      p.tube(DARK, 0.17, 0.18, 0.02, [0, 0.01, 0], 'metal');
      p.tube(DARK, 0.02, 0.02, 0.62, [0, 0.32, 0], 'metal');
      p.tube('#8B5E3C', 0.19, 0.17, 0.07, [0, 0.66, 0]);
      p.soft('#8B5E3C', [0.36, 0.2, 0.05], [0, 0.8, -0.16]);
      p.box(DARK, [0.26, 0.018, 0.018], [0, 0.26, 0.12], 'metal');
      break;
    case 'dining-table': {
      p.box(OAK, [w, 0.045, d], [0, 0.72, 0]);
      for (const s of [-1, 1]) {
        p.box(OAK, [0.07, 0.7, d * 0.62], [s * (w / 2 - Math.min(0.32, w * 0.18)), 0.35, 0]);
      }
      const { perSide, ends } = getSeats(w);
      for (let i = 0; i < perSide; i++) {
        const x = -w / 2 + (w / perSide) * (i + 0.5);
        addChair(p, x, d / 2 + 0.14, Math.PI);
        addChair(p, x, -d / 2 - 0.14, 0);
      }
      if (ends) {
        addChair(p, w / 2 + 0.14, 0, -Math.PI / 2);
        addChair(p, -w / 2 - 0.14, 0, Math.PI / 2);
      }
      if (w > 1.2) {
        p.box('#CFC6B4', [w * 0.62, 0.004, 0.34], [0, 0.745, 0]);
        p.tube('#DAD6CC', 0.05, 0.075, 0.2, [0, 0.845, 0], 'gloss');
        for (let i = 0; i < 6; i++) {
          p.ball(LEAVES[i % 3], 0.06, [Math.cos(i * 1.05) * 0.07, 1.02 + (i % 3) * 0.05, Math.sin(i * 1.05) * 0.07]);
        }
        p.tube('#B98F62', 0.17, 0.11, 0.07, [w * 0.2, 0.78, 0]);
        for (const [i, fruit] of ['#C8553D', '#D9A441', '#7E9B4E'].entries()) {
          p.ball(fruit, 0.042, [w * 0.2 + (i - 1) * 0.07, 0.83, (i % 2) * 0.05 - 0.02]);
        }
      }
      break;
    }

    // --- Living areas ---
    case 'sofa':
    case 'outdoor-sofa': {
      const outdoor = item.kind === 'outdoor-sofa';
      const c = color ?? (outdoor ? '#C9C6BD' : '#6F7C8A');
      const frame = outdoor ? WALNUT : c;
      const inner = w - 0.36;
      if (outdoor) p.box(frame, [w, 0.06, d], [0, 0.24, 0]);
      else p.soft(frame, [w, 0.24, d], [0, 0.24, 0]);
      p.soft(frame, [w, outdoor ? 0.42 : 0.56, 0.17], [0, outdoor ? 0.45 : 0.5, -d / 2 + 0.085]);
      for (const s of [-1, 1]) p.soft(frame, [0.17, 0.42, d], [s * (w / 2 - 0.085), 0.4, 0]);
      const seats = w > 2 ? 3 : 2;
      const sw = inner / seats;
      for (let i = 0; i < seats; i++) {
        const x = -inner / 2 + sw * (i + 0.5);
        p.soft(shade(c, 0.12), [sw - 0.015, 0.16, d - 0.2], [x, 0.43, 0.09]);
        p.soft(shade(c, 0.12), [sw - 0.03, 0.38, 0.17], [x, 0.68, -d / 2 + 0.25], [-0.16, 0, 0]);
      }
      p.soft('#C79A4B', [0.44, 0.42, 0.13], [-inner / 2 + 0.2, 0.7, -d / 2 + 0.41], [-0.3, 0.25, 0]);
      p.soft('#EDE8DD', [0.42, 0.4, 0.13], [inner / 2 - 0.2, 0.7, -d / 2 + 0.41], [-0.3, -0.25, 0]);
      // Throw over one of the arms
      if (!outdoor) p.box('#D9CDBA', [0.2, 0.018, d * 0.5], [w / 2 - 0.085, 0.618, 0.08]);
      p.legs(outdoor ? WALNUT : DARK, w - 0.1, d - 0.08, 0.13);
      break;
    }
    case 'armchair': {
      const c = color ?? '#8A9A83';
      p.soft(c, [w - 0.1, 0.17, d - 0.12], [0, 0.4, 0.04]);
      p.soft(c, [w - 0.12, 0.6, 0.14], [0, 0.72, -d / 2 + 0.14], [-0.18, 0, 0]);
      p.soft('#EDE8DD', [0.4, 0.28, 0.11], [0, 0.63, -d / 2 + 0.28], [-0.25, 0, 0]);
      for (const s of [-1, 1]) {
        p.box(OAK, [0.05, 0.04, d - 0.1], [s * (w / 2 - 0.025), 0.58, 0]);
        for (const z of [-1, 1]) p.box(OAK, [0.04, 0.57, 0.04], [s * (w / 2 - 0.025), 0.285, z * (d / 2 - 0.09)]);
        p.box(OAK, [0.03, 0.05, d - 0.2], [s * (w / 2 - 0.025), 0.3, 0]);
      }
      break;
    }
    case 'outdoor-chair':
      p.legs(WALNUT, w, d, 0.56, 0.05);
      for (const s of [-1, 1]) p.box(WALNUT, [0.07, 0.035, d], [s * (w / 2 - 0.035), 0.575, 0]);
      p.box(WALNUT, [w - 0.06, 0.05, d - 0.06], [0, 0.26, 0]);
      p.soft('#C9C6BD', [w - 0.14, 0.14, d - 0.12], [0, 0.36, 0.04]);
      p.soft('#C9C6BD', [w - 0.16, 0.42, 0.13], [0, 0.6, -d / 2 + 0.13], [-0.18, 0, 0]);
      break;
    case 'coffee-table':
      p.box(OAK, [w, 0.035, d], [0, 0.38, 0]);
      p.box(OAK, [w - 0.16, 0.02, d - 0.12], [0, 0.14, 0]);
      p.legs(DARK, w - 0.04, d - 0.04, 0.37);
      p.box('#34506E', [0.26, 0.03, 0.19], [-w * 0.24, 0.413, 0.03]);
      p.box('#E8E2D6', [0.22, 0.025, 0.16], [-w * 0.24, 0.44, 0.02]);
      p.tube(CLAY, 0.035, 0.05, 0.14, [w * 0.24, 0.467, -0.04]);
      for (let i = 0; i < 3; i++) p.ball(LEAVES[i], 0.045, [w * 0.24 + (i - 1) * 0.04, 0.6 + (i % 2) * 0.05, -0.04]);
      break;
    case 'side-table':
      p.tube(OAK, w / 2, w / 2, 0.025, [0, 0.49, 0]);
      p.tube(DARK, 0.015, 0.015, 0.48, [0, 0.24, 0], 'metal');
      p.tube(DARK, w * 0.34, w * 0.34, 0.015, [0, 0.008, 0], 'metal');
      p.tube(WHITE, 0.035, 0.028, 0.08, [w * 0.12, 0.54, 0.02], 'gloss');
      p.box('#8A9A83', [0.15, 0.02, 0.11], [-w * 0.14, 0.513, -0.03]);
      break;
    case 'pouf':
      p.add(new THREE.CylinderGeometry(w / 2, w / 2 - 0.02, 0.4, 20), color ?? '#B5674A', [0, 0.22, 0]);
      p.tube(shade(color ?? '#B5674A', 0.12), w / 2 - 0.03, w / 2, 0.03, [0, 0.435, 0]);
      break;
    case 'bench':
      p.legs(OAK, w - 0.06, d - 0.04, 0.38);
      p.box(OAK, [w, 0.04, d], [0, 0.38, 0]);
      p.soft('#D8CBB6', [w - 0.04, 0.09, d - 0.03], [0, 0.44, 0]);
      p.soft('#B5674A', [w * 0.32, 0.03, d + 0.01], [-w * 0.24, 0.5, 0]);
      break;
    case 'sideboard':
    case 'dresser': {
      const h = item.kind === 'sideboard' ? 0.72 : 0.84;
      p.legs(DARK, w - 0.12, d - 0.06, 0.14);
      p.box(shade(OAK, -0.12), [w, h - 0.12, d - 0.03], [0, h / 2 + 0.07, -0.015]);
      addFronts(p, OAK, w, d, 0.14, h, Math.round(w / 0.55), item.kind === 'sideboard' ? 1 : 3);
      p.box(OAK, [w + 0.02, 0.025, d + 0.01], [0, h + 0.022, 0]);
      const top = h + 0.035;
      p.tube(CLAY, 0.05, 0.08, 0.24, [-w * 0.34, top + 0.12, 0]);
      for (let i = 0; i < 5; i++) {
        p.ball(LEAVES[i % 3], 0.06, [-w * 0.34 + Math.cos(i * 1.3) * 0.07, top + 0.32 + (i % 3) * 0.05, Math.sin(i * 1.3) * 0.06]);
      }
      p.tube(BRASS, 0.06, 0.07, 0.02, [w * 0.34, top + 0.01, 0], 'metal');
      p.tube(BRASS, 0.01, 0.01, 0.26, [w * 0.34, top + 0.14, 0], 'metal');
      p.tube(LIGHT, 0.07, 0.12, 0.17, [w * 0.34, top + 0.34, 0], 'glow');
      p.box('#EDE8DD', [0.24, 0.05, 0.17], [w * 0.05, top + 0.025, 0.02]);
      break;
    }
    case 'console':
      p.box(OAK, [w, 0.035, d], [0, 0.82, 0]);
      p.box(OAK, [w - 0.08, 0.1, d - 0.03], [0, 0.75, 0]);
      p.legs(DARK, w - 0.02, d, 0.8, 0.03);
      p.tube('#DAD6CC', 0.05, 0.07, 0.22, [-w * 0.32, 0.95, 0], 'gloss');
      for (let i = 0; i < 4; i++) {
        p.ball(LEAVES[i % 3], 0.05, [-w * 0.32 + (i - 1.5) * 0.045, 1.12 + (i % 2) * 0.07, 0]);
      }
      p.tube('#B98F62', 0.1, 0.07, 0.045, [w * 0.25, 0.86, 0]);
      break;
    case 'bookcase': {
      const h = 2.15;
      const bays = Math.max(1, Math.round(w / 0.8));
      const bw = w / bays;
      p.box(shade(OAK, -0.25), [w, h, 0.02], [0, h / 2 + 0.02, -d / 2 + 0.01]);
      for (let i = 0; i <= bays; i++) {
        p.box(OAK, [0.03, h, d], [-w / 2 + 0.015 + (i * (w - 0.03)) / bays, h / 2 + 0.02, 0]);
      }
      for (let s = 0; s <= 6; s++) {
        const y = 0.06 + (s * (h - 0.05)) / 6;
        p.box(OAK, [w, 0.025, d], [0, y, 0]);
        if (s === 6) break;
        for (let b = 0; b < bays; b++) {
          const x0 = -w / 2 + bw * b + 0.04;
          const what = (seed + s * 3 + b * 5) % 6;
          if (what === 1) {
            p.tube(CLAY, 0.05, 0.07, 0.17, [x0 + bw * 0.3, y + 0.1, 0.02]);
            p.box('#D8CBB6', [bw * 0.36, 0.16, 0.2], [x0 + bw * 0.7 - 0.04, y + 0.095, 0]);
          } else {
            addBooks(p, x0, x0 + bw * (what === 3 ? 0.5 : 0.88), y + 0.013, -0.01, seed + s * 2 + b);
            if (what === 3) {
              p.tube(WHITE, 0.05, 0.04, 0.08, [x0 + bw * 0.72, y + 0.053, 0.02], 'gloss');
              p.ball(LEAVES[s % 3], 0.085, [x0 + bw * 0.72, y + 0.15, 0.02]);
            }
          }
        }
      }
      break;
    }
    case 'desk':
      p.box(OAK, [w, 0.035, d], [0, 0.735, 0]);
      p.legs(DARK, w - 0.04, d - 0.04, 0.72);
      p.box('#17191C', [0.58, 0.34, 0.025], [0, 1.09, -d / 2 + 0.14], 'gloss');
      p.box('#3E5C7A', [0.55, 0.31, 0.004], [0, 1.09, -d / 2 + 0.155], 'glow');
      p.box(DARK, [0.05, 0.2, 0.03], [0, 0.85, -d / 2 + 0.12], 'metal');
      p.box(DARK, [0.22, 0.012, 0.15], [0, 0.76, -d / 2 + 0.14], 'metal');
      p.box('#D9DCE0', [0.4, 0.015, 0.13], [0, 0.76, 0.1]);
      p.tube(BRASS, 0.06, 0.07, 0.02, [-w / 2 + 0.16, 0.765, -d / 2 + 0.14], 'metal');
      p.tube(BRASS, 0.008, 0.008, 0.38, [-w / 2 + 0.16, 0.95, -d / 2 + 0.14], 'metal');
      p.tube(LIGHT, 0.045, 0.085, 0.1, [-w / 2 + 0.16, 1.17, -d / 2 + 0.17], 'glow');
      p.tube(WHITE, 0.035, 0.03, 0.09, [w / 2 - 0.16, 0.8, 0], 'gloss');
      break;
    case 'desk-chair':
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        p.box(DARK, [0.26, 0.03, 0.035], [Math.cos(a) * 0.13, 0.06, Math.sin(a) * 0.13], 'metal', [0, -a, 0]);
        p.ball(DARK, 0.028, [Math.cos(a) * 0.25, 0.028, Math.sin(a) * 0.25]);
      }
      p.tube(DARK, 0.025, 0.025, 0.36, [0, 0.25, 0], 'metal');
      p.soft('#4D5862', [0.48, 0.08, 0.46], [0, 0.46, 0.02]);
      p.soft('#4D5862', [0.44, 0.52, 0.07], [0, 0.82, -0.22], [-0.08, 0, 0]);
      break;

    // --- Bedrooms ---
    case 'bed': {
      const c = color ?? '#A9ABA8';
      p.soft(shade(c, -0.18), [w + 0.06, 1.05, 0.1], [0, 0.55, -d / 2 + 0.05]);
      p.box(OAK, [w, 0.16, d - 0.1], [0, 0.22, 0.05]);
      p.legs(DARK, w - 0.12, d - 0.16, 0.15, 0.05);
      p.soft(WHITE, [w - 0.04, 0.24, d - 0.12], [0, 0.42, 0.05]);
      const cover = d - 0.75;
      p.soft(LINEN, [w + 0.05, 0.13, cover], [0, 0.52, d / 2 - cover / 2 + 0.01]);
      p.soft(shade(LINEN, 0.35), [w + 0.055, 0.135, 0.22], [0, 0.524, d / 2 - cover + 0.08]);
      p.soft(c, [w + 0.07, 0.14, 0.6], [0, 0.522, d / 2 - 0.42]);
      const pillows = w > 1.35 ? 2 : 1;
      const pw = w / pillows;
      for (let i = 0; i < pillows; i++) {
        const x = -w / 2 + pw * (i + 0.5);
        p.soft(WHITE, [Math.min(0.72, pw - 0.08), 0.15, 0.46], [x, 0.63, -d / 2 + 0.36], [0.35, 0, 0]);
        p.soft(c, [Math.min(0.46, pw - 0.2), 0.36, 0.12], [x, 0.73, -d / 2 + 0.56], [-0.42, 0, 0]);
      }
      break;
    }
    case 'nightstand':
      p.legs(DARK, w - 0.06, d - 0.06, 0.14, 0.03);
      p.box(shade(OAK, -0.12), [w, 0.34, d - 0.03], [0, 0.31, -0.015]);
      addFronts(p, OAK, w, d, 0.15, 0.47, 1, 2);
      p.box(OAK, [w + 0.01, 0.02, d], [0, 0.49, 0]);
      p.tube(CLAY, 0.05, 0.07, 0.14, [-w * 0.16, 0.57, -0.04]);
      p.tube(LIGHT, 0.075, 0.12, 0.17, [-w * 0.16, 0.73, -0.04], 'glow');
      p.box('#34506E', [0.13, 0.025, 0.18], [w * 0.24, 0.513, 0.02]);
      p.box('#EDE8DD', [0.12, 0.02, 0.17], [w * 0.24, 0.535, 0.02]);
      break;
    case 'wardrobe': {
      const c = color ?? '#EAE6DE';
      p.box(shade(c, -0.2), [w, 2.2, d - 0.03], [0, 1.14, -0.015]);
      p.box(DARK, [w, 0.06, d - 0.08], [0, 0.03, -0.03]);
      addFronts(p, c, w, d, 0.06, 2.24, Math.max(1, Math.round(w / 0.5)));
      break;
    }
    case 'open-wardrobe': {
      const h = 2.25;
      p.box(shade(OAK, -0.22), [w, h, 0.02], [0, h / 2, -d / 2 + 0.01]);
      const bays = Math.max(1, Math.round(w / 0.9));
      const bw = w / bays;
      for (let i = 0; i <= bays; i++) p.box(OAK, [0.03, h, d], [-w / 2 + 0.015 + (i * (w - 0.03)) / bays, h / 2, 0]);
      for (const y of [0.06, 1.95, h]) p.box(OAK, [w, 0.03, d], [0, y, 0]);
      p.box(LIGHT, [w - 0.08, 0.012, 0.02], [0, 1.93, d / 2 - 0.05], 'glow');
      const clothes = ['#EDE8DD', '#34506E', '#8A9A83', '#3B4048', '#B5674A', '#C9C6BD', '#6F7C8A', '#D8CBB6'];
      for (let b = 0; b < bays; b++) {
        const x0 = -w / 2 + bw * b;
        p.tube(STEEL, 0.012, 0.012, bw - 0.05, [x0 + bw / 2, 1.82, 0], 'metal', [0, 0, Math.PI / 2]);
        const low = b % 2 === 1;
        if (low) {
          // Drawers below shirts, long coats in the next section
          p.box(shade(OAK, -0.12), [bw - 0.05, 0.66, d - 0.06], [x0 + bw / 2, 0.4, -0.02]);
          for (let r = 0; r < 3; r++) {
            p.box(OAK, [bw - 0.06, 0.205, 0.02], [x0 + bw / 2, 0.19 + r * 0.215, d / 2 - 0.04]);
            p.box(BRASS, [0.14, 0.012, 0.02], [x0 + bw / 2, 0.24 + r * 0.215, d / 2 - 0.02], 'metal');
          }
        } else {
          for (let i = 0; i < 3; i++) p.soft([DARK, '#8B5E3C', WHITE][i], [0.2, 0.09, 0.27], [x0 + bw * (0.25 + i * 0.25), 0.12, 0.06]);
        }
        const n = Math.floor((bw - 0.12) / 0.075);
        for (let i = 0; i < n; i++) {
          const len = low ? 0.72 : 0.95 + ((seed + i * 3) % 4) * 0.1;
          p.soft(clothes[(seed + b * 3 + i * (i % 3 ? 1 : 2)) % clothes.length], [0.052, len, 0.4], [x0 + 0.09 + i * 0.075, 1.8 - len / 2, 0]);
        }
        p.box(['#D8CBB6', '#A9ABA8'][b % 2], [bw * 0.55, 0.2, 0.34], [x0 + bw / 2, 2.07, 0]);
      }
      break;
    }

    // --- Bathroom, sauna and laundry ---
    case 'toilet':
      p.box(WHITE, [w * 1.25, 1.1, 0.12], [0, 0.55, -d / 2 + 0.06]);
      p.box(STEEL, [0.24, 0.16, 0.01], [0, 0.96, -d / 2 + 0.125], 'metal');
      p.add(new THREE.CylinderGeometry(w / 2, w * 0.36, 0.32, 20).scale(1, 1, 1.3), '#FAFAF8', [0, 0.27, 0.07], 'gloss');
      p.add(new THREE.CylinderGeometry(w / 2 + 0.004, w / 2 + 0.004, 0.03, 20).scale(1, 1, 1.3), WHITE, [0, 0.445, 0.07], 'gloss');
      break;
    case 'vanity': {
      const sinks = w > 1.3 ? 2 : 1;
      p.box(shade(OAK, -0.12), [w, 0.48, d - 0.03], [0, 0.6, -0.015]);
      addFronts(p, OAK, w, d, 0.36, 0.84, sinks, 2);
      p.box(STONE, [w + 0.02, 0.03, d + 0.01], [0, 0.855, 0], 'gloss');
      for (let i = 0; i < sinks; i++) {
        const x = -w / 2 + (w / sinks) * (i + 0.5);
        p.add(new THREE.CylinderGeometry(0.2, 0.15, 0.11, 24), '#FAFAF8', [x, 0.925, 0.03], 'gloss');
        p.add(new THREE.CylinderGeometry(0.175, 0.175, 0.004, 24), '#D4D8DB', [x, 0.98, 0.03], 'gloss');
        addTap(p, x, 0.87, -d / 2 + 0.06);
        p.tube('#C7D8E2', 0.31, 0.31, 0.015, [x, 1.62, -d / 2 + 0.015], 'metal', [Math.PI / 2, 0, 0]);
        p.tube(LIGHT, 0.33, 0.33, 0.008, [x, 1.62, -d / 2 + 0.006], 'glow', [Math.PI / 2, 0, 0]);
      }
      p.tube('#6E8F78', 0.03, 0.03, 0.15, [w / 2 - 0.07, 0.945, -0.08], 'gloss');
      break;
    }
    case 'shower':
      p.box('#C3C7C9', [w, 0.012, d], [0, 0.008, 0], 'gloss');
      p.box(STEEL, [w * 0.6, 0.006, 0.06], [0, 0.018, -d / 2 + 0.1], 'metal');
      p.box('#CFE2EA', [w, 2.02, 0.012], [0, 1.03, d / 2 - 0.006], 'glass');
      p.box(DARK, [w, 0.025, 0.025], [0, 2.05, d / 2 - 0.006], 'metal');
      p.tube(BRASS, 0.012, 0.012, 1.15, [0, 1.55, -d / 2 + 0.05], 'metal');
      p.box(BRASS, [0.02, 0.02, 0.34], [0, 2.12, -d / 2 + 0.2], 'metal');
      p.tube(BRASS, 0.13, 0.13, 0.015, [0, 2.09, -d / 2 + 0.36], 'metal');
      p.box(BRASS, [0.24, 0.04, 0.05], [0, 1.05, -d / 2 + 0.05], 'metal');
      break;
    case 'towel-rail':
      for (const s of [-1, 1]) p.box(DARK, [0.02, 1.0, 0.02], [s * (w / 2 - 0.01), 1.3, 0], 'metal');
      for (let i = 0; i < 7; i++) p.box(DARK, [w, 0.018, 0.018], [0, 0.86 + i * 0.145, 0], 'metal');
      p.soft('#EDE8DD', [w * 0.7, 0.5, 0.05], [0, 1.2, 0.03]);
      p.soft('#8A9A83', [w * 0.6, 0.24, 0.05], [0, 1.63, 0.03]);
      break;
    case 'sauna-bench': {
      const wood = '#D9B98C';
      const tier = (y: number, z0: number, depth: number) => {
        const slats = Math.round(depth / 0.1);
        for (let i = 0; i < slats; i++) p.box(wood, [w, 0.03, depth / slats - 0.012], [0, y, z0 + (depth / slats) * (i + 0.5)]);
        p.box(shade(wood, -0.2), [w, 0.09, 0.03], [0, y - 0.06, z0 + depth - 0.02]);
        for (const s of [-1, 0, 1]) p.box(shade(wood, -0.2), [0.05, y - 0.02, 0.05], [s * (w / 2 - 0.06), (y - 0.02) / 2, z0 + depth - 0.05]);
      };
      tier(0.92, -d / 2, d * 0.54);
      tier(0.48, -d / 2 + d * 0.54, d * 0.46);
      for (const y of [1.28, 1.4]) p.box(wood, [w, 0.07, 0.025], [0, y, -d / 2 + 0.03]);
      p.box(LIGHT, [w - 0.1, 0.012, 0.012], [0, 0.86, -d / 2 + d * 0.54 - 0.05], 'glow');
      p.soft('#EDE8DD', [0.42, 0.02, d * 0.5], [-w * 0.22, 0.945, -d * 0.24]);
      break;
    }
    case 'sauna-heater':
      p.box(DARK, [w, 0.62, d], [0, 0.39, 0], 'metal');
      p.box('#FF9A4D', [w * 0.6, 0.02, 0.01], [0, 0.2, d / 2 + 0.003], 'glow');
      p.legs(DARK, w, d, 0.1);
      for (let i = 0; i < 22; i++) {
        const x = ((i * 37) % 100) / 100 - 0.5;
        const z = ((i * 61) % 100) / 100 - 0.5;
        p.ball(['#7E8287', '#6A6E73', '#93979B'][i % 3], 0.065, [x * (w - 0.12), 0.72 + (i % 3) * 0.035, z * (d - 0.12)], 'matte', [1, 0.75, 0.9]);
      }
      break;
    case 'bucket':
      p.tube('#C79F6E', w / 2, w * 0.42, 0.24, [0, 0.12, 0]);
      for (const y of [0.05, 0.19]) p.tube(DARK, w * 0.5, w * 0.49, 0.015, [0, y, 0], 'metal');
      p.box('#C79F6E', [0.025, 0.3, 0.025], [0.05, 0.28, 0], 'matte', [0, 0, -0.35]);
      break;
    case 'washer':
    case 'dryer':
      p.box('#F1F2F3', [w - 0.01, 0.88, d - 0.02], [0, 0.45, -0.01], 'gloss');
      p.box('#DADDE0', [w - 0.03, 0.12, 0.012], [0, 0.82, d / 2 - 0.014], 'gloss');
      p.tube('#C3C7CB', 0.2, 0.2, 0.03, [0, 0.43, d / 2 - 0.01], 'metal', [Math.PI / 2, 0, 0]);
      p.tube('#2C343D', 0.155, 0.155, 0.034, [0, 0.43, d / 2 - 0.008], 'gloss', [Math.PI / 2, 0, 0]);
      p.box('#7FD0E0', [0.1, 0.035, 0.004], [0.12, 0.82, d / 2 - 0.006], 'glow');
      break;
    case 'heat-pump':
      p.box('#EDEFF1', [w, 1.95, d], [0, 0.99, 0], 'gloss');
      p.box('#C9CDD2', [w, 0.012, 0.01], [0, 1.2, d / 2 + 0.002]);
      p.box('#17191C', [0.22, 0.13, 0.012], [0, 1.52, d / 2 + 0.004], 'gloss');
      p.box('#7FD0E0', [0.16, 0.07, 0.004], [0, 1.52, d / 2 + 0.011], 'glow');
      for (const x of [-0.12, 0, 0.12]) p.tube(STEEL, 0.022, 0.022, 0.6, [x, 2.26, -d / 4], 'metal');
      break;
    case 'basket':
      p.tube('#B98F62', w * 0.48, w * 0.4, 0.46, [0, 0.23, 0]);
      for (const y of [0.12, 0.24, 0.36]) p.tube('#A27B50', w * 0.475, w * 0.46, 0.02, [0, y, 0]);
      p.soft('#EDE8DD', [w * 0.62, 0.12, w * 0.55], [0, 0.48, 0]);
      break;

    // --- Decoration ---
    case 'rug': {
      const c = color ?? '#A89778';
      p.box(c, [w, 0.012, d], [0, 0.006, 0]);
      const m = Math.min(0.12, w * 0.1, d * 0.1);
      p.box(shade(c, -0.3), [w - m, 0.003, d - m], [0, 0.013, 0]);
      p.box(c, [w - m * 1.7, 0.003, d - m * 1.7], [0, 0.0145, 0]);
      break;
    }
    case 'round-rug': {
      const c = color ?? '#A89778';
      const disc = (r: number, y: number, tone: string) =>
        p.add(new THREE.CylinderGeometry(r, r, 0.004, 40).scale(1, 1, d / w), tone, [0, y, 0]);
      disc(w / 2, 0.006, c);
      disc(w * 0.42, 0.009, shade(c, -0.3));
      disc(w * 0.38, 0.012, c);
      break;
    }
    case 'plant':
      addPlant(p, w * 1.9, w, seed % 2 ? CLAY : '#DAD6CC');
      break;
    case 'tree':
      addPlant(p, 1.75, w * 1.15, seed % 2 ? '#4A4F55' : '#DAD6CC');
      break;
    case 'planter':
      p.box(WALNUT, [w, 0.42, d], [0, 0.21, 0]);
      p.box('#4A3A2C', [w - 0.05, 0.01, d - 0.05], [0, 0.422, 0]);
      for (let i = 0; i < Math.round(w / 0.11); i++) {
        const x = -w / 2 + 0.08 + ((w - 0.16) * i) / Math.max(1, Math.round(w / 0.11) - 1);
        p.ball(LEAVES[i % 3], 0.1, [x, 0.5 + (i % 3) * 0.05, ((i % 2) - 0.5) * d * 0.3], 'matte', [1, 1.15, 1]);
        if (i % 3 === 1) p.ball(['#C9A3C9', '#EDE8DD'][i % 2], 0.03, [x, 0.7, 0.03]);
      }
      break;
    case 'floor-lamp':
      p.tube(DARK, 0.14, 0.15, 0.02, [0, 0.01, 0], 'metal');
      p.tube(DARK, 0.011, 0.011, 1.45, [0, 0.74, 0], 'metal');
      p.tube(LIGHT, w * 0.36, w * 0.5, 0.26, [0, 1.52, 0], 'glow');
      break;
    case 'pendant': {
      const long = w > 1;
      const drop = long ? 1.62 : ceiling < 2.9 ? 1.95 : ceiling - 0.8;
      if (long) {
        p.box(DARK, [w, 0.05, 0.05], [0, drop, 0], 'metal');
        p.box(LIGHT, [w - 0.04, 0.012, 0.035], [0, drop - 0.03, 0], 'glow');
        for (const s of [-1, 1]) p.tube(DARK, 0.004, 0.004, ceiling - drop, [s * w * 0.36, (ceiling + drop) / 2, 0]);
      } else {
        p.tube(DARK, 0.004, 0.004, ceiling - drop, [0, (ceiling + drop) / 2, 0]);
        p.tube(color ?? '#E9E3D6', w * 0.12, w / 2, w * 0.42, [0, drop, 0]);
        p.ball(LIGHT, w * 0.17, [0, drop - w * 0.2, 0], 'glow');
      }
      p.tube(DARK, 0.05, 0.05, 0.02, [0, ceiling - 0.01, 0]);
      break;
    }
    case 'picture': {
      const h = w > 0.95 ? w * 0.68 : w * 1.3;
      const y = 1.58;
      const c = color ?? '#34506E';
      p.box(seed % 2 ? OAK : DARK, [w, h, 0.025], [0, y, -0.005]);
      p.box('#FAF7F0', [w - 0.03, h - 0.03, 0.006], [0, y, 0.01]);
      // Calm abstract shapes, a different layout for each picture
      const iw = w * 0.72;
      const ih = h * 0.76;
      p.box(shade(c, 0.72), [iw, ih, 0.004], [0, y, 0.013]);
      if (seed % 3 === 0) {
        p.tube(c, iw * 0.26, iw * 0.26, 0.004, [iw * 0.08, y + ih * 0.16, 0.016], 'matte', [Math.PI / 2, 0, 0]);
        p.box(shade(c, -0.35), [iw, ih * 0.24, 0.004], [0, y - ih * 0.38, 0.016]);
        p.box(shade(c, 0.35), [iw, ih * 0.1, 0.004], [0, y - ih * 0.21, 0.017]);
      } else if (seed % 3 === 1) {
        p.box(c, [iw * 0.42, ih * 0.62, 0.004], [-iw * 0.2, y - ih * 0.12, 0.016]);
        p.box('#C79A4B', [iw * 0.36, ih * 0.34, 0.004], [iw * 0.2, y + ih * 0.2, 0.017]);
        p.box(shade(c, -0.4), [iw * 0.5, ih * 0.14, 0.004], [iw * 0.16, y - ih * 0.3, 0.018]);
      } else {
        for (let i = 0; i < 4; i++) {
          p.box(shade(c, 0.45 - i * 0.24), [iw, ih * 0.15, 0.004], [0, y + ih * (0.02 - i * 0.142), 0.015 + i * 0.0005]);
        }
        p.tube('#C79A4B', iw * 0.13, iw * 0.13, 0.004, [-iw * 0.2, y + ih * 0.28, 0.016], 'matte', [Math.PI / 2, 0, 0]);
      }
      break;
    }
    case 'mirror':
      p.box(BRASS, [w, w * 1.7, 0.02], [0, 1.45, -0.008], 'metal');
      p.box('#C7D8E2', [w - 0.03, w * 1.7 - 0.03, 0.006], [0, 1.45, 0.006], 'metal');
      break;
    case 'coat-rack':
      p.box(OAK, [w, 0.12, 0.025], [0, 1.72, -d / 2 + 0.013]);
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * w * 0.32;
        p.box(DARK, [0.02, 0.05, 0.07], [x, 1.7, -d / 2 + 0.05], 'metal');
        p.soft(['#34506E', '#C9C6BD', '#8A9A83'][(seed + i) % 3], [Math.min(0.28, w * 0.29), 0.75 - (i % 2) * 0.12, 0.1], [x, 1.32 + (i % 2) * 0.06, -d / 2 + 0.09]);
      }
      break;
    case 'curtain': {
      const c = color ?? '#DDD8CC';
      p.tube(BRASS, 0.012, 0.012, w + 0.1, [0, 2.42, 0], 'metal', [0, 0, Math.PI / 2]);
      const panel = w * 0.14;
      const folds = Math.max(3, Math.round(panel / 0.07));
      for (const s of [-1, 1]) {
        for (let i = 0; i < folds; i++) {
          p.tube(i % 2 ? c : shade(c, -0.07), 0.036, 0.042, 2.36, [s * (w / 2 - (panel * (i + 0.5)) / folds), 1.21, (i % 2) * 0.02]);
        }
      }
      break;
    }
    case 'blind': {
      const c = color ?? '#DDD8CC';
      p.tube(WHITE, 0.03, 0.03, w, [0, 2.34, 0], 'matte', [0, 0, Math.PI / 2]);
      p.box(c, [w - 0.04, 0.4, 0.008], [0, 2.14, 0.02]);
      p.box(OAK, [w - 0.04, 0.025, 0.018], [0, 1.94, 0.02]);
      break;
    }

    // --- Outdoors ---
    case 'lounger':
      p.box(WALNUT, [w, 0.05, d], [0, 0.28, 0]);
      p.legs(WALNUT, w, d, 0.27, 0.05);
      p.soft('#E6E0D5', [w - 0.06, 0.1, d * 0.62], [0, 0.35, d * 0.18]);
      p.soft('#E6E0D5', [w - 0.06, 0.1, d * 0.42], [0, 0.5, -d * 0.28], [0.52, 0, 0]);
      p.soft('#C79A4B', [w * 0.6, 0.09, 0.2], [0, 0.7, -d * 0.36], [0.52, 0, 0]);
      break;
    case 'grill':
      p.box('#4A4F55', [w, 0.8, d - 0.06], [0, 0.46, 0]);
      p.box(STEEL, [w + 0.02, 0.03, d], [0, 0.88, 0], 'metal');
      addFronts(p, '#5B6168', w, d - 0.06, 0.08, 0.84, 2);
      p.box('#17191C', [w * 0.56, 0.12, d - 0.1], [0, 0.95, 0], 'metal');
      p.add(new THREE.CylinderGeometry(d * 0.42, d * 0.42, w * 0.56, 20, 1, false, 0, Math.PI), '#17191C', [0, 1.0, 0], 'gloss', [0, 0, Math.PI / 2]);
      p.box(STEEL, [w * 0.4, 0.02, 0.03], [0, 1.1, d * 0.42], 'metal');
      break;
    default:
      p.box(color ?? OAK, [w, 0.7, d], [0, 0.35, 0]);
  }
  return p;
}

function createMaterial(finish: Finish): THREE.Material {
  if (finish === 'glow') return new THREE.MeshBasicMaterial({ vertexColors: true });
  if (finish === 'glass') {
    return new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.08,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
  }
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: { matte: 0.84, gloss: 0.28, metal: 0.36 }[finish],
    metalness: finish === 'metal' ? 0.55 : 0,
  });
}

/**
 * All furniture on one level as a handful of meshes, one for each kind of surface, so a fully
 * furnished house stays as quick to draw as an empty one.
 */
export function buildFurnishings(items: PlacedFurnishing[], baseY: number, ceiling: number): THREE.Group {
  const byFinish = new Map<Finish, THREE.BufferGeometry[]>();
  for (const item of items) {
    const place = new THREE.Matrix4().makeRotationY(TURN[item.facing]).setPosition(item.x, baseY, item.y);
    for (const { geometry, color, finish } of buildPiece(item, ceiling).parts) {
      geometry.applyMatrix4(place);
      geometry.deleteAttribute('uv');
      const { r, g, b } = new THREE.Color(color);
      const count = geometry.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const list = byFinish.get(finish);
      if (list) list.push(geometry);
      else byFinish.set(finish, [geometry]);
    }
  }
  const group = new THREE.Group();
  for (const [finish, geometries] of byFinish) {
    const merged = mergeGeometries(geometries);
    geometries.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, createMaterial(finish));
    mesh.castShadow = finish !== 'glass' && finish !== 'glow';
    mesh.receiveShadow = finish !== 'glow';
    group.add(mesh);
  }
  return group;
}
