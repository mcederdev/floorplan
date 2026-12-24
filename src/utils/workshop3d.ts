import type { FurnishingKind } from '../types/architecture';
import * as THREE from 'three';
import { noise, type Piece, type Vec3 } from './piece3d';

export const WORKSHOP_KINDS = ['workbench', 'tool-wall', 'table-saw', 'timber-rack', 'dust-extractor', 'storage-shelf', 'bicycle', 'tire-rack', 'lawn-mower', 'garden-tools'] as const satisfies readonly FurnishingKind[];
export type WorkshopKind = (typeof WORKSHOP_KINDS)[number];

const BEECH = '#D2A872';
const PINE = '#DDBB86';
const DARK = '#2B2F34';
const GREY = '#8C9298';
const RED = '#B23A2E';
const RUBBER = '#1E2023';

/** Straight round bar between two points */
function bar(p: Piece, color: string, radius: number, from: Vec3, to: Vec3) {
  const a = new THREE.Vector3(...from);
  const way = new THREE.Vector3(...to).sub(a);
  const geometry = new THREE.CylinderGeometry(radius, radius, way.length(), 8);
  geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
  const mid = a.addScaledVector(way, 0.5);
  p.add(geometry, color, [mid.x, mid.y, mid.z], 'metal');
}

export function addWorkshopPiece(p: Piece, kind: WorkshopKind, w: number, d: number, color?: string): void {
  switch (kind) {
    case 'workbench': {
      p.box(BEECH, [w, 0.07, d], [0, 0.89, 0]);
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) p.box(PINE, [0.09, 0.86, 0.09], [x * (w / 2 - 0.1), 0.43, z * (d / 2 - 0.09)]);
      }
      p.box(PINE, [w - 0.2, 0.03, d - 0.14], [0, 0.22, 0]);
      // Drawers at one end, boxes on the shelf at the other
      for (let i = 0; i < 3; i++) {
        p.box('#C79B65', [0.56, 0.17, d - 0.16], [w / 2 - 0.46, 0.75 - i * 0.18, 0]);
        p.box(DARK, [0.16, 0.02, 0.02], [w / 2 - 0.46, 0.78 - i * 0.18, d / 2 - 0.06], 'metal');
      }
      p.box(RED, [0.42, 0.22, 0.3], [-w / 2 + 0.45, 0.345, 0]);
      p.box('#35506B', [0.36, 0.26, 0.3], [-w / 2 + 0.9, 0.365, 0]);
      // Vice
      p.box(GREY, [0.2, 0.13, 0.05], [-w / 2 + 0.4, 0.87, d / 2 + 0.02], 'metal');
      p.box(BEECH, [0.22, 0.15, 0.05], [-w / 2 + 0.4, 0.86, d / 2 + 0.12]);
      p.tube(GREY, 0.014, 0.014, 0.24, [-w / 2 + 0.4, 0.84, d / 2 + 0.16], 'metal', [0, 0, Math.PI / 2]);
      // What is being built, a plane and a few shavings
      p.box(PINE, [w * 0.34, 0.045, 0.14], [0.05, 0.95, 0.04], 'matte', [0, 0.12, 0]);
      p.box('#8A5A34', [0.24, 0.06, 0.065], [w * 0.28, 0.955, 0.08], 'matte', [0, -0.4, 0]);
      p.box(DARK, [0.05, 0.1, 0.05], [w * 0.28, 1.0, 0.08], 'metal', [0.5, -0.4, 0]);
      for (let i = 0; i < 9; i++) {
        p.speck('#E8CD9C', 0.025, [noise(i, 1) * 0.7 - 0.2, 0.935, noise(i, 2) * 0.3 - 0.1], [1, 0.4, 1]);
      }
      break;
    }
    case 'tool-wall': {
      p.box(PINE, [w, 1.05, 0.025], [0, 1.72, -d / 2 + 0.013]);
      const z = -d / 2 + 0.045;
      const count = Math.floor((w - 0.2) / 0.17);
      for (let i = 0; i < count; i++) {
        const x = -w / 2 + 0.18 + i * 0.17;
        if (i % 4 === 0) {
          // Handsaw
          p.box('#B9BEC3', [0.1, 0.42, 0.008], [x, 1.9, z], 'metal', [0, 0, 0.06]);
          p.box('#8A5A34', [0.11, 0.12, 0.025], [x, 2.15, z]);
        } else if (i % 4 === 1) {
          p.box('#8A5A34', [0.03, 0.3, 0.025], [x, 1.93, z]);
          p.box(DARK, [0.12, 0.045, 0.035], [x, 2.09, z], 'metal');
        } else if (i % 4 === 2) {
          for (const k of [-0.04, 0.02]) {
            p.box(k < 0 ? RED : '#E0A52E', [0.024, 0.1, 0.024], [x + k, 2.08, z]);
            p.box(GREY, [0.008, 0.16, 0.008], [x + k, 1.95, z], 'metal');
          }
        } else {
          // Clamp
          p.box(DARK, [0.018, 0.55, 0.014], [x, 1.86, z], 'metal');
          p.box(DARK, [0.11, 0.025, 0.02], [x + 0.045, 2.12, z], 'metal');
          p.box(DARK, [0.11, 0.025, 0.02], [x + 0.045, 1.76, z], 'metal');
          p.box('#8A5A34', [0.028, 0.1, 0.028], [x + 0.09, 1.7, z]);
        }
      }
      p.box(PINE, [w, 0.025, 0.12], [0, 1.36, -d / 2 + 0.06]);
      for (let i = 0; i < Math.floor(w / 0.2); i++) {
        p.tube(['#C9CDD0', '#D9B25A', '#7F9A8A'][i % 3], 0.04, 0.04, 0.1, [-w / 2 + 0.14 + i * 0.2, 1.42, -d / 2 + 0.065], 'gloss');
      }
      break;
    }
    case 'table-saw': {
      p.box('#4A5259', [w * 0.5, 0.78, d * 0.62], [0, 0.41, 0], 'gloss');
      p.box('#B5BABF', [w, 0.05, d], [0, 0.87, 0], 'metal');
      p.box(DARK, [w * 0.5, 0.002, 0.012], [0, 0.897, 0]);
      p.tube('#D9DDE0', 0.13, 0.13, 0.005, [0, 0.87, -0.05], 'metal', [0, 0, Math.PI / 2]);
      p.box(RED, [0.03, 0.07, 0.3], [0, 1.03, -0.07], 'gloss');
      // Fence and the board being cut
      p.box('#D7DADC', [0.05, 0.08, d], [w * 0.24, 0.935, 0], 'metal');
      p.box(DARK, [w, 0.05, 0.04], [0, 0.85, d / 2 + 0.02], 'metal');
      p.box(PINE, [w * 0.2, 0.025, d * 0.8], [w * 0.12, 0.91, 0.14]);
      p.tube(RED, 0.03, 0.03, 0.02, [-w * 0.14, 0.66, d * 0.31 + 0.01], 'gloss', [Math.PI / 2, 0, 0]);
      break;
    }
    case 'timber-rack': {
      const posts = Math.max(2, Math.round(w / 1.1) + 1);
      for (let i = 0; i < posts; i++) {
        const x = -w / 2 + 0.06 + ((w - 0.12) * i) / (posts - 1);
        p.box(DARK, [0.05, 2.1, 0.05], [x, 1.08, -d / 2 + 0.03], 'metal');
        for (const y of [0.35, 0.95, 1.55]) p.box(DARK, [0.04, 0.04, d], [x, y, 0], 'metal');
      }
      [0.37, 0.97, 1.57].forEach((y, level) => {
        for (let i = 0; i < 9; i++) {
          const row = Math.floor(i / 3);
          const long = w * (0.72 + noise(i, level) * 0.26);
          const wide = (d - 0.08) / 3 - 0.01;
          p.box(['#D9B47C', '#C99F66', '#E3C592', '#A8764A'][Math.floor(noise(i, level, 2) * 4)], [long, 0.045, wide], [
            (noise(i, level, 3) - 0.5) * (w - long),
            y + 0.025 + row * 0.05,
            -d / 2 + 0.08 + ((i % 3) + 0.5) * (wide + 0.01),
          ]);
        }
      });
      break;
    }
    case 'dust-extractor':
      p.tube('#5C7F62', w * 0.36, w * 0.36, 0.55, [0, 0.36, 0], 'gloss');
      p.tube(GREY, w * 0.38, w * 0.38, 0.08, [0, 0.67, 0], 'metal');
      p.tube('#E6E3DA', w * 0.32, w * 0.34, 0.85, [0, 1.14, 0]);
      p.tube(DARK, 0.06, 0.06, 0.4, [0, 0.5, d * 0.45], 'matte', [Math.PI / 2, 0, 0]);
      break;
    case 'storage-shelf': {
      const bays = Math.max(1, Math.round(w / 1.1));
      for (let i = 0; i <= bays; i++) {
        const x = -w / 2 + 0.02 + ((w - 0.04) * i) / bays;
        for (const z of [-1, 1]) p.box(GREY, [0.04, 2.05, 0.04], [x, 1.025, z * (d / 2 - 0.02)], 'metal');
      }
      const boxes = ['#C49A6C', '#D8DDE0', '#35506B', '#7F9A8A', '#B8895A', '#E0E3E5'];
      [0.2, 0.75, 1.3, 1.85].forEach((y, level) => {
        p.box(PINE, [w - 0.02, 0.03, d - 0.02], [0, y, 0]);
        let x = -w / 2 + 0.08;
        for (let i = 0; x < w / 2 - 0.3; i++) {
          const wide = Math.min(0.28 + noise(i, level) * 0.2, w / 2 - 0.06 - x);
          const high = (level === 3 ? 0.2 : 0.27) + noise(i, level, 1) * 0.12;
          if (noise(i, level, 2) > 0.16) {
            const deep = d * (0.68 + noise(i, level, 4) * 0.16);
            const tone = boxes[Math.floor(noise(i, level, 3) * boxes.length)];
            p.box(tone, [wide - 0.04, high, deep], [x + wide / 2, y + 0.016 + high / 2, 0]);
            p.box('#F4F2EC', [Math.min(0.12, wide * 0.4), 0.06, 0.004], [x + wide / 2, y + high * 0.6, deep / 2 + 0.003]);
          }
          x += wide;
        }
      });
      break;
    }
    case 'bicycle': {
      const r = d * 0.195;
      const reach = d / 2 - r;
      const frame = color ?? '#3F6F78';
      for (const z of [-reach, reach]) {
        p.add(new THREE.TorusGeometry(r - 0.018, 0.018, 8, 28), RUBBER, [0, r, z], 'matte', [0, Math.PI / 2, 0]);
        p.tube(GREY, 0.03, 0.03, 0.09, [0, r, z], 'metal', [0, 0, Math.PI / 2]);
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 6;
          p.box('#C9CDD0', [0.004, (r - 0.03) * 2, 0.004], [0, r, z], 'metal', [a, 0, 0]);
        }
      }
      const crank: Vec3 = [0, r * 0.9, -0.07];
      const seat: Vec3 = [0, 0.86, -0.22];
      const head: Vec3 = [0, 0.88, reach - 0.24];
      const neck: Vec3 = [0, 0.7, reach - 0.17];
      for (const [a, b] of [[crank, seat], [seat, head], [crank, neck], [head, neck]]) bar(p, frame, 0.018, a, b);
      for (const x of [-0.04, 0.04]) {
        bar(p, frame, 0.011, [x, r, -reach], crank);
        bar(p, frame, 0.011, [x, r, -reach], seat);
        bar(p, frame, 0.013, [x, r, reach], neck);
      }
      bar(p, GREY, 0.013, seat, [0, 0.97, -0.25]);
      p.soft(DARK, [0.15, 0.06, 0.26], [0, 0.99, -0.24]);
      bar(p, GREY, 0.014, head, [0, 1.03, reach - 0.27]);
      p.tube(DARK, 0.013, 0.013, w, [0, 1.04, reach - 0.27], 'metal', [0, 0, Math.PI / 2]);
      for (const x of [-1, 1]) p.box(RUBBER, [0.11, 0.035, 0.035], [x * (w / 2 - 0.055), 1.04, reach - 0.28]);
      p.tube(DARK, 0.09, 0.09, 0.01, [0.06, crank[1], crank[2]], 'metal', [0, 0, Math.PI / 2]);
      for (const s of [-1, 1]) p.box(DARK, [0.09, 0.02, 0.06], [s * 0.11, crank[1] + s * 0.15, crank[2]]);
      break;
    }
    case 'tire-rack': {
      // Two rails on brackets with a set of wheels standing side by side
      const y = 1.45;
      const r = 0.31;
      for (const x of [-1, 0, 1]) {
        p.box(GREY, [0.04, 0.3, 0.03], [x * (w / 2 - 0.05), y, -d / 2 + 0.015], 'metal');
        p.box(GREY, [0.04, 0.03, d - 0.02], [x * (w / 2 - 0.05), y - 0.02, 0], 'metal');
      }
      for (const z of [-d / 2 + 0.08, d / 2 - 0.05]) p.tube(GREY, 0.014, 0.014, w, [0, y + 0.01, z], 'metal', [0, 0, Math.PI / 2]);
      const count = Math.floor((w - 0.1) / 0.3);
      for (let i = 0; i < count; i++) {
        const x = -w / 2 + (w * (i + 0.5)) / count;
        const at: Vec3 = [x, y + r - 0.01, 0.01];
        p.tube(RUBBER, r, r, 0.21, at, 'matte', [0, 0, Math.PI / 2]);
        p.tube('#B9BEC3', r * 0.64, r * 0.64, 0.216, at, 'metal', [0, 0, Math.PI / 2]);
        p.tube(DARK, r * 0.2, r * 0.2, 0.222, at, 'matte', [0, 0, Math.PI / 2]);
      }
      break;
    }
    case 'lawn-mower': {
      const z = d * 0.16;
      p.box('#4E7A46', [w * 0.86, 0.14, d * 0.56], [0, 0.18, z], 'gloss');
      p.tube(DARK, w * 0.24, w * 0.28, 0.16, [0, 0.33, z], 'gloss');
      for (const x of [-1, 1]) {
        for (const k of [-0.22, 0.22]) {
          p.tube(RUBBER, 0.1, 0.1, 0.05, [x * (w / 2 - 0.03), 0.1, z + k * d], 'matte', [0, 0, Math.PI / 2]);
        }
        bar(p, DARK, 0.012, [x * w * 0.36, 0.22, z - d * 0.24], [x * w * 0.36, 0.98, -d / 2 + 0.03]);
      }
      p.tube(DARK, 0.014, 0.014, w * 0.75, [0, 0.98, -d / 2 + 0.03], 'metal', [0, 0, Math.PI / 2]);
      break;
    }
    case 'garden-tools': {
      p.box(PINE, [w, 0.09, 0.025], [0, 1.6, -d / 2 + 0.013]);
      const count = Math.max(3, Math.floor(w / 0.28));
      for (let i = 0; i < count; i++) {
        const x = -w / 2 + (w * (i + 0.5)) / count;
        p.tube('#C39A6B', 0.014, 0.014, 1.25, [x, 1.05, 0]);
        p.box(DARK, [0.05, 0.03, 0.09], [x, 1.6, -0.01], 'metal');
        if (i % 3 === 0) {
          p.box('#5F666C', [0.17, 0.26, 0.012], [x, 0.36, 0], 'metal');
        } else if (i % 3 === 1) {
          p.box('#5F666C', [0.24, 0.025, 0.025], [x, 0.44, 0], 'metal');
          for (let k = 0; k < 7; k++) p.box('#5F666C', [0.008, 0.09, 0.008], [x + (k - 3) * 0.037, 0.39, 0], 'metal');
        } else {
          p.box(RED, [0.22, 0.05, 0.04], [x, 0.44, 0]);
          p.box('#D9C08A', [0.24, 0.1, 0.05], [x, 0.37, 0]);
        }
      }
      break;
    }
  }
}
