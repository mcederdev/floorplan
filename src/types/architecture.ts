export type RoomType =
  | 'living'
  | 'kitchen'
  | 'dining'
  | 'bedroom'
  | 'master'
  | 'bathroom'
  | 'wc'
  | 'hallway'
  | 'laundry'
  | 'office'
  | 'storage'
  | 'sauna'
  | 'garage';

export type RoofType = 'gable' | 'shed' | 'flat' | 'hip';

export type FacadeMaterial =
  | 'black-timber'
  | 'falu-red'
  | 'plaster'
  | 'natural-wood';

export type FloorFinish = 'oak' | 'tile' | 'concrete' | 'pine' | 'stone';

export type WallSide = 'north' | 'south' | 'east' | 'west';

export type OpeningType = 'window' | 'door' | 'pocket-door' | 'sliding-door' | 'front-door' | 'arch';

export interface Opening {
  id: string;
  side: WallSide;
  type: OpeningType;
  /** Offset from left/top of wall in meters */
  offset: number;
  width: number;
  /** Windows: lower and upper edge above the floor in meters, otherwise the standard height */
  sill?: number;
  head?: number;
  /** Pocket doors: the end of the opening where the door slides into the wall, `start` is west or north */
  pocket?: 'start' | 'end';
  /** Windows and sliding doors: roller blind or vertical slats on the inside */
  cover?: 'roller' | 'slats';
  /** End where the slats are gathered, `start` is west or north. Keep that piece of wall free. */
  coverStack?: 'start' | 'end';
}

export type FurnishingKind =
  | 'worktop'
  | 'cabinet'
  | 'sink'
  | 'hob'
  | 'dishwasher'
  | 'wine-fridge'
  | 'fridge'
  | 'freezer'
  | 'oven-tower'
  | 'wall-cabinet'
  | 'cabinet-end'
  | 'tall-panel'
  | 'barstool'
  | 'dining-table'
  | 'sofa'
  | 'sofa-bed'
  | 'armchair'
  | 'coffee-table'
  | 'side-table'
  | 'pouf'
  | 'bench'
  | 'sideboard'
  | 'console'
  | 'bookcase'
  | 'library'
  | 'desk-screen'
  | 'desk'
  | 'desk-chair'
  | 'bed'
  | 'nightstand'
  | 'wardrobe'
  | 'open-wardrobe'
  | 'dresser'
  | 'toilet'
  | 'vanity'
  | 'shower'
  | 'bathtub'
  | 'corner-bath'
  | 'bath-shower'
  | 'shower-screen'
  | 'towel-rail'
  | 'sauna-bench'
  | 'sauna-heater'
  | 'bucket'
  | 'washer'
  | 'dryer'
  | 'heat-pump'
  | 'basket'
  | 'rug'
  | 'round-rug'
  | 'plant'
  | 'tree'
  | 'floor-lamp'
  | 'pendant'
  | 'picture'
  | 'mirror'
  | 'coat-rack'
  | 'curtain'
  | 'blind'
  | 'outdoor-sofa'
  | 'outdoor-chair'
  | 'lounger'
  | 'grill'
  | 'planter'
  | 'outdoor-kitchen'
  | 'parasol'
  | 'outdoor-shower'
  | 'pool-ladder'
  | 'fire-pit'
  | 'deck-step'
  | 'stepping-stones'
  | 'garden-light'
  | 'boulder'
  | 'car'
  | 'workbench'
  | 'tool-wall'
  | 'table-saw'
  | 'timber-rack'
  | 'dust-extractor'
  | 'storage-shelf'
  | 'bicycle'
  | 'tire-rack'
  | 'lawn-mower'
  | 'garden-tools'
  | 'hedge'
  | 'birch'
  | 'pine'
  | 'fruit-tree'
  | 'cherry'
  | 'maple';

