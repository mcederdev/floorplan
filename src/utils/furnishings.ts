import type { Furnishing, FurnishingKind, Room, WallSide } from '../types/architecture';

interface FurnishingSpec {
  label: string;
  /** Standard size in meters: width along the front, depth from back to front */
  width: number;
  depth: number;
  /** Where the piece sits, which also decides the drawing order in the plan */
  layer: 'rug' | 'floor' | 'wall' | 'ceiling';
}

export const FURNISHINGS: Record<FurnishingKind, FurnishingSpec> = {
  // Kitchen. The cabinets stand under a separate worktop, all 0.6 m deep with their fronts in line.
  worktop: { label: 'Bänkskiva', width: 2.4, depth: 0.62, layer: 'floor' },
  cabinet: { label: 'Underskåp', width: 0.6, depth: 0.6, layer: 'floor' },
  sink: { label: 'Diskho', width: 0.8, depth: 0.6, layer: 'floor' },
  hob: { label: 'Spis med ugn', width: 0.8, depth: 0.6, layer: 'floor' },
  dishwasher: { label: 'Diskmaskin', width: 0.6, depth: 0.6, layer: 'floor' },
  'wine-fridge': { label: 'Vinkyl', width: 0.6, depth: 0.6, layer: 'floor' },
  fridge: { label: 'Kyl', width: 0.6, depth: 0.6, layer: 'floor' },
  freezer: { label: 'Frys', width: 0.6, depth: 0.6, layer: 'floor' },
  'oven-tower': { label: 'Ugn och mikro', width: 0.6, depth: 0.6, layer: 'floor' },
  'wall-cabinet': { label: 'Väggskåp', width: 0.9, depth: 0.35, layer: 'wall' },
  'cabinet-end': { label: 'Passbit', width: 0.06, depth: 0.6, layer: 'floor' },
  'tall-panel': { label: 'Täcksida', width: 0.06, depth: 0.6, layer: 'floor' },
  barstool: { label: 'Barstol', width: 0.42, depth: 0.42, layer: 'floor' },
  'dining-table': { label: 'Matbord med stolar', width: 2.2, depth: 0.95, layer: 'floor' },
  // Living areas
  sofa: { label: 'Soffa', width: 2.2, depth: 0.95, layer: 'floor' },
  'sofa-bed': { label: 'Bäddsoffa', width: 2.0, depth: 0.95, layer: 'floor' },
  armchair: { label: 'Fåtölj', width: 0.8, depth: 0.82, layer: 'floor' },
  'coffee-table': { label: 'Soffbord', width: 1.1, depth: 0.6, layer: 'floor' },
  'side-table': { label: 'Sidobord', width: 0.42, depth: 0.42, layer: 'floor' },
  pouf: { label: 'Puff', width: 0.5, depth: 0.5, layer: 'floor' },
  bench: { label: 'Bänk', width: 1.3, depth: 0.4, layer: 'floor' },
  sideboard: { label: 'Skänk', width: 1.6, depth: 0.42, layer: 'floor' },
  console: { label: 'Avlastningsbord', width: 1.1, depth: 0.3, layer: 'floor' },
  bookcase: { label: 'Bokhylla', width: 1.2, depth: 0.34, layer: 'floor' },
  library: { label: 'Bokhylla till tak med rullstege', width: 3.2, depth: 0.36, layer: 'floor' },
  desk: { label: 'Skrivbord', width: 1.4, depth: 0.6, layer: 'floor' },
  // Stands between two desks that face each other
  'desk-screen': { label: 'Akustikskärm', width: 1.4, depth: 0.05, layer: 'floor' },
  'desk-chair': { label: 'Skrivbordsstol', width: 0.55, depth: 0.55, layer: 'floor' },
  // Bedrooms
  bed: { label: 'Säng', width: 1.6, depth: 2.08, layer: 'floor' },
  nightstand: { label: 'Sängbord', width: 0.45, depth: 0.4, layer: 'floor' },
  wardrobe: { label: 'Garderob', width: 1.2, depth: 0.6, layer: 'floor' },
  'open-wardrobe': { label: 'Öppen garderob', width: 1.8, depth: 0.56, layer: 'floor' },
  dresser: { label: 'Byrå', width: 1.2, depth: 0.45, layer: 'floor' },
  // Bathroom, sauna and laundry
  toilet: { label: 'Toalett', width: 0.38, depth: 0.62, layer: 'floor' },
  vanity: { label: 'Kommod med spegel', width: 1.0, depth: 0.48, layer: 'floor' },
  shower: { label: 'Dusch', width: 0.9, depth: 0.9, layer: 'floor' },
  bathtub: { label: 'Badkar', width: 1.7, depth: 0.7, layer: 'floor' },
  // Stands in the corner to the back and left, seen from behind
  'corner-bath': { label: 'Hörnbadkar för två', width: 1.5, depth: 1.5, layer: 'floor' },
  // Stand at the short end and along the front edge of a bathtub
  'bath-shower': { label: 'Takdusch och handdusch', width: 0.5, depth: 0.5, layer: 'ceiling' },
  'shower-screen': { label: 'Duschvägg på badkar', width: 0.85, depth: 0.03, layer: 'ceiling' },
  'towel-rail': { label: 'Handdukstork', width: 0.55, depth: 0.12, layer: 'wall' },
  'sauna-bench': { label: 'Bastulavar', width: 1.9, depth: 1.1, layer: 'floor' },
  'sauna-heater': { label: 'Bastuaggregat', width: 0.5, depth: 0.45, layer: 'floor' },
  bucket: { label: 'Stäva', width: 0.28, depth: 0.28, layer: 'floor' },
  washer: { label: 'Tvättmaskin', width: 0.6, depth: 0.6, layer: 'floor' },
  dryer: { label: 'Torktumlare', width: 0.6, depth: 0.6, layer: 'floor' },
  'heat-pump': { label: 'Värmepump', width: 0.6, depth: 0.62, layer: 'floor' },
  basket: { label: 'Korg', width: 0.42, depth: 0.42, layer: 'floor' },
  // Decoration
  rug: { label: 'Matta', width: 2.0, depth: 1.4, layer: 'rug' },
  'round-rug': { label: 'Rund matta', width: 1.6, depth: 1.6, layer: 'rug' },
  plant: { label: 'Krukväxt', width: 0.4, depth: 0.4, layer: 'floor' },
  tree: { label: 'Stor växt', width: 0.6, depth: 0.6, layer: 'floor' },
  'floor-lamp': { label: 'Golvlampa', width: 0.36, depth: 0.36, layer: 'floor' },
  pendant: { label: 'Taklampa', width: 0.45, depth: 0.45, layer: 'ceiling' },
  picture: { label: 'Tavla', width: 0.7, depth: 0.04, layer: 'wall' },
  mirror: { label: 'Spegel', width: 0.6, depth: 0.04, layer: 'wall' },
  'coat-rack': { label: 'Klädkrokar', width: 1.0, depth: 0.22, layer: 'wall' },
  curtain: { label: 'Gardiner', width: 2.0, depth: 0.12, layer: 'wall' },
  blind: { label: 'Rullgardin', width: 1.2, depth: 0.08, layer: 'wall' },
  // Outdoors
  'outdoor-sofa': { label: 'Utesoffa', width: 2.2, depth: 0.85, layer: 'floor' },
  'outdoor-chair': { label: 'Utefåtölj', width: 0.75, depth: 0.78, layer: 'floor' },
  lounger: { label: 'Solstol', width: 0.68, depth: 1.85, layer: 'floor' },
  grill: { label: 'Grill', width: 1.2, depth: 0.6, layer: 'floor' },
  planter: { label: 'Odlingslåda', width: 0.9, depth: 0.4, layer: 'floor' },
  'outdoor-kitchen': { label: 'Utekök med grill', width: 3.2, depth: 0.7, layer: 'floor' },
  parasol: { label: 'Parasoll', width: 2.8, depth: 2.8, layer: 'ceiling' },
  'outdoor-shower': { label: 'Utedusch', width: 0.9, depth: 0.9, layer: 'floor' },
  'pool-ladder': { label: 'Poolstege', width: 0.55, depth: 0.7, layer: 'floor' },
  'fire-pit': { label: 'Eldstad', width: 1.1, depth: 1.1, layer: 'floor' },
  'deck-step': { label: 'Trappsteg', width: 1.6, depth: 0.42, layer: 'rug' },
  'stepping-stones': { label: 'Gångstenar', width: 0.6, depth: 3, layer: 'rug' },
  'garden-light': { label: 'Trädgårdslampa', width: 0.16, depth: 0.16, layer: 'floor' },
  boulder: { label: 'Stenblock', width: 0.8, depth: 0.8, layer: 'floor' },
  car: { label: 'Bil', width: 1.86, depth: 4.6, layer: 'floor' },
  workbench: { label: 'Arbetsbänk', width: 2.4, depth: 0.7, layer: 'floor' },
  'tool-wall': { label: 'Verktygstavla', width: 2.0, depth: 0.14, layer: 'wall' },
  'table-saw': { label: 'Bordsåg', width: 1.3, depth: 0.85, layer: 'floor' },
  'timber-rack': { label: 'Virkesställ', width: 3.0, depth: 0.5, layer: 'floor' },
  'dust-extractor': { label: 'Spånsug', width: 0.6, depth: 0.6, layer: 'floor' },
  'storage-shelf': { label: 'Förrådshylla', width: 1.8, depth: 0.5, layer: 'floor' },
  bicycle: { label: 'Cykel', width: 0.5, depth: 1.75, layer: 'floor' },
  'tire-rack': { label: 'Däckhylla', width: 1.7, depth: 0.4, layer: 'wall' },
  'lawn-mower': { label: 'Gräsklippare', width: 0.5, depth: 0.9, layer: 'floor' },
  'garden-tools': { label: 'Trädgårdsredskap', width: 1.2, depth: 0.14, layer: 'wall' },
  hedge: { label: 'Häck', width: 4, depth: 0.7, layer: 'floor' },
  birch: { label: 'Björk', width: 3.6, depth: 3.6, layer: 'ceiling' },
  pine: { label: 'Gran', width: 3.4, depth: 3.4, layer: 'ceiling' },
  'fruit-tree': { label: 'Äppelträd', width: 3.2, depth: 3.2, layer: 'ceiling' },
  cherry: { label: 'Körsbärsträd', width: 3.6, depth: 3.6, layer: 'ceiling' },
  maple: { label: 'Japansk lönn', width: 2, depth: 2, layer: 'ceiling' },
};

