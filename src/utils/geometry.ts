import type {
  BuildStandard,
  Fireplace,
  FloorVoid,
  HouseProject,
  MediaWall,
  Opening,
  Room,
  RoomType,
  Terrace,
  WallSide,
} from '../types/architecture';

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  depth: number;
}

export function getFloorRooms(project: HouseProject, floor: 1 | 2): Room[] {
  return project.rooms.filter((r) => r.floor === floor);
}

export function hasSecondFloor(project: HouseProject): boolean {
  return project.rooms.some((r) => r.floor === 2);
}

export function getBounds(rooms: Room[], includeTerraces?: Pick<Terrace, 'x' | 'y' | 'width' | 'depth'>[]): Bounds {
  if (rooms.length === 0) {
    return { minX: 0, minY: 0, maxX: 12, maxY: 8, width: 12, depth: 8 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rooms) {
    minX = Math.min(minX, r.x);
    minY = Math.min(minY, r.y);
    maxX = Math.max(maxX, r.x + r.width);
    maxY = Math.max(maxY, r.y + r.depth);
  }
  if (includeTerraces) {
    for (const t of includeTerraces) {
      minX = Math.min(minX, t.x);
      minY = Math.min(minY, t.y);
      maxX = Math.max(maxX, t.x + t.width);
      maxY = Math.max(maxY, t.y + t.depth);
    }
  }
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: Math.max(1, maxX - minX),
    depth: Math.max(1, maxY - minY),
  };
}

export function calcRoomArea(room: Room): number {
  return Number((room.width * room.depth).toFixed(1));
}

export function calcTotalArea(project: HouseProject): {
  boa: number;
  bya: number;
  terraceArea: number;
  ridgeHeight: number;
  floor1Area: number;
  floor2Area: number;
  roomCount: number;
} {
  let boa = 0;
  let floor1Area = 0;
  let floor2Area = 0;
  for (const r of project.rooms) {
    const a = r.width * r.depth;
    if (r.type !== 'garage') {
      boa += a;
    }
    if (r.floor === 1) floor1Area += a;
    if (r.floor === 2) floor2Area += a;
  }
  const terraceArea = project.terraces.reduce((acc, t) => acc + t.width * t.depth, 0);
  return {
    boa: Math.round(boa),
    bya: Math.round(floor1Area * 1.06), // approx exterior wall thickness allowance
    terraceArea: Math.round(terraceArea),
    ridgeHeight: Number(getRoofModel(project).ridgeY.toFixed(2)),
    floor1Area: Math.round(floor1Area),
    floor2Area: Math.round(floor2Area),
    roomCount: project.rooms.filter(
      (r) =>
        r.type === 'bedroom' ||
        r.type === 'master' ||
        r.type === 'living' ||
        r.type === 'office'
    ).length,
  };
}

export function estimateBuildCostSEK(
  boa: number,
  terraceArea: number,
  standard: BuildStandard
): { total: number; perSqm: number } {
  const rates: Record<BuildStandard, number> = {
    bas: 24500,
    standard: 31500,
    architect: 42000,
  };
  const perSqm = rates[standard];
  const terraceCost = terraceArea * 3800;
  return {
    perSqm,
    total: Math.round((boa * perSqm + terraceCost) / 10000) * 10000,
  };
}

