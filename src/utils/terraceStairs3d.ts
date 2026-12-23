import * as THREE from 'three';
import { mergePieces, Piece } from './piece3d';
import { getStairPosts, type PlacedStairs } from './terraceStairs';

const STEEL = '#1F2226';
const BOARD = '#A98C6B';
const RAIL_H = 1.0;

/** Steel stairs with timber treads from the garden up to a balcony */
export function buildTerraceStairs(s: PlacedStairs): THREE.Group {
  const p = new Piece();
  const { landing, flight, down, top, rise, going, width } = s;
  const mid = s.x + width / 2;
  const start = down > 0 ? flight.y : flight.y + flight.depth;
  const end = start + down * flight.depth;
  const slope = Math.atan2(top, flight.depth + going);
  const length = Math.hypot(top, flight.depth + going);
  const middle = (start + end - down * going) / 2;

  // Landing with boards across, on a steel frame
  const boards = Math.round(landing.depth / 0.14);
  for (let i = 0; i < boards; i++) {
    p.box(BOARD, [width, 0.035, landing.depth / boards - 0.008], [mid, top - 0.018, landing.y + (landing.depth * (i + 0.5)) / boards]);
  }
  for (const z of [landing.y + 0.04, landing.y + landing.depth - 0.04]) {
    p.box(STEEL, [width, 0.18, 0.06], [mid, top - 0.13, z], 'metal');
  }
  const outerX = s.inward > 0 ? s.x + 0.04 : s.x + width - 0.04;
  p.box(STEEL, [0.06, 0.18, landing.depth], [outerX, top - 0.13, landing.y + landing.depth / 2], 'metal');
  for (const { y: z, height } of getStairPosts(s)) {
    p.box(STEEL, [0.09, height, 0.09], [outerX, height / 2, z], 'metal');
    p.box('#A9AEB3', [0.26, 0.08, 0.26], [outerX, 0.03, z]);
  }

  for (let i = 1; i < s.risers; i++) {
    const y = top - i * rise;
    const z = start + down * going * (i - 0.5);
    p.box(BOARD, [width - 0.1, 0.045, going + 0.02], [mid, y - 0.022, z]);
    // Light under every third tread
    if (i % 3 === 0) p.box('#FFE2AE', [width * 0.5, 0.012, 0.015], [mid, y - 0.05, z + down * (going / 2 - 0.02)], 'glow');
  }
  for (const x of [s.x + 0.025, s.x + width - 0.025]) {
    p.box(STEEL, [0.05, 0.26, length], [x, top / 2 - 0.12, middle], 'metal', [down * slope, 0, 0]);
    // Handrail and thin bars, close enough for children
    p.box(STEEL, [0.05, 0.05, length], [x, top / 2 + RAIL_H, middle], 'metal', [down * slope, 0, 0]);
    const bars = Math.floor(flight.depth / 0.1);
    for (let i = 0; i <= bars; i++) {
      const along = (flight.depth * i) / bars;
      const foot = top - ((along + going / 2) * top) / (flight.depth + going);
      p.box(STEEL, [0.014, RAIL_H, 0.014], [x, foot + RAIL_H / 2, start + down * along], 'metal');
    }
  }
  // Railing round the landing, open towards the balcony and the steps
  const far = down > 0 ? landing.y + 0.025 : landing.y + landing.depth - 0.025;
  p.box(STEEL, [width, 0.05, 0.05], [mid, top + RAIL_H + 0.03, far], 'metal');
  const edge = s.inward > 0 ? s.x + 0.025 : s.x + width - 0.025;
  p.box(STEEL, [0.05, 0.05, landing.depth], [edge, top + RAIL_H + 0.03, landing.y + landing.depth / 2], 'metal');
  for (let i = 0; i <= 12; i++) {
    p.box(STEEL, [0.014, RAIL_H, 0.014], [s.x + 0.03 + ((width - 0.06) * i) / 12, top + RAIL_H / 2, far], 'metal');
    p.box(STEEL, [0.014, RAIL_H, 0.014], [edge, top + RAIL_H / 2, landing.y + 0.03 + ((landing.depth - 0.06) * i) / 12], 'metal');
  }
  return mergePieces([{ piece: p, place: new THREE.Matrix4() }]);
}
