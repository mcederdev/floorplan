import type { Furnishing, FurnishingKind, HouseProject, WallSide } from '../types/architecture';

/** Furniture of Villa Björkhagen, written in the coordinates of the whole house */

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

const SAGE = '#8A9A83';
const RUST = '#B5674A';
const NAVY = '#34506E';
const SAND = '#A89778';
const OLIVE = '#7F8567';
const INK = '#5B6B7C';
const WHITE = '#EAE6DE';
const OCHRE = '#C79A4B';
const GREY = '#7F8486';

const ROOMS: Record<string, Entry[]> = {
  'vb-kitchen': [
    // South wall: tall units, then the worktop with a low window and wall cabinets above it, into the corner.
    // Backs at y 16.06 and fronts at y 15.46, each piece starting where the one before it ends.
    ['tall-panel', 6.5, 15.76, 'n'],
    ['fridge', 6.83, 15.76, 'n'],
    ['freezer', 7.43, 15.76, 'n'],
    ['oven-tower', 8.03, 15.76, 'n'],
    ['worktop', 9.215, 15.75, 'n', 1.77],
    ['dishwasher', 8.63, 15.76, 'n'],
    ['sink', 9.33, 15.76, 'n'],
    ['cabinet', 9.895, 15.76, 'n', 0.33],
    ['wall-cabinet', 9.715, 15.885, 'n', 2.77],
    // The corner is closed, with a narrow strip on each side so that drawers and doors clear each other
    ['cabinet-end', 10.39, 15.76, 'n', 0.66],
    ['cabinet-end', 10.42, 15.43, 'w'],
    // The other leg of the L, a worktop towards the living room. Fronts at x 10.12.
    ['worktop', 10.6, 14.33, 'w', 3.46, 1.0],
    ['cabinet', 10.42, 15.2, 'w', 0.4],
    ['hob', 10.42, 14.6, 'w'],
    ['cabinet', 10.42, 13.7, 'w', 1.0],
    ['wine-fridge', 10.42, 12.91, 'n', 0.6, 0.58],
    ['barstool', 11.32, 13.0, 'w'],
    ['barstool', 11.32, 13.62, 'w'],
    ['barstool', 11.32, 14.24, 'w'],
    ['pendant', 10.7, 13.0, 'w', 0.26],
    ['pendant', 10.7, 13.62, 'w', 0.26],
    ['pendant', 10.7, 14.24, 'w', 0.26],
    ['rug', 9.35, 14.9, 'n', 1.8, 0.65, SAND],
    ['rug', 9.4, 10.6, 'n', 4.2, 2.9, OLIVE],
    ['dining-table', 9.4, 10.6, 's', 2.8, 1.05],
    ['pendant', 9.4, 10.6, 's', 1.7],
    ['sideboard', 6.72, 14.05, 'e', 1.7],
    ['picture', 6.5, 14.05, 'e', 1.1, undefined, OCHRE],
    ['tree', 6.95, 9.0, 'e'],
    ['picture', 6.5, 9.9, 'e', 0.7, undefined, SAGE],
  ],
  'vb-living': [
    // A seat by the fire
    ['armchair', 16.3, 9.2, 'e', undefined, undefined, RUST],
    ['side-table', 16.3, 9.85, 'e', 0.38],
    // Reading corner in the calm part of the room
    // Half a metre of wall on both sides, so that the shelves never hide the windows seen at an angle
    ['bookcase', 13.825, 15.9, 'n', 1.3],
    ['bookcase', 15.125, 15.9, 'n', 1.3],
    ['round-rug', 14.4, 13.9, 's', 2.8, 2.8, INK],
    ['armchair', 13.35, 14.0, 'e', undefined, undefined, '#C79A4B'],
    ['armchair', 15.45, 14.0, 'w', undefined, undefined, '#C79A4B'],
    ['side-table', 14.4, 14.0, 's', 0.55],
    ['floor-lamp', 13.95, 15.15, 'n'],
    ['pendant', 14.4, 13.9, 's', 0.6],
  ],
  'vb-hall': [
    ['rug', 4.9, 15.75, 'n', 1.1, 0.6, '#6B6660'],
    ['rug', 4.9, 12.5, 'n', 1.1, 3.6, SAND],
    ['console', 6.18, 14.2, 'w', 1.2],
    ['mirror', 6.31, 14.2, 'w', 0.7],
    ['coat-rack', 3.58, 15.4, 'e', 1.0],
    ['plant', 6.05, 9.55, 'w', 0.42],
    ['picture', 6.31, 10.2, 'w', 0.6, undefined, NAVY],
    ['picture', 3.49, 10.0, 'e', 0.8, undefined, RUST],
    ['picture', 3.49, 12.2, 'e', 0.6, undefined, SAGE],
    ['picture', 3.49, 14.25, 'e', 0.6, undefined, OCHRE],
    ['pendant', 4.9, 11.0, 's', 0.5],
    ['pendant', 4.9, 14.0, 's', 0.5],
  ],
  'vb-laundry': [
    ['washer', 0.46, 12.37, 's'],
    ['dryer', 1.06, 12.37, 's'],
    ['worktop', 1.16, 12.38, 's', 2.02],
    ['sink', 1.76, 12.37, 's', 0.8, undefined, WHITE],
    ['heat-pump', 2.47, 12.38, 's'],
    ['wall-cabinet', 1.16, 12.24, 's', 2.0, undefined, WHITE],
    // Bench for folding under the window, and storage by the inner wall
    ['cabinet', 0.44, 15.1, 'e', 1.7],
    ['worktop', 0.45, 15.1, 'e', 1.74],
    ['wardrobe', 3.08, 15.1, 'w', 1.9, 0.5],
    ['basket', 0.4, 13.95, 'e'],
    ['rug', 1.7, 14.3, 'n', 0.9, 2.2, GREY],
    ['pendant', 1.7, 13.2, 's', 0.4],
    ['pendant', 1.7, 15.1, 's', 0.4],
  ],
  'vb-bed3': [
    ['rug', 1.6, 10.55, 's', 2.1, 1.4, '#B08A78'],
    ['bed', 1.19, 9.9, 'e', 1.2, 2.08, SAGE],
    ['nightstand', 0.36, 10.76, 'e', 0.42],
    ['wardrobe', 3.03, 9.95, 'w', 1.3],
    ['desk', 1.45, 11.63, 'n', 1.2, 0.55],
    ['desk-chair', 1.45, 11.12, 's'],
    ['picture', 1.4, 9.29, 's', 0.8, undefined, OCHRE],
    ['blind', 0.18, 11.15, 'e', 1.1, undefined, SAGE],
    ['plant', 0.42, 11.7, 'e', 0.34],
    ['pendant', 1.8, 10.7, 's', 0.45],
  ],
  'vb-passage': [
    ['rug', 5.4, 5.4, 'w', 2.4, 1.6, SAND],
    ['sofa', 5.77, 5.4, 'w', 1.9, 0.92, NAVY],
    ['plant', 6.05, 4.0, 'w', 0.4],
    // Hooks for towels inside the door from the pool
    ['coat-rack', 4.17, 4.68, 'e', 0.9],
    ['side-table', 6.0, 6.62, 'w', 0.4],
    ['bookcase', 6.15, 7.9, 'w', 1.6],
    ['picture', 4.08, 6.75, 'e', 0.9, undefined, NAVY],
    ['pendant', 5.2, 5.4, 's', 0.5],
    ['pendant', 5.2, 8.0, 's', 0.35],
  ],
  'vb-bath': [
    // Along the outer wall under the window, with a shower at the end by the vanity
    ['bathtub', 0.54, 8.22, 'e', 1.8, 0.8],
    ['bath-shower', 0.54, 8.87, 'n'],
    ['shower-screen', 0.92, 8.69, 'e'],
    ['vanity', 1.75, 8.88, 'n', 1.0],
    ['toilet', 2.75, 8.8, 'n'],
    ['basket', 3.6, 8.88, 'n', 0.4, 0.36],
    ['rug', 1.32, 7.85, 'e', 1.0, 0.6, GREY],
    ['towel-rail', 1.4, 6.94, 's'],
    ['wall-cabinet', 2.5, 7.05, 's', 0.7, 0.24, '#C49A6C'],
    ['plant', 0.45, 7.1, 's', 0.34],
    ['pendant', 2.0, 7.9, 's', 0.32],
  ],
  'vb-bed2': [
    ['rug', 1.75, 5.7, 'e', 1.9, 1.8, SAND],
    ['bed', 1.2, 5.96, 'e', 1.4, 2.08, NAVY],
    ['nightstand', 0.36, 4.98, 'e', 0.45],
    // The desk stands by the inner wall, so both windows are free
    ['wardrobe', 3.24, 6.38, 'n', 1.25],
    ['desk', 3.58, 4.4, 'w', 1.2, 0.55],
    ['desk-chair', 3.06, 4.4, 'e'],
    ['curtain', 2.0, 3.8, 's', 2.5, undefined, '#C9D0D6'],
    ['blind', 0.18, 4.55, 'e', 1.3, undefined, '#C9D0D6'],
    ['picture', 1.3, 6.72, 'n', 1.0, undefined, NAVY],
    ['plant', 0.42, 4.05, 'e', 0.36],
    ['pendant', 2.2, 5.3, 's', 0.45],
  ],
  'vb2-wic': [
    ['open-wardrobe', 0.43, 9.88, 'e', 1.7],
    ['open-wardrobe', 0.43, 13.4, 'e', 1.6],
    ['open-wardrobe', 2.05, 11.65, 'w', 1.65],
    ['open-wardrobe', 2.05, 13.35, 'w', 1.65],
    ['bench', 0.38, 11.66, 'e', 1.2, 0.42],
    ['mirror', 1.45, 8.98, 's', 0.7],
    ['rug', 1.2, 11.6, 's', 0.8, 3.0, SAND],
    ['pouf', 1.2, 13.75, 'n', 0.46, 0.46, RUST],
  ],
  'vb2-master': [
    // A metre between the bed and the outer wall, for the way to the balcony
    ['rug', 4.0, 12.35, 'e', 2.9, 2.5, SAND],
    ['bed', 3.52, 12.35, 'e', 1.85, 2.1, SAGE],
    ['nightstand', 2.68, 11.17, 'e'],
    ['nightstand', 2.68, 13.53, 'e'],
    ['bench', 4.85, 12.35, 'e', 1.4],
    ['picture', 2.48, 12.35, 'e', 1.3, undefined, SAGE],
    ['dresser', 3.85, 9.2, 's', 1.5],
    ['mirror', 3.85, 8.98, 's', 0.8],
    ['round-rug', 5.55, 9.75, 's', 1.4, 1.4, SAND],
    ['armchair', 5.75, 9.75, 'w', undefined, undefined, RUST],
    ['floor-lamp', 6.1, 9.12, 'w', 0.32],
    ['side-table', 5.05, 9.2, 's', 0.36],
    ['curtain', 5.15, 14.2, 'n', 2.4, undefined, '#D5DAD2'],
    ['plant', 2.72, 9.2, 's', 0.4],
    ['picture', 6.32, 12.7, 'w', 0.8, undefined, OCHRE],
  ],
  'vb2-sauna': [
    ['sauna-bench', 1.12, 8.28, 'n', 1.92],
    ['sauna-heater', 1.82, 6.05, 'w'],
    ['bucket', 0.5, 7.45, 'e'],
  ],
  'vb2-bath': [
    ['shower', 5.75, 6.35, 'w', 1.2, 1.05],
    ['vanity', 3.2, 8.58, 'n', 1.6],
    ['toilet', 4.75, 8.5, 'n'],
    ['towel-rail', 6.26, 7.4, 'w', 0.6],
    ['rug', 3.2, 8.02, 'n', 1.5, 0.55, GREY],
    ['rug', 4.75, 6.4, 'w', 0.8, 0.5, GREY],
    ['pouf', 2.52, 6.45, 'e', 0.34, 0.34, SAND],
    ['basket', 5.25, 8.65, 'n', 0.38, 0.38],
    ['plant', 2.52, 5.95, 'e', 0.34],
  ],
  'vb2-bath-hall': [
    ['rug', 7.1, 9.0, 'n', 0.75, 1.4, SAND],
    ['plant', 7.4, 8.05, 's', 0.34],
    ['coat-rack', 6.57, 9.35, 'e', 0.6, 0.18],
  ],
  'vb2-loft-w': [
    ['rug', 7.1, 12.0, 'n', 0.8, 3.4, SAND],
    ['console', 6.64, 13.0, 'e', 1.2, 0.28],
    ['picture', 6.48, 13.0, 'e', 0.8, undefined, RUST],
    ['picture', 6.48, 10.35, 'e', 0.5, undefined, SAGE],
  ],
  'vb2-loft': [
    // Room to walk between the sofa and the sliding door
    ['rug', 9.6, 12.2, 'w', 2.6, 2.4, INK],
    ['sofa', 10.44, 12.2, 'w', 2.2, 0.95, RUST],
    ['coffee-table', 9.4, 12.2, 'w', 1.1, 0.6],
    ['armchair', 8.35, 12.2, 'e', undefined, undefined, SAGE],
    ['floor-lamp', 10.74, 13.6, 'w', 0.3],
    ['picture', 10.92, 12.2, 'w', 1.3, undefined, NAVY],
  ],
  'vb2-corridor': [
    ['rug', 14.4, 10.5, 's', 5.8, 0.75, SAND],
    ['picture', 11.7, 11.02, 'n', 0.6, undefined, SAGE],
    ['picture', 13.95, 11.02, 'n', 0.6, undefined, RUST],
    ['picture', 14.95, 11.02, 'n', 0.6, undefined, OCHRE],
    ['picture', 15.95, 11.02, 'n', 0.6, undefined, NAVY],
    ['picture', 16.95, 11.02, 'n', 0.6, undefined, SAGE],
  ],
  'vb2-room2': [
    ['bookcase', 11.24, 12.7, 'e', 3.0],
    ['bookcase', 15.05, 11.34, 's', 3.2],
    ['rug', 12.35, 13.4, 'n', 1.7, 1.5, '#B9A58C'],
    ['armchair', 11.95, 13.75, 'n', undefined, undefined, NAVY],
    ['armchair', 12.98, 13.75, 'n', undefined, undefined, NAVY],
    ['side-table', 12.46, 13.15, 'n', 0.4],
    // Desks by the inner wall with light from the side, and only a low bench under the window
    ['desk', 17.38, 11.98, 'w', 1.4],
    ['desk', 17.38, 13.5, 'w', 1.4],
    ['desk-chair', 16.82, 11.98, 'e'],
    ['desk-chair', 16.82, 13.5, 'e'],
    ['bench', 14.8, 14.0, 'n', 1.8],
    ['picture', 16.75, 14.27, 'n', 0.7, undefined, OCHRE],
    ['blind', 14.8, 14.22, 'n', 2.5, undefined, SAND],
  ],
};