/** A piece of furniture or decoration in a room or on a terrace */
export interface Furnishing {
  kind: FurnishingKind;
  /** Centre in meters from the north-west corner of the room */
  x: number;
  y: number;
  /** Direction the front faces: the foot of a bed, the seat of a sofa, the doors of a cabinet */
  facing: WallSide;
  /** Size along the front and from back to front; the standard size of the kind when left out */
  width?: number;
  depth?: number;
  /** Textile or picture colour as #rrggbb */
  color?: string;
}

export interface Room {
  id: string;
  name: string;
  type: RoomType;
  /** 1 = ground floor, 2 = upper floor */
  floor: 1 | 2;
  /** Coordinates in meters relative to plot origin (x=east, y=south) */
  x: number;
  y: number;
  width: number;
  depth: number;
  floorFinish: FloorFinish;
  openings: Opening[];
  /** Interior/gallery sides rendered with a balustrade railing instead of a solid wall */
  openSides?: WallSide[];
  /** Interior sides completely open with no wall or railing (open-plan layout) */
  openPlanSides?: WallSide[];
  /** Interior sides rendered as a floor-to-ceiling framed glass partition (e.g. sauna -> bathroom) */
  glassWallSides?: WallSide[];
  /** Replaces the standard furniture that the room type gets */
  furniture?: Furnishing[];
}

export interface FloorVoid {
  id: string;
  label: string;
  floor: 2;
  x: number;
  y: number;
  width: number;
  depth: number;
  /** True when the ceiling opens all the way up to the roof ridge (ryggåstak) */
  openToRidge?: boolean;
  /** Outer wall of the void: one tall glass front (default) or a row of smaller windows */
  glazing?: 'tall' | 'windows';
}

export interface Staircase {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  /** Optional staircase geometry ('u-turn' builds two flights + mid-landing) */
  shape?: 'straight' | 'u-turn' | 'spiral';
  /** Which end starts on Floor 1 going up toward Floor 2 */
  startSide: WallSide;
  /** Straight stairs: length of the opening in the upper floor, from the top step, when it is shorter than the stairs */
  wellLength?: number;
  /**
   * Straight stairs from the north or south: broad platforms at the foot, where the stairs turn into the room.
   * `depth` is the size of the top one past the foot, `tread` how far each lower one reaches outside the one above.
   */
  platforms?: { turn: 'west' | 'east'; count: number; depth: number; tread: number };
  /** Straight stairs from the north or south: three turning steps at the foot, `depth` deep past it */
  winders?: { turn: 'west' | 'east'; depth: number };
  /** Treads fixed in the wall, without stringers */
  floating?: boolean;
  /** Railings on both sides, for stairs that stand free in a room */
  railings?: 'both';
  /** U-turn stairs: the half with the first flight, otherwise east from the north and west from the south */
  firstFlight?: 'west' | 'east';
  /** Exposed side that receives a sloping glass balustrade railing */
  glassRailingSide?: WallSide;
}

export interface Fireplace {
  id: string;
  label: string;
  floor: 1 | 2;
  /** Hearth plate footprint (x=west edge, y=north edge), flush with the inner wall faces */
  x: number;
  y: number;
  width: number;
  depth: number;
  /** Room corner the stove is tucked into; the fire door faces diagonally out from it */
  corner: 'north-east' | 'north-west' | 'south-east' | 'south-west';
}

/** Windowless wall with a wall-mounted TV, its sound system and a sofa facing it */
export interface MediaWall {
  id: string;
  label: string;
  floor: 1 | 2;
  /** Middle of the wall face the TV hangs on */
  x: number;
  y: number;
  length: number;
  /** Direction the screen faces */
  facing: WallSide;
  /** Screen diagonal in inches */
  screenInches: number;
  /** Front, rear and bass speakers around the sofa (5.1), otherwise a soundbar on the wall under the TV */
  surround: boolean;
  /** Meters from the screen to the middle of the sofa */
  seatDistance: number;
}

/**
 * Ground-floor facade of sliding glass panels that all disappear into a pocket in the wall. Two of them with a
 * narrow gap between them get a load-bearing pillar there.
 */
