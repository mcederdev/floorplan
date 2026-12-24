import type { Garden } from '../types/architecture';
import { SIDE, type Entry } from './bjorkhagenFurniture';

/** Garden of Villa Björkhagen, in the coordinates of the whole house (north is negative y) */

const PLOT = { x: -12.8, y: -15, width: 39.3, depth: 42 };

const ENTRIES: Entry[] = [
  // Sun deck round the pool
  ['lounger', 9.2, 2.0, 'n'],
  ['side-table', 9.95, 1.8, 'n', 0.36],
  ['lounger', 10.7, 2.0, 'n'],
  ['parasol', 9.95, 2.1, 'n', 2.5],
  ['lounger', 14.5, 2.0, 'n'],
  ['side-table', 15.25, 1.8, 'n', 0.36],
  ['lounger', 16.0, 2.0, 'n'],
  ['parasol', 15.25, 2.1, 'n', 2.5],
  ['pool-ladder', 17.05, -1.2, 'w'],
  ['outdoor-shower', 7.05, 1.4, 'e'],
  ['planter', 6.8, -0.6, 'e', 1.4, 0.5],
  ['planter', 18.65, -0.6, 'w', 1.4, 0.5],
  ['deck-step', 3.78, 2.95, 'w', 1.1],
  ['deck-step', 6.17, -2.6, 'w', 1.6],
  // Fire pit on gravel, west of the pool
  ['fire-pit', 1.6, -3.0, 's'],
  ['outdoor-chair', 1.6, -4.75, 's'],
  ['outdoor-chair', 1.6, -1.25, 'n'],
  ['outdoor-chair', -0.15, -3.0, 'e'],
  ['outdoor-chair', 3.35, -3.0, 'w'],
  ['boulder', -0.7, -5.0, 's', 0.9],
  ['boulder', -0.2, -5.35, 's', 0.55],
  ['stepping-stones', 5.0, -2.6, 'e', 0.6, 1.6],
  ['stepping-stones', 21.4, 8.6, 's', 0.6, 21.8],
  ['stepping-stones', 13.65, 19.2, 'e', 0.6, 14.9],
  // Trees
  ['birch', -3.6, -8.6, 's', 3.8],
  ['birch', -5.0, -6.0, 's', 3.2],
  ['birch', -2.0, -11.4, 's', 3.4],
  ['cherry', 4.6, -9.6, 's', 3.8],
  ['fruit-tree', 22.8, -9.0, 's', 3.4],
  ['fruit-tree', 24.2, -4.6, 's', 3.2],
  ['fruit-tree', 20.6, -12.0, 's', 3.2],
  ['maple', 20.1, 6.6, 's', 2.0],
  ['maple', 5.0, 0.7, 's', 1.7],
  ['pine', -8.6, 3.4, 's', 3.4],
  ['pine', -10.2, 8.6, 's', 3.6],
  ['birch', -9.4, -9.8, 's', 3.8],
  ['fruit-tree', -8.8, -3.4, 's', 3.4],
  ['birch', 24.3, 9.6, 's', 3.8],
  ['birch', 23.6, 13.4, 's', 3.2],
  ['cherry', 13.6, 20.2, 's', 3.4],
  ['maple', 1.4, 23.4, 's', 2.1],
  // Hedges round the plot, open towards the drive in the south
  ['hedge', 6.85, -14.4, 's', 37.9],
  ['hedge', -12.2, 5.7, 'e', 39.4],
  ['hedge', 25.9, 5.7, 'w', 39.4],
  ['hedge', -10.3, 26.0, 'n', 3.8],
  ['hedge', 0.7, 26.0, 'n', 5.4],
  ['hedge', 16.4, 26.0, 'n', 18.8],
  // Workshop: bench under the window, tools by the storeroom, timber towards the garage
  ['workbench', -4.1, 11.95, 's', 2.9, 0.72],
  ['dust-extractor', -2.68, 16.0, 'w'],
  ['tool-wall', -6.13, 13.45, 'e', 2.2],
  ['workbench', -5.87, 13.45, 'e', 2.2, 0.62],
  ['table-saw', -3.9, 13.95, 's', 1.3, 0.85],
  ['timber-rack', -3.98, 16.5, 'n', 1.9, 0.5],
  // Storeroom
  ['bicycle', -7.77, 12.45, 'n', undefined, undefined, '#3F6F78'],
  ['bicycle', -7.18, 12.45, 'n', undefined, undefined, '#B5674A'],
  ['lawn-mower', -6.6, 12.1, 's'],
  ['storage-shelf', -7.8, 15.05, 'e', 3.3],
  ['garden-tools', -6.37, 14.1, 'w', 1.5],
  // One car in the garage and one in the carport, nose in towards the workshop
  ['car', -6.98, 19.65, 'n', undefined, undefined, '#DADDDF'],
  ['tire-rack', -7.2, 17.12, 's'],
  ['storage-shelf', -5.2, 20.8, 'w', 1.8, 0.3],
  ['car', -3.55, 19.7, 'n', undefined, undefined, '#3F5266'],
  // Light along the paths and between the plants
  ['garden-light', 6.05, -3.9, 's'],
  ['garden-light', 20.7, -3.4, 's'],
  ['garden-light', 20.7, 1.2, 's'],
  ['garden-light', 21.0, 9.4, 's'],
  ['garden-light', 21.0, 14.2, 's'],
  ['garden-light', 2.6, 18.5, 's'],
  ['garden-light', 6.4, 20.3, 's'],
  ['garden-light', 3.4, 24.4, 's'],
  ['garden-light', -1.8, 24.6, 's'],
  ['garden-light', 4.0, -5.2, 's'],
  ['boulder', 19.8, -4.0, 's', 0.8],
  ['boulder', 5.2, -0.2, 's', 0.7],
];

