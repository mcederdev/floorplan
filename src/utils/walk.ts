import type { FurnishingKind, HouseProject, Opening, Room, Terrace, WallSide } from '../types/architecture';
import { getCarportLayout } from './carport';
import { FENCE_H, getFenceParts, isFenceAlongX, isFenceOnDeck } from './fence';
import { FURNISHINGS, getFootprint, getLadder, getFurnishings, type PlacedFurnishing } from './furnishings';
import { getCarportParts, getDeckHeight, getDeckParts } from './garden';
import {
  FLOOR_SLAB_H,
  getBalconyRails,
  getBounds,
  getFireplaceShape,
  getFirstFlight,
  getFloorRooms,
  getGlassPillars,
  getMediaLayout,
  getOpeningWorldSegment,
  getPocketDepth,
  getPocketSpan,
  getPorch,
  getRailingSpan,
  getScreenSize,
  getShellRooms,
  getStairwell,
  getStairwellWalls,
  getStoveChairs,
  isExteriorSide,
  isMediaWallFreestanding,
  MEDIA_WALL_THICK,
  PLINTH_H,
  PORCH_DEPTH,
  SIDE_NORMAL,
  subtractRects,
  WALL_THICK,
  type PlanRect,
} from './geometry';
import { getCovers } from './covers';
import { getStairLayout } from './stairs';
import { GARDEN_LEVEL, getNamedThingId, getRoomLevel, getThingId, getThings, SOFA_BED_REACH, type Thing } from './things';
import { getBalconyHeight, getJacuzzi, getTerraceStairs } from './terraceStairs';

/** Height of the eyes above the floor */
export const EYE_H = 1.62;
const RADIUS = 0.2;
const BODY_H = 1.72;
/** The highest step up or down that is taken without stairs */
const STEP_H = 0.42;
const DROP_H = 0.55;
/** How far away a door can be reached */
export const DOOR_REACH = 4;
export const GLASS_DOOR = 'glass-wall';

type Point = [number, number];

/** Something solid: its edges in the plan, and its lower and upper side above ground */
export interface Block {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  /** Set on closed doors: the way is free once the door is open */
  door?: string;
  /** Only in the way while this thing is on, like a sofa bed that is unfolded */
  only?: string;
}

/** Something to stand on */
interface Surface {
  points: Point[];
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z: number;
  thick: number;
}

