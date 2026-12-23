import type { FurnishingKind } from '../types/architecture';
import { noise, type Piece } from './piece3d';

export const WORKSHOP_KINDS = ['workbench', 'tool-wall', 'table-saw', 'timber-rack', 'dust-extractor'] as const satisfies readonly FurnishingKind[];
export type WorkshopKind = (typeof WORKSHOP_KINDS)[number];

const BEECH = '#D2A872';
const PINE = '#DDBB86';
const DARK = '#2B2F34';
const GREY = '#8C9298';
const RED = '#B23A2E';

export function addWorkshopPiece(p: Piece, kind: WorkshopKind, w: number, d: number): void {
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
  }
}
