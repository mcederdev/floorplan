import type {
  Fireplace,
  FloorVoid,
  Furnishing,
  FurnishingKind,
  Garden,
  GardenFence,
  GlassWall,
  HouseProject,
  MediaWall,
  Opening,
  Room,
  RoomType,
  Dormer,
  Skylight,
  SolarGroup,
  SunShading,
  Staircase,
  Terrace,
  WallSide,
} from '../types/architecture';
import { FURNISHINGS, resizeFurniture } from './furnishings';

/** Turns the AI architect's raw JSON into a valid project without losing the current house */

type Raw = Record<string, unknown>;

const ROOM_TYPES: RoomType[] = [
  'living', 'kitchen', 'dining', 'bedroom', 'master', 'bathroom', 'wc',
  'hallway', 'laundry', 'office', 'storage', 'sauna', 'garage',
];
const SIDES: WallSide[] = ['north', 'south', 'east', 'west'];
const CORNERS: Fireplace['corner'][] = ['north-east', 'north-west', 'south-east', 'south-west'];

const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown, max: number): Raw[] => (Array.isArray(v) ? v.filter(isRaw).slice(0, max) : []);
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback;
const text = (v: unknown, fallback: string) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, 400) : fallback;

/** Clamped number in whole centimeters: rounding any harder opens gaps between rooms */
const meters = (v: unknown, fallback: number, min: number, max: number) => {
  const n = v === null || v === undefined || v === '' ? NaN : Number(v);
  const value = Number.isFinite(n) ? n : fallback;
  return Math.round(Math.max(min, Math.min(max, value)) * 100) / 100;
};
const box = (raw: Raw, minSize: number, maxSize: number) => ({
  x: meters(raw.x, 0, -20, 40),
  y: meters(raw.y, 0, -20, 40),
  width: meters(raw.width, 4, minSize, maxSize),
  depth: meters(raw.depth, 4, minSize, maxSize),
});
const sides = (v: unknown): WallSide[] | undefined =>
  Array.isArray(v) ? SIDES.filter((s) => v.includes(s)) : undefined;

const KINDS = Object.keys(FURNISHINGS) as FurnishingKind[];

