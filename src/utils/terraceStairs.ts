import type { HouseProject, Terrace } from '../types/architecture';
import { FLOOR_SLAB_H, isTerraceSouth, PLINTH_H, type PlanRect } from './geometry';

/** Height of the boards on an upper balcony above ground */
export const getBalconyHeight = (project: HouseProject) =>
  PLINTH_H + project.ceilingHeight + FLOOR_SLAB_H + 0.06;

const RISE = 0.18;

export interface PlacedStairs extends PlanRect {
  /** Level part at the top, beside the balcony */
  landing: PlanRect;
  flight: PlanRect;
  /** Which way you walk down: 1 is south, -1 is north */
  down: 1 | -1;
  /** 1 when the balcony is to the east of the stairs, -1 when it is to the west */
  inward: 1 | -1;
  /** The balcony's floor above ground */
  top: number;
  risers: number;
  rise: number;
  going: number;
}

/** Outdoor stairs from an upper balcony down to the garden, in project coordinates */
export function getTerraceStairs(project: HouseProject, t: Terrace): PlacedStairs | undefined {
  const s = t.stairs;
  if (!s || t.floor !== 2) return undefined;
  const x = t.x + s.x;
  const y = t.y + s.y;
  const { width, depth } = s;
  const level = Math.min(width, depth / 3);
  const south = s.down === 'south';
  const top = getBalconyHeight(project);
  const risers = Math.round(top / RISE);
  return {
    x,
    y,
    width,
    depth,
    landing: { x, y: south ? y : y + depth - level, width, depth: level },
    flight: { x, y: south ? y + level : y, width, depth: depth - level },
    down: south ? 1 : -1,
    inward: s.side === 'west' ? 1 : -1,
    top,
    risers,
    rise: top / risers,
    going: (depth - level) / (risers - 1),
  };
}

/** Posts under the landing: one at its far end, one a bit down the steps, clear of windows by the landing */
export function getStairPosts(s: PlacedStairs): { y: number; height: number }[] {
  const start = s.down > 0 ? s.flight.y : s.flight.y + s.flight.depth;
  const out = 0.5;
  return [
    { y: s.down > 0 ? s.landing.y + 0.06 : s.landing.y + s.landing.depth - 0.06, height: s.top - 0.2 },
    { y: start + s.down * out, height: s.top * (1 - (out + s.going / 2) / (s.flight.depth + s.going)) - 0.15 },
  ];
}

/** The jacuzzi on a terrace, with its step on the side towards the rest of the floor */
export function getJacuzzi(project: HouseProject, t: Terrace) {
  const size = Math.min(2.15, t.depth - 0.8);
  const east = t.jacuzziEnd === 'east';
  // Room to walk in from the stairs, and along the house behind the tub
  const gap = t.stairs?.side === (east ? 'east' : 'west') ? 1.25 : 0.45;
  const spare = t.depth - size;
  const outer = t.stairs ? Math.min(0.2, spare / 2) : spare / 2;
  return {
    size,
    x: east ? t.x + t.width - gap - size : t.x + gap,
    y: isTerraceSouth(project, t) ? t.y + spare - outer : t.y + outer,
    /** Which way the step points: 1 is east */
    step: (east ? -1 : 1) as 1 | -1,
  };
}