const LAYERS: FurnishingSpec['layer'][] = ['rug', 'floor', 'wall', 'ceiling'];

/** A piece with its size filled in and its centre in project coordinates */
export interface PlacedFurnishing extends Furnishing {
  width: number;
  depth: number;
}

/** Size along x and y once the piece has been turned */
export function getFootprint(item: Pick<PlacedFurnishing, 'width' | 'depth' | 'facing'>) {
  const turned = item.facing === 'east' || item.facing === 'west';
  return { w: turned ? item.depth : item.width, d: turned ? item.width : item.depth };
}

/** Lamps, trees and the like are as deep as they are wide. Cabinets keep their depth whatever their width. */
const ROUND = new Set<FurnishingKind>([
  'side-table', 'pendant', 'floor-lamp', 'barstool', 'basket', 'pouf', 'plant', 'tree', 'parasol',
  'fire-pit', 'boulder', 'garden-light', 'birch', 'pine', 'fruit-tree', 'cherry', 'maple',
]);

type Area = Pick<Room, 'x' | 'y' | 'width' | 'depth'> & { furniture?: Furnishing[] };

/** The furniture of a room or terrace, bottom layer first. Pieces outside its edges are left out. */
export function getFurnishings(area: Area): PlacedFurnishing[] {
  return (area.furniture ?? [])
    .filter((f) => f.x > 0 && f.y > 0 && f.x < area.width && f.y < area.depth)
    .map((f) => ({
      ...f,
      x: area.x + f.x,
      y: area.y + f.y,
      width: f.width ?? FURNISHINGS[f.kind].width,
      depth: f.depth ?? (ROUND.has(f.kind) ? f.width : undefined) ?? FURNISHINGS[f.kind].depth,
    }))
    .sort((a, b) => LAYERS.indexOf(FURNISHINGS[a.kind].layer) - LAYERS.indexOf(FURNISHINGS[b.kind].layer));
}

