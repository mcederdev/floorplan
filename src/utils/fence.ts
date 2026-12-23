import type { Garden, GardenFence } from '../types/architecture';

/** Glass pool fence, higher than the 0.9 m that is recommended as the least */
export const FENCE_H = 1.2;

export interface FencePart {
  gate: boolean;
  /** Distance from the west or north end of the fence */
  from: number;
  to: number;
}

export const isFenceAlongX = (f: GardenFence) => f.width >= f.depth;
export const getFenceLength = (f: GardenFence) => Math.max(f.width, f.depth);

/** The fence as gates with stretches of fixed glass between them, from the west or north end */
export function getFenceParts(f: GardenFence): FencePart[] {
  const length = getFenceLength(f);
  const parts: FencePart[] = [];
  let at = 0;
  for (const g of [...(f.gates ?? [])].sort((a, b) => a.offset - b.offset)) {
    const from = Math.max(at, g.offset);
    const to = Math.min(length, g.offset + g.width);
    if (to - from < 0.3) continue;
    if (from - at > 0.05) parts.push({ gate: false, from: at, to: from });
    parts.push({ gate: true, from, to });
    at = to;
  }
  if (length - at > 0.05) parts.push({ gate: false, from: at, to: length });
  return parts;
}

/** True when the fence stands on a deck and not on the ground */
export function isFenceOnDeck(garden: Garden, f: GardenFence): boolean {
  const x = f.x + f.width / 2;
  const y = f.y + f.depth / 2;
  return garden.areas.some(
    (a) => a.kind === 'deck' && x >= a.x && x <= a.x + a.width && y >= a.y && y <= a.y + a.depth
  );
}
