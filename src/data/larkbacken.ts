import type { HouseProject } from '../types/architecture';
import { furnish, placeFurniture, type Entry } from './furnish';

/**
 * Villa Lärkbacken, a small house for two. Everything is written in the coordinates of the app:
 * x to the east, y to the south, with the entrance in the north and the terrace and balcony in the south.
 */

const SAGE = '#8A9A83';
const RUST = '#B5674A';
const NAVY = '#34506E';
const SAND = '#A89778';
const INK = '#5B6B7C';
const WHITE = '#EAE6DE';
const OCHRE = '#C79A4B';
const GREY = '#7F8486';

const ROOMS: Record<string, Entry[]> = {
  'vl-hall': [
    ['rug', 4.72, 1.35, 'n', 0.9, 1.3, '#6B6660'],
    ['coat-rack', 7.15, 2.23, 'n', 1.1],
    ['bench', 7.15, 2.12, 'n', 1.1, 0.36],
    ['mirror', 8.3, 2.31, 'n', 0.6],
    ['console', 8.3, 2.18, 'n', 0.9, 0.26],
    ['pendant', 6.0, 1.7, 's', 0.36],
    ['pendant', 8.3, 1.55, 's', 0.36],
  ],
  'vl-wc': [
    ['shower', 3.02, 1.8, 'e'],
    ['vanity', 3.8, 0.4, 's', 0.55, 0.42],
    ['toilet', 2.88, 0.5, 'e'],
    ['towel-rail', 3.82, 2.28, 'n', 0.45],
    ['rug', 3.8, 1.0, 's', 0.55, 0.5, GREY],
    ['pendant', 3.45, 1.5, 's', 0.28],
  ],
  'vl-laundry': [
    ['washer', 2.14, 0.46, 'w'],
    ['dryer', 2.14, 1.06, 'w'],
    ['sink', 2.14, 1.76, 'w', 0.8, undefined, WHITE],
    ['worktop', 2.13, 1.16, 'w', 2.02],
    ['wall-cabinet', 2.27, 1.16, 'w', 2.0, undefined, WHITE],
    ['heat-pump', 0.46, 0.46, 's'],
    ['rug', 1.15, 1.4, 'n', 0.8, 1.2, GREY],
    ['pendant', 1.2, 1.2, 's', 0.36],
  ],
  'vl-kitchen': [
    // Tall units along the laundry, then a worktop under a long low window on the west wall
    ['tall-panel', 2.08, 2.76, 's'],
    ['fridge', 2.41, 2.76, 's'],
    ['freezer', 3.01, 2.76, 's'],
    ['oven-tower', 3.61, 2.76, 's'],
    ['tall-panel', 3.94, 2.76, 's'],
    ['worktop', 0.45, 5.0, 'e', 3.0],
    ['cabinet', 0.44, 3.9, 'e', 0.8],
    ['sink', 0.44, 4.7, 'e'],
    ['dishwasher', 0.44, 5.4, 'e'],
    ['cabinet', 0.44, 6.1, 'e', 0.8],
    ['wall-cabinet', 0.315, 5.0, 'e', 3.0],
    // Island with the hob
    ['worktop', 2.3, 5.0, 'w', 2.0, 0.84],
    ['cabinet', 2.18, 4.3, 'w', 0.6],
    ['hob', 2.18, 5.0, 'w'],
    ['cabinet', 2.18, 5.7, 'w', 0.6],
    ['pendant', 2.35, 4.5, 'w', 0.26],
    ['pendant', 2.35, 5.5, 'w', 0.26],
    ['rug', 1.3, 5.0, 'e', 1.8, 0.6, SAND],
    ['rug', 4.35, 5.5, 'e', 2.4, 1.9, INK],
    ['dining-table', 4.35, 5.5, 'e', 1.6, 0.85],
    ['pendant', 4.35, 5.5, 'e', 0.9],
    ['tree', 0.6, 6.95, 'e', 0.5],
  ],
  'vl-living': [
    ['bookcase', 7.1, 2.64, 's', 1.2],
    ['bookcase', 8.3, 2.64, 's', 1.2],
    ['armchair', 7.55, 3.45, 's', undefined, undefined, RUST],
    ['floor-lamp', 6.75, 3.15, 's', 0.32],
    ['pendant', 7.9, 5.0, 's', 0.5],
  ],
  'vl2-bath': [
    // Under the roof window, with the door and the way to the basins free
    ['corner-bath', 0.88, 0.88, 's'],
    ['toilet', 2.3, 0.44, 's'],
    ['vanity', 2.15, 2.0, 'n', 1.4],
    ['towel-rail', 3.05, 0.13, 's', 0.6],
    ['rug', 2.15, 1.45, 'n', 1.4, 0.5, GREY],
    ['pendant', 2.6, 1.2, 's', 0.3],
  ],
  'vl2-hall': [
    ['rug', 4.6, 1.2, 'n', 0.8, 1.6, SAND],
    ['pendant', 4.6, 1.2, 's', 0.36],
  ],
  'vl2-gallery': [
    // A place to read by the window
    ['armchair', 9.02, 1.75, 'w', undefined, undefined, OCHRE],
    ['side-table', 8.35, 2.08, 'w', 0.36],
    ['pendant', 8.9, 1.6, 's', 0.32],
    ['picture', 7.65, 2.22, 'n', 0.7, undefined, NAVY],
  ],
  'vl2-bed': [
    ['rug', 1.35, 3.9, 's', 2.5, 2.0, SAND],
    ['bed', 1.35, 3.42, 's', 1.6, 2.08, SAGE],
    ['nightstand', 0.35, 2.58, 's', 0.4],
    ['nightstand', 2.38, 2.58, 's', 0.4],
    ['picture', 1.35, 2.38, 's', 1.1, undefined, SAGE],
    ['wardrobe', 4.43, 4.3, 'w', 1.9],
    ['pendant', 2.7, 3.9, 's', 0.4],
  ],
  'vl2-office': [
    // Two desks face to face, at right angles to the window
    ['desk', 8.72, 3.43, 'n', 1.4, 0.7],
    ['desk', 8.72, 4.19, 's', 1.4, 0.7],
    ['desk-screen', 8.68, 3.81, 's', 1.3],
    ['desk-chair', 8.72, 2.86, 's'],
    ['desk-chair', 8.72, 4.76, 'n'],
    ['bookcase', 7.55, 2.54, 's', 0.9],
    // The sofa unfolds to a bed for two in the free half of the room
    // Far enough from the glass for the slats to pass when the bed is made
    ['sofa-bed', 5.36, 4.1, 'e', 2.0],
    ['rug', 6.3, 4.1, 'e', 2.0, 1.4, INK],
    ['picture', 4.88, 4.1, 'e', 1.1, undefined, RUST],
    ['pendant', 6.6, 3.8, 's', 0.4],
  ],
};

