import type { PlacedFurnishing } from './furnishings';

/** Something in the house that can be operated, besides the doors */
export interface Thing {
  /** Tells apart several things in one piece of furniture */
  key: string;
  /** What the button says in each state, in the order the states come */
  actions: string[];
  /** Lower and upper edge of what you look at or tap, above the floor */
  z0: number;
  z1: number;
  /** Lamps and curtains also follow the switches for the whole house */
  group?: 'lamp' | 'cover';
  /** State from the start, 0 unless it says otherwise */
  start?: number;
  /** Size in the plan when it is not the size of the furniture */
  width?: number;
  depth?: number;
}

const PREFIX = 'sak:';
export const isThingId = (id: string) => id.startsWith(PREFIX);

/** `level` is what the furniture stands on: a floor, a terrace or the garden */
export const getThingId = (level: string, f: PlacedFurnishing, key: string) =>
  `${PREFIX}${level}:${f.kind}:${f.x.toFixed(2)}:${f.y.toFixed(2)}:${key}`;
export const getNamedThingId = (name: string) => `${PREFIX}${name}`;

export const getRoomLevel = (floor: 1 | 2) => `plan-${floor}`;
export const GARDEN_LEVEL = 'tomt';

/** Position between 0 and 1 of a state: things with three states stop halfway */
export const getStateValue = (thing: Pick<Thing, 'actions'>, state: number) => state / (thing.actions.length - 1);
export const getStateOf = (thing: Pick<Thing, 'actions'>, value: number) =>
  Math.round(value * (thing.actions.length - 1));
export const getNextValue = (thing: Pick<Thing, 'actions'>, value: number) =>
  getStateValue(thing, (getStateOf(thing, value) + 1) % thing.actions.length);

export const LAMP_ACTIONS = ['Tänd lampan', 'Släck lampan'];

/** Height of a ceiling lamp above the floor. Long ones hang low over a table. */
export function getPendantHeight(width: number, ceiling: number): number {
  if (width > 1) return 1.62;
  return ceiling < 2.9 ? 1.95 : Math.min(ceiling - 0.8, 2.5);
}

const lamp = (z0: number, z1: number, more: Partial<Thing> = {}): Thing => ({
  key: 'lampa',
  actions: LAMP_ACTIONS,
  group: 'lamp',
  z0,
  z1,
  ...more,
});
const hatch = (name: string, z0: number, z1: number, key = 'lucka'): Thing => ({
  key,
  actions: [`Öppna ${name}`, `Stäng ${name}`],
  z0,
  z1,
});

/** How far a sofa bed reaches out from its front edge when it is unfolded */
export const SOFA_BED_REACH = 1.05;

/** What can be operated in a piece of furniture. The moving parts are in `furnishings3d.ts`, under the same keys. */
export function getThings(f: PlacedFurnishing, ceiling: number): Thing[] {
  switch (f.kind) {
    case 'pendant': {
      const y = getPendantHeight(f.width, ceiling);
      return [lamp(y - 0.25, y + 0.25, { width: Math.max(0.4, f.width), depth: 0.4 })];
    }
    case 'floor-lamp':
      return [lamp(0.9, 1.7)];
    case 'nightstand':
      return [lamp(0.5, 0.9)];
    case 'desk':
      return [lamp(0.75, 1.3, { actions: ['Tänd skrivbordslampan', 'Släck skrivbordslampan'] })];
    case 'sideboard':
    case 'dresser':
      return [lamp(0.75, 1.35)];
    case 'vanity':
      return [lamp(1.25, 2, { actions: ['Tänd spegelbelysningen', 'Släck spegelbelysningen'] })];
    case 'wall-cabinet':
      return [lamp(1.4, 2.18, { actions: ['Tänd bänkbelysningen', 'Släck bänkbelysningen'] })];
    case 'open-wardrobe':
      return [lamp(0.8, 2.2, { actions: ['Tänd garderobsbelysningen', 'Släck garderobsbelysningen'] })];
    case 'garden-light':
      return [lamp(0, 0.7, { width: 0.4, depth: 0.4 })];
    case 'deck-step':
      return [lamp(0, 0.25, { actions: ['Tänd trappbelysningen', 'Släck trappbelysningen'] })];
    case 'fire-pit':
      return [{ key: 'eld', actions: ['Tänd elden', 'Släck elden'], z0: 0, z1: 1, start: 1 }];
    case 'curtain':
      return [{ key: 'gardin', actions: ['Dra för gardinerna', 'Dra ifrån gardinerna'], group: 'cover', z0: 0.3, z1: 2.4 }];
    case 'blind':
      return [{ key: 'gardin', actions: ['Rulla ner gardinen', 'Rulla upp gardinen'], group: 'cover', z0: 0.9, z1: 2.4 }];
    case 'sofa-bed':
      return [{ key: 'badd', actions: ['Bädda ut soffan', 'Fäll ihop soffan'], z0: 0, z1: 0.95 }];
    case 'fridge':
      return [hatch('kylen', 0.1, 2.18)];
    case 'freezer':
      return [hatch('frysen', 0.1, 2.18)];
    case 'oven-tower':
      return [hatch('ugnen', 0.6, 1.3, 'ugn'), hatch('mikron', 1.3, 1.8, 'mikro')];
    case 'dishwasher':
      return [hatch('diskmaskinen', 0.1, 0.95)];
    case 'washer':
      return [hatch('tvättmaskinen', 0, 0.95)];
    case 'dryer':
      return [hatch('torktumlaren', 0, 0.95)];
    case 'wardrobe':
      return [hatch('garderoben', 0, 2.25)];
    case 'bathtub':
    case 'corner-bath':
      return [{ key: 'vatten', actions: ['Tappa upp ett bad', 'Töm badkaret'], z0: 0, z1: 0.75 }];
    case 'shower':
    case 'bath-shower':
      return [{ key: 'vatten', actions: ['Sätt på duschen', 'Stäng av duschen'], z0: 0.9, z1: 2.2 }];
    default:
      return [];
  }
}