export interface WalkDoor {
  id: string;
  kind: 'door' | 'glass' | 'gate' | 'port';
  /** The opening, and the heights of its lower and upper edge above ground */
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

/** Something else to operate: a lamp, a blind, an oven door */
export interface WalkThing extends Omit<WalkDoor, 'kind'> {
  thing: Thing;
  /** What can be tapped before it is in use, when that is not all of it */
  idle?: Pick<WalkDoor, 'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1'>;
}

export interface WalkPlace {
  id: string;
  label: string;
  group: string;
  area: PlanRect;
  z: number;
}

export interface WalkMap {
  blocks: Block[];
  surfaces: Surface[];
  doors: WalkDoor[];
  things: WalkThing[];
  places: WalkPlace[];
  start: Walker & { yaw: number };
}

export interface Walker {
  x: number;
  y: number;
  /** Height of the feet above ground */
  z: number;
}

const upperFloor = (project: HouseProject) => PLINTH_H + project.ceilingHeight + FLOOR_SLAB_H;
const isAcross = (side: WallSide) => side === 'north' || side === 'south';

const inRect = (r: PlanRect, x: number, y: number) =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.depth;

/** Pieces that are flat, hang high up or are thin enough to brush past */
const PASSABLE = new Set<FurnishingKind>(['bucket', 'garden-light', 'pool-ladder']);
/** Pieces that reach above the eyes */
const TALL = new Set<FurnishingKind>([
  'fridge', 'freezer', 'oven-tower', 'tall-panel', 'bookcase', 'library', 'storage-shelf', 'wardrobe', 'open-wardrobe', 'heat-pump', 'shower', 'tree', 'hedge',
]);
/** Trees where only the trunk is in the way */
const TRUNKS = new Set<FurnishingKind>(['birch', 'pine', 'fruit-tree', 'cherry', 'maple']);

function getFurnitureBlock(f: PlacedFurnishing, z: number): Block | undefined {
  const { layer } = FURNISHINGS[f.kind];
  const box = (w: number, d: number) => ({
    x0: f.x - w / 2,
    x1: f.x + w / 2,
    y0: f.y - d / 2,
    y1: f.y + d / 2,
    z0: z,
    z1: z + (TALL.has(f.kind) ? 2.1 : 1.2),
  });
  if (TRUNKS.has(f.kind)) return { ...box(0.24, 0.24), z1: z + 2.5 };
  if (layer !== 'floor' || PASSABLE.has(f.kind)) return undefined;
  const { w, d } = getFootprint(f);
  // The chairs around a table stand partly under it
  const extra = f.kind === 'dining-table' ? 0.45 : -0.04;
  return box(w + extra, d + extra);
}

/** The ladder that leans against tall shelves */
function getLadderBlock(f: PlacedFurnishing, z: number): Block {
  const { x, width, front, reach } = getLadder(f);
  const out = front + reach / 2;
  const [cx, cy] = {
    south: [x, out],
    north: [-x, -out],
    east: [out, -x],
    west: [-out, x],
  }[f.facing];
  const { w, d } = getFootprint({ width, depth: reach, facing: f.facing });
  return { x0: f.x + cx - w / 2, x1: f.x + cx + w / 2, y0: f.y + cy - d / 2, y1: f.y + cy + d / 2, z0: z, z1: z + 2.1 };
}

/** The half of a sliding glass door that opens: the one with less furniture in front of it. `end` is east or south. */
export function getSlidingHalf(project: HouseProject, room: Room, op: Opening): 'start' | 'end' | 'all' {
  const seg = getOpeningWorldSegment(room, op);
  const [from, to] = seg.horizontal ? [seg.x1, seg.x2] : [seg.y1, seg.y2];
  if (to - from < 1.3) return 'all';
  const line = seg.horizontal ? seg.y1 : seg.x1;
  const outdoor = project.terraces.filter((t) => (t.floor ?? 1) === room.floor);
  const blocks = [room, ...outdoor].flatMap(getFurnishings).flatMap((f) => getFurnitureBlock(f, 0) ?? []);
  const mid = (from + to) / 2;
  const taken = (a: number, b: number) =>
    blocks.reduce((sum, k) => {
      const [p0, p1, q0, q1] = seg.horizontal ? [k.x0, k.x1, k.y0, k.y1] : [k.y0, k.y1, k.x0, k.x1];
      return sum + Math.max(0, Math.min(b, p1) - Math.max(a, p0)) * Math.max(0, Math.min(line + 0.8, q1) - Math.max(line - 0.8, q0));
    }, 0);
  return taken(from, mid) < taken(mid, to) - 0.01 ? 'start' : 'end';
}

/** Everything you can walk on, bump into and open in a house and its garden */
export function buildWalkMap(project: HouseProject): WalkMap {
  const blocks: Block[] = [];
  const surfaces: Surface[] = [];
  const doors: WalkDoor[] = [];
  const things: WalkThing[] = [];
  const upper = upperFloor(project);
  const deckH = getDeckHeight(project);
  const stairwells = (project.staircases ?? []).map(getStairwell);

  const addPolygon = (points: Point[], z: number, thick: number) => {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    surfaces.push({ points, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), z, thick });
  };
  const addFloor = (r: PlanRect, z: number, thick: number) =>
    addPolygon([[r.x, r.y], [r.x + r.width, r.y], [r.x + r.width, r.y + r.depth], [r.x, r.y + r.depth]], z, thick);
  /** A stretch along a wall line: `along` runs with the wall, `line` is where it stands */
  const strip = (across: boolean, from: number, to: number, line: number, thick: number, z0: number, z1: number) =>
    across
      ? { x0: from, x1: to, y0: line - thick / 2, y1: line + thick / 2, z0, z1 }
      : { x0: line - thick / 2, x1: line + thick / 2, y0: from, y1: to, z0, z1 };
  const addDoor = (id: string, kind: WalkDoor['kind'], at: ReturnType<typeof strip>) => {
    doors.push({ id, kind, ...at });
    blocks.push({ ...at, door: id });
  };
  const addThings = (f: PlacedFurnishing, z: number, level: string) => {
    for (const thing of getThings(f, project.ceilingHeight - 0.03)) {
      const { w, d } = getFootprint({ width: thing.width ?? f.width, depth: thing.depth ?? f.depth, facing: f.facing });
      const id = getThingId(level, f, thing.key);
      things.push({
        id,
        thing,
        x0: f.x - w / 2,
        x1: f.x + w / 2,
        y0: f.y - d / 2,
        y1: f.y + d / 2,
        z0: z + thing.z0,
        z1: z + thing.z1,
      });
      if (f.kind !== 'sofa-bed') continue;
      const n = SIDE_NORMAL[f.facing];
      const out = f.depth / 2 + SOFA_BED_REACH / 2;
      const bed = getFootprint({ width: f.width, depth: SOFA_BED_REACH, facing: f.facing });
      const [x, y] = [f.x + n.x * out, f.y + n.y * out];
      blocks.push({ x0: x - bed.w / 2, x1: x + bed.w / 2, y0: y - bed.d / 2, y1: y + bed.d / 2, z0: z, z1: z + 0.7, only: id });
    }
  };
  /** Railing that may slope: heights are those of the feet beside it */
  const addRail = (a: number[], b: number[], height: number) => {
    const parts = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.12));
    for (let i = 0; i < parts; i++) {
      const p = a.map((v, k) => v + ((b[k] - v) * i) / parts);
      const q = a.map((v, k) => v + ((b[k] - v) * (i + 1)) / parts);
      blocks.push({
        x0: Math.min(p[0], q[0]) - 0.02,
        x1: Math.max(p[0], q[0]) + 0.02,
        y0: Math.min(p[1], q[1]) - 0.02,
        y1: Math.max(p[1], q[1]) + 0.02,
        z0: Math.min(p[2], q[2]) - 0.1,
        z1: Math.max(p[2], q[2]) + height,
      });
    }
  };

  // Rooms: floors, walls with the openings left out, and furniture
  for (const floor of [1, 2] as const) {
    const rooms = getFloorRooms(project, floor);
    const base = floor === 1 ? PLINTH_H : upper;
    const [z0, z1] = floor === 1 ? [0, upper - FLOOR_SLAB_H] : [upper - FLOOR_SLAB_H, upper + project.ceilingHeight];
    const neighbours = floor === 2 ? getShellRooms(project) : rooms;
    for (const room of rooms) {
      for (const part of floor === 2 ? subtractRects(room, stairwells) : [room]) addFloor(part, base, floor === 1 ? base : FLOOR_SLAB_H);
      for (const f of getFurnishings(room)) {
        const block = getFurnitureBlock(f, base);
        addThings(f, base, getRoomLevel(floor));
        if (f.kind === 'library') blocks.push(getLadderBlock(f, base));
        if (block) blocks.push(block);
      }
      for (const side of ['north', 'south', 'west', 'east'] as WallSide[]) {
        if (room.openPlanSides?.includes(side)) continue;
        const across = isAcross(side);
        const line = { north: room.y, south: room.y + room.depth, west: room.x, east: room.x + room.width }[side];
        const from = across ? room.x : room.y;
        const to = from + (across ? room.width : room.depth);
        if (room.openSides?.includes(side)) {
          const [a, b] = getRailingSpan(project, room, side);
          const inside = line + (side === 'north' || side === 'west' ? 0.05 : -0.05);
          blocks.push(strip(across, a, b, inside, 0.06, base, base + 1.05));
          continue;
        }
        const thick = room.glassWallSides?.includes(side) ? 0.06 : isExteriorSide(room, side, neighbours) ? WALL_THICK : 0.12;
        const holes: [number, number][] = [];
        for (const other of rooms) {
          for (const op of other.openings) {
            if (op.type === 'window' || (op.type === 'sliding-door' && !isExteriorSide(other, op.side, neighbours))) continue;
            const seg = getOpeningWorldSegment(other, op);
            if (seg.horizontal !== across || Math.abs((across ? seg.y1 : seg.x1) - line) > 0.08) continue;
            holes.push(across ? [seg.x1, seg.x2] : [seg.y1, seg.y2]);
          }
        }
        if (floor === 1 && across) {
          for (const w of project.glassWalls ?? []) {
            if (w.facing === side && Math.abs(w.y - line) < 0.08) holes.push([w.x, w.x + w.width]);
          }
        }
        let cur = from;
        for (const [a, b] of holes.sort((p, q) => p[0] - q[0])) {
          if (b <= from || a >= to) continue;
          if (a > cur) blocks.push(strip(across, cur, a, line, thick, z0, z1));
          cur = Math.max(cur, b);
        }
        if (to > cur) blocks.push(strip(across, cur, to, line, thick, z0, z1));
      }
      for (const op of room.openings) {
        if (op.type === 'window' || op.type === 'arch') continue;
        const exterior = isExteriorSide(room, op.side, neighbours);
        if (op.type === 'sliding-door' && !exterior) continue;
        const seg = getOpeningWorldSegment(room, op);
        const [a, b] = seg.horizontal ? [seg.x1, seg.x2] : [seg.y1, seg.y2];
        const line = seg.horizontal ? seg.y1 : seg.x1;
        const at = (p: number, q: number) => strip(seg.horizontal, p, q, line, 0.1, base, base + 2.15);
        if (op.type !== 'sliding-door') {
          addDoor(op.id, 'door', at(a, b));
          continue;
        }
        // One half slides over the other, which stays where it is
        const half = getSlidingHalf(project, room, op);
        const mid = (a + b) / 2;
        if (half !== 'all') blocks.push(half === 'start' ? at(mid, b) : at(a, mid));
        addDoor(op.id, 'glass', half === 'all' ? at(a, b) : half === 'start' ? at(a, mid) : at(mid, b));
      }
    }
  }

  // Outer walls around a stairwell that no room upstairs has
  for (const st of project.staircases ?? []) {
    const well = getStairwell(st);
    for (const side of getStairwellWalls(project, st)) {
      const across = isAcross(side);
      const line = { north: well.y, south: well.y + well.depth, west: well.x, east: well.x + well.width }[side];
      const from = across ? well.x : well.y;
      blocks.push(strip(across, from, from + (across ? well.width : well.depth), line, WALL_THICK, upper - FLOOR_SLAB_H, upper + project.ceilingHeight));
    }
  }

  // Sliding glass walls with the pockets and pillars beside them
  for (const w of project.glassWalls ?? []) {
    const inward = w.facing === 'north' ? 1 : -1;
    const depth = getPocketDepth(w);
    const [p0, p1] = getPocketSpan(w);
    blocks.push(strip(true, p0, p1, w.y + (inward * depth) / 2, depth, 0, PLINTH_H + project.ceilingHeight));
    addDoor(GLASS_DOOR, 'glass', strip(true, w.x, w.x + w.width, w.y + (inward * depth) / 2, 0.12, PLINTH_H, PLINTH_H + 2.4));
  }
  for (const p of getGlassPillars(project)) {
    blocks.push(strip(true, p.x, p.x + p.width, p.y + ((p.facing === 'north' ? 1 : -1) * p.depth) / 2, p.depth, 0, upper));
  }

  // Blinds. Slats leave the glass free to tap until they are drawn across it.
  for (const c of getCovers(project)) {
    const base = c.floor === 1 ? PLINTH_H : upper;
    const at = (from: number, to: number) => strip(isAcross(c.side), from, to, c.line, 0.1, base + c.z0, base + c.z1);
    things.push({ id: c.id, thing: c.thing, ...at(c.from, c.to), ...(c.kind === 'slats' && { idle: at(...c.stack) }) });
  }

  // Stairs between the floors
  for (const st of project.staircases ?? []) {
    const rise = upper - PLINTH_H;
    if (st.shape === 'u-turn') {
      const landing = st.depth * 0.34;
      const run = st.depth - landing;
      const treads = 8;
      const going = run / treads;
      const half = (st.width - 0.12) / 2;
      const north = st.startSide === 'north';
      const firstWest = getFirstFlight(st) === 'west';
      const level = north ? { ...st, y: st.y + run, depth: landing } : { ...st, depth: landing };
      addFloor(level, PLINTH_H + rise / 2, 0.12);
      for (let i = 0; i < treads; i++) {
        const row = (k: number) => (north ? st.y + k * going : st.y + st.depth - (k + 1) * going);
        const west = { x: st.x, width: half, depth: going };
        const east = { x: st.x + st.width - half, width: half, depth: going };
        addFloor({ ...(firstWest ? west : east), y: row(i) }, PLINTH_H + ((i + 1) * rise) / 2 / treads, 0.1);
        addFloor({ ...(firstWest ? east : west), y: row(treads - 1 - i) }, PLINTH_H + rise / 2 + ((i + 1) * rise) / 2 / treads, 0.1);
      }
      const mid = st.x + st.width / 2;
      const [low, high] = north ? [st.y, st.y + run] : [st.y + st.depth, st.y + landing];
      addRail([mid, low, PLINTH_H], [mid, high, PLINTH_H + rise / 2], rise / 2 + 1);
      continue;
    }
    const layout = getStairLayout(st, rise);
    for (const s of layout.steps) addPolygon(s.points, PLINTH_H + s.top, s.solid ? s.top : 0.1);
    for (const rail of layout.rails) {
      rail.slice(1).forEach((b, i) => {
        const lift = ([x, y, h]: number[]) => [x, y, h + PLINTH_H];
        addRail(lift(rail[i]), lift(b), 0.95);
      });
    }
    if (layout.column) {
      const { x, y, radius: r } = layout.column;
      blocks.push({ x0: x - r, x1: x + r, y0: y - r, y1: y + r, z0: 0, z1: upper + 1 });
    }
  }

  // Stoves, TV corners and other things that belong to the house and not to a room
  for (const fp of project.fireplaces ?? []) {
    const base = fp.floor === 1 ? PLINTH_H : upper;
    const xs = getFireplaceShape(fp).body.map((p) => p.x);
    const ys = getFireplaceShape(fp).body.map((p) => p.y);
    blocks.push({ x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), z0: base, z1: base + 2.7 });
  }
  for (const m of project.mediaWalls ?? []) {
    const base = m.floor === 1 ? PLINTH_H : upper;
    const layout = getMediaLayout(m);
    const n = SIDE_NORMAL[m.facing];
    const across = n.x === 0;
    const [along, face, out] = across ? [m.x, m.y, n.y] : [m.y, m.x, n.x];
    const place = (width: number, v: number, depth: number) =>
      blocks.push(strip(across, along - width / 2, along + width / 2, face + out * v, depth, base, base + 1.5));
    place(layout.sofaWidth, m.seatDistance, 0.9);
    place(layout.benchWidth, 0.2, 0.4);
    const screen = getScreenSize(m.screenInches);
    things.push({
      id: getNamedThingId(m.id),
      thing: { key: 'tv', actions: ['Sätt på tv:n', 'Stäng av tv:n'], z0: 0.8, z1: 1.75 },
      ...strip(across, along - screen.width / 2, along + screen.width / 2, face + out * 0.08, 0.1, base + 0.8, base + 1.75),
    });
    if (isMediaWallFreestanding(project, m)) place(m.length, -MEDIA_WALL_THICK / 2, MEDIA_WALL_THICK);
  }
  for (const c of getStoveChairs(project)) {
    const base = c.floor === 1 ? PLINTH_H : upper;
    blocks.push({ x0: c.x - 0.38, x1: c.x + 0.38, y0: c.y - 0.38, y1: c.y + 0.38, z0: base, z1: base + 1 });
  }

  // Terraces and balconies
  const terraceZ = (t: Terrace) => ((t.floor ?? 1) === 2 ? getBalconyHeight(project) : deckH);
  for (const t of project.terraces) {
    const z = terraceZ(t);
    const isUpper = (t.floor ?? 1) === 2;
    addFloor(t, z, isUpper ? 0.3 : z);
    for (const f of getFurnishings(t)) {
      const block = getFurnitureBlock(f, z);
      addThings(f, z, t.id);
      if (block) blocks.push(block);
    }
    if (!isUpper) continue;
    for (const r of getBalconyRails(project, t)) {
      const n = SIDE_NORMAL[r.side];
      blocks.push(strip(isAcross(r.side), r.from, r.to, r.coord - (n.x + n.y) * 0.04, 0.06, z, z + 1.05));
    }
    if (t.hasJacuzzi) {
      const j = getJacuzzi(project, t);
      blocks.push({ x0: j.x, x1: j.x + j.size, y0: j.y, y1: j.y + j.size, z0: z, z1: z + 1 });
    }
    const s = getTerraceStairs(project, t);
    if (!s) continue;
    addFloor(s.landing, s.top, 0.2);
    const top = s.down > 0 ? s.flight.y : s.flight.y + s.flight.depth;
    for (let i = 1; i < s.risers; i++) {
      const y = top + s.down * s.going * (i - 0.5);
      addFloor({ x: s.x, y: y - s.going / 2 - 0.01, width: s.width, depth: s.going + 0.02 }, s.top - i * s.rise, 0.08);
    }
    const foot = top + s.down * s.flight.depth;
    for (const x of [s.x + 0.025, s.x + s.width - 0.025]) addRail([x, top, s.top], [x, foot, 0.1], 1);
    const far = s.down > 0 ? s.landing.y : s.landing.y + s.landing.depth;
    const edge = s.inward > 0 ? s.x : s.x + s.width;
    blocks.push(strip(true, s.x, s.x + s.width, far, 0.05, s.top, s.top + 1));
    blocks.push(strip(false, s.landing.y, s.landing.y + s.landing.depth, edge, 0.05, s.top, s.top + 1));
  }

  // Porch
  const porch = getPorch(project);
  if (porch) {
    const { wall, dir, x0, x1, step0, step1 } = porch;
    const out = (a: number, b: number) => ({ y: Math.min(wall + dir * a, wall + dir * b), depth: b - a });
    addFloor({ x: x0, width: x1 - x0, ...out(0, PORCH_DEPTH) }, PLINTH_H - 0.06, PLINTH_H);
    addFloor({ x: step0, width: step1 - step0, ...out(PORCH_DEPTH - 0.02, PORCH_DEPTH + 0.54) }, 0.16, 0.16);
    for (const x of [x0 + 0.35, x1 - 0.35]) {
      const y = wall + dir * (PORCH_DEPTH - 0.45);
      blocks.push({ x0: x - 0.28, x1: x + 0.28, y0: y - 0.28, y1: y + 0.28, z0: 0, z1: 1.2 });
    }
  }

  // Garden: lawn, decks, pools, fences and the carport
  const garden = project.garden;
  const outdoors = getBounds(getFloorRooms(project, 1), project.terraces);
  addFloor(
    garden ?? { x: outdoors.minX - 8, y: outdoors.minY - 8, width: outdoors.width + 16, depth: outdoors.depth + 16 },
    0,
    0.1
  );
  if (garden) {
    for (const d of getDeckParts(garden)) addFloor(d, deckH, deckH);
    const isOnDeck = (x: number, y: number) => garden.areas.some((a) => a.kind === 'deck' && inRect(a, x, y));
    for (const f of getFurnishings(garden)) {
      const block = getFurnitureBlock(f, isOnDeck(f.x, f.y) ? deckH : 0);
      addThings(f, isOnDeck(f.x, f.y) ? deckH : 0, GARDEN_LEVEL);
      if (block) blocks.push(block);
    }
    for (const a of garden.areas) {
      if (a.kind === 'pool') blocks.push({ x0: a.x, x1: a.x + a.width, y0: a.y, y1: a.y + a.depth, z0: 0, z1: 1.5 });
      if (a.kind !== 'carport') continue;
      const { storage, parking } = getCarportParts(a);
      const { rooms, walls } = getCarportLayout(a);
      if (!rooms.garage) {
        const screenX = a.screen === 'east' ? a.x + a.width - 0.05 : a.x + 0.05;
        blocks.push(strip(false, parking.y, parking.y + parking.depth, screenX, 0.08, 0, 2.5));
      }
      if (storage.depth > 0) addFloor(storage, 0.06, 0.06);
      for (const w of walls) {
        let from = w.from;
        for (const o of w.openings) {
          blocks.push(strip(w.across, from, o.from, w.line, w.thick, 0, 2.5));
          if (o.id) addDoor(o.id, o.kind === 'port' ? 'port' : 'door', strip(w.across, o.from, o.to, w.line, 0.1, 0.06, o.head));
          else blocks.push(strip(w.across, o.from, o.to, w.line, w.thick, 0, o.sill));
          from = o.to;
        }
        blocks.push(strip(w.across, from, w.to, w.line, w.thick, 0, 2.5));
      }
    }
    for (const f of garden.fences ?? []) {
      const across = isFenceAlongX(f);
      const z = isFenceOnDeck(garden, f) ? deckH : 0;
      const [start, line] = across ? [f.x, f.y] : [f.y, f.x];
      getFenceParts(f).forEach((part, i) => {
        const at = strip(across, start + part.from, start + part.to, line, 0.04, z, z + FENCE_H);
        if (part.gate) addDoor(getGateId(f.id, i), 'gate', at);
        else blocks.push(at);
      });
    }
  }

  const places: WalkPlace[] = [
    ...project.rooms.map((r) => ({ id: r.id, label: r.name, group: `Plan ${r.floor}`, area: r, z: r.floor === 1 ? PLINTH_H : upper })),
    ...project.terraces.map((t) => ({ id: t.id, label: t.label, group: 'Ute', area: t, z: terraceZ(t) })),
    ...(garden?.areas ?? [])
      .filter((a) => a.kind === 'carport')
      .flatMap((a) => {
        const { workshop, storeroom, garage } = getCarportLayout(a).rooms;
        const group = garage ? 'Garage och verkstad' : 'Ute';
        return [
          ...(garage ? [{ id: `${a.id}-garage`, label: 'Garage', group, area: garage, z: 0.03 }] : []),
          ...(storeroom ? [{ id: `${a.id}-storeroom`, label: 'Förråd', group, area: storeroom, z: 0.06 }] : []),
          ...(workshop ? [{ id: a.id, label: a.storageLabel ?? 'Förråd', group, area: workshop, z: 0.06 }] : []),
        ];
      }),
  ];

  const map: WalkMap = { blocks, surfaces, doors, things, places, start: { x: 0, y: 0, z: 0, yaw: 0 } };
  // Outside the front door, or in the first room
  const spot = porch ? { x: porch.center, y: porch.wall + porch.dir * 2.7, yaw: porch.dir > 0 ? 0 : Math.PI } : undefined;
  const z = spot && getGround(map, spot.x, spot.y, 0);
  if (spot && z !== undefined) map.start = { ...spot, z };
  else if (places[0]) map.start = getStandpoint(map, places[0]) ?? map.start;
  return map;
}