const TERRACES: Record<string, Entry[]> = {
  'vl-terrace': [
    ['rug', 2.4, 9.4, 's', 3.0, 2.4, GREY],
    ['dining-table', 2.4, 9.4, 's', 1.7, 0.9],
    ['grill', 0.4, 8.6, 'e'],
    ['outdoor-sofa', 9.05, 9.3, 'w', 2.0],
    ['coffee-table', 7.95, 9.3, 'w', 1.0, 0.55],
    ['outdoor-chair', 6.85, 8.75, 'e'],
    ['outdoor-chair', 6.85, 9.85, 'e'],
    ['planter', 9.1, 10.9, 'n', 0.8],
    ['planter', 0.5, 10.9, 'n', 0.8],
  ],
  'vl2-balcony': [
    ['lounger', 0.75, 6.85, 's'],
    ['lounger', 1.6, 6.85, 's'],
    ['outdoor-chair', 6.15, 6.85, 'e'],
    ['side-table', 6.85, 6.85, 'e', 0.45],
    ['outdoor-chair', 7.55, 6.85, 'w'],
    ['planter', 9.1, 7.65, 'n', 0.8],
    ['planter', 4.7, 7.65, 'n', 0.9],
  ],
};

const PLOT = { x: -7.5, y: -9, width: 24.5, depth: 28 };

