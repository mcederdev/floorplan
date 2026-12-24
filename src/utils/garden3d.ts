import * as THREE from 'three';
import { buildFences } from './fence3d';
import type { Garden, GardenArea } from '../types/architecture';
import { getFurnishings, type PlacedFurnishing } from './furnishings';
import { buildFurnishings } from './furnishings3d';
import { GARDEN_LEVEL } from './things';
import { addPaving, buildCarport, type CarportMaterials } from './carport3d';
import { getBedPlants, isPoolInDeck } from './garden';
import type { PlanRect } from './geometry';
import { mergePieces, noise, Piece } from './piece3d';
import { addBedPlant, addTree } from './plants3d';

const POOL_DEPTH = 1.45;
/** Name of the water material, which glows from the pool lights after dark */
export const POOL_WATER = 'pool-water';

function rectPath<T extends THREE.Path>(path: T, r: PlanRect): T {
  path.moveTo(r.x, -r.y);
  path.lineTo(r.x + r.width, -r.y);
  path.lineTo(r.x + r.width, -r.y - r.depth);
  path.lineTo(r.x, -r.y - r.depth);
  path.closePath();
  return path;
}

const overlaps = (a: PlanRect, b: PlanRect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.depth && b.y < a.y + a.depth;

/**
 * Deck with pools cut out of it. The boards follow the plan and not the edges of each deck, so
 * decks that meet look like one floor.
 */
export function buildDeck(rect: PlanRect, height: number, pools: PlanRect[], material: THREE.Material): THREE.Mesh {
  const shape = rectPath(new THREE.Shape(), rect);
  for (const pool of pools) if (overlaps(pool, rect)) shape.holes.push(rectPath(new THREE.Path(), pool));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: height, bevelEnabled: false });
  geometry.rotateX(-Math.PI / 2);
  const deck = new THREE.Mesh(geometry, material);
  deck.castShadow = true;
  deck.receiveShadow = true;
  return deck;
}

/** Lawn out to the horizon, with holes for the pools */
export function buildGround(radius: number, pools: PlanRect[]): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius, 0, Math.PI * 2, false);
  for (const pool of pools) shape.holes.push(rectPath(new THREE.Path(), pool));
  const geometry = new THREE.ShapeGeometry(shape, 48);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / (radius * 2) + 0.5, uv.getY(i) / (radius * 2) + 0.5);
  }
  return geometry;
}

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D) => void, metres: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1 / metres, 1 / metres);
  texture.anisotropy = 4;
  return texture;
}

const createMosaic = () =>
  canvasTexture(
    256,
    (ctx) => {
      ctx.fillStyle = '#CFEDEE';
      ctx.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 16; x++) {
        for (let y = 0; y < 16; y++) {
          ctx.fillStyle = ['#5FBFCB', '#6FCAD3', '#55B3C2', '#86D5DA'][Math.floor(noise(x, y) * 4)];
          ctx.fillRect(x * 16 + 1, y * 16 + 1, 14, 14);
        }
      }
    },
    0.8
  );

/** Net of light on the surface of the water, repeating without seams */
const createRipples = () =>
  canvasTexture(
    256,
    (ctx) => {
      const image = ctx.createImageData(256, 256);
      const points = Array.from({ length: 22 }, (_, i) => [noise(i, 1) * 256, noise(i, 2) * 256]);
      const wrap = (d: number) => Math.min(Math.abs(d), 256 - Math.abs(d));
      for (let y = 0; y < 256; y++) {
        for (let x = 0; x < 256; x++) {
          let near = 1e9;
          let next = 1e9;
          for (const [px, py] of points) {
            const d = Math.hypot(wrap(px - x), wrap(py - y));
            if (d < near) {
              next = near;
              near = d;
            } else if (d < next) next = d;
          }
          const light = Math.max(0, 1 - (next - near) / 9) ** 2;
          image.data.set([38 + light * 170, 150 + light * 95, 176 + light * 74, 255], (y * 256 + x) * 4);
        }
      }
      ctx.putImageData(image, 0, 0);
    },
    3.2
  );