export interface GlassWall {
  id: string;
  label: string;
  /** West end of the glass and the wall line it stands in */
  x: number;
  y: number;
  width: number;
  /** Direction the facade faces */
  facing: 'north' | 'south';
  /** End of the glass where the panels slide into the wall */
  pocket: 'west' | 'east';
  pocketWidth: number;
  panels: number;
  /** Vertical slats on the inside, gathered in front of a pocket. Walls beside the same pillar share one row. */
  slats?: boolean;
}

/** Roof window, given as its outline seen from above */
export interface Skylight {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
}

/** Rectangle on one roof slope, seen from above, that is filled with solar panels */
export interface SolarGroup {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  /** Panels stand with their short side along the eaves */
  portrait?: boolean;
}

/** Dormer with a gable of its own (`takkupa`), on the north or south slope of a gable roof */
export interface Dormer {
  id: string;
  /** West edge of the front, measured to the outside of the walls */
  x: number;
  /** Line of the front wall, measured to its outside */
  y: number;
  width: number;
  facing: 'north' | 'south';
  /** Slope of its own roof, steeper than the main roof */
  pitchDeg: number;
}

/** Straight stairs with a landing at the top, along one end of a terrace on the upper floor */
export interface TerraceStairs {
  /** North-west corner, from the north-west corner of the terrace */
  x: number;
  y: number;
  width: number;
  /** Landing and steps together */
  depth: number;
  /** End of the terrace that the landing leads to */
  side: 'west' | 'east';
  /** Which way you walk down */
  down: 'north' | 'south';
}

export interface Terrace {
  id: string;
  label: string;
  floor?: 1 | 2;
  x: number;
  y: number;
  width: number;
  depth: number;
  hasPergola?: boolean;
  hasJacuzzi?: boolean;
  /** End of the terrace where the jacuzzi stands, west unless it says otherwise */
  jacuzziEnd?: 'west' | 'east';
  /** Outdoor stairs from an upper terrace down to the garden */
  stairs?: TerraceStairs;
  furniture?: Furnishing[];
}

/** Part of the garden with its own surface; decks and pools are level with the terrace */
export interface GardenArea {
  id: string;
  kind: 'deck' | 'pool' | 'gravel' | 'bed' | 'paving' | 'carport';
  label?: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  /** Plants in a bed */
  planting?: 'grasses' | 'lavender' | 'flowers' | 'shrubs';
  /** Carport: the side the cars drive in from */
  facing?: 'north' | 'south';
  /** Carport: the long side closed with slats; the other one is open towards the house */
  screen?: 'west' | 'east';
  /** Carport: depth of the closed room at the back, and what it is called */
  storage?: number;
  storageLabel?: string;
  /** Carport: width of a storeroom beside the workshop, along the closed long side */
  storeroom?: number;
  /** Carport: width of a closed garage in place of the parking along the closed long side */
  garage?: number;
  /** Carport: solar panels over the whole roof instead of sedum */
  solar?: boolean;
}

/** Child-safe glass fence: a straight line, so either `width` or `depth` is 0 */
export interface GardenFence {
  id: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  /** Self-closing gates; `offset` runs from the west or north end */
  gates?: { offset: number; width: number }[];
}

/** Outdoor sun shading that can be drawn over the glass */
export interface SunShading {
  /** Screens in front of the sliding glass walls */
  glassWalls?: boolean;
  /** Screens on the skylights that slope towards the sun */
  skylights?: boolean;
  /** Awning under the rafters of the pergola */
  pergola?: boolean;
}

/** The plot around the house: lawn, areas on it and what stands there */
export interface Garden {
  x: number;
  y: number;
  width: number;
  depth: number;
  areas: GardenArea[];
  fences?: GardenFence[];
  /** Trees, outdoor furniture and lights, from the north-west corner of the plot */
  furniture?: Furnishing[];
}