const GARDEN: Entry[] = [
  ['car', -4.7, -3.6, 's', undefined, undefined, '#3F5266'],
  ['deck-step', -1.62, 1.4, 'w', 1.2],
  ['stepping-stones', -2.3, 0.35, 's', 0.6, 2.3],
  ['deck-step', 4.8, 11.42, 's', 2.4],
  ['stepping-stones', 5.4, 12.2, 's', 0.6, 1.0],
  // Fire pit in the evening sun
  ['fire-pit', 5.4, 15.0, 's'],
  ['outdoor-chair', 5.4, 16.6, 'n'],
  ['outdoor-chair', 3.8, 15.0, 'e'],
  ['outdoor-chair', 7.0, 15.0, 'w'],
  // Raised beds for vegetables
  ['planter', -3.6, 9.4, 'e', 2.0, 0.8],
  ['planter', -5.2, 9.4, 'e', 2.0, 0.8],
  ['planter', -3.6, 12.2, 'e', 2.0, 0.8],
  ['planter', -5.2, 12.2, 'e', 2.0, 0.8],
  ['fruit-tree', -4.2, 16.0, 's', 3.2],
  ['fruit-tree', 13.8, 11.0, 's', 3.2],
  ['cherry', 13.6, 15.8, 's', 3.6],
  ['birch', 14.0, -5.2, 's', 3.8],
  ['birch', 11.4, -6.4, 's', 3.2],
  ['maple', 12.4, 4.2, 's', 2.0],
  ['maple', 8.6, -4.6, 's', 1.8],
  ['pine', -5.4, 4.2, 's', 2.8],
  ['boulder', 11.6, 6.2, 's', 0.8],
  ['boulder', 8.6, 13.6, 's', 0.7],
  // Hedges round the plot, open towards the drive in the north
  ['hedge', 7.75, -8.55, 's', 17.4],
  ['hedge', -7.05, 5.0, 'e', 27.1],
  ['hedge', 16.55, 5.0, 'w', 27.1],
  ['hedge', 4.75, 18.55, 'n', 22.4],
  ['garden-light', 0.6, -4.4, 's'],
  ['garden-light', 3.2, -4.4, 's'],
  ['garden-light', -0.5, 11.9, 's'],
  ['garden-light', 9.9, 11.9, 's'],
  ['garden-light', 3.4, 12.8, 's'],
];