function buildPool(pool: GardenArea, edge: number, inDeck: boolean): THREE.Group {
  const group = new THREE.Group();
  const cx = pool.x + pool.width / 2;
  const cz = pool.y + pool.depth / 2;
  const waterY = edge - 0.1;
  const floorY = edge - POOL_DEPTH;
  const tiles = new THREE.MeshStandardMaterial({ map: createMosaic(), roughness: 0.35 });
  const plane = (w: number, h: number, material: THREE.Material) => {
    const geometry = new THREE.PlaneGeometry(w, h);
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const floor = plane(pool.width, pool.depth, tiles);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(cx, floorY, cz);
  for (const s of [-1, 1]) {
    const long = plane(pool.width, POOL_DEPTH, tiles);
    long.position.set(cx, floorY + POOL_DEPTH / 2, cz + (s * pool.depth) / 2);
    long.rotation.y = s > 0 ? Math.PI : 0;
    const short = plane(pool.depth, POOL_DEPTH, tiles);
    short.position.set(cx + (s * pool.width) / 2, floorY + POOL_DEPTH / 2, cz);
    short.rotation.y = (-s * Math.PI) / 2;
  }

  const p = new Piece();
  // Wide steps along the west end, one below the other
  for (let i = 0; i < 4; i++) {
    const top = waterY - 0.2 - i * 0.28;
    p.box('#8FD4DA', [0.34, top - floorY, pool.depth - 0.02], [-pool.width / 2 + 0.17 + i * 0.34, (top + floorY) / 2, 0]);
  }
  // Stone edge around the water, level with the deck
  const rim = 0.32;
  const rimY = edge + (inDeck ? 0.004 : 0.02);
  const stone = '#B5AC9D';
  for (const s of [-1, 1]) {
    p.box(stone, [pool.width + rim * 2, 0.05, rim], [0, rimY - 0.01, s * (pool.depth / 2 + rim / 2 - 0.03)]);
    p.box(stone, [rim, 0.05, pool.depth - 0.06], [s * (pool.width / 2 + rim / 2 - 0.03), rimY - 0.01, 0]);
  }
  // Lights under water in the long wall towards the house
  const lights = Math.max(2, Math.round(pool.width / 2.6));
  for (let i = 0; i < lights; i++) {
    const x = -pool.width / 2 + (pool.width * (i + 0.5)) / lights;
    for (const s of [-1, 1]) {
      p.tube('#FFF6DC', 0.09, 0.09, 0.02, [x, waterY - 0.55, s * (pool.depth / 2 - 0.012)], 'glow', [Math.PI / 2, 0, 0]);
    }
  }
  group.add(mergePieces([{ piece: p, place: new THREE.Matrix4().setPosition(cx, 0, cz) }]));

  const water = plane(
    pool.width,
    pool.depth,
    new THREE.MeshPhysicalMaterial({
      name: POOL_WATER,
      map: createRipples(),
      emissive: 0x1c9db5,
      emissiveIntensity: 0,
      transparent: true,
      opacity: 0.62,
      roughness: 0.06,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      depthWrite: false,
    })
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(cx, waterY, cz);
  return group;
}

const TREES = ['birch', 'pine', 'fruit-tree', 'cherry', 'maple'] as const;
type TreeName = (typeof TREES)[number];
const isTree = (kind: string): kind is TreeName => (TREES as readonly string[]).includes(kind);

/** A tree as an object of its own, so that it can step aside when it hides the house */
function buildTree(kind: TreeName, x: number, y: number, size: number, far: boolean): THREE.Group {
  const piece = new Piece();
  const seed = Math.abs(Math.round(x * 10 + y * 7));
  addTree(piece, kind, size, size, seed, far);
  const tree = mergePieces([{ piece, place: new THREE.Matrix4().setPosition(x, 0, y) }]);
  tree.userData.tree = { x, y, radius: size / 2 };
  return tree;
}

/** Hides trees that stand close to the camera, in the way of what it looks at */
export function clearView(root: THREE.Object3D, camera: THREE.Vector3, target: THREE.Vector3): void {
  const dx = target.x - camera.x;
  const dy = target.z - camera.z;
  const length = Math.hypot(dx, dy) || 1;
  root.traverse((o) => {
    const tree = o.userData.tree as { x: number; y: number; radius: number } | undefined;
    if (!tree) return;
    const tx = tree.x - camera.x;
    const ty = tree.y - camera.z;
    const along = (tx * dx + ty * dy) / length;
    const aside = Math.abs(tx * dy - ty * dx) / length;
    const near = along > -tree.radius && along < length * 0.62;
    o.visible = !(near && aside < tree.radius + 0.6 + Math.max(0, along) * 0.28);
  });
}

const ROAD_WIDTH = 4.6;
const ROAD_VERGE = 1.4;
const ROAD_LENGTH = 240;

/** The road past the plot, on the side where a drive reaches the edge */
function getRoad(garden: Garden) {
  const paving = garden.areas.filter((a) => a.kind === 'paving');
  for (const out of [1, -1]) {
    const edge = out > 0 ? garden.y + garden.depth : garden.y;
    const drives = paving.filter((a) => Math.abs((out > 0 ? a.y + a.depth : a.y) - edge) < 0.1);
    if (drives.length) {
      return { out, drives, x: garden.x + garden.width / 2, y: edge + out * (ROAD_VERGE + ROAD_WIDTH / 2) };
    }
  }
  return undefined;
}

/** Trees beyond the hedge. The side towards the pool keeps a gap, so the view of the house stays free. */
function getSurroundings(garden: Garden) {
  const trees: { x: number; y: number; kind: 'pine' | 'birch'; size: number }[] = [];
  const { x, y, width: w, depth: d } = garden;
  const around: [number, number, 'pine' | 'birch', number][] = [
    [-4, 0.08, 'pine', 4.6], [-6.5, 0.24, 'birch', 4.4], [-4.2, 0.42, 'pine', 4.2], [-7, 0.6, 'pine', 5],
    [-4.4, 0.78, 'birch', 4.2], [-6, 0.95, 'pine', 4.6],
  ];
  const road = getRoad(garden);
  // Trees on the side of the road stand beyond it
  const past = (side: number) => (road?.out === side ? ROAD_VERGE + ROAD_WIDTH + 0.6 : 0);
  const place = (px: number, py: number, kind: 'pine' | 'birch', size: number) => trees.push({ x: px, y: py, kind, size });
  for (const [out, along, kind, size] of around) {
    place(x + out, y + d * along, kind, size);
    place(x + w - out, y + d * (1 - along), kind, size);
  }
  for (const [along, out, kind, size] of [
    [0.04, 4, 'birch', 4.4], [0.16, 6.5, 'pine', 5], [0.88, 5, 'pine', 4.6], [0.98, 4, 'birch', 4.2],
  ] as const) {
    place(x + w * along, y - out - past(-1), kind, size);
    place(x + w * along, y + d + out + past(1), kind, size);
  }
  return trees;
}

export function buildGarden(
  garden: Garden,
  deckHeight: number,
  terraces: PlanRect[],
  materials: CarportMaterials & { deck: THREE.Material }
): THREE.Group {
  const group = new THREE.Group();
  const pools = garden.areas.filter((a) => a.kind === 'pool');
  const decks = garden.areas.filter((a) => a.kind === 'deck');
  for (const deck of decks) group.add(buildDeck(deck, deckHeight, pools, materials.deck));
  for (const pool of pools) {
    const inDeck = isPoolInDeck(garden, pool);
    group.add(buildPool(pool, inDeck ? deckHeight : 0.03, inDeck));
  }

  group.add(buildFences(garden, deckHeight));
  for (const a of garden.areas) if (a.kind === 'carport') group.add(buildCarport(a, materials));

  const entries: { piece: Piece; place: THREE.Matrix4 }[] = [];
  const road = getRoad(garden);
  if (road) {
    const piece = new Piece();
    piece.box('#6F7073', [ROAD_LENGTH, 0.05, ROAD_WIDTH], [0, 0, 0]);
    // The drive carries on over the verge to the road
    for (const drive of road.drives) {
      piece.box('#8A8B8D', [drive.width, 0.05, ROAD_VERGE], [drive.x + drive.width / 2 - road.x, 0.004, -road.out * (ROAD_WIDTH + ROAD_VERGE) / 2]);
    }
    entries.push({ piece, place: new THREE.Matrix4().setPosition(road.x, 0, road.y) });
  }
  for (const area of garden.areas) {
    const piece = new Piece();
    const { width: w, depth: d } = area;
    if (area.kind === 'gravel' || area.kind === 'bed') {
      const gravel = area.kind === 'gravel';
      piece.box(gravel ? '#A0968A' : '#4E3C2E', [w, 0.05, d], [0, gravel ? 0.005 : 0.03, 0]);
      // Thin steel edge towards the lawn
      for (const s of [-1, 1]) {
        piece.box('#5B4A3E', [w + 0.03, 0.11, 0.015], [0, 0.03, (s * d) / 2]);
        piece.box('#5B4A3E', [0.015, 0.11, d], [(s * w) / 2, 0.03, 0]);
      }
      if (gravel) {
        for (let i = 0; i < w * d * 9; i++) {
          const size = 0.03 + noise(i, 3) * 0.03;
          piece.box(['#8E8578', '#B9B0A0', '#7C746A'][i % 3], [size * 1.4, 0.015, size], [(noise(i, 1) - 0.5) * (w - 0.1), 0.033, (noise(i, 2) - 0.5) * (d - 0.1)], 'matte', [0, i, 0]);
        }
      }
      entries.push({ piece, place: new THREE.Matrix4().setPosition(area.x + w / 2, 0, area.y + d / 2) });
    }
    if (area.kind === 'paving') {
      addPaving(piece, w, d);
      entries.push({ piece, place: new THREE.Matrix4().setPosition(area.x + w / 2, 0, area.y + d / 2) });
    }
    if (area.kind === 'bed') {
      for (const plant of getBedPlants(area)) {
        const one = new Piece();
        addBedPlant(one, plant);
        entries.push({
          piece: one,
          place: new THREE.Matrix4().makeRotationY(plant.tone * Math.PI * 2).setPosition(plant.x, 0.05, plant.y),
        });
      }
    }
  }
  group.add(mergePieces(entries));

  const raised = [...decks, ...terraces];
  const onDeck = (f: PlacedFurnishing) =>
    raised.some((r) => f.x > r.x && f.x < r.x + r.width && f.y > r.y && f.y < r.y + r.depth);
  for (const t of getSurroundings(garden)) group.add(buildTree(t.kind, t.x, t.y, t.size, true));
  const items: PlacedFurnishing[] = [];
  for (const f of getFurnishings(garden)) {
    if (isTree(f.kind)) group.add(buildTree(f.kind, f.x, f.y, f.width, false));
    else items.push(f);
  }
  group.add(buildFurnishings(items.filter(onDeck), deckHeight, 2.7, GARDEN_LEVEL));
  group.add(buildFurnishings(items.filter((f) => !onDeck(f)), 0, 2.7, GARDEN_LEVEL));
  return group;
}
