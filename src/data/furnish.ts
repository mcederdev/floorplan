import type { Furnishing, FurnishingKind, WallSide } from '../types/architecture';

export const SIDE: Record<string, WallSide> = { n: 'north', s: 'south', e: 'east', w: 'west' };

/** Kind, centre x and y, direction of the front, then width, depth and colour when not standard */
export type Entry = [
  kind: FurnishingKind,
  x: number,
  y: number,
  facing: 'n' | 's' | 'e' | 'w',
  width?: number,
  depth?: number,
  color?: string
];

const mm = (n: number) => Number(n.toFixed(3));

/** Turns entries in the coordinates of the whole house into furniture measured from the corner of an area */
export function placeFurniture(area: { x: number; y: number }, entries: Entry[]): Furnishing[] {
  return entries.map(([kind, x, y, facing, width, depth, color]) => ({
    kind,
    x: mm(x - area.x),
    y: mm(y - area.y),
    facing: SIDE[facing],
    ...(width && { width }),
    ...(depth && { depth }),
    ...(color && { color }),
  }));
}

/** Furnishes the rooms or terraces that have entries under their id */
export function furnish<T extends { id: string; x: number; y: number }>(
  areas: T[],
  entries: Record<string, Entry[]>
): (T & { furniture?: Furnishing[] })[] {
  return areas.map((area) => (entries[area.id] ? { ...area, furniture: placeFurniture(area, entries[area.id]) } : area));
}