const HOUSE: HouseProject = {
  id: 'villa-larkbacken',
  name: 'Villa Lärkbacken',
  style: 'Litet hus för två i 2 plan',
  description:
    'Kompakt tvåplanshus för två i lärkpanel. Kök, matplats och vardagsrum i öppen planlösning med en glasvägg mot altanen i söder, groventré med tvätt och liten toalett med dusch. På plan 2 ligger sovrum, badrum med hörnbadkar för två och ett kontor med två arbetsplatser som blir gästrum, med en balkong i söderläge längs hela huset.',
  roofType: 'gable',
  roofPitchDeg: 30,
  ceilingHeight: 2.5,
  facadeMaterial: 'natural-wood',
  roofColor: '#33363A',
  trimColor: '#22252A',
  updatedAt: '2026-12-24T23:30:00Z',
  rooms: [
    // === PLAN 1 ===
    {
      id: 'vl-living',
      name: 'Vardagsrum',
      type: 'living',
      floor: 1,
      x: 4.6,
      y: 2.4,
      width: 5.0,
      depth: 5.0,
      floorFinish: 'oak',
      openPlanSides: ['west'],
      openings: [
        // Från golv till tak på var sida om tv:n
        { id: 'vl-op-1', side: 'east', type: 'window', offset: 0.6, width: 0.7, sill: 0, head: 2.3, cover: 'roller' },
        { id: 'vl-op-2', side: 'east', type: 'window', offset: 3.95, width: 0.7, sill: 0, head: 2.3, cover: 'roller' },
      ],
    },
    {
      id: 'vl-kitchen',
      name: 'Kök & matplats',
      type: 'kitchen',
      floor: 1,
      x: 0,
      y: 2.4,
      width: 4.6,
      depth: 5.0,
      floorFinish: 'oak',
      openPlanSides: ['east'],
      openings: [
        // Lågt och långt fönster mellan bänkskivan och väggskåpen
        { id: 'vl-op-3', side: 'west', type: 'window', offset: 1.25, width: 2.7, sill: 1.0, head: 1.4 },
        { id: 'vl-op-4', side: 'south', type: 'window', offset: 1.1, width: 2.2, sill: 0, head: 2.3, cover: 'slats' },
      ],
    },
    {
      id: 'vl-hall',
      name: 'Entré / Hall',
      type: 'hallway',
      floor: 1,
      x: 4.2,
      y: 0,
      width: 5.4,
      depth: 2.4,
      floorFinish: 'stone',
      openings: [
        { id: 'vl-op-5', side: 'north', type: 'front-door', offset: 0.1, width: 0.95 },
        { id: 'vl-op-6', side: 'east', type: 'window', offset: 1.05, width: 0.9, cover: 'roller' },
        // Rakt fram från ytterdörren, med sikt genom huset till trädgården
        { id: 'vl-op-7', side: 'south', type: 'arch', offset: 0.55, width: 1.6 },
        { id: 'vl-op-8', side: 'west', type: 'pocket-door', offset: 1.3, width: 0.8, pocket: 'start' },
      ],
    },
    {
      id: 'vl-wc',
      name: 'WC / dusch',
      type: 'bathroom',
      floor: 1,
      x: 2.5,
      y: 0,
      width: 1.7,
      depth: 2.4,
      floorFinish: 'tile',
      openings: [
        { id: 'vl-op-9', side: 'north', type: 'window', offset: 0.15, width: 0.4, sill: 1.6, head: 2.1, cover: 'roller' },
      ],
    },
    {
      id: 'vl-laundry',
      name: 'Groventré / tvätt',
      type: 'laundry',
      floor: 1,
      x: 0,
      y: 0,
      width: 2.5,
      depth: 2.4,
      floorFinish: 'tile',
      openings: [
        { id: 'vl-op-10', side: 'west', type: 'front-door', offset: 0.95, width: 0.9 },
        { id: 'vl-op-11', side: 'north', type: 'window', offset: 0.95, width: 0.7, sill: 1.1, cover: 'roller' },
        { id: 'vl-op-12', side: 'south', type: 'pocket-door', offset: 0.2, width: 0.85, pocket: 'end' },
      ],
    },

    // === PLAN 2 ===
    {
      id: 'vl2-bath',
      name: 'Badrum',
      type: 'bathroom',
      floor: 2,
      x: 0,
      y: 0,
      width: 3.9,
      depth: 2.3,
      floorFinish: 'tile',
      openings: [
        // Över badkaret
        { id: 'vl2-op-1', side: 'west', type: 'window', offset: 0.35, width: 1.2, sill: 1.1, head: 2.1, cover: 'roller' },
        { id: 'vl2-op-2', side: 'east', type: 'pocket-door', offset: 0.25, width: 0.8, pocket: 'end' },
      ],
    },
    {
      id: 'vl2-hall',
      name: 'Övre hall',
      type: 'hallway',
      floor: 2,
      x: 3.9,
      y: 0,
      width: 1.4,
      depth: 2.3,
      floorFinish: 'oak',
      openPlanSides: ['east'],
      openings: [{ id: 'vl2-op-3', side: 'north', type: 'window', offset: 0.25, width: 0.9, cover: 'roller' }],
    },
    {
      id: 'vl2-gallery',
      name: 'Läshörna',
      type: 'hallway',
      floor: 2,
      x: 5.3,
      y: 0.95,
      width: 4.3,
      depth: 1.35,
      floorFinish: 'oak',
      openSides: ['north'],
      openPlanSides: ['west'],
      openings: [{ id: 'vl2-op-4', side: 'east', type: 'window', offset: 0.25, width: 0.9, sill: 1.1, cover: 'roller' }],
    },
    {
      id: 'vl2-bed',
      name: 'Sovrum',
      type: 'master',
      floor: 2,
      x: 0,
      y: 2.3,
      width: 4.8,
      depth: 3.1,
      floorFinish: 'oak',
      openings: [
        { id: 'vl2-op-5', side: 'north', type: 'pocket-door', offset: 3.95, width: 0.8, pocket: 'start' },
        { id: 'vl2-op-6', side: 'south', type: 'sliding-door', offset: 2.1, width: 1.8, cover: 'slats', coverStack: 'start' },
        { id: 'vl2-op-7', side: 'west', type: 'window', offset: 2.05, width: 0.85, cover: 'roller' },
      ],
    },
    {
      id: 'vl2-office',
      name: 'Kontor / Gästrum',
      type: 'office',
      floor: 2,
      x: 4.8,
      y: 2.3,
      width: 4.8,
      depth: 3.1,
      floorFinish: 'oak',
      openings: [
        { id: 'vl2-op-8', side: 'north', type: 'pocket-door', offset: 0.6, width: 0.8, pocket: 'end' },
        { id: 'vl2-op-9', side: 'south', type: 'sliding-door', offset: 1.3, width: 1.8, cover: 'slats' },
        { id: 'vl2-op-10', side: 'east', type: 'window', offset: 0.7, width: 1.6, sill: 0.9, cover: 'roller' },
      ],
    },
  ],
  voids: [
    // Över trappans fot
    { id: 'vl2-void', label: 'Öppet ner', floor: 2, x: 8.65, y: 0, width: 0.95, depth: 0.95, openToRidge: true, glazing: 'windows' },
  ],
  staircases: [
    {
      id: 'vl-stair',
      // Öppen trappa längs norra ytterväggen, med fritt golv under
      x: 5.3,
      y: 0,
      width: 3.35,
      depth: 0.95,
      floating: true,
      shape: 'straight',
      startSide: 'east',
      glassRailingSide: 'south',
    },
  ],
  glassWalls: [
    { id: 'vl-glasvagg', label: 'Glasvägg', x: 5.2, y: 7.4, width: 3.8, facing: 'south', pocket: 'west', pocketWidth: 1.4, panels: 3, slats: true },
  ],
  skylights: [
    { id: 'vl-tf-bad', x: 0.5, y: 0.75, width: 0.94, depth: 1.1 },
    { id: 'vl-tf-trappa', x: 6.6, y: 0.75, width: 0.94, depth: 1.1 },
  ],
  solarPanels: [{ id: 'vl-sol', x: -0.35, y: 2.8, width: 10.3, depth: 3.0 }],
  mediaWalls: [
    { id: 'vl-tv', label: 'Tv-vägg', floor: 1, x: 9.46, y: 5.0, length: 2.3, facing: 'west', screenInches: 65, surround: false, seatDistance: 2.9 },
  ],
  terraces: [
    { id: 'vl-terrace', label: 'Altan', floor: 1, x: 0, y: 7.4, width: 9.6, depth: 3.8 },
    // Når 0,6 m utanför bottenvåningen och skuggar glasväggen när solen står högt
    { id: 'vl2-balcony', label: 'Balkong i söder', floor: 2, x: 0, y: 5.4, width: 9.6, depth: 2.6 },
  ],
  garden: {
    ...PLOT,
    areas: [
      { id: 'vl-tr-infart', kind: 'paving', label: 'Infart', x: -6.5, y: -9, width: 5.2, depth: 8.2 },
      { id: 'vl-tr-gang', kind: 'paving', x: -1.3, y: -3.9, width: 7.3, depth: 1.4 },
      { id: 'vl-tr-groventre', kind: 'deck', x: -1.4, y: 0.75, width: 1.4, depth: 1.3 },
      { id: 'vl-tr-eldplats', kind: 'gravel', label: 'Eldplats', x: 3.0, y: 12.8, width: 4.8, depth: 4.6 },
      { id: 'vl-tr-odling', kind: 'gravel', label: 'Odling', x: -6.1, y: 7.9, width: 3.4, depth: 5.8 },
      { id: 'vl-tr-rabatt-norr', kind: 'bed', planting: 'shrubs', x: 0.2, y: -1.2, width: 2.5, depth: 0.95 },
      { id: 'vl-tr-rabatt-ost', kind: 'bed', planting: 'flowers', x: 9.8, y: 0.2, width: 1.0, depth: 7.0 },
      { id: 'vl-tr-rabatt-vast', kind: 'bed', planting: 'grasses', x: -1.15, y: 2.6, width: 0.95, depth: 4.6 },
      { id: 'vl-tr-rabatt-altan', kind: 'bed', planting: 'lavender', x: 6.4, y: 11.3, width: 3.2, depth: 0.9 },
      { id: 'vl-tr-rabatt-altan-2', kind: 'bed', planting: 'lavender', x: 0, y: 11.3, width: 3.2, depth: 0.9 },
    ],
    furniture: placeFurniture(PLOT, GARDEN),
  },
};

export const LARKBACKEN: HouseProject = {
  ...HOUSE,
  rooms: furnish(HOUSE.rooms, ROOMS),
  terraces: furnish(HOUSE.terraces, TERRACES),
};