export const getGateId = (fence: string, part: number) => `${fence}-gate-${part}`;

function inPolygon(points: Point[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const surfacesAt = (map: WalkMap, x: number, y: number) =>
  map.surfaces.filter((s) => x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1 && inPolygon(s.points, x, y));

/** Height to stand on at a point, when it can be reached in one step from `z`; undefined over a drop or outside */
function getGround(map: WalkMap, x: number, y: number, z: number): number | undefined {
  let best: number | undefined;
  for (const s of surfacesAt(map, x, y)) {
    if (s.z <= z + STEP_H && (best === undefined || s.z > best)) best = s.z;
  }
  return best !== undefined && z - best <= DROP_H ? best : undefined;
}

type IsOpen = (door: string) => boolean;

const touches = (b: Block, x: number, y: number, z: number, r: number) =>
  x > b.x0 - r && x < b.x1 + r && y > b.y0 - r && y < b.y1 + r && b.z1 > z + 0.3 && b.z0 < z + BODY_H;

const getBumps = (map: WalkMap, x: number, y: number, z: number, isOpen: IsOpen, r = RADIUS) =>
  map.blocks.filter((b) => touches(b, x, y, z, r) && !(b.door && isOpen(b.door)) && !(b.only && !isOpen(b.only)));

/** Too low under stairs and floors */
function isLow(map: WalkMap, x: number, y: number, z: number): boolean {
  return [[0, 0], [-0.15, 0], [0.15, 0], [0, -0.15], [0, 0.15]].some(([dx, dy]) =>
    surfacesAt(map, x + dx, y + dy).some((s) => s.z > z + STEP_H && s.z - s.thick < z + BODY_H)
  );
}

/** One short step. Whoever walks into a wall at an angle slides along it. */
export function walk(map: WalkMap, from: Walker, dx: number, dy: number, isOpen: IsOpen): Walker {
  // Whoever is caught in something, like a closing door, may still get out of it
  const caught = getBumps(map, from.x, from.y, from.z, isOpen);
  const low = isLow(map, from.x, from.y, from.z);
  const attempt = (x: number, y: number): Walker | undefined => {
    const z = getGround(map, x, y, from.z);
    if (z === undefined) return undefined;
    const free = getBumps(map, x, y, z, isOpen).every((b) => caught.includes(b)) && (low || !isLow(map, x, y, z));
    return free ? { x, y, z } : undefined;
  };
  return (
    attempt(from.x + dx, from.y + dy) ??
    (Math.abs(dx) > 1e-4 ? attempt(from.x + dx, from.y) : undefined) ??
    (Math.abs(dy) > 1e-4 ? attempt(from.x, from.y + dy) : undefined) ??
    from
  );
}

/** True when someone stands in the way of a closing door, or of a bed that is about to be unfolded */
export const isInTheWay = (map: WalkMap, at: Walker, id: string) =>
  map.blocks.some((b) => (b.door === id || b.only === id) && touches(b, at.x, at.y, at.z, RADIUS));

type Box = Pick<Block, 'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1'>;

const middle = (d: Pick<Box, 'x0' | 'x1' | 'y0' | 'y1'>) => ({ x: (d.x0 + d.x1) / 2, y: (d.y0 + d.y1) / 2 });

/** The door straight ahead within a few steps */
export function getDoorAhead(map: WalkMap, at: Walker, yaw: number): WalkDoor | undefined {
  let best: WalkDoor | undefined;
  let nearest = 2.1;
  for (const d of map.doors) {
    if (d.z0 > at.z + 1.2 || d.z1 < at.z + 0.6) continue;
    const dx = Math.max(d.x0, Math.min(d.x1, at.x)) - at.x;
    const dy = Math.max(d.y0, Math.min(d.y1, at.y)) - at.y;
    const distance = Math.hypot(dx, dy);
    const m = middle(d);
    const ahead = -(m.x - at.x) * Math.sin(yaw) - (m.y - at.y) * Math.cos(yaw);
    if (distance > nearest || (distance > 0.3 && ahead < Math.hypot(m.x - at.x, m.y - at.y) * 0.6)) continue;
    if (distance > 0.3 && !canSee(map, { ...at, z: at.z + EYE_H }, { ...m, z: at.z + 1.2 }, 0.2)) continue;
    nearest = distance;
    best = d;
  }
  return best;
}

/** Share of the ray from `o` along `d` where it enters a box, or undefined when it misses */
function enter(b: Box, o: Walker, d: Walker): number | undefined {
  let near = 0;
  let far = Infinity;
  for (const [lo, hi, from, dir] of [
    [b.x0, b.x1, o.x, d.x],
    [b.y0, b.y1, o.y, d.y],
    [b.z0, b.z1, o.z, d.z],
  ]) {
    if (Math.abs(dir) < 1e-9) {
      if (from < lo || from > hi) return undefined;
      continue;
    }
    const a = (lo - from) / dir;
    const c = (hi - from) / dir;
    near = Math.max(near, Math.min(a, c));
    far = Math.min(far, Math.max(a, c));
  }
  return near <= far ? near : undefined;
}

const holds = (b: Box, p: Walker) => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1 && p.z > b.z0 && p.z < b.z1;

/** False when a wall stands between; doors and what the point itself is part of do not count, nor what is closer to it than `slack` */
function canSee(map: WalkMap, from: Walker, to: Walker, slack: number): boolean {
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const length = Math.hypot(d.x, d.y, d.z);
  return !map.blocks.some((b) => {
    if (b.door || b.only || holds(b, to)) return false;
    const t = enter(b, from, d);
    return t !== undefined && t * length < length - slack;
  });
}

/** Lamps and other small things are easier to hit with a finger when they are a bit larger */
const grown = (b: Box, by: number): Box => ({
  x0: b.x0 - by, x1: b.x1 + by, y0: b.y0 - by, y1: b.y1 + by, z0: b.z0 - by, z1: b.z1 + by,
});

/** What a tap in direction `dir` (of length 1) meets first: a door or something else to operate */
export function getTarget(map: WalkMap, eye: Walker, dir: Walker, isOpen: IsOpen): WalkDoor | WalkThing | undefined {
  let best: WalkDoor | WalkThing | undefined;
  let nearest = DOOR_REACH;
  for (const d of [...map.doors, ...map.things]) {
    const box = 'thing' in d ? grown(d.idle && !isOpen(d.id) ? d.idle : d, 0.04) : d;
    const t = enter(box, eye, dir);
    if (t === undefined || t > nearest) continue;
    nearest = t;
    best = d;
  }
  if (!best) return undefined;
  const { x, y } = middle(best);
  const heart = { x, y, z: (best.z0 + best.z1) / 2 };
  // Things hang close to walls, and must not be reached from the other side
  const slack = 'thing' in best ? 0.03 : 0.15;
  const hidden = map.blocks.some((b) => {
    if (b.door && (b.door === best?.id || isOpen(b.door))) return false;
    if (b.only && !isOpen(b.only)) return false;
    if (best && 'thing' in best && holds(b, heart)) return false;
    const t = enter(b, eye, dir);
    return t !== undefined && t < nearest - slack;
  });
  return hidden ? undefined : best;
}

/** The thing that is closest to the middle of the view, within a few steps */
export function getThingAhead(map: WalkMap, eye: Walker, dir: Walker): WalkThing | undefined {
  const seen: { thing: WalkThing; at: Walker; score: number }[] = [];
  for (const thing of map.things) {
    // Slats that are drawn aside hang beside the glass, and work from both places
    const { idle = thing } = thing;
    const box = {
      ...thing,
      x0: Math.min(thing.x0, idle.x0),
      x1: Math.max(thing.x1, idle.x1),
      y0: Math.min(thing.y0, idle.y0),
      y1: Math.max(thing.y1, idle.y1),
    };
    const m = middle(box);
    // The middle of a long row of slats can be far away when you stand at one end and look straight at it
    const far = enter(box, eye, dir) ?? Math.hypot(m.x - eye.x, m.y - eye.y, (box.z0 + box.z1) / 2 - eye.z);
    if (far > 5) continue;
    const fit = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const at = {
      x: fit(eye.x + dir.x * far, box.x0, box.x1),
      y: fit(eye.y + dir.y * far, box.y0, box.y1),
      z: fit(eye.z + dir.z * far, box.z0, box.z1),
    };
    const d = { x: at.x - eye.x, y: at.y - eye.y, z: at.z - eye.z };
    const length = Math.hypot(d.x, d.y, d.z) || 1;
    if (length > 3.6) continue;
    const off = Math.acos(Math.min(1, (d.x * dir.x + d.y * dir.y + d.z * dir.z) / length));
    if (off < 0.3) seen.push({ thing, at, score: off * 4 + length * 0.12 });
  }
  return seen.sort((a, b) => a.score - b.score).find(({ at }) => canSee(map, eye, at, 0.03))?.thing;
}

/** Where to stand to see as much as possible of a place, and which way to look */
export function getStandpoint(map: WalkMap, place: WalkPlace): (Walker & { yaw: number }) | undefined {
  const { area, z } = place;
  const cell = 0.25;
  const cols = Math.floor((area.width - 0.7) / cell);
  const rows = Math.floor((area.depth - 0.7) / cell);
  const free = new Map<number, Walker>();
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const x = area.x + (area.width - cols * cell) / 2 + c * cell;
      const y = area.y + (area.depth - rows * cell) / 2 + r * cell;
      const ground = getGround(map, x, y, z);
      if (ground === undefined || Math.abs(ground - z) > 0.1 || isLow(map, x, y, ground)) continue;
      if (getBumps(map, x, y, ground, () => false, RADIUS + 0.05).length > 0) continue;
      free.set(r * (cols + 1) + c, { x, y, z: ground });
    }
  }
  // The largest connected part, so that nobody starts behind a sofa
  let largest: Walker[] = [];
  const seen = new Set<number>();
  for (const first of free.keys()) {
    if (seen.has(first)) continue;
    seen.add(first);
    const queue = [first];
    for (const k of queue) {
      const c = k % (cols + 1);
      for (const next of [c > 0 ? k - 1 : -1, c < cols ? k + 1 : -1, k - cols - 1, k + cols + 1]) {
        if (!free.has(next) || seen.has(next)) continue;
        seen.add(next);
        queue.push(next);
      }
    }
    if (queue.length > largest.length) largest = queue.map((k) => free.get(k)!);
  }
  const cx = area.x + area.width / 2;
  const cy = area.y + area.depth / 2;
  /** How far you see on average towards the middle, straight ahead and to the sides */
  const view = (p: Walker) => {
    const towards = Math.atan2(cy - p.y, cx - p.x);
    const looks = [-0.5, -0.25, 0, 0.25, 0.5].map((turn) => {
      const dir = { x: Math.cos(towards + turn), y: Math.sin(towards + turn), z: 0 };
      return map.blocks.reduce(
        (near, b) => (b.only ? near : Math.min(near, enter(b, { ...p, z: p.z + EYE_H }, dir) ?? near)),
        7
      );
    });
    return looks.reduce((a, b) => a + b, 0) / looks.length + Math.min(...looks) * 0.5;
  };
  const best = largest
    .map((p) => ({ p, sight: view(p) }))
    .reduce<{ p: Walker; sight: number } | undefined>((a, b) => (a && a.sight >= b.sight ? a : b), undefined)?.p;
  return best && { ...best, yaw: Math.atan2(best.x - cx, best.y - cy) };
}

/** The room or outdoor place where someone stands */
export function getPlaceAt(map: WalkMap, at: Walker): WalkPlace | undefined {
  return map.places.find((p) => Math.abs(p.z - at.z) < 0.6 && inRect(p.area, at.x, at.y));
}
