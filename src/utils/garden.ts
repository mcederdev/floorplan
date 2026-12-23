import type { Furnishing, Garden, GardenArea, GardenFence, HouseProject } from '../types/architecture';
import { getFenceLength, isFenceAlongX } from './fence';
import { flipFurniture } from './furnishings';
import { PLINTH_H, subtractRects } from './geometry';

/** Height of ground-floor decks: level with the floor inside when a glass wall opens onto them */
export function getDeckHeight(project: HouseProject): number {
  return project.glassWalls?.length ? PLINTH_H : 0.26;
}

/** Decking of the garden, with the pools cut out of it */
export function getDeckParts(garden: Garden) {
  const pools = garden.areas.filter((a) => a.kind === 'pool');
  return garden.areas.filter((a) => a.kind === 'deck').flatMap((a) => subtractRects(a, pools));
}

/** Depth of the storeroom at the back of a carport */
export function getStorageDepth(carport: GardenArea): number {
  return Math.min(carport.storage ?? 0, carport.depth * 0.6);
}

/** Double door in the side of the storeroom */
export const getDoorWidth = (carport: GardenArea) => (getStorageDepth(carport) > 3.5 ? 2.2 : 1.6);

/** The storeroom of a carport and the open part where the cars stand */
export function getCarportParts(carport: GardenArea) {
  const { x, y, width, depth } = carport;
  const back = getStorageDepth(carport);
  const north = carport.facing === 'north';
  return {
    storage: { x, y: north ? y + depth - back : y, width, depth: back },
    parking: { x, y: north ? y : y + back, width, depth: depth - back },
  };
}

/** True when a pool lies in a deck, so its edge is level with the boards */
export function isPoolInDeck(garden: Garden, pool: GardenArea): boolean {
  return garden.areas.some(
    (a) =>
      a.kind === 'deck' &&
      pool.x > a.x - 0.05 &&
      pool.x + pool.width < a.x + a.width + 0.05 &&
      pool.y > a.y - 0.05 &&
      pool.y + pool.depth < a.y + a.depth + 0.05
  );
}

export type PlantKind = 'grass' | 'lavender' | 'shrub' | 'flower';

export interface BedPlant {
  kind: PlantKind;
  x: number;
  y: number;
  size: number;
  /** 0–1, for small differences in colour and shape */
  tone: number;
}

const MIXES: Record<NonNullable<GardenArea['planting']>, PlantKind[]> = {
  grasses: ['grass', 'grass', 'lavender', 'grass', 'flower'],
  lavender: ['lavender', 'lavender', 'lavender', 'grass'],
  flowers: ['flower', 'flower', 'lavender', 'shrub', 'flower', 'grass'],
  shrubs: ['shrub', 'grass', 'shrub', 'flower', 'shrub'],
};

/** Plants filling a bed, the same every time and the same in the plan as in 3D */
export function getBedPlants(bed: GardenArea): BedPlant[] {
  const mix = MIXES[bed.planting ?? 'flowers'];
  const cols = Math.max(1, Math.round(bed.width / 0.55));
  const rows = Math.max(1, Math.round(bed.depth / 0.55));
  const plants: BedPlant[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const random = (n: number) => {
        const s = Math.sin((c + 1) * 12.9898 + (r + 1) * 78.233 + n * 37.719) * 43758.5453;
        return s - Math.floor(s);
      };
      // Plants of one kind stand in small groups, as in a real border
      const group = Math.floor((c + r * 0.7) / 2.4) + Math.floor(r / 2) * 3;
      plants.push({
        kind: mix[group % mix.length],
        x: bed.x + (bed.width * (c + 0.5)) / cols + (random(1) - 0.5) * 0.22,
        y: bed.y + (bed.depth * (r + 0.5)) / rows + (random(2) - 0.5) * 0.22,
        size: 0.8 + random(3) * 0.45,
        tone: random(4),
      });
    }
  }
  return plants;
}

const cm = (n: number) => Number(n.toFixed(2));

/** Mirrors the garden; `flip` gives the new west (x) or north (y) edge of something */
export function flipGarden(
  garden: Garden | undefined,
  axis: 'x' | 'y',
  flip: (start: number, size: number) => number
): Garden | undefined {
  if (!garden) return undefined;
  const turn = <T extends { x: number; y: number; width: number; depth: number }>(a: T): T =>
    axis === 'x' ? { ...a, x: cm(flip(a.x, a.width)) } : { ...a, y: cm(flip(a.y, a.depth)) };
  const turnArea = (a: GardenArea): GardenArea => ({
    ...turn(a),
    ...(axis === 'x' && a.screen && { screen: a.screen === 'west' ? 'east' : 'west' }),
    ...(axis === 'y' && a.facing && { facing: a.facing === 'north' ? 'south' : 'north' }),
  });
  const turnFence = (f: GardenFence): GardenFence => ({
    ...turn(f),
    ...(f.gates && {
      gates:
        axis === (isFenceAlongX(f) ? 'x' : 'y')
          ? f.gates.map((g) => ({ ...g, offset: cm(getFenceLength(f) - g.offset - g.width) }))
          : f.gates,
    }),
  });
  const furniture: Furnishing[] | undefined = flipFurniture(garden, axis);
  return { ...turn(garden), areas: garden.areas.map(turnArea), ...(garden.fences && { fences: garden.fences.map(turnFence) }), furniture };
}