/** Rolling ladder of a `library`, seen from the middle of the shelves with their front towards +y */
export function getLadder(item: Pick<PlacedFurnishing, 'width' | 'depth'>) {
  const width = 0.46;
  return { x: item.width / 2 - width / 2 - 0.35, width, front: item.depth / 2, reach: 0.72 };
}

/** Seats at a dining table: as many as fit along the sides, and one at each end of long tables */
export function getSeats(width: number) {
  return { perSide: Math.max(1, Math.floor(width / 0.66)), ends: width >= 2.6 };
}

const mm = (n: number) => Number(n.toFixed(3));

/** Pieces against the east and south walls follow when the room gets another size */
export function resizeFurniture(
  furniture: Furnishing[] | undefined,
  from: Pick<Room, 'width' | 'depth'>,
  to: Pick<Room, 'width' | 'depth'>
): Furnishing[] | undefined {
  if (!furniture || (from.width === to.width && from.depth === to.depth)) return furniture;
  return furniture.map((f) => {
    const { w, d } = getFootprint({
      width: f.width ?? FURNISHINGS[f.kind].width,
      depth: f.depth ?? FURNISHINGS[f.kind].depth,
      facing: f.facing,
    });
    const atEast = f.x - w / 2 > 0.3 && from.width - f.x - w / 2 < 0.3;
    const atSouth = f.y - d / 2 > 0.3 && from.depth - f.y - d / 2 < 0.3;
    return {
      ...f,
      x: atEast ? mm(f.x + to.width - from.width) : f.x,
      y: atSouth ? mm(f.y + to.depth - from.depth) : f.y,
    };
  });
}

/** Mirrors the furniture inside a room or terrace that is flipped along x or y */
export function flipFurniture(area: Area, axis: 'x' | 'y'): Furnishing[] | undefined {
  const swap: Record<WallSide, WallSide> =
    axis === 'x'
      ? { north: 'north', south: 'south', east: 'west', west: 'east' }
      : { north: 'south', south: 'north', east: 'east', west: 'west' };
  // A corner bath is not alike on both sides, so it turns to stay in its corner
  const corner: Record<WallSide, WallSide> =
    axis === 'x'
      ? { south: 'west', west: 'south', east: 'north', north: 'east' }
      : { south: 'east', east: 'south', west: 'north', north: 'west' };
  return area.furniture?.map((f) => ({
    ...f,
    x: axis === 'x' ? mm(area.width - f.x) : f.x,
    y: axis === 'y' ? mm(area.depth - f.y) : f.y,
    facing: (f.kind === 'corner-bath' ? corner : swap)[f.facing],
  }));
}