const cm = (n: number) => Number(n.toFixed(2));

export const BJORKHAGEN_GARDEN: Garden = {
  ...PLOT,
  areas: [
    { id: 'tr-soldack', kind: 'deck', label: 'Soldäck', x: 6.4, y: -4.5, width: 12.6, depth: 8 },
    // Från poolen till dörren mot badrummet
    { id: 'tr-dack-dorr', kind: 'deck', x: 4.0, y: 2.35, width: 2.4, depth: 1.25 },
    { id: 'tr-pool', kind: 'pool', label: 'Pool', x: 8.0, y: -3.0, width: 9.4, depth: 3.6 },
    { id: 'tr-eldplats', kind: 'gravel', label: 'Eldplats', x: -1.5, y: -5.6, width: 5.7, depth: 5.2 },
    { id: 'tr-infart', kind: 'paving', label: 'Infart', x: -8.2, y: 22.5, width: 6.0, depth: 4.5 },
    { id: 'tr-gang-carport', kind: 'paving', x: -2.2, y: 18.9, width: 5.95, depth: 1.4 },
    { id: 'tr-gang-entre', kind: 'paving', x: 3.75, y: 18.8, width: 2.3, depth: 8.2 },
    { id: 'tr-carport', kind: 'carport', label: 'Carport', x: -8.2, y: 11.4, width: 6.0, depth: 11.1, facing: 'south', screen: 'west', storage: 5.5, storageLabel: 'Verkstad', storeroom: 1.95, garage: 3.3, solar: true },
    { id: 'tr-rabatt-pool', kind: 'bed', planting: 'grasses', x: 8.5, y: -5.7, width: 8.4, depth: 1.15 },
    { id: 'tr-rabatt-ost', kind: 'bed', planting: 'flowers', x: 19.1, y: -4.5, width: 1.4, depth: 12.1 },
    { id: 'tr-rabatt-vast', kind: 'bed', planting: 'shrubs', x: 4.4, y: -1.4, width: 1.9, depth: 3.55 },
    { id: 'tr-rabatt-ostfasad', kind: 'bed', planting: 'grasses', x: 19.2, y: 8.0, width: 0.9, depth: 8.0 },
    { id: 'tr-rabatt-soder', kind: 'bed', planting: 'lavender', x: 7.2, y: 16.4, width: 11.8, depth: 1.0 },
    { id: 'tr-rabatt-entre', kind: 'bed', planting: 'flowers', x: 0.2, y: 16.4, width: 2.5, depth: 1.0 },
    { id: 'tr-rabatt-vastfasad', kind: 'bed', planting: 'shrubs', x: -1.15, y: 5.8, width: 1.0, depth: 10.2 },
  ],
  // Glas runt hela soldäcket, och en grind vid foten av trappan till jacuzzin
  fences: [
    { id: 'st-altan', x: 6.45, y: 3.42, width: 12.5, depth: 0, gates: [{ offset: 6.6, width: 1.2 }] },
    { id: 'st-ost', x: 18.95, y: -4.45, width: 0, depth: 7.87 },
    { id: 'st-norr', x: 6.45, y: -4.45, width: 12.5, depth: 0 },
    { id: 'st-vast', x: 6.45, y: -4.45, width: 0, depth: 7.87, gates: [{ offset: 1.35, width: 1.0 }, { offset: 6.8, width: 1.0 }] },
    { id: 'st-jacuzzi', x: -1.2, y: -0.5, width: 1.2, depth: 0, gates: [{ offset: 0, width: 1.2 }] },
  ],
  furniture: ENTRIES.map(([kind, x, y, facing, width, depth, color]) => ({
    kind,
    x: cm(x - PLOT.x),
    y: cm(y - PLOT.y),
    facing: SIDE[facing],
    ...(width && { width }),
    ...(depth && { depth }),
    ...(color && { color }),
  })),
};