export function formatSEK(amount: number): string {
  return new Intl.NumberFormat('sv-SE', {
    style: 'currency',
    currency: 'SEK',
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Determine whether a wall side of a room is mostly on the building exterior
 * (no adjacent room sharing that edge on the same floor).
 */
export function isExteriorSide(
  room: Room,
  side: WallSide,
  sameFloorRooms: Room[]
): boolean {
  const eps = 0.15;
  const wallLen = side === 'north' || side === 'south' ? room.width : room.depth;
  let covered = 0;

  for (const other of sameFloorRooms) {
    if (other.id === room.id) continue;
    if (side === 'north' && Math.abs(other.y + other.depth - room.y) < eps) {
      const overlap =
        Math.min(room.x + room.width, other.x + other.width) -
        Math.max(room.x, other.x);
      if (overlap > 0.05) covered += overlap;
    } else if (side === 'south' && Math.abs(other.y - (room.y + room.depth)) < eps) {
      const overlap =
        Math.min(room.x + room.width, other.x + other.width) -
        Math.max(room.x, other.x);
      if (overlap > 0.05) covered += overlap;
    } else if (side === 'west' && Math.abs(other.x + other.width - room.x) < eps) {
      const overlap =
        Math.min(room.y + room.depth, other.y + other.depth) -
        Math.max(room.y, other.y);
      if (overlap > 0.05) covered += overlap;
    } else if (side === 'east' && Math.abs(other.x - (room.x + room.width)) < eps) {
      const overlap =
        Math.min(room.y + room.depth, other.y + other.depth) -
        Math.max(room.y, other.y);
      if (overlap > 0.05) covered += overlap;
    }
  }

  return covered < wallLen * 0.65;
}

export function getRoomFillColor(type: RoomType): string {
  switch (type) {
    case 'bathroom':
    case 'wc':
    case 'laundry':
      return '#E7EEF3';
    case 'kitchen':
    case 'dining':
      return '#F6F3EC';
    case 'living':
      return '#F9F7F3';
    case 'master':
    case 'bedroom':
      return '#F3F4F6';
    case 'sauna':
      return '#F3E9DC';
    case 'hallway':
    case 'storage':
    case 'office':
      return '#EEF0F2';
    case 'garage':
      return '#E3E6EA';
    default:
      return '#F5F6F7';
  }
}

export function getOpeningWorldSegment(
  room: Room,
  op: Opening
): { x1: number; y1: number; x2: number; y2: number; horizontal: boolean } {
  const maxLen = op.side === 'north' || op.side === 'south' ? room.width : room.depth;
  const clampedOffset = Math.max(0.15, Math.min(maxLen - 0.5, op.offset));
  const clampedWidth = Math.max(0.4, Math.min(maxLen - clampedOffset - 0.1, op.width));

  switch (op.side) {
    case 'north':
      return {
        x1: room.x + clampedOffset,
        y1: room.y,
        x2: room.x + clampedOffset + clampedWidth,
        y2: room.y,
        horizontal: true,
      };
    case 'south':
      return {
        x1: room.x + clampedOffset,
        y1: room.y + room.depth,
        x2: room.x + clampedOffset + clampedWidth,
        y2: room.y + room.depth,
        horizontal: true,
      };
    case 'west':
      return {
        x1: room.x,
        y1: room.y + clampedOffset,
        x2: room.x,
        y2: room.y + clampedOffset + clampedWidth,
        horizontal: false,
      };
    case 'east':
      return {
        x1: room.x + room.width,
        y1: room.y + clampedOffset,
        x2: room.x + room.width,
        y2: room.y + clampedOffset + clampedWidth,
        horizontal: false,
      };
  }
}

/**
 * Plan outlines (world meters) of a corner stove: a pentagon with two sides along the
 * walls and a diagonal front. Shared by the 2D plan and the 3D model.
 */
export function getFireplaceShape(fp: Fireplace) {
  const isEast = fp.corner.endsWith('east');
  const isNorth = fp.corner.startsWith('north');
  const cornerX = isEast ? fp.x + fp.width : fp.x;
  const cornerY = isNorth ? fp.y : fp.y + fp.depth;
  /** Unit direction from the corner into the room */
  const dirX = isEast ? -1 : 1;
  const dirY = isNorth ? 1 : -1;
  const at = (u: number, v: number) => ({
    x: cornerX + dirX * u * fp.width,
    y: cornerY + dirY * v * fp.depth,
  });
  const pentagon = (leg: number, ret: number) => [
    at(0, 0),
    at(leg, 0),
    at(leg, ret),
    at(ret, leg),
    at(0, leg),
  ];
  return {
    cornerX,
    cornerY,
    dirX,
    dirY,
    at,
    pentagon,
    hearth: pentagon(1, 0.6),
    body: pentagon(0.8, 0.28),
    flue: at(0.34, 0.34),
  };
}

export function snap(val: number, step = 0.25): number {
  return Math.round(val / step) * step;
}

export function getExteriorHullRects(rooms: Room[]) {
  return rooms.map((r) => ({ x: r.x, y: r.y, width: r.width, depth: r.depth }));
}

export function makeId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface RoofWing {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  width: number;
  depth: number;
  /** Direction the ridge runs: 'x' (East-West) or 'z' (North-South) */
  ridgeAxis: 'x' | 'z';
}

/**
 * Splits an L-shaped floor footprint into two clean intersecting wing rectangles
 * so the 3D roof follows the actual L-shape instead of spanning empty courtyard space.
 * Falls back to a single rectangle for rectangular houses.
 */
export function getRoofWings(rooms: Room[]): RoofWing[] {
  if (rooms.length === 0) return [];
  const b = getBounds(rooms);
  const bboxArea = b.width * b.depth;
  const coveredArea = rooms.reduce((acc, r) => acc + r.width * r.depth, 0);

  if (bboxArea <= 0 || coveredArea / bboxArea >= 0.95) {
    return [
      {
        minX: b.minX,
        maxX: b.maxX,
        minY: b.minY,
        maxY: b.maxY,
        width: b.width,
        depth: b.depth,
        ridgeAxis: b.width >= b.depth ? 'x' : 'z',
      },
    ];
  }

  // Helper: check occupancy ratio along a thin strip
  const rowCoverage = (yMid: number) => {
    const intervals: [number, number][] = [];
    for (const r of rooms) {
      if (yMid >= r.y - 0.01 && yMid <= r.y + r.depth + 0.01) {
        intervals.push([r.x, r.x + r.width]);
      }
    }
    intervals.sort((a, c) => a[0] - c[0]);
    let total = 0;
    let curEnd = -Infinity;
    for (const [s, e] of intervals) {
      const start = Math.max(s, curEnd);
      if (e > start) {
        total += e - start;
        curEnd = e;
      }
    }
    return total / b.width;
  };

  const colCoverage = (xMid: number) => {
    const intervals: [number, number][] = [];
    for (const r of rooms) {
      if (xMid >= r.x - 0.01 && xMid <= r.x + r.width + 0.01) {
        intervals.push([r.y, r.y + r.depth]);
      }
    }
    intervals.sort((a, c) => a[0] - c[0]);
    let total = 0;
    let curEnd = -Infinity;
    for (const [s, e] of intervals) {
      const start = Math.max(s, curEnd);
      if (e > start) {
        total += e - start;
        curEnd = e;
      }
    }
    return total / b.depth;
  };

  const step = 0.25;

  // 1. Main horizontal wing along North edge (━━┓ or ┏━━)
  if (rowCoverage(b.minY + 0.3) >= 0.92) {
    let yCut = b.minY;
    for (let y = b.minY + step; y <= b.maxY; y += step) {
      if (rowCoverage(y - step / 2) >= 0.92) yCut = y;
      else break;
    }
    if (yCut - b.minY >= 2 && b.maxY - yCut >= 2) {
      const remRooms = rooms.filter((r) => r.y + r.depth > yCut + 0.1);
      const remXMin = Math.min(...remRooms.map((r) => r.x));
      const remXMax = Math.max(...remRooms.map((r) => r.x + r.width));
      const wing2OverlapY = Math.min(b.maxY, yCut - 0.1);
      const mainWing: RoofWing = {
        minX: b.minX,
        maxX: b.maxX,
        minY: b.minY,
        maxY: yCut,
        width: b.width,
        depth: yCut - b.minY,
        ridgeAxis: 'x',
      };
      const sideWing: RoofWing = {
        minX: remXMin,
        maxX: remXMax,
        minY: Math.max(b.minY, wing2OverlapY - (yCut - b.minY) * 0.45),
        maxY: b.maxY,
        width: remXMax - remXMin,
        depth: b.maxY - Math.max(b.minY, wing2OverlapY - (yCut - b.minY) * 0.45),
        ridgeAxis: 'z',
      };
      return [mainWing, sideWing];
    }
  }

  // 2. Main horizontal wing along South edge (━━┛ or ┗━━)
  if (rowCoverage(b.maxY - 0.3) >= 0.92) {
    let yCut = b.maxY;
    for (let y = b.maxY - step; y >= b.minY; y -= step) {
      if (rowCoverage(y + step / 2) >= 0.92) yCut = y;
      else break;
    }
    if (b.maxY - yCut >= 2 && yCut - b.minY >= 0.8) {
      const remRooms = rooms.filter((r) => r.y < yCut - 0.1);
      const remXMin = Math.min(...remRooms.map((r) => r.x));
      const remXMax = Math.max(...remRooms.map((r) => r.x + r.width));
      const wing2MaxY = Math.min(b.maxY, yCut + (b.maxY - yCut) * 0.45);
      return [
        {
          minX: b.minX,
          maxX: b.maxX,
          minY: yCut,
          maxY: b.maxY,
          width: b.width,
          depth: b.maxY - yCut,
          ridgeAxis: 'x',
        },
        {
          minX: remXMin,
          maxX: remXMax,
          minY: b.minY,
          maxY: wing2MaxY,
          width: remXMax - remXMin,
          depth: wing2MaxY - b.minY,
          ridgeAxis: 'z',
        },
      ];
    }
  }

  // 3. Main vertical wing along West edge
  if (colCoverage(b.minX + 0.3) >= 0.92) {
    let xCut = b.minX;
    for (let x = b.minX + step; x <= b.maxX; x += step) {
      if (colCoverage(x - step / 2) >= 0.92) xCut = x;
      else break;
    }
    if (xCut - b.minX >= 2 && b.maxX - xCut >= 2) {
      const remRooms = rooms.filter((r) => r.x + r.width > xCut + 0.1);
      const remYMin = Math.min(...remRooms.map((r) => r.y));
      const remYMax = Math.max(...remRooms.map((r) => r.y + r.depth));
      const wing2MinX = Math.max(b.minX, xCut - (xCut - b.minX) * 0.45);
      return [
        {
          minX: b.minX,
          maxX: xCut,
          minY: b.minY,
          maxY: b.maxY,
          width: xCut - b.minX,
          depth: b.depth,
          ridgeAxis: 'z',
        },
        {
          minX: wing2MinX,
          maxX: b.maxX,
          minY: remYMin,
          maxY: remYMax,
          width: b.maxX - wing2MinX,
          depth: remYMax - remYMin,
          ridgeAxis: 'x',
        },
      ];
    }
  }

  // Fallback single roof
  return [
    {
      minX: b.minX,
      maxX: b.maxX,
      minY: b.minY,
      maxY: b.maxY,
      width: b.width,
      depth: b.depth,
      ridgeAxis: b.width >= b.depth ? 'x' : 'z',
    },
  ];
}

type FireplaceCorner = Fireplace['corner'];

export function mirrorProjectHorizontally(project: HouseProject): HouseProject {
  const b = getBounds(project.rooms, project.terraces);
  const flipX = (x: number, w: number) => Number((b.minX + b.maxX - (x + w)).toFixed(2));
  const flipSide = (s: WallSide): WallSide => (s === 'east' ? 'west' : s === 'west' ? 'east' : s);
  return {
    ...project,
    rooms: project.rooms.map((r) => ({
      ...r,
      x: flipX(r.x, r.width),
      openSides: r.openSides?.map(flipSide),
      openPlanSides: r.openPlanSides?.map(flipSide),
      openings: r.openings.map((o) => {
        if (o.side === 'east') return { ...o, side: 'west' as WallSide };
        if (o.side === 'west') return { ...o, side: 'east' as WallSide };
        return {
          ...o,
          offset: Number(Math.max(0.15, r.width - o.offset - o.width).toFixed(2)),
        };
      }),
    })),
    terraces: project.terraces.map((t) => ({
      ...t,
      x: flipX(t.x, t.width),
    })),
    voids: project.voids?.map((v) => ({
      ...v,
      x: flipX(v.x, v.width),
    })),
    staircases: project.staircases?.map((st) => ({
      ...st,
      x: flipX(st.x, st.width),
      startSide: flipSide(st.startSide),
      glassRailingSide: st.glassRailingSide ? flipSide(st.glassRailingSide) : undefined,
    })),
    mediaWalls: project.mediaWalls?.map((m) => ({
      ...m,
      x: flipX(m.x, 0),
      facing: flipSide(m.facing),
    })),
    fireplaces: project.fireplaces?.map((fp) => ({
      ...fp,
      x: flipX(fp.x, fp.width),
      corner: (fp.corner.includes('east')
        ? fp.corner.replace('east', 'west')
        : fp.corner.replace('west', 'east')) as FireplaceCorner,
    })),
    updatedAt: new Date().toISOString(),
  };
}

export function mirrorProjectVertically(project: HouseProject): HouseProject {
  const b = getBounds(project.rooms, project.terraces);
  const flipY = (y: number, d: number) => Number((b.minY + b.maxY - (y + d)).toFixed(2));
  const flipSide = (s: WallSide): WallSide => (s === 'north' ? 'south' : s === 'south' ? 'north' : s);
  return {
    ...project,
    rooms: project.rooms.map((r) => ({
      ...r,
      y: flipY(r.y, r.depth),
      openSides: r.openSides?.map(flipSide),
      openPlanSides: r.openPlanSides?.map(flipSide),
      openings: r.openings.map((o) => {
        if (o.side === 'north') return { ...o, side: 'south' as WallSide };
        if (o.side === 'south') return { ...o, side: 'north' as WallSide };
        return {
          ...o,
          offset: Number(Math.max(0.15, r.depth - o.offset - o.width).toFixed(2)),
        };
      }),
    })),
    terraces: project.terraces.map((t) => ({
      ...t,
      y: flipY(t.y, t.depth),
    })),
    voids: project.voids?.map((v) => ({
      ...v,
      y: flipY(v.y, v.depth),
    })),
    staircases: project.staircases?.map((st) => ({
      ...st,
      y: flipY(st.y, st.depth),
      startSide: flipSide(st.startSide),
      glassRailingSide: st.glassRailingSide ? flipSide(st.glassRailingSide) : undefined,
    })),
    mediaWalls: project.mediaWalls?.map((m) => ({
      ...m,
      y: flipY(m.y, 0),
      facing: flipSide(m.facing),
    })),
    fireplaces: project.fireplaces?.map((fp) => ({
      ...fp,
      y: flipY(fp.y, fp.depth),
      corner: (fp.corner.includes('north')
        ? fp.corner.replace('north', 'south')
        : fp.corner.replace('south', 'north')) as FireplaceCorner,
    })),
    updatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Building shell shared by the 3D model, the facade drawings and the area figures
// ---------------------------------------------------------------------------

export const PLINTH_H = 0.38;
export const FLOOR_SLAB_H = 0.26;
export const WALL_THICK = 0.24;

/** Height above ground where the outer walls end and the roof starts */
export function getEaveHeight(project: HouseProject, twoStory = hasSecondFloor(project)): number {
  return PLINTH_H + project.ceilingHeight * (twoStory ? 2 : 1) + (twoStory ? FLOOR_SLAB_H : 0);
}

/** Everything the roof must cover: top-floor rooms plus open-to-ridge voids and stairwells */
export function getShellRooms(project: HouseProject): Room[] {
  if (!hasSecondFloor(project)) return getFloorRooms(project, 1);
  const extra = [
    ...(project.voids ?? []).filter((v) => v.openToRidge).map((v) => ({ ...v, name: v.label })),
    ...(project.staircases ?? []).map((st) => ({ ...st, id: `v-${st.id}`, name: 'Trapphus' })),
  ].map(
    ({ id, name, x, y, width, depth }): Room => ({
      id,
      name,
      type: 'hallway',
      floor: 2,
      x,
      y,
      width,
      depth,
      floorFinish: 'oak',
      openings: [],
    })
  );
  return [...getFloorRooms(project, 2), ...extra];
}

export const OPPOSITE_SIDE: Record<WallSide, WallSide> = {
  north: 'south',
  south: 'north',
  east: 'west',
  west: 'east',
};

export interface WallRun {
  /** Position of the wall line: y for north/south walls, x for east/west walls */
  coord: number;
  from: number;
  to: number;
}

/** Exterior wall stretches of a footprint, i.e. room edges with no neighbour, merged end to end */
export function getExteriorRuns(rooms: Room[], side: WallSide): WallRun[] {
  const horizontal = side === 'north' || side === 'south';
  const edge = (r: Room, s: WallSide) =>
    s === 'north' ? r.y : s === 'south' ? r.y + r.depth : s === 'west' ? r.x : r.x + r.width;
  const span = (r: Room): [number, number] =>
    horizontal ? [r.x, r.x + r.width] : [r.y, r.y + r.depth];

  const runs: WallRun[] = [];
  for (const room of rooms) {
    const coord = edge(room, side);
    const [start, end] = span(room);
    const covered = rooms
      .filter((o) => o.id !== room.id && Math.abs(edge(o, OPPOSITE_SIDE[side]) - coord) < 0.08)
      .map(span)
      .sort((a, b) => a[0] - b[0]);
    let cur = start;
    for (const [s, e] of covered) {
      if (s >= end) break;
      if (s > cur + 0.05) runs.push({ coord, from: cur, to: Math.min(s, end) });
      cur = Math.max(cur, e);
    }
    if (end > cur + 0.05) runs.push({ coord, from: cur, to: end });
  }

  // Compare wall lines in whole centimeters: 9.2 + 5.2 and 12 + 2.4 differ in the last decimal
  const line = (r: WallRun) => Math.round(r.coord * 100);
  runs.sort((a, b) => line(a) - line(b) || a.from - b.from);
  const merged: WallRun[] = [];
  for (const run of runs) {
    const last = merged[merged.length - 1];
    if (last && line(last) === line(run) && run.from <= last.to + 0.05) {
      last.to = Math.max(last.to, run.to);
    } else {
      merged.push({ ...run });
    }
  }
  return merged;
}

export interface RoofModel {
  wings: RoofWing[];
  /** Ridge height above the eave for each wing (gable, shed and hip roofs) */
  rises: number[];
  overhang: number;
  eaveY: number;
  /** Highest point of the roof surface above ground */
  ridgeY: number;
}

export function getRoofModel(project: HouseProject, rooms = getShellRooms(project)): RoofModel {
  const wings = getRoofWings(rooms);
  const eaveY = getEaveHeight(project);
  const overhang = project.roofType === 'flat' ? 0.25 : 0.52;
  const pitch = (project.roofPitchDeg * Math.PI) / 180;
  const spanOf = (w: RoofWing) => (w.ridgeAxis === 'x' ? w.depth : w.width) + overhang * 2;
  const gableRise = (w: RoofWing) => Math.max(1.15, (spanOf(w) / 2) * Math.tan(pitch));

  const rises = wings.map((w) => {
    if (project.roofType === 'flat') return 0.36;
    if (project.roofType === 'shed') {
      return Math.max(0.65, spanOf(w) * Math.tan(Math.min(pitch, (14 * Math.PI) / 180))) + 0.26;
    }
    if (project.roofType === 'hip') {
      return Math.max(
        1.15,
        (Math.min(w.width, w.depth) / 2 + overhang) * Math.tan(pitch)
      );
    }
    // Side wings never rise above the main ridge
    return Math.min(gableRise(wings[0]), gableRise(w));
  });
  const cap = project.roofType === 'gable' ? 0.1 : 0;
  return { wings, rises, overhang, eaveY, ridgeY: eaveY + Math.max(0, ...rises) + cap };
}

/** Height of the roof surface above ground at a point in plan */
export function getRoofHeightAt(
  model: RoofModel,
  roofType: HouseProject['roofType'],
  x: number,
  y: number
): number {
  if (roofType === 'flat') return model.ridgeY;
  let h = 0;
  model.wings.forEach((wing, i) => {
    if (x < wing.minX || x > wing.maxX || y < wing.minY || y > wing.maxY) return;
    const dx = x - (wing.minX + wing.maxX) / 2;
    const dy = y - (wing.minY + wing.maxY) / 2;
    const w = wing.width + model.overhang * 2;
    const d = wing.depth + model.overhang * 2;
    const alongX = wing.ridgeAxis === 'x';
    const rise = model.rises[i];
    if (roofType === 'shed') {
      h = Math.max(h, (rise - 0.26) * (0.5 + (alongX ? -dy / d : dx / w)) + 0.26);
    } else if (roofType === 'hip') {
      h = Math.max(h, rise * (1 - Math.max(Math.abs(dx) / (w * 0.509), Math.abs(dy) / (d * 0.509))));
    } else {
      h = Math.max(h, rise * (1 - Math.abs(alongX ? dy / d : dx / w) * 2));
    }
  });
  return model.eaveY + h;
}

/**
 * Tall glazing on the outer long side of a void: which side it is on, its wall line `y` and
 * its horizontal extent, which stops short of any corner stove.
 */
export function getVoidGlazing(
  project: HouseProject,
  v: FloorVoid
): { side: 'north' | 'south'; y: number; x0: number; x1: number } {
  const touches = (edge: (r: Room) => number, line: number) =>
    getFloorRooms(project, 2).some(
      (r) =>
        Math.abs(edge(r) - line) < 0.2 && r.x < v.x + v.width - 0.1 && r.x + r.width > v.x + 0.1
    );
  const south = touches((r) => r.y + r.depth, v.y) && !touches((r) => r.y, v.y + v.depth);
  const side = south ? 'south' : 'north';
  const y = south ? v.y + v.depth : v.y;
  let x0 = v.x;
  let x1 = v.x + v.width;
  for (const fp of project.fireplaces ?? []) {
    const { flue } = getFireplaceShape(fp);
    const inVoid = flue.x > v.x && flue.x < v.x + v.width && flue.y > v.y && flue.y < v.y + v.depth;
    if (!inVoid || Math.abs(flue.y - y) > 1) continue;
    if (fp.corner === `${side}-east`) x1 = Math.min(x1, fp.x - 0.18);
    if (fp.corner === `${side}-west`) x0 = Math.max(x0, fp.x + fp.width + 0.18);
  }
  return { side, y, x0, x1 };
}

/** Kitchens deep enough for a dining table north of the island (`Kök & Matplats`) */
export function hasDiningArea(room: Room): boolean {
  return room.type === 'kitchen' && room.depth >= 6 && room.width >= 4;
}
/** Dining table centre, meters south of the kitchen's north wall, midway between wall and island */
export function getDiningCenterY(room: Room): number {
  return 2 + Math.max(0, (room.depth - 6.7) / 2);
}

/** True when a terrace lies on the south side of the house, so its outer edge is the south one */
export function isTerraceSouth(project: HouseProject, t: Terrace): boolean {
  const b = getBounds(project.rooms.filter((r) => r.floor === 1));
  return t.y + t.depth / 2 > b.minY + b.depth / 2;
}

/** Outward unit vector of a wall side in plan coordinates */
export const SIDE_NORMAL: Record<WallSide, { x: number; y: number }> = {
  north: { x: 0, y: -1 },
  south: { x: 0, y: 1 },
  east: { x: 1, y: 0 },
  west: { x: -1, y: 0 },
};

export interface PlanRect {
  x: number;
  y: number;
  width: number;
  depth: number;
}

/** The parts of `rect` that none of the `covers` lie over */
export function subtractRects(rect: PlanRect, covers: PlanRect[]): PlanRect[] {
  let parts = [rect];
  for (const c of covers) {
    parts = parts.flatMap((p) => {
      const x0 = Math.max(p.x, c.x);
      const x1 = Math.min(p.x + p.width, c.x + c.width);
      const y0 = Math.max(p.y, c.y);
      const y1 = Math.min(p.y + p.depth, c.y + c.depth);
      if (x1 - x0 < 0.02 || y1 - y0 < 0.02) return [p];
      return [
        { x: p.x, y: p.y, width: p.width, depth: y0 - p.y },
        { x: p.x, y: y1, width: p.width, depth: p.y + p.depth - y1 },
        { x: p.x, y: y0, width: x0 - p.x, depth: y1 - y0 },
        { x: x1, y: y0, width: p.x + p.width - x1, depth: y1 - y0 },
      ].filter((r) => r.width > 0.02 && r.depth > 0.02);
    });
  }
  return parts;
}

export interface RailRun extends WallRun {
  side: WallSide;
}

/** Edges of an upper balcony that need a railing: not towards the house or an adjoining balcony */
export function getBalconyRails(project: HouseProject, t: Terrace): RailRun[] {
  const neighbours: PlanRect[] = [
    ...getShellRooms(project),
    ...project.terraces.filter((o) => o.id !== t.id && (o.floor ?? 1) === 2),
  ];
  return (['north', 'south', 'west', 'east'] as WallSide[]).flatMap((side) => {
    const horizontal = side === 'north' || side === 'south';
    const n = SIDE_NORMAL[side];
    const coord = horizontal
      ? side === 'north' ? t.y : t.y + t.depth
      : side === 'west' ? t.x : t.x + t.width;
    // A thin strip just outside the edge shows what the balcony borders on
    const out = coord + (horizontal ? n.y : n.x) * 0.1;
    const strip: PlanRect = horizontal
      ? { x: t.x, y: out - 0.04, width: t.width, depth: 0.08 }
      : { x: out - 0.04, y: t.y, width: 0.08, depth: t.depth };
    return subtractRects(strip, neighbours)
      .map((r) => ({
        side,
        coord,
        from: horizontal ? r.x : r.y,
        to: horizontal ? r.x + r.width : r.y + r.depth,
      }))
      .filter((r) => r.to - r.from > 0.1);
  });
}

/** Where a stove's flue leaves the house and how high the chimney reaches */
export function getChimney(
  project: HouseProject,
  fp: Fireplace,
  roof = getRoofModel(project)
): { flue: { x: number; y: number }; base: number; top: number; throughLowRoof: boolean } {
  const { flue } = getFireplaceShape(fp);
  const inShell = getShellRooms(project).some(
    (r) => flue.x > r.x && flue.x < r.x + r.width && flue.y > r.y && flue.y < r.y + r.depth
  );
  if (inShell || !hasSecondFloor(project)) {
    const base = getRoofHeightAt(roof, project.roofType, flue.x, flue.y) - 0.1;
    return { flue, base, top: base + 1.35, throughLowRoof: false };
  }
  // Beside the upper floor: up through the lower roof and past the nearest part of the main roof
  const near = Math.max(
    ...roof.wings.map((w) =>
      getRoofHeightAt(
        roof,
        project.roofType,
        Math.max(w.minX, Math.min(w.maxX, flue.x)),
        Math.max(w.minY, Math.min(w.maxY, flue.y))
      )
    )
  );
  return {
    flue,
    base: PLINTH_H + project.ceilingHeight + FLOOR_SLAB_H,
    top: near + 1.1,
    throughLowRoof: true,
  };
}

export const PORCH_DEPTH = 1.85;

/** Entrance porch in front of a door facing north or south, narrowed beside a projecting wing */
export function getPorch(project: HouseProject) {
  const rooms = getFloorRooms(project, 1);
  for (const room of rooms) {
    const door = room.openings.find((o) => o.type === 'front-door');
    if (!door || (door.side !== 'south' && door.side !== 'north')) continue;
    const dir = door.side === 'south' ? 1 : -1;
    const wall = dir > 0 ? room.y + room.depth : room.y;
    const center = room.x + door.offset + door.width / 2;
    let x0 = center - 1.7;
    let x1 = center + 1.7;
    let step0 = x0 - 0.25;
    let step1 = x1 + 0.25;
    for (const r of rooms) {
      const inFront = dir > 0 ? r.y + r.depth > wall + 0.3 && r.y < wall + PORCH_DEPTH : r.y < wall - 0.3 && r.y + r.depth > wall - PORCH_DEPTH;
      if (!inFront) continue;
      if (r.x > center && r.x < x1 + 0.3) step1 = x1 = r.x - 0.3;
      if (r.x + r.width < center && r.x + r.width > x0 - 0.3) step0 = x0 = r.x + r.width + 0.3;
    }
    return { room, door, dir, wall, center, x0, x1, step0, step1 };
  }
  return null;
}

/** Width and height in meters of a 16:9 screen */
export function getScreenSize(inches: number) {
  return { width: inches * 0.0254 * 0.872, height: inches * 0.0254 * 0.49 };
}

export const MEDIA_WALL_THICK = 0.12;

/**
 * Furniture around a TV wall: `u` runs along the wall from its middle, `v` out into the room.
 * Shared by the 2D plan and the 3D model.
 */
export function getMediaLayout(m: MediaWall) {
  const front = Math.min(m.length / 2 - 0.25, getScreenSize(m.screenInches).width / 2 + 0.4);
  const sofaWidth = Math.min(2.6, m.length - 0.4);
  return {
    sofaWidth,
    benchWidth: Math.min(2 * front - 0.36, 2),
    fronts: [-front, front].map((u) => ({ u, v: 0.2 })),
    sub: { u: front + 0.02, v: 0.62 },
    rears: [-1, 1].map((s) => ({ u: s * (sofaWidth / 2 + 0.3), v: m.seatDistance + 0.25 })),
  };
}

/** False when the TV hangs on an outer wall that is already drawn */
export function isMediaWallFreestanding(project: HouseProject, m: MediaWall): boolean {
  const n = SIDE_NORMAL[m.facing];
  const along = n.x === 0 ? m.x : m.y;
  const face = n.x === 0 ? m.y : m.x;
  return !getExteriorRuns(getFloorRooms(project, m.floor), OPPOSITE_SIDE[m.facing]).some(
    (run) =>
      Math.abs(run.coord - face) < 0.3 &&
      run.from < along - m.length / 2 + 0.3 &&
      run.to > along + m.length / 2 - 0.3
  );
}

/** TV walls standing in a room */
export function getRoomMediaWalls(project: HouseProject, room: Room): MediaWall[] {
  return (project.mediaWalls ?? []).filter(
    (m) =>
      m.floor === room.floor &&
      m.x > room.x - 0.05 &&
      m.x < room.x + room.width + 0.05 &&
      m.y > room.y - 0.05 &&
      m.y < room.y + room.depth + 0.05
  );
}

/** Two armchairs facing the stove, side by side, in living rooms large enough to have a TV corner as well */
export function getStoveChairs(project: HouseProject): { x: number; y: number; floor: 1 | 2; toX: number; toY: number }[] {
  return (project.fireplaces ?? []).flatMap((fp) => {
    const { cornerX, cornerY, dirX, dirY } = getFireplaceShape(fp);
    const room = project.rooms.find(
      (r) =>
        r.floor === fp.floor &&
        r.type === 'living' &&
        r.width * r.depth >= 45 &&
        Math.abs(dirX > 0 ? cornerX - r.x : cornerX - r.x - r.width) < 0.3 &&
        Math.abs(dirY > 0 ? cornerY - r.y : cornerY - r.y - r.depth) < 0.3
    );
    if (!room || getRoomMediaWalls(project, room).length === 0) return [];
    return [
      [2.7, 0.75],
      [2.45, 1.95],
    ].map(([u, v]) => ({
      x: cornerX + dirX * u,
      y: cornerY + dirY * v,
      floor: fp.floor,
      toX: cornerX + dirX * 0.4,
      toY: cornerY + dirY * 0.4,
    }));
  });
}
