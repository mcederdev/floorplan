import type {
  BuildStandard,
  Fireplace,
  HouseProject,
  Opening,
  Room,
  RoomType,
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

export function getBounds(rooms: Room[], includeTerraces?: HouseProject['terraces']): Bounds {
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
  const f1Rooms = getFloorRooms(project, 1);
  const f1Bounds = getBounds(f1Rooms);
  const floors = hasSecondFloor(project) ? 2 : 1;
  const wallHeight = floors * project.ceilingHeight + (floors > 1 ? 0.3 : 0) + 0.35;
  const span = Math.min(f1Bounds.width, f1Bounds.depth);
  const pitchRad = (project.roofPitchDeg * Math.PI) / 180;
  let roofRise = 0;
  if (project.roofType === 'gable' || project.roofType === 'hip') {
    roofRise = (span / 2) * Math.tan(pitchRad);
  } else if (project.roofType === 'shed') {
    roofRise = span * Math.tan(Math.min(pitchRad, (18 * Math.PI) / 180));
  } else {
    roofRise = 0.4;
  }
  return {
    boa: Math.round(boa),
    bya: Math.round(floor1Area * 1.06), // approx exterior wall thickness allowance
    terraceArea: Math.round(terraceArea),
    ridgeHeight: Number((wallHeight + roofRise).toFixed(2)),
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