export interface HouseProject {
  id: string;
  name: string;
  style: string;
  description: string;
  roofType: RoofType;
  roofPitchDeg: number;
  ceilingHeight: number;
  facadeMaterial: FacadeMaterial;
  roofColor: string;
  trimColor: string;
  rooms: Room[];
  terraces: Terrace[];
  garden?: Garden;
  voids?: FloorVoid[];
  staircases?: Staircase[];
  fireplaces?: Fireplace[];
  mediaWalls?: MediaWall[];
  glassWalls?: GlassWall[];
  skylights?: Skylight[];
  dormers?: Dormer[];
  solarPanels?: SolarGroup[];
  shading?: SunShading;
  updatedAt: string;
}

export interface ArchitectMessage {
  id: string;
  role: 'user' | 'architect';
  content: string;
  timestamp: string;
  didUpdatePlan?: boolean;
}

export interface ArchitectResponsePayload {
  reply: string;
  suggestedPrompts: string[];
  project?: HouseProject;
}

export type ActiveTab = 'plan' | 'model3d' | 'elevation' | 'schedule';
export type SunPreset = 'morning' | 'noon' | 'golden' | 'dusk';
export type CameraPreset = 'overview' | 'entrance' | 'garden' | 'top' | 'living' | 'media' | 'gallery' | 'glass' | 'pool' | 'plot' | 'carport' | 'workshop';
export type BuildStandard = 'bas' | 'standard' | 'architect';

export const ROOM_TYPE_LABELS: Record<RoomType, string> = {
  living: 'Vardagsrum',
  kitchen: 'Kök',
  dining: 'Matplats',
  bedroom: 'Sovrum',
  master: 'Föräldrasovrum',
  bathroom: 'Badrum',
  wc: 'Gäst-WC',
  hallway: 'Hall / Entré',
  laundry: 'Tvättstuga',
  office: 'Kontor',
  storage: 'Förråd / Klädkammare',
  sauna: 'Bastu',
  garage: 'Garage',
};

export const FLOOR_FINISH_LABELS: Record<FloorFinish, string> = {
  oak: 'Ekparkett',
  tile: 'Klinker',
  concrete: 'Slipbetong',
  pine: 'Furuplank',
  stone: 'Kalksten',
};

export const FACADE_META: Record<
  FacadeMaterial,
  { label: string; hex: string; secondaryHex: string; description: string }
> = {
  'black-timber': {
    label: 'Svart träpanel',
    hex: '#282B30',
    secondaryHex: '#1D2024',
    description: 'Stående järnvitriol/tjärsvart granpanel',
  },
  'falu-red': {
    label: 'Falu rödfärg',
    hex: '#8C2F26',
    secondaryHex: '#73241C',
    description: 'Klassisk svensk slamfärg med vita knutar',
  },
  plaster: {
    label: 'Varm puts',
    hex: '#E6E2DA',
    secondaryHex: '#D5D0C6',
    description: 'Slät kalkputs i bruten stennyans',
  },
  'natural-wood': {
    label: 'Naturträ (lärk)',
    hex: '#B38D63',
    secondaryHex: '#9C7850',
    description: 'Obehandlad sibirisk lärk som grånar vackert',
  },
};

export const ROOF_TYPE_LABELS: Record<RoofType, string> = {
  gable: 'Sadeltak',
  shed: 'Pulpettak',
  flat: 'Platt tak',
  hip: 'Valmat tak',
};

export const WALL_SIDE_LABELS: Record<WallSide, string> = {
  north: 'Norr',
  south: 'Söder',
  east: 'Öster',
  west: 'Väster',
};

export const OPENING_TYPE_LABELS: Record<OpeningType, string> = {
  window: 'Fönster',
  door: 'Innerdörr',
  'pocket-door': 'Skjutdörr i vägg',
  'sliding-door': 'Skjutdörr (altan)',
  'front-door': 'Ytterdörr',
  arch: 'Öppet valv',
};