/** The architect's furniture when given, otherwise what the room or terrace already has */
function cleanFurniture(
  raw: Raw,
  size: { width: number; depth: number },
  previous: Pick<Room, 'width' | 'depth' | 'furniture'> | undefined,
  max = 60,
  longest = 8
): Furnishing[] | undefined {
  if (!Array.isArray(raw.furniture) || raw.furniture === previous?.furniture) {
    return previous && resizeFurniture(previous.furniture, previous, size);
  }
  return list(raw.furniture, max)
    .filter((f) => KINDS.includes(f.kind as FurnishingKind))
    .map((f) => {
      const kind = f.kind as FurnishingKind;
      const spec = FURNISHINGS[kind];
      return {
        kind,
        x: meters(f.x, size.width / 2, 0.02, size.width - 0.02),
        y: meters(f.y, size.depth / 2, 0.02, size.depth - 0.02),
        facing: oneOf(f.facing, SIDES, 'south'),
        ...(f.width !== undefined && { width: meters(f.width, spec.width, 0.1, longest) }),
        ...(f.depth !== undefined && { depth: meters(f.depth, spec.depth, 0.02, longest) }),
        ...(/^#[0-9a-f]{6}$/i.test(String(f.color)) && { color: String(f.color) }),
      };
    });
}

function cleanRoom(raw: Raw, idx: number, previous: Room | undefined): Room {
  const size = box(raw, 0.8, 20);
  const openings = list(raw.openings, 8).map((o, oi): Opening => {
    const side = oneOf(o.side, SIDES, 'south');
    const wall = side === 'north' || side === 'south' ? size.width : size.depth;
    const width = meters(o.width, 1.2, 0.5, Math.max(0.5, wall - 0.3));
    const old = previous?.openings.find((q) => q.id === o.id);
    const pocket = o.pocket ?? old?.pocket;
    const cover = o.cover === null ? undefined : o.cover ?? old?.cover;
    const coverStack = o.coverStack ?? old?.coverStack;
    const height = (key: 'sill' | 'head', max: number) => {
      if (o[key] === null) return {};
      const value = o[key] ?? old?.[key];
      return value === undefined ? {} : { [key]: meters(value, key === 'sill' ? 0.83 : 2.21, 0, max) };
    };
    return {
      id: text(o.id, `op-${idx}-${oi}`),
      side,
      type: oneOf(o.type, ['window', 'door', 'pocket-door', 'sliding-door', 'front-door', 'arch'], 'window'),
      offset: meters(o.offset, 0.4, 0.15, Math.max(0.15, wall - width - 0.1)),
      width,
      ...(pocket && { pocket: oneOf(pocket, ['start', 'end'], 'start') }),
      ...(cover && { cover: oneOf(cover, ['roller', 'slats'], 'roller') }),
      ...(cover && coverStack && { coverStack: oneOf(coverStack, ['start', 'end'], 'end') }),
      ...height('sill', 2),
      ...height('head', 2.6),
    };
  });
  const room: Room = {
    id: text(raw.id, `room-${idx}`),
    name: text(raw.name, `Rum ${idx + 1}`),
    type: oneOf(raw.type, ROOM_TYPES, 'living'),
    floor: Number(raw.floor) === 2 ? 2 : 1,
    ...size,
    floorFinish: oneOf(raw.floorFinish, ['oak', 'tile', 'concrete', 'pine', 'stone'], 'oak'),
    openings,
  };
  // Railings, open-plan edges and glass walls survive unless the architect changes them
  for (const key of ['openSides', 'openPlanSides', 'glassWallSides'] as const) {
    const value = sides(raw[key]) ?? previous?.[key];
    if (value?.length) room[key] = value;
  }
  const furniture = cleanFurniture(raw, size, previous);
  // A room that gets another use also gets other furniture, unless the architect chose it
  const isKept = !Array.isArray(raw.furniture) || raw.furniture === previous?.furniture;
  if (furniture && !(isKept && previous?.type !== room.type)) room.furniture = furniture;
  return room;
}

export function sanitizeArchitectProject(
  raw: unknown,
  current: HouseProject,
  /** True when `raw` only holds what changes in the current house */
  isUpdate: boolean
): HouseProject | null {
  if (!isRaw(raw)) return null;
  let rawRooms = list(raw.rooms, 28);
  if (isUpdate) {
    const removed = Array.isArray(raw.removedRoomIds) ? raw.removedRoomIds.map(String) : [];
    const changed = new Map(rawRooms.map((r) => [String(r.id), r]));
    const isKnown = new Set(current.rooms.map((r) => r.id));
    rawRooms = [
      ...current.rooms
        .filter((r) => !removed.includes(r.id))
        .map((r): Raw => ({ ...r, ...changed.get(r.id) })),
      ...rawRooms.filter((r) => !isKnown.has(String(r.id))),
    ].slice(0, 28);
  }
  if (rawRooms.length === 0) return null;

  const previousRooms = new Map(current.rooms.map((r) => [r.id, r]));
  const rooms = rawRooms.map((r, i) => cleanRoom(r, i, previousRooms.get(String(r.id))));

  // Same house as before, or a completely new design?
  const kept = rooms.filter((r) => previousRooms.has(r.id)).length;
  const base = isUpdate || kept >= Math.min(3, current.rooms.length) ? current : undefined;
  const hasUpperFloor = rooms.some((r) => r.floor === 2);

  /** Uses the architect's list when given, otherwise keeps what the current house has */
  const merge = <T extends { id: string }>(
    key: 'voids' | 'staircases' | 'fireplaces' | 'mediaWalls' | 'glassWalls' | 'skylights' | 'dormers' | 'solarPanels' | 'terraces',
    max: number,
    clean: (item: Raw, idx: number, prev: T | undefined) => T
  ): T[] => {
    const existing = ((base?.[key] ?? []) as unknown) as T[];
    if (!Array.isArray(raw[key])) return existing;
    return list(raw[key], max).map((item, i) => clean(item, i, existing.find((e) => e.id === item.id)));
  };

  const terraces = merge<Terrace>('terraces', 6, (t, i, prev) => ({
    ...prev,
    furniture: cleanFurniture(t, box(t, 1, 24), prev),
    id: text(t.id, `terrace-${i}`),
    label: text(t.label, prev?.label ?? 'Altan'),
    floor: t.floor === undefined ? prev?.floor ?? 1 : Number(t.floor) === 2 ? 2 : 1,
    ...box(t, 1, 24),
    hasPergola: typeof t.hasPergola === 'boolean' ? t.hasPergola : Boolean(prev?.hasPergola),
    hasJacuzzi: typeof t.hasJacuzzi === 'boolean' ? t.hasJacuzzi : Boolean(prev?.hasJacuzzi),
  }));
  const cleanGarden = (g: Raw): Garden => {
    const size = box(g, 5, 80);
    return {
      ...size,
      areas: list(g.areas, 24).map((a, i) => ({
        id: text(a.id, `tradgard-${i}`),
        kind: oneOf(a.kind, ['deck', 'pool', 'gravel', 'bed', 'paving', 'carport'], 'gravel'),
        ...(typeof a.label === 'string' && { label: text(a.label, '') }),
        ...box(a, 0.4, 40),
        ...(a.kind === 'bed' && {
          planting: oneOf(a.planting, ['grasses', 'lavender', 'flowers', 'shrubs'], 'flowers'),
        }),
        ...(a.kind === 'carport' && {
          facing: oneOf(a.facing, ['north', 'south'], 'south'),
          screen: oneOf(a.screen, ['west', 'east'], 'west'),
          storage: Math.min(6, Math.max(0, Number(a.storage) || 0)),
          ...(typeof a.storageLabel === 'string' && { storageLabel: text(a.storageLabel, 'Förråd') }),
          ...(a.solar === true && { solar: true }),
          ...(Number(a.storeroom) > 0 && { storeroom: meters(a.storeroom, 2, 1.2, 4) }),
          ...(Number(a.garage) > 0 && { garage: meters(a.garage, 3.3, 2.8, 8) }),
        }),
      })),
      fences: Array.isArray(g.fences)
        ? list(g.fences, 16).map((f, i): GardenFence => {
            const alongX = (Number(f.width) || 0) >= (Number(f.depth) || 0);
            const length = meters(alongX ? f.width : f.depth, 4, 0.6, 60);
            return {
              id: text(f.id, `staket-${i}`),
              x: meters(f.x, size.x, -40, 80),
              y: meters(f.y, size.y, -40, 80),
              width: alongX ? length : 0,
              depth: alongX ? 0 : length,
              gates: list(f.gates, 4).map((gate) => {
                const width = meters(gate.width, 1, 0.8, Math.min(1.6, Math.max(0.8, length)));
                return { width, offset: meters(gate.offset, 0, 0, Math.max(0, length - width)) };
              }),
            };
          })
        : base?.garden?.fences,
      furniture: cleanFurniture(g, size, base?.garden, 120, 80),
    };
  };
  const garden = isRaw(raw.garden) ? cleanGarden(raw.garden) : base?.garden;
  const voids = merge<FloorVoid>('voids', 3, (v, i, prev) => ({
    id: text(v.id, `void-${i}`),
    label: text(v.label, prev?.label ?? 'Öppet ner'),
    floor: 2,
    ...box(v, 0.8, 20),
    openToRidge: typeof v.openToRidge === 'boolean' ? v.openToRidge : prev?.openToRidge ?? true,
    glazing: oneOf(v.glazing, ['tall', 'windows'], prev?.glazing ?? 'tall'),
  }));
  const staircases = merge<Staircase>('staircases', 2, (s, i, prev) => ({
    ...prev,
    id: text(s.id, `stair-${i}`),
    ...box(s, 0.8, 6),
    shape: oneOf(s.shape, ['straight', 'u-turn', 'spiral'], prev?.shape ?? 'straight'),
    startSide: oneOf(s.startSide, SIDES, prev?.startSide ?? 'south'),
    firstFlight:
      s.firstFlight === undefined ? prev?.firstFlight : oneOf(s.firstFlight, ['west', 'east'], prev?.firstFlight ?? 'west'),
    platforms: isRaw(s.platforms)
      ? {
          turn: oneOf(s.platforms.turn, ['west', 'east'], prev?.platforms?.turn ?? 'west'),
          count: Math.round(meters(s.platforms.count, 3, 1, 4)),
          depth: meters(s.platforms.depth, 1.2, 0.8, 2.5),
          tread: meters(s.platforms.tread, 0.45, 0.25, 0.8),
        }
      : isRaw(s.winders) || s.platforms === null
        ? undefined
        : prev?.platforms,
    winders: isRaw(s.winders)
      ? {
          turn: oneOf(s.winders.turn, ['west', 'east'], prev?.winders?.turn ?? 'west'),
          depth: meters(s.winders.depth, 1.2, 0.8, 2.5),
        }
      : isRaw(s.platforms) || s.winders === null
        ? undefined
        : prev?.winders,
    floating: typeof s.floating === 'boolean' ? s.floating : prev?.floating,
    railings: s.railings === undefined ? prev?.railings : s.railings === 'both' ? 'both' : undefined,
  }));
  const fireplaces = merge<Fireplace>('fireplaces', 3, (f, i, prev) => ({
    id: text(f.id, `kamin-${i}`),
    label: text(f.label, prev?.label ?? 'Hörnkamin'),
    floor: Number(f.floor ?? prev?.floor) === 2 ? 2 : 1,
    ...box({ width: 0.9, depth: 0.9, ...f }, 0.6, 1.4),
    corner: oneOf(f.corner, CORNERS, prev?.corner ?? 'north-east'),
  }));

  const glassWalls = merge<GlassWall>('glassWalls', 2, (w, i, prev) => ({
    id: text(w.id, `glasvagg-${i}`),
    label: text(w.label, prev?.label ?? 'Glasvägg'),
    x: meters(w.x, prev?.x ?? 0, -20, 40),
    y: meters(w.y, prev?.y ?? 0, -20, 40),
    width: meters(w.width, prev?.width ?? 6, 2, 20),
    facing: oneOf(w.facing, ['north', 'south'], prev?.facing ?? 'south'),
    pocket: oneOf(w.pocket, ['west', 'east'], prev?.pocket ?? 'west'),
    pocketWidth: meters(w.pocketWidth, prev?.pocketWidth ?? 1.8, 0.8, 4),
    panels: Math.round(meters(w.panels, prev?.panels ?? 4, 2, 10)),
    ...((typeof w.slats === 'boolean' ? w.slats : prev?.slats) && { slats: true }),
  }));
  const skylights = merge<Skylight>('skylights', 16, (s, i) => ({
    id: text(s.id, `takfonster-${i}`),
    ...box({ width: 0.94, depth: 1.3, ...s }, 0.4, 3),
  }));
  const dormers = merge<Dormer>('dormers', 6, (d, i, prev) => ({
    id: text(d.id, `takkupa-${i}`),
    x: meters(d.x, prev?.x ?? 0, -20, 40),
    y: meters(d.y, prev?.y ?? 0, -20, 40),
    width: meters(d.width, prev?.width ?? 2.7, 1.4, 5),
    facing: oneOf(d.facing, ['north', 'south'], prev?.facing ?? 'south'),
    pitchDeg: meters(d.pitchDeg, prev?.pitchDeg ?? 42, 20, 55),
  }));
  const solarPanels = merge<SolarGroup>('solarPanels', 16, (s, i) => ({
    id: text(s.id, `sol-${i}`),
    ...box(s, 0.8, 30),
    ...(s.portrait === true && { portrait: true }),
  }));
  const rawShading = isRaw(raw.shading) ? raw.shading : undefined;
  const shading: SunShading | undefined = rawShading
    ? {
        glassWalls: rawShading.glassWalls === true,
        skylights: rawShading.skylights === true,
        pergola: rawShading.pergola === true,
      }
    : base?.shading;
  const mediaWalls = merge<MediaWall>('mediaWalls', 2, (m, i, prev) => ({
    id: text(m.id, `tv-${i}`),
    label: text(m.label, prev?.label ?? 'Tv-vägg'),
    floor: Number(m.floor ?? prev?.floor) === 2 ? 2 : 1,
    x: meters(m.x, prev?.x ?? 0, -20, 40),
    y: meters(m.y, prev?.y ?? 0, -20, 40),
    length: meters(m.length, prev?.length ?? 3, 1.6, 8),
    facing: oneOf(m.facing, SIDES, prev?.facing ?? 'west'),
    screenInches: meters(m.screenInches, prev?.screenInches ?? 65, 32, 100),
    surround: typeof m.surround === 'boolean' ? m.surround : prev?.surround ?? true,
    seatDistance: meters(m.seatDistance, prev?.seatDistance ?? 2.7, 1.6, 5),
  }));

  const roofType = oneOf(raw.roofType, ['gable', 'shed', 'flat', 'hip'], base?.roofType ?? 'gable');
  const facadeMaterial = oneOf(
    raw.facadeMaterial,
    ['black-timber', 'falu-red', 'plaster', 'natural-wood'],
    base?.facadeMaterial ?? 'black-timber'
  );
  const color = (v: unknown, fallback: string) =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fallback;

  return {
    id: current.id,
    name: text(raw.name, base?.name ?? 'Nytt husförslag'),
    style: text(raw.style, base?.style ?? 'Modern skandinavisk villa'),
    description: text(raw.description, base?.description ?? 'Arkitektritat förslag anpassat efter dina önskemål.'),
    roofType,
    roofPitchDeg: roofType === 'flat' ? 0 : meters(raw.roofPitchDeg, base?.roofPitchDeg || 22, 4, 42),
    ceilingHeight: meters(raw.ceilingHeight, base?.ceilingHeight ?? 2.7, 2.4, 3.6),
    facadeMaterial,
    roofColor: color(raw.roofColor, base?.roofColor ?? '#2B2E33'),
    trimColor: color(
      raw.trimColor,
      base && facadeMaterial === base.facadeMaterial
        ? base.trimColor
        : facadeMaterial === 'falu-red'
        ? '#F2EFE9'
        : '#22252A'
    ),
    rooms,
    terraces: terraces.filter((t) => hasUpperFloor || t.floor !== 2),
    voids: hasUpperFloor ? voids : [],
    staircases: hasUpperFloor ? staircases : [],
    fireplaces: fireplaces.filter((f) => hasUpperFloor || f.floor === 1),
    garden,
    glassWalls,
    skylights,
    dormers,
    solarPanels,
    shading,
    mediaWalls: mediaWalls.filter((m) => hasUpperFloor || m.floor === 1),
    updatedAt: new Date().toISOString(),
  };
}

/** Overlapping rooms in `next` that were not already overlapping in the current house */
export function findProblems(next: HouseProject, current: HouseProject): string[] {
  const overlaps = (project: HouseProject) => {
    const found = new Map<string, string>();
    project.rooms.forEach((a, i) => {
      for (const b of project.rooms.slice(i + 1)) {
        if (a.floor !== b.floor) continue;
        const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const d = Math.min(a.y + a.depth, b.y + b.depth) - Math.max(a.y, b.y);
        if (w > 0.05 && d > 0.05) {
          found.set(`${a.id}|${b.id}`, `${a.name} och ${b.name} överlappar på plan ${a.floor}.`);
        }
      }
    });
    return found;
  };
  const before = overlaps(current);
  return [...overlaps(next)].filter(([key]) => !before.has(key)).map(([, text]) => text);
}