const TERRACES: Record<string, Entry[]> = {
  'vb-terrace': [
    ['rug', 10.0, 5.55, 's', 3.5, 2.6, GREY],
    ['dining-table', 10.0, 5.55, 's', 2.4, 1.0],
    // Nothing to climb on within a metre of the pool fence
    ['outdoor-kitchen', 6.92, 5.95, 'e', 3.0],
    ['rug', 17.0, 5.75, 's', 3.4, 2.7, GREY],
    ['outdoor-sofa', 18.3, 5.75, 'w', 2.3],
    ['outdoor-chair', 15.95, 5.1, 'e'],
    ['outdoor-chair', 15.95, 6.4, 'e'],
    ['coffee-table', 17.15, 5.75, 'e', 1.2, 0.65],
  ],
  'vb2-balcony-s': [
    // Outside the master bedroom
    ['planter', 0.6, 14.8, 's', 0.8],
    ['outdoor-chair', 1.95, 15.1, 's'],
    ['side-table', 2.67, 15.1, 's'],
    ['outdoor-chair', 3.39, 15.1, 's'],
    ['outdoor-chair', 14.7, 15.1, 's'],
    ['side-table', 15.42, 15.1, 's'],
    ['outdoor-chair', 16.14, 15.1, 's'],
    ['planter', 7.1, 14.8, 's'],
    ['planter', 11.25, 14.8, 's', 0.7],
    ['dining-table', 17.35, 15.3, 's', 0.7, 0.65],
    ['planter', 18.4, 14.8, 's', 0.8],
  ],
  'vb2-veranda': [
    ['lounger', 4.55, 3.6, 'n', 0.66, 1.7],
    ['side-table', 5.1, 3.1, 'n', 0.36],
    ['lounger', 5.65, 3.6, 'n', 0.66, 1.7],
    ['planter', 6.12, 5.0, 'w', 0.9, 0.36],
  ],
};

const mm = (n: number) => Number(n.toFixed(3));

function furnish<T extends { id: string; x: number; y: number }>(
  areas: T[],
  entries: Record<string, Entry[]>
): (T & { furniture?: Furnishing[] })[] {
  return areas.map((area) =>
    entries[area.id]
      ? {
          ...area,
          furniture: entries[area.id].map(([kind, x, y, facing, width, depth, color]) => ({
            kind,
            x: mm(x - area.x),
            y: mm(y - area.y),
            facing: SIDE[facing],
            ...(width && { width }),
            ...(depth && { depth }),
            ...(color && { color }),
          })),
        }
      : area
  );
}

export function furnishBjorkhagen(project: HouseProject): HouseProject {
  return {
    ...project,
    rooms: furnish(project.rooms, ROOMS),
    terraces: furnish(project.terraces, TERRACES),
  };
}
