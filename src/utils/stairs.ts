import type { Staircase, WallSide } from '../types/architecture';
import { getRiserCount, getStairPlatforms } from './geometry';

type Point = [x: number, y: number];

export interface StairStep {
  points: Point[];
  /** Height of the upper side above the lower floor */
  top: number;
  /** Closed down to the step below, like a platform */
  solid?: boolean;
}

export interface StairLayout {
  /** From the lowest step to the highest */
  steps: StairStep[];
  /** Railings as lines along the front edges of the steps, with heights above the lower floor */
  rails: [x: number, y: number, height: number][][];
  stringers: [from: [number, number, number], to: [number, number, number]][];
  /** Walking line from the foot to the top */
  path: Point[];
  /** Where `path` meets the steps that are open floor below, with full headroom */
  riser: number;
  column?: { x: number; y: number; radius: number };
}

const DIRECTION: Record<WallSide, Point> = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };
const OPPOSITE: Record<WallSide, WallSide> = { north: 'south', south: 'north', west: 'east', east: 'west' };

const SPIRAL_STEP = (22 * Math.PI) / 180;

/** A spiral turns clockwise on its way up and ends at a quarter landing in one corner */
function getSpiral(st: Staircase, rise: number): StairLayout {
  const risers = getRiserCount(rise);
  const riser = rise / risers;
  const cx = st.x + st.width / 2;
  const cy = st.y + st.depth / 2;
  const radius = Math.min(st.width, st.depth) / 2 - 0.06;
  // The landing lies on the side away from the start, with the last step along its edge
  const north = st.startSide === 'south';
  const west = (st.glassRailingSide ?? 'west') === 'west';
  const end = Math.atan2(0, west ? -1 : 1);
  const turn = north === west ? 1 : -1;
  const at = (a: number, r: number): Point => [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  const count = risers - 1;
  const angle = (i: number) => end - turn * SPIRAL_STEP * (count - i);
  const steps: StairStep[] = [];
  const rail: [number, number, number][] = [];
  const path: Point[] = [];
  for (let i = 0; i < count; i++) {
    const a = angle(i);
    const arc = [0, 0.33, 0.66, 1].map((t) => at(a + turn * SPIRAL_STEP * t * 1.06, radius));
    steps.push({ points: [at(a, 0.05), ...arc, at(a + turn * SPIRAL_STEP, 0.05)], top: (i + 1) * riser });
    rail.push([...at(a, radius - 0.04), (i + 1) * riser]);
    path.push(at(a, radius * 0.62));
  }
  rail.push([...at(end, radius - 0.04), rise]);
  path.push(at(end, radius * 0.62));
  const sx = west ? -1 : 1;
  const sy = north ? -1 : 1;
  const ex = cx + (sx * st.width) / 2;
  const ey = cy + (sy * st.depth) / 2;
  steps.push({ points: [[cx, cy], [ex, cy], [ex, ey], [cx, ey]], top: rise });
  return {
    steps,
    rails: [
      rail,
      // Along the opening, beside the landing
      [[cx, ey, rise], [cx - (sx * st.width) / 2, ey, rise]],
    ],
    stringers: [],
    path,
    riser,
    column: { x: cx, y: cy, radius: 0.06 },
  };
}

/** Straight stairs, with platforms or turning steps at the foot when they have any */
function getStraight(st: Staircase, rise: number): StairLayout {
  const risers = getRiserCount(rise);
  const riser = rise / risers;
  const [dx, dy] = DIRECTION[OPPOSITE[st.startSide]];
  const vertical = dx === 0;
  const run = vertical ? st.depth : st.width;
  const width = vertical ? st.width : st.depth;
  // Foot of the flight in the middle, and the direction across it
  const fx = st.x + st.width / 2 - (dx * run) / 2;
  const fy = st.y + st.depth / 2 - (dy * run) / 2;
  const [ax, ay]: Point = vertical ? [1, 0] : [0, 1];
  const at = (u: number, v: number): Point => [fx + dx * u + ax * v, fy + dy * u + ay * v];

  const steps: StairStep[] = [];
  const path: Point[] = [];
  const platforms = getStairPlatforms(st);
  platforms.forEach((p, i) =>
    steps.push({
      points: [[p.x, p.y], [p.x + p.width, p.y], [p.x + p.width, p.y + p.depth], [p.x, p.y + p.depth]],
      top: (i + 1) * riser,
      solid: true,
    })
  );
  const top = platforms[platforms.length - 1];
  if (top) {
    const low = platforms[0];
    path.push([st.platforms?.turn === 'west' ? low.x + 0.2 : low.x + low.width - 0.2, top.y + top.depth / 2]);
    path.push([st.x + st.width / 2, top.y + top.depth / 2]);
  }
  if (st.winders && vertical) {
    const s = st.winders.turn === 'east' ? 1 : -1;
    const depth = st.winders.depth;
    const corner = Math.atan2(width, depth);
    // Rays from the inner corner, from the open side round to the flight
    const ray = (a: number): Point => {
      const t = Math.min(width / Math.max(1e-6, Math.sin(a)), depth / Math.max(1e-6, Math.cos(a)));
      return at(-Math.cos(a) * t, s * (width / 2 - Math.sin(a) * t));
    };
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 6;
      const b = ((i + 1) * Math.PI) / 6;
      steps.push({
        points: [at(0, (s * width) / 2), ray(a), ...(corner > a && corner < b ? [ray(corner)] : []), ray(b)],
        top: (i + 1) * riser,
      });
    }
    path.push(at(-depth * 0.55, s * (width / 2 + 0.25)), at(-depth * 0.5, 0));
  }

  const first = steps.length;
  const treads = risers - 1 - first;
  const going = run / treads;
  for (let i = 0; i < treads; i++) {
    const u0 = i * going - 0.01;
    const u1 = (i + 1) * going + 0.01;
    const half = width / 2 - 0.04;
    steps.push({ points: [at(u0, -half), at(u1, -half), at(u1, half), at(u0, half)], top: (first + i + 1) * riser });
  }
  path.push(at(0.1, 0), at(run - 0.12, 0));

  const low = (first + 1) * riser;
  const line = (v: number, lift: number): [[number, number, number], [number, number, number]] => [
    [...at(0, v), low + lift],
    [...at(run, v), rise + lift],
  ];
  const sides = st.railings === 'both' ? [-1, 1] : [];
  if (!sides.length && st.glassRailingSide) {
    const [nx, ny] = DIRECTION[st.glassRailingSide];
    if (nx * ax + ny * ay !== 0) sides.push(nx * ax + ny * ay);
  }
  return {
    steps,
    rails: sides.map((s) => line(s * (width / 2 - 0.1), 0)),
    stringers: st.floating ? [] : [-1, 1].map((s) => line(s * (width / 2 - 0.03), -0.17)),
    path,
    riser,
  };
}

/** All parts of a straight or spiral staircase, the same for the plan and the 3D model */
export const getStairLayout = (st: Staircase, rise: number): StairLayout =>
  st.shape === 'spiral' ? getSpiral(st, rise) : getStraight(st, rise);
