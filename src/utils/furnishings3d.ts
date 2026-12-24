import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { getLadder, getSeats, type PlacedFurnishing } from './furnishings';
import { Piece, mergePieces, mountMove, shade, type Finish, type Move, type Vec3 } from './piece3d';
import { markMoving } from './doors3d';
import { markLight } from './roomLight';
import { getPendantHeight, getThingId, getThings, SOFA_BED_REACH } from './things';
import { addCar } from './carport3d';
import { addTree } from './plants3d';
import { addWorkshopPiece } from './workshop3d';


const OAK = '#C49A6C';
const WALNUT = '#7A5638';
const DARK = '#25282D';
const STEEL = '#B9BEC4';
const BRASS = '#C2A062';
const WHITE = '#F3F1EC';
const FRONT = '#59685F';
const STONE = '#E9E6E0';
const LINEN = '#E6E0D5';
const CLAY = '#B9765A';
const LEAVES = ['#4F7347', '#6A8B57', '#3F6240'];
const LIGHT = '#FFE3AE';

const TURN = { south: 0, east: Math.PI / 2, north: Math.PI, west: -Math.PI / 2 } as const;

function addChair(p: Piece, x: number, z: number, turn: number) {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const at = (lx: number, y: number, lz: number): Vec3 => [x + lx * cos + lz * sin, y, z - lx * sin + lz * cos];
  const spin: Vec3 = [0, turn, 0];
  p.add(new RoundedBoxGeometry(0.44, 0.06, 0.44, 2, 0.025), '#5F6B66', at(0, 0.45, 0), 'matte', spin);
  p.add(new RoundedBoxGeometry(0.42, 0.28, 0.035, 2, 0.015), OAK, at(0, 0.72, -0.2), 'matte', spin);
  for (const lx of [-0.18, 0.18]) {
    p.add(new THREE.BoxGeometry(0.032, 0.42, 0.032), OAK, at(lx, 0.21, 0.18), 'matte', spin);
    p.add(new THREE.BoxGeometry(0.032, 0.82, 0.032), OAK, at(lx, 0.41, -0.2), 'matte', spin);
  }
}

function addPlant(p: Piece, height: number, spread: number, pot: string) {
  const potH = height * 0.26;
  p.tube(pot, spread * 0.34, spread * 0.25, potH, [0, potH / 2, 0]);
  p.tube('#4A3A2C', spread * 0.3, spread * 0.3, 0.01, [0, potH + 0.002, 0]);
  const stems = height > 1 ? 11 : 8;
  for (let i = 0; i < stems; i++) {
    const a = i * 2.4;
    const t = (i + 1) / stems;
    const reach = spread * (0.16 + 0.24 * (1 - t));
    const y = potH + (height - potH) * (0.25 + 0.66 * t);
    p.tube('#6B5A42', 0.007, 0.01, y - potH, [Math.cos(a) * reach * 0.4, (y + potH) / 2, Math.sin(a) * reach * 0.4]);
    p.ball(LEAVES[i % 3], spread * 0.24, [Math.cos(a) * reach, y, Math.sin(a) * reach], 'matte', [1, 0.62, 1]);
  }
}

function addBooks(p: Piece, from: number, to: number, y: number, z: number, seed: number) {
  const colors = ['#34506E', '#B5674A', '#D8CBB6', '#5E7B50', '#F0EDE6', '#C79A4B', '#3B4048'];
  let x = from;
  for (let i = 0; x < to - 0.05; i++) {
    const r = (seed * 7 + i * 13) % 10;
    // A gap now and then keeps the shelf from looking like a wall of books
    if (r === 3) {
      x += 0.14;
      continue;
    }
    const w = 0.032 + r * 0.004;
    const h = 0.2 + (r % 4) * 0.022;
    p.box(colors[(seed + i) % colors.length], [w - 0.004, h, 0.17], [x + w / 2, y + h / 2, z]);
    x += w;
  }
}

/** Cabinet fronts with a thin gap between the doors, towards +z */
function addFronts(p: Piece, color: string, w: number, d: number, y0: number, y1: number, columns: number, rows = 1) {
  const cw = w / columns;
  const rh = (y1 - y0) / rows;
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      const x = -w / 2 + cw * (c + 0.5);
      const y = y0 + rh * (r + 0.5);
      p.box(color, [cw - 0.008, rh - 0.008, 0.02], [x, y, d / 2 - 0.01]);
      const wide = rows > 1;
      p.box(
        BRASS,
        wide ? [Math.min(0.16, cw * 0.4), 0.012, 0.02] : [0.012, Math.min(0.2, rh * 0.4), 0.02],
        wide ? [x, y + rh * 0.3, d / 2 + 0.012] : [x + (c % 2 ? -1 : 1) * (cw / 2 - 0.045), rh > 1 ? y : y1 - 0.16, d / 2 + 0.012],
        'metal'
      );
    }
  }
}

/** Kitchen measurements, the same for every cabinet and appliance so that they line up */
const PLINTH = 0.12;
const BASE_TOP = 0.9;
const TALL_TOP = 2.18;
const WALL_BOTTOM = 1.46;
const FRONT_THICK = 0.02;
/** Gap between two fronts */
const GAP = 0.004;

/** Cabinet from the back to just behind its fronts, dark where the gaps between the fronts show */
function addCarcass(p: Piece, color: string, w: number, d: number, y0: number, y1: number) {
  const body = d - FRONT_THICK - 0.006;
  p.box(color, [w, y1 - y0, body], [0, (y0 + y1) / 2, (body - d) / 2]);
  p.box(shade(color, -0.6), [w - 0.006, y1 - y0 - 0.006, 0.006], [0, (y0 + y1) / 2, d / 2 - FRONT_THICK - 0.003]);
}

function addPlinth(p: Piece, w: number, d: number) {
  p.box(DARK, [w, PLINTH, d - 0.06], [0, PLINTH / 2, -0.03]);
}

/** One door, drawer or appliance front, flush with all the others */
function addFront(p: Piece, color: string, w: number, d: number, x: number, y0: number, y1: number, finish?: Finish) {
  p.box(color, [w - GAP, y1 - y0 - GAP, FRONT_THICK], [x, (y0 + y1) / 2, (d - FRONT_THICK) / 2], finish);
}

function addHandle(p: Piece, d: number, at: [number, number], length: number, upright = false, color = BRASS) {
  p.box(color, upright ? [0.012, length, 0.024] : [length, 0.012, 0.024], [at[0], at[1], d / 2 + 0.012], 'metal');
}

/** Doors in pairs with the handles where they meet, at the end next to the worktop */
function addDoors(p: Piece, color: string, w: number, d: number, y0: number, y1: number, count: number, low = false) {
  const cw = w / count;
  for (let i = 0; i < count; i++) {
    const x = -w / 2 + cw * (i + 0.5);
    addFront(p, color, cw, d, x, y0, y1);
    addHandle(p, d, [x + (i % 2 ? -1 : 1) * (cw / 2 - 0.04), low ? y0 + 0.13 : y1 - 0.13], 0.18, true);
  }
}

function addDrawers(p: Piece, color: string, w: number, d: number, columns: number) {
  const cw = w / columns;
  const rh = (BASE_TOP - PLINTH) / 3;
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < 3; r++) {
      const x = -w / 2 + cw * (c + 0.5);
      const y1 = BASE_TOP - rh * r;
      addFront(p, color, cw, d, x, y1 - rh, y1);
      addHandle(p, d, [x, y1 - 0.05], Math.min(0.18, cw * 0.5));
    }
  }
}

/** Oven glass between two heights, flush with the cabinet fronts */
function addOven(p: Piece, w: number, d: number, y0: number, y1: number) {
  const h = y1 - y0;
  addFront(p, '#17191C', w, d, 0, y0, y1, 'gloss');
  p.box('#3A2A1C', [w * 0.64, h * 0.5, 0.004], [0, y0 + h * 0.4, d / 2 + 0.001], 'gloss');
  addHandle(p, d, [0, y1 - 0.1], w * 0.74, false, STEEL);
  p.box('#7FD0E0', [0.1, 0.02, 0.004], [0, y1 - 0.045, d / 2 + 0.001], 'glow');
}

const OVEN_TOP = 1.32;
const MICRO_TOP = 1.7;

/** Built-in microwave: a window to the left and the controls to the right, with an upright handle between them */
function addMicrowave(p: Piece, w: number, d: number, y0: number, y1: number) {
  const mid = (y0 + y1) / 2;
  addFront(p, '#C5C9CD', w, d, 0, y0, y1, 'metal');
  p.box('#17191C', [w * 0.6, (y1 - y0) * 0.68, 0.004], [-w * 0.15, mid, d / 2 + 0.001], 'gloss');
  addHandle(p, d, [w * 0.2, mid], (y1 - y0) * 0.68, true, DARK);
  p.box('#17191C', [w * 0.19, (y1 - y0) * 0.68, 0.004], [w * 0.36, mid, d / 2 + 0.001], 'gloss');
  p.box('#7FD0E0', [0.075, 0.026, 0.004], [w * 0.36, y1 - 0.085, d / 2 + 0.003], 'glow');
  for (let i = 0; i < 6; i++) {
    p.box('#5A6067', [0.022, 0.014, 0.004], [w * 0.36 + ((i % 2) - 0.5) * 0.045, mid + 0.015 - Math.floor(i / 2) * 0.035, d / 2 + 0.003], 'gloss');
  }
  p.tube(STEEL, 0.02, 0.02, 0.014, [w * 0.36, y0 + 0.085, d / 2 + 0.006], 'metal', [Math.PI / 2, 0, 0]);
}

/** Shines while the lamp is on. `at` is where its light comes from. */
function addLight(p: Piece, at: Vec3, power: number, reach: number, draw: () => void) {
  p.moving({ key: 'lampa', shine: true }, draw);
  p.lights.push({ key: 'lampa', at, power, reach });
}

/** Hollow cabinet for things behind a door that opens */
function addShell(p: Piece, color: string, inside: string, w: number, d: number, y0: number, y1: number) {
  const depth = d - FRONT_THICK - 0.004;
  const z = (depth - d) / 2;
  const h = y1 - y0;
  const mid = (y0 + y1) / 2;
  for (const s of [-1, 1]) {
    p.box(color, [0.012, h, depth], [s * (w / 2 - 0.006), mid, z]);
    p.box(inside, [0.014, h, depth], [s * (w / 2 - 0.019), mid, z]);
  }
  for (const y of [y0 + 0.012, y1 - 0.012]) p.box(inside, [w - 0.03, 0.024, depth], [0, y, z]);
  p.box(inside, [w - 0.03, h, 0.02], [0, mid, -d / 2 + 0.01]);
}

/** Door that is hinged at the left (-1) or right (1) edge, seen from the front */
const swingDoor = (key: string, x: number, d: number, side: 1 | -1): Move => ({
  key,
  pivot: [x, 0, d / 2 - 0.01],
  turn: [0, side * 1.65, 0],
});
/** Hatch that folds down from its lower edge */
const dropDoor = (key: string, y: number, d: number): Move => ({ key, pivot: [0, y, d / 2 - 0.01], turn: [1.45, 0, 0] });

/** Water from a shower head above `x`, `z` */
function addRain(p: Piece, x: number, z: number, top: number, bottom: number) {
  p.moving({ key: 'vatten', pivot: [x, top, z], show: [0, 0.5] }, () => {
    for (let i = 0; i < 22; i++) {
      const r = 0.115 * Math.sqrt((i + 0.5) / 22);
      const a = i * 2.4;
      p.tube('#A9D6E8', 0.0025, 0.004, top - bottom, [x + Math.cos(a) * r, (top + bottom) / 2, z + Math.sin(a) * r], 'gloss');
    }
  });
}

function addTap(p: Piece, x: number, y: number, z: number) {
  p.tube(BRASS, 0.012, 0.014, 0.28, [x, y + 0.14, z], 'metal');
  p.box(BRASS, [0.02, 0.02, 0.18], [x, y + 0.28, z + 0.08], 'metal');
}

/** Shelf pitch of a `library` that ends right under a ceiling */
const getLibraryRows = (top: number) => {
  const rows = Math.max(4, Math.round(top / 0.38));
  return { rows, pitch: top / rows };
};

/**
 * Bookshelves all the way up, with a ladder that rolls along a rail. Only what lies between the
 * heights `from` and `to` is drawn, so that the part above the walls can follow the roof.
 */
function addLibrary(p: Piece, item: PlacedFurnishing, top: number, from: number, to: number, seed: number) {
  const { width: w, depth: d } = item;
  const { rows, pitch } = getLibraryRows(top);
  const first = Math.round(from / pitch);
  const last = Math.min(rows, Math.floor(to / pitch + 0.001));
  const y0 = first * pitch;
  const y1 = last * pitch;
  const bays = Math.max(1, Math.round(w / 0.85));
  const bw = (w - 0.03) / bays;
  const mid = (y0 + y1) / 2;
  const left = -w / 2 + 0.015;
  p.box(shade(OAK, -0.25), [w, y1 - y0, 0.02], [0, mid, -d / 2 + 0.01]);
  for (let i = 0; i <= bays; i++) p.box(OAK, [0.03, y1 - y0, d], [left + bw * i, mid, 0]);
  if (first === 0) p.box(OAK, [w, 0.07, d - 0.02], [0, 0.035, 0]);
  if (last === rows) p.box(OAK, [w, 0.03, d], [0, top - 0.015, 0]);
  for (let s = first; s < last; s++) {
    const y = s === 0 ? 0.07 : s * pitch;
    p.box(OAK, [w, 0.028, d], [0, y, 0]);
    for (let b = 0; b < bays; b++) {
      const x0 = left + bw * b + 0.03;
      const what = (seed + s * 3 + b * 5) % 7;
      if (what === 1) {
        p.tube(CLAY, 0.05, 0.07, 0.17, [x0 + bw * 0.25, y + 0.1, 0.02]);
        p.box('#D8CBB6', [bw * 0.4, 0.2, 0.22], [x0 + bw * 0.64, y + 0.114, 0]);
      } else {
        addBooks(p, x0, x0 + bw * (what === 3 ? 0.55 : 0.92), y + 0.015, 0, seed + s * 2 + b);
        if (what === 3) {
          p.tube(WHITE, 0.05, 0.04, 0.08, [x0 + bw * 0.76, y + 0.055, 0.02], 'gloss');
          p.ball(LEAVES[s % 3], 0.085, [x0 + bw * 0.76, y + 0.15, 0.02]);
        }
      }
    }
  }

  // Rail along the front edge of a shelf, with brackets at the uprights
  const railRow = Math.max(2, Math.min(rows - 1, Math.round((top * 0.74) / pitch)));
  const railY = railRow * pitch;
  const railZ = d / 2 + 0.07;
  if (railY >= y0 && railY < y1) {
    p.tube(DARK, 0.014, 0.014, w - 0.06, [0, railY, railZ], 'metal', [0, 0, Math.PI / 2]);
    for (let i = 0; i <= bays; i++) p.box(DARK, [0.02, 0.02, 0.075], [left + bw * i, railY, d / 2 + 0.035], 'metal');
  }

  const { x, width, reach } = getLadder(item);
  const footZ = d / 2 + reach;
  const headY = railY + 0.16;
  const slope = (footZ - railZ - 0.03) / railY;
  const zAt = (y: number) => footZ - slope * y;
  const lean = Math.atan(slope);
  const s0 = Math.max(0.09, y0);
  const s1 = Math.min(headY, y1);
  if (s1 > s0) {
    for (const side of [-1, 1]) {
      p.box(WALNUT, [0.03, (s1 - s0) / Math.cos(lean), 0.075], [x + (side * width) / 2, (s0 + s1) / 2, zAt((s0 + s1) / 2)], 'matte', [-lean, 0, 0]);
      if (first === 0) p.tube(DARK, 0.055, 0.055, 0.03, [x + (side * width) / 2, 0.055, footZ], 'metal', [0, 0, Math.PI / 2]);
      if (railY >= y0 && railY < y1) p.box(DARK, [0.04, 0.09, 0.05], [x + (side * width) / 2, railY + 0.01, railZ], 'metal');
    }
    for (let y = 0.32; y < headY - 0.05; y += 0.29) {
      if (y >= y0 && y < y1) p.box(WALNUT, [width - 0.03, 0.026, 0.085], [x, y, zAt(y)]);
    }
  }
}

/** `standard` is the ordinary ceiling height, for rooms where the ceiling follows the roof */
function buildPiece(item: PlacedFurnishing, ceiling: number, standard = ceiling): Piece {
  const p = new Piece();
  const { width: w, depth: d } = item;
  const color = item.color;
  // Varies patterns between pieces of the same kind, the same way every time
  const seed = Math.abs(Math.round(item.x * 10 + item.y * 7));

  switch (item.kind) {
    // --- Kitchen ---
    case 'worktop':
      p.box(STONE, [w, 0.04, d], [0, BASE_TOP + 0.02, 0], 'gloss');
      // A deep worktop is seen from both sides: panel behind the cabinets, under the overhang
      if (d > 0.8) p.box(OAK, [w - 0.04, BASE_TOP, 0.03], [0, BASE_TOP / 2, d / 2 - 0.635]);
      break;
    case 'cabinet':
      addPlinth(p, w, d);
      addCarcass(p, color ?? FRONT, w, d, PLINTH, BASE_TOP);
      addDrawers(p, color ?? FRONT, w, d, Math.max(1, Math.round(w / 0.55)));
      break;
    case 'cabinet-end':
      // Closes corners and gaps, in line with the fronts beside it
      addPlinth(p, w, d);
      p.box(color ?? FRONT, [w, BASE_TOP - PLINTH, d], [0, (BASE_TOP + PLINTH) / 2, 0]);
      break;
    case 'tall-panel':
      addPlinth(p, w, d);
      p.box(color ?? FRONT, [w, TALL_TOP - PLINTH, d], [0, (TALL_TOP + PLINTH) / 2, 0]);
      break;
    case 'sink':
      addPlinth(p, w, d);
      addCarcass(p, color ?? FRONT, w, d, PLINTH, BASE_TOP);
      addDoors(p, color ?? FRONT, w, d, PLINTH, BASE_TOP, 2);
      for (const [x, bw] of [[-w * 0.16, w * 0.44], [w * 0.245, w * 0.27]]) {
        p.box(STEEL, [bw, 0.008, d * 0.62], [x, 0.943, 0.02], 'metal');
        p.box('#7D838A', [bw - 0.05, 0.006, d * 0.62 - 0.05], [x, 0.947, 0.02], 'metal');
      }
      addTap(p, -w * 0.02, 0.94, -d / 2 + 0.07);
      p.tube('#6E8F78', 0.03, 0.03, 0.16, [w * 0.42, 1.02, -d / 2 + 0.08], 'gloss');
      break;
    case 'hob':
      addPlinth(p, w, d);
      addCarcass(p, FRONT, w, d, PLINTH, BASE_TOP);
      // Drawers for the pans under an induction hob with a built-in fan in the middle. The oven is in the tall cabinet.
      addDrawers(p, FRONT, w, d, 1);
      p.box('#101214', [w * 0.92, 0.01, d * 0.84], [0, 0.945, 0], 'gloss');
      p.box('#3C4148', [0.11, 0.006, d * 0.7], [0, 0.952, 0], 'metal');
      for (const x of [-0.25, 0.25]) {
        for (const z of [-0.2, 0.2]) {
          p.tube('#4B5058', d * 0.14, d * 0.14, 0.002, [w * x, 0.951, d * z], 'gloss');
        }
      }
      p.tube('#A8452F', 0.11, 0.1, 0.13, [w * 0.25, 1.015, -d * 0.2], 'gloss');
      p.tube('#A8452F', 0.112, 0.112, 0.015, [w * 0.25, 1.087, -d * 0.2], 'gloss');
      p.ball(BRASS, 0.016, [w * 0.25, 1.105, -d * 0.2], 'metal');
      break;
    case 'dishwasher':
      addPlinth(p, w, d);
      addShell(p, color ?? FRONT, STEEL, w, d, PLINTH, BASE_TOP);
      for (const [i, y] of [0.3, 0.6].entries()) {
        p.box('#8E949A', [w - 0.07, 0.015, d - 0.1], [0, y, -0.02], 'metal');
        for (let n = 0; n < 7; n++) {
          if (i) p.tube(WHITE, 0.032, 0.028, 0.09, [-0.2 + n * 0.066, y + 0.055, (n % 2) * 0.2 - 0.1], 'gloss');
          else p.tube(WHITE, 0.11, 0.11, 0.012, [-0.2 + n * 0.066, y + 0.12, -0.02], 'gloss', [0, 0, Math.PI / 2 - 0.15]);
        }
      }
      p.moving(dropDoor('lucka', PLINTH, d), () => {
        addFront(p, color ?? FRONT, w, d, 0, PLINTH, BASE_TOP);
        addHandle(p, d, [0, BASE_TOP - 0.05], 0.18);
      });
      break;
    case 'wine-fridge': {
      // Stands at the end of a row, so its sides match the cabinets and reach the floor
      const inner = w - 0.04;
      const back = d - FRONT_THICK;
      for (const s of [-1, 1]) p.box(FRONT, [0.02, BASE_TOP, d], [s * (w / 2 - 0.01), BASE_TOP / 2, 0]);
      p.box(DARK, [inner, PLINTH, d - 0.06], [0, PLINTH / 2, -0.03]);
      p.box('#17191C', [inner, BASE_TOP - PLINTH, back], [0, (BASE_TOP + PLINTH) / 2, -FRONT_THICK / 2]);
      p.box('#5A3F28', [inner - 0.07, 0.7, 0.004], [0, 0.51, d / 2 - 0.018], 'glow');
      for (let row = 0; row < 5; row++) {
        const y = 0.23 + row * 0.137;
        p.box(OAK, [inner - 0.07, 0.012, 0.012], [0, y - 0.045, d / 2 - 0.01]);
        for (let i = 0; i < 5; i++) {
          p.tube(['#3E1720', '#24382A', '#6B5A2A'][(row + i) % 3], 0.036, 0.036, 0.016, [(i - 2) * 0.092, y, d / 2 - 0.01], 'gloss', [Math.PI / 2, 0, 0]);
        }
      }
      for (const s of [-1, 1]) {
        p.box('#17191C', [0.035, BASE_TOP - PLINTH - GAP, FRONT_THICK], [s * (inner / 2 - 0.0175), (BASE_TOP + PLINTH) / 2, (d - FRONT_THICK) / 2], 'gloss');
        p.box('#17191C', [inner, 0.035, FRONT_THICK], [0, (BASE_TOP + PLINTH) / 2 + s * 0.37, (d - FRONT_THICK) / 2], 'gloss');
      }
      addHandle(p, d, [inner / 2 - 0.018, 0.51], 0.4, true, STEEL);
      break;
    }
    case 'fridge':
    case 'freezer': {
      const cold = item.kind === 'fridge';
      addPlinth(p, w, d);
      addShell(p, '#8E949A', '#F4F6F7', w, d, PLINTH, TALL_TOP);
      p.box('#FFFFFF', [w - 0.1, 0.01, 0.05], [0, TALL_TOP - 0.03, 0.1], 'glow');
      if (cold) {
        const food = ['#C8553D', '#D9A441', '#7E9B4E', '#EDE8DD', '#B5674A', '#5E7B50'];
        for (let s = 0; s < 5; s++) {
          const y = 0.5 + s * 0.33;
          p.box('#C9DBE2', [w - 0.05, 0.012, d - 0.12], [0, y, -0.03], 'gloss');
          for (let i = 0; i < 5; i++) {
            const x = -0.2 + i * 0.1;
            const h = 0.08 + ((seed + s * 3 + i * 5) % 5) * 0.03;
            if ((s + i) % 3) p.tube(food[(s * 2 + i) % 6], 0.036, 0.036, h, [x, y + 0.006 + h / 2, (i % 2) * 0.12 - 0.05]);
            else p.box(food[(s + i) % 6], [0.085, h, 0.12], [x, y + 0.006 + h / 2, 0.02]);
          }
        }
        for (const x of [-1, 1]) p.box('#D5E3E8', [w / 2 - 0.04, 0.24, d - 0.14], [x * (w / 4 - 0.01), 0.29, -0.03], 'gloss');
      } else {
        for (let s = 0; s < 7; s++) {
          p.box('#DCE7EC', [w - 0.06, 0.24, 0.015], [0, 0.29 + s * 0.27, d / 2 - 0.09], 'gloss');
          p.box('#B7C6CE', [0.18, 0.02, 0.012], [0, 0.36 + s * 0.27, d / 2 - 0.078], 'gloss');
        }
      }
      p.moving(swingDoor('lucka', (cold ? -1 : 1) * (w / 2 - 0.005), d, cold ? -1 : 1), () => {
        addFront(p, STEEL, w, d, 0, PLINTH, TALL_TOP, 'metal');
        p.box('#F4F6F7', [w - 0.05, TALL_TOP - PLINTH - 0.05, 0.02], [0, (PLINTH + TALL_TOP) / 2, d / 2 - 0.03]);
        addHandle(p, d, [(cold ? 1 : -1) * (w / 2 - 0.04), 1.15], 0.8, true, DARK);
        if (cold) p.box('#7FD0E0', [0.1, 0.03, 0.004], [0, 1.72, d / 2 + 0.001], 'glow');
        else p.box('#17191C', [0.2, 0.34, 0.004], [0.02, 1.35, d / 2 + 0.001], 'gloss');
      });
      break;
    }
    case 'oven-tower':
      addPlinth(p, w, d);
      addCarcass(p, FRONT, w, d, PLINTH, 0.72);
      addFront(p, FRONT, w, d, 0, PLINTH, 0.72);
      addHandle(p, d, [0, 0.67], 0.18);
      // One oven, and above it a microwave
      addShell(p, FRONT, '#3A3D42', w, d, 0.72, OVEN_TOP);
      for (const y of [0.88, 1.04]) {
        for (let i = 0; i < 9; i++) p.box(STEEL, [0.006, 0.006, d - 0.12], [-0.24 + i * 0.06, y, -0.02], 'metal');
      }
      p.box('#FFC98A', [0.12, 0.02, 0.01], [0.15, 1.24, -d / 2 + 0.03], 'glow');
      p.moving(dropDoor('ugn', 0.72, d), () => addOven(p, w, d, 0.72, OVEN_TOP));
      addShell(p, FRONT, '#D9DCDF', w, d, OVEN_TOP, MICRO_TOP);
      p.tube('#E9EEF0', 0.14, 0.14, 0.01, [-0.06, OVEN_TOP + 0.04, 0], 'gloss');
      p.tube('#34506E', 0.045, 0.035, 0.08, [-0.06, OVEN_TOP + 0.085, 0], 'gloss');
      p.moving(swingDoor('mikro', -w / 2 + 0.005, d, -1), () => addMicrowave(p, w, d, OVEN_TOP, MICRO_TOP));
      addCarcass(p, FRONT, w, d, MICRO_TOP, TALL_TOP);
      addFront(p, FRONT, w, d, 0, MICRO_TOP, TALL_TOP);
      addHandle(p, d, [0, MICRO_TOP + 0.05], 0.18);
      break;
    case 'wall-cabinet':
      addCarcass(p, color ?? FRONT, w, d, WALL_BOTTOM, TALL_TOP);
      // Always whole pairs of doors, unless the cabinet is narrow
      addDoors(p, color ?? FRONT, w, d, WALL_BOTTOM, TALL_TOP, w < 0.6 ? 1 : 2 * Math.max(1, Math.round(w / 0.95)), true);
      addLight(p, [0, WALL_BOTTOM - 0.1, 0.05], 0.7, 2.6, () => p.box(LIGHT, [w - 0.1, 0.008, 0.03], [0, WALL_BOTTOM - 0.005, 0], 'glow'));
      break;
    case 'barstool':
      p.tube(DARK, 0.17, 0.18, 0.02, [0, 0.01, 0], 'metal');
      p.tube(DARK, 0.02, 0.02, 0.62, [0, 0.32, 0], 'metal');
      p.tube('#8B5E3C', 0.19, 0.17, 0.07, [0, 0.66, 0]);
      p.soft('#8B5E3C', [0.36, 0.2, 0.05], [0, 0.8, -0.16]);
      p.box(DARK, [0.26, 0.018, 0.018], [0, 0.26, 0.12], 'metal');
      break;
    case 'dining-table': {
      p.box(OAK, [w, 0.045, d], [0, 0.72, 0]);
      for (const s of [-1, 1]) {
        p.box(OAK, [0.07, 0.7, d * 0.62], [s * (w / 2 - Math.min(0.32, w * 0.18)), 0.35, 0]);
      }
      const { perSide, ends } = getSeats(w);
      for (let i = 0; i < perSide; i++) {
        const x = -w / 2 + (w / perSide) * (i + 0.5);
        addChair(p, x, d / 2 + 0.14, Math.PI);
        addChair(p, x, -d / 2 - 0.14, 0);
      }
      if (ends) {
        addChair(p, w / 2 + 0.14, 0, -Math.PI / 2);
        addChair(p, -w / 2 - 0.14, 0, Math.PI / 2);
      }
      if (w > 1.2) {
        p.box('#CFC6B4', [w * 0.62, 0.004, 0.34], [0, 0.745, 0]);
        p.tube('#DAD6CC', 0.05, 0.075, 0.2, [0, 0.845, 0], 'gloss');
        for (let i = 0; i < 6; i++) {
          p.ball(LEAVES[i % 3], 0.06, [Math.cos(i * 1.05) * 0.07, 1.02 + (i % 3) * 0.05, Math.sin(i * 1.05) * 0.07]);
        }
        p.tube('#B98F62', 0.17, 0.11, 0.07, [w * 0.2, 0.78, 0]);
        for (const [i, fruit] of ['#C8553D', '#D9A441', '#7E9B4E'].entries()) {
          p.ball(fruit, 0.042, [w * 0.2 + (i - 1) * 0.07, 0.83, (i % 2) * 0.05 - 0.02]);
        }
      }
      break;
    }

    // --- Living areas ---
    case 'sofa':
    case 'outdoor-sofa': {
      const outdoor = item.kind === 'outdoor-sofa';
      const c = color ?? (outdoor ? '#C9C6BD' : '#6F7C8A');
      const frame = outdoor ? WALNUT : c;
      const inner = w - 0.36;
      if (outdoor) p.box(frame, [w, 0.06, d], [0, 0.24, 0]);
      else p.soft(frame, [w, 0.24, d], [0, 0.24, 0]);
      p.soft(frame, [w, outdoor ? 0.42 : 0.56, 0.17], [0, outdoor ? 0.45 : 0.5, -d / 2 + 0.085]);
      for (const s of [-1, 1]) p.soft(frame, [0.17, 0.42, d], [s * (w / 2 - 0.085), 0.4, 0]);
      const seats = w > 2 ? 3 : 2;
      const sw = inner / seats;
      for (let i = 0; i < seats; i++) {
        const x = -inner / 2 + sw * (i + 0.5);
        p.soft(shade(c, 0.12), [sw - 0.015, 0.16, d - 0.2], [x, 0.43, 0.09]);
        p.soft(shade(c, 0.12), [sw - 0.03, 0.38, 0.17], [x, 0.68, -d / 2 + 0.25], [-0.16, 0, 0]);
      }
      p.soft('#C79A4B', [0.44, 0.42, 0.13], [-inner / 2 + 0.2, 0.7, -d / 2 + 0.41], [-0.3, 0.25, 0]);
      p.soft('#EDE8DD', [0.42, 0.4, 0.13], [inner / 2 - 0.2, 0.7, -d / 2 + 0.41], [-0.3, -0.25, 0]);
      // Throw over one of the arms
      if (!outdoor) p.box('#D9CDBA', [0.2, 0.018, d * 0.5], [w / 2 - 0.085, 0.618, 0.08]);
      p.legs(outdoor ? WALNUT : DARK, w - 0.1, d - 0.08, 0.13);
      break;
    }
    case 'sofa-bed': {
      const c = color ?? '#6F7C8A';
      // Slim arms and one long seat with the folded mattress in it
      p.soft(c, [w, 0.2, d], [0, 0.22, 0]);
      p.soft(c, [w, 0.5, 0.18], [0, 0.53, -d / 2 + 0.09]);
      for (const s of [-1, 1]) p.soft(c, [0.1, 0.36, d], [s * (w / 2 - 0.05), 0.4, 0]);
      p.soft('#EDE8DD', [w - 0.22, 0.07, d - 0.22], [0, 0.35, 0.08]);
      p.soft(shade(c, 0.12), [w - 0.22, 0.13, d - 0.2], [0, 0.45, 0.09]);
      p.moving({ key: 'badd', pivot: [0, 0.6, -d / 2 + 0.2], hide: [0.7, 0.85] }, () => {
        for (const s of [-1, 1]) p.soft(shade(c, 0.12), [w / 2 - 0.13, 0.38, 0.17], [s * (w / 4 - 0.055), 0.69, -d / 2 + 0.26], [-0.16, 0, 0]);
      });
      // Bedding for the guests, folded until the bed is made
      p.moving({ key: 'badd', pivot: [w / 2 - 0.42, 0.52, 0.16], hide: [0, 0.25] }, () => {
        p.soft('#F1EEE7', [0.5, 0.1, 0.36], [w / 2 - 0.42, 0.57, 0.16]);
        p.soft('#8A9A83', [0.48, 0.06, 0.34], [w / 2 - 0.42, 0.65, 0.16]);
      });
      // The lower half of the bed is drawn out from under the seat and then lifted level with it
      p.moving({ key: 'badd', shift: [0, 0, SOFA_BED_REACH], rise: 0.17 }, () => {
        p.box(shade(c, -0.15), [w - 0.24, 0.05, d - 0.06], [0, 0.17, -0.03]);
        p.soft(shade(c, 0.12), [w - 0.24, 0.13, d - 0.06], [0, 0.265, -0.03]);
      });
      p.moving({ key: 'badd', pivot: [0, 0, d / 2 + SOFA_BED_REACH - 0.1], shift: [0, 0, 0], show: [0.7, 0.72] }, () => {
        for (const s of [-1, 1]) p.box(DARK, [0.03, 0.32, 0.03], [s * (w / 2 - 0.2), 0.16, d / 2 + SOFA_BED_REACH - 0.12], 'metal');
      });
      p.moving({ key: 'badd', pivot: [0, 0.5, 0.4], show: [0.88, 1] }, () => {
        const end = d / 2 + SOFA_BED_REACH;
        const head = -d / 2 + 0.2;
        p.soft('#F1EEE7', [w - 0.2, 0.09, end - head - 0.04], [0, 0.535, (end + head) / 2 - 0.02]);
        p.soft('#8A9A83', [w - 0.16, 0.09, end - head - 0.62], [0, 0.585, end - (end - head - 0.62) / 2 - 0.03]);
        p.soft('#B9C4B3', [w - 0.15, 0.095, 0.2], [0, 0.588, head + 0.7]);
        for (const s of [-1, 1]) p.soft(WHITE, [w / 2 - 0.2, 0.14, 0.42], [s * (w / 4 - 0.05), 0.64, head + 0.25], [0.2, 0, 0]);
      });
      p.legs(DARK, w - 0.1, d - 0.08, 0.13);
      break;
    }
    case 'armchair': {
      const c = color ?? '#8A9A83';
      p.soft(c, [w - 0.1, 0.17, d - 0.12], [0, 0.4, 0.04]);
      p.soft(c, [w - 0.12, 0.6, 0.14], [0, 0.72, -d / 2 + 0.14], [-0.18, 0, 0]);
      p.soft('#EDE8DD', [0.4, 0.28, 0.11], [0, 0.63, -d / 2 + 0.28], [-0.25, 0, 0]);
      for (const s of [-1, 1]) {
        p.box(OAK, [0.05, 0.04, d - 0.1], [s * (w / 2 - 0.025), 0.58, 0]);
        for (const z of [-1, 1]) p.box(OAK, [0.04, 0.57, 0.04], [s * (w / 2 - 0.025), 0.285, z * (d / 2 - 0.09)]);
        p.box(OAK, [0.03, 0.05, d - 0.2], [s * (w / 2 - 0.025), 0.3, 0]);
      }
      break;
    }
    case 'outdoor-chair':
      p.legs(WALNUT, w, d, 0.56, 0.05);
      for (const s of [-1, 1]) p.box(WALNUT, [0.07, 0.035, d], [s * (w / 2 - 0.035), 0.575, 0]);
      p.box(WALNUT, [w - 0.06, 0.05, d - 0.06], [0, 0.26, 0]);
      p.soft('#C9C6BD', [w - 0.14, 0.14, d - 0.12], [0, 0.36, 0.04]);
      p.soft('#C9C6BD', [w - 0.16, 0.42, 0.13], [0, 0.6, -d / 2 + 0.13], [-0.18, 0, 0]);
      break;
    case 'coffee-table':
      p.box(OAK, [w, 0.035, d], [0, 0.38, 0]);
      p.box(OAK, [w - 0.16, 0.02, d - 0.12], [0, 0.14, 0]);
      p.legs(DARK, w - 0.04, d - 0.04, 0.37);
      p.box('#34506E', [0.26, 0.03, 0.19], [-w * 0.24, 0.413, 0.03]);
      p.box('#E8E2D6', [0.22, 0.025, 0.16], [-w * 0.24, 0.44, 0.02]);
      p.tube(CLAY, 0.035, 0.05, 0.14, [w * 0.24, 0.467, -0.04]);
      for (let i = 0; i < 3; i++) p.ball(LEAVES[i], 0.045, [w * 0.24 + (i - 1) * 0.04, 0.6 + (i % 2) * 0.05, -0.04]);
      break;
    case 'side-table':
      p.tube(OAK, w / 2, w / 2, 0.025, [0, 0.49, 0]);
      p.tube(DARK, 0.015, 0.015, 0.48, [0, 0.24, 0], 'metal');
      p.tube(DARK, w * 0.34, w * 0.34, 0.015, [0, 0.008, 0], 'metal');
      p.tube(WHITE, 0.035, 0.028, 0.08, [w * 0.12, 0.54, 0.02], 'gloss');
      p.box('#8A9A83', [0.15, 0.02, 0.11], [-w * 0.14, 0.513, -0.03]);
      break;
    case 'pouf':
      p.add(new THREE.CylinderGeometry(w / 2, w / 2 - 0.02, 0.4, 20), color ?? '#B5674A', [0, 0.22, 0]);
      p.tube(shade(color ?? '#B5674A', 0.12), w / 2 - 0.03, w / 2, 0.03, [0, 0.435, 0]);
      break;
    case 'bench':
      p.legs(OAK, w - 0.06, d - 0.04, 0.38);
      p.box(OAK, [w, 0.04, d], [0, 0.38, 0]);
      p.soft('#D8CBB6', [w - 0.04, 0.09, d - 0.03], [0, 0.44, 0]);
      p.soft('#B5674A', [w * 0.32, 0.03, d + 0.01], [-w * 0.24, 0.5, 0]);
      break;
    case 'sideboard':
    case 'dresser': {
      const h = item.kind === 'sideboard' ? 0.72 : 0.84;
      p.legs(DARK, w - 0.12, d - 0.06, 0.14);
      p.box(shade(OAK, -0.12), [w, h - 0.12, d - 0.03], [0, h / 2 + 0.07, -0.015]);
      addFronts(p, OAK, w, d, 0.14, h, Math.round(w / 0.55), item.kind === 'sideboard' ? 1 : 3);
      p.box(OAK, [w + 0.02, 0.025, d + 0.01], [0, h + 0.022, 0]);
      const top = h + 0.035;
      p.tube(CLAY, 0.05, 0.08, 0.24, [-w * 0.34, top + 0.12, 0]);
      for (let i = 0; i < 5; i++) {
        p.ball(LEAVES[i % 3], 0.06, [-w * 0.34 + Math.cos(i * 1.3) * 0.07, top + 0.32 + (i % 3) * 0.05, Math.sin(i * 1.3) * 0.06]);
      }
      p.tube(BRASS, 0.06, 0.07, 0.02, [w * 0.34, top + 0.01, 0], 'metal');
      p.tube(BRASS, 0.01, 0.01, 0.26, [w * 0.34, top + 0.14, 0], 'metal');
      addLight(p, [w * 0.34, top + 0.34, 0.1], 0.6, 3.5, () => p.tube(LIGHT, 0.07, 0.12, 0.17, [w * 0.34, top + 0.34, 0], 'glow'));
      p.box('#EDE8DD', [0.24, 0.05, 0.17], [w * 0.05, top + 0.025, 0.02]);
      break;
    }
    case 'console':
      p.box(OAK, [w, 0.035, d], [0, 0.82, 0]);
      p.box(OAK, [w - 0.08, 0.1, d - 0.03], [0, 0.75, 0]);
      p.legs(DARK, w - 0.02, d, 0.8, 0.03);
      p.tube('#DAD6CC', 0.05, 0.07, 0.22, [-w * 0.32, 0.95, 0], 'gloss');
      for (let i = 0; i < 4; i++) {
        p.ball(LEAVES[i % 3], 0.05, [-w * 0.32 + (i - 1.5) * 0.045, 1.12 + (i % 2) * 0.07, 0]);
      }
      p.tube('#B98F62', 0.1, 0.07, 0.045, [w * 0.25, 0.86, 0]);
      break;
    case 'bookcase': {
      const h = 2.15;
      const bays = Math.max(1, Math.round(w / 0.8));
      const bw = w / bays;
      p.box(shade(OAK, -0.25), [w, h, 0.02], [0, h / 2 + 0.02, -d / 2 + 0.01]);
      for (let i = 0; i <= bays; i++) {
        p.box(OAK, [0.03, h, d], [-w / 2 + 0.015 + (i * (w - 0.03)) / bays, h / 2 + 0.02, 0]);
      }
      for (let s = 0; s <= 6; s++) {
        const y = 0.06 + (s * (h - 0.05)) / 6;
        p.box(OAK, [w, 0.025, d], [0, y, 0]);
        if (s === 6) break;
        for (let b = 0; b < bays; b++) {
          const x0 = -w / 2 + bw * b + 0.04;
          const what = (seed + s * 3 + b * 5) % 6;
          if (what === 1) {
            p.tube(CLAY, 0.05, 0.07, 0.17, [x0 + bw * 0.3, y + 0.1, 0.02]);
            p.box('#D8CBB6', [bw * 0.36, 0.16, 0.2], [x0 + bw * 0.7 - 0.04, y + 0.095, 0]);
          } else {
            addBooks(p, x0, x0 + bw * (what === 3 ? 0.5 : 0.88), y + 0.013, -0.01, seed + s * 2 + b);
            if (what === 3) {
              p.tube(WHITE, 0.05, 0.04, 0.08, [x0 + bw * 0.72, y + 0.053, 0.02], 'gloss');
              p.ball(LEAVES[s % 3], 0.085, [x0 + bw * 0.72, y + 0.15, 0.02]);
            }
          }
        }
      }
      break;
    }
    case 'library':
      addLibrary(p, item, ceiling, 0, ceiling, seed);
      break;
    case 'desk-screen': {
      // Felt on both sides of the desks' back edges, on two feet
      const felt = color ?? '#6E7F78';
      p.soft(felt, [w, 0.86, d], [0, 0.85, 0]);
      for (let i = 1; i < Math.round(w / 0.2); i++) {
        const x = -w / 2 + (i * w) / Math.round(w / 0.2);
        for (const s of [-1, 1]) p.box(shade(felt, -0.22), [0.006, 0.8, 0.003], [x, 0.85, s * (d / 2)]);
      }
      for (const s of [-1, 1]) {
        p.box(DARK, [0.04, 0.44, 0.03], [s * (w / 2 - 0.2), 0.22, 0], 'metal');
        p.box(DARK, [0.05, 0.015, 0.34], [s * (w / 2 - 0.2), 0.008, 0], 'metal');
      }
      break;
    }
    case 'desk':
      p.box(OAK, [w, 0.035, d], [0, 0.735, 0]);
      p.legs(DARK, w - 0.04, d - 0.04, 0.72);
      p.box('#17191C', [0.58, 0.34, 0.025], [0, 1.09, -d / 2 + 0.14], 'gloss');
      p.box('#3E5C7A', [0.55, 0.31, 0.004], [0, 1.09, -d / 2 + 0.155], 'glow');
      p.box(DARK, [0.05, 0.2, 0.03], [0, 0.85, -d / 2 + 0.12], 'metal');
      p.box(DARK, [0.22, 0.012, 0.15], [0, 0.76, -d / 2 + 0.14], 'metal');
      p.box('#D9DCE0', [0.4, 0.015, 0.13], [0, 0.76, 0.1]);
      p.tube(BRASS, 0.06, 0.07, 0.02, [-w / 2 + 0.16, 0.765, -d / 2 + 0.14], 'metal');
      p.tube(BRASS, 0.008, 0.008, 0.38, [-w / 2 + 0.16, 0.95, -d / 2 + 0.14], 'metal');
      addLight(p, [-w / 2 + 0.16, 1.08, -d / 2 + 0.2], 0.6, 3, () =>
        p.tube(LIGHT, 0.045, 0.085, 0.1, [-w / 2 + 0.16, 1.17, -d / 2 + 0.17], 'glow')
      );
      p.tube(WHITE, 0.035, 0.03, 0.09, [w / 2 - 0.16, 0.8, 0], 'gloss');
      break;
    case 'desk-chair':
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5;
        p.box(DARK, [0.26, 0.03, 0.035], [Math.cos(a) * 0.13, 0.06, Math.sin(a) * 0.13], 'metal', [0, -a, 0]);
        p.ball(DARK, 0.028, [Math.cos(a) * 0.25, 0.028, Math.sin(a) * 0.25]);
      }
      p.tube(DARK, 0.025, 0.025, 0.36, [0, 0.25, 0], 'metal');
      p.soft('#4D5862', [0.48, 0.08, 0.46], [0, 0.46, 0.02]);
      p.soft('#4D5862', [0.44, 0.52, 0.07], [0, 0.82, -0.22], [-0.08, 0, 0]);
      break;

    // --- Bedrooms ---
    case 'bed': {
      const c = color ?? '#A9ABA8';
      p.soft(shade(c, -0.18), [w + 0.06, 1.05, 0.1], [0, 0.55, -d / 2 + 0.05]);
      p.box(OAK, [w, 0.16, d - 0.1], [0, 0.22, 0.05]);
      p.legs(DARK, w - 0.12, d - 0.16, 0.15, 0.05);
      p.soft(WHITE, [w - 0.04, 0.24, d - 0.12], [0, 0.42, 0.05]);
      const cover = d - 0.75;
      p.soft(LINEN, [w + 0.05, 0.13, cover], [0, 0.52, d / 2 - cover / 2 + 0.01]);
      p.soft(shade(LINEN, 0.35), [w + 0.055, 0.135, 0.22], [0, 0.524, d / 2 - cover + 0.08]);
      p.soft(c, [w + 0.07, 0.14, 0.6], [0, 0.522, d / 2 - 0.42]);
      const pillows = w > 1.35 ? 2 : 1;
      const pw = w / pillows;
      for (let i = 0; i < pillows; i++) {
        const x = -w / 2 + pw * (i + 0.5);
        p.soft(WHITE, [Math.min(0.72, pw - 0.08), 0.15, 0.46], [x, 0.63, -d / 2 + 0.36], [0.35, 0, 0]);
        p.soft(c, [Math.min(0.46, pw - 0.2), 0.36, 0.12], [x, 0.73, -d / 2 + 0.56], [-0.42, 0, 0]);
      }
      break;
    }
    case 'nightstand':
      p.legs(DARK, w - 0.06, d - 0.06, 0.14, 0.03);
      p.box(shade(OAK, -0.12), [w, 0.34, d - 0.03], [0, 0.31, -0.015]);
      addFronts(p, OAK, w, d, 0.15, 0.47, 1, 2);
      p.box(OAK, [w + 0.01, 0.02, d], [0, 0.49, 0]);
      p.tube(CLAY, 0.05, 0.07, 0.14, [-w * 0.16, 0.57, -0.04]);
      addLight(p, [-w * 0.16, 0.8, 0.05], 0.55, 3.2, () => p.tube(LIGHT, 0.075, 0.12, 0.17, [-w * 0.16, 0.73, -0.04], 'glow'));
      p.box('#34506E', [0.13, 0.025, 0.18], [w * 0.24, 0.513, 0.02]);
      p.box('#EDE8DD', [0.12, 0.02, 0.17], [w * 0.24, 0.535, 0.02]);
      break;
    case 'wardrobe': {
      const c = color ?? '#EAE6DE';
      const columns = Math.max(1, Math.round(w / 0.5));
      const cw = w / columns;
      p.box(DARK, [w, 0.06, d - 0.08], [0, 0.03, -0.03]);
      addShell(p, shade(c, -0.2), shade(c, -0.06), w, d, 0.06, 2.24);
      p.box(shade(c, -0.06), [w - 0.04, 0.02, d - 0.08], [0, 1.88, -0.02]);
      p.tube(STEEL, 0.012, 0.012, w - 0.04, [0, 1.78, -0.02], 'metal', [0, 0, Math.PI / 2]);
      const clothes = ['#EDE8DD', '#34506E', '#8A9A83', '#3B4048', '#B5674A', '#C9C6BD', '#6F7C8A'];
      for (let i = 0; i < Math.floor((w - 0.12) / 0.085); i++) {
        const long = 0.7 + ((seed + i * 3) % 4) * 0.14;
        p.soft(clothes[(seed + i * 2 + (i % 3)) % 7], [0.055, long, d - 0.2], [-w / 2 + 0.1 + i * 0.085, 1.76 - long / 2, -0.03]);
      }
      for (let i = 0; i < columns; i++) p.soft(clothes[(i * 2 + 5) % 7], [cw * 0.6, 0.2, d - 0.2], [-w / 2 + cw * (i + 0.5), 1.99, -0.02]);
      for (let i = 0; i < columns; i++) {
        const x = -w / 2 + cw * (i + 0.5);
        const side = i % 2 ? 1 : -1;
        p.moving(swingDoor('lucka', x + side * (cw / 2 - 0.005), d, side), () => {
          p.box(c, [cw - 0.008, 2.172, 0.02], [x, 1.15, d / 2 - 0.01]);
          p.box(BRASS, [0.012, 0.2, 0.02], [x - side * (cw / 2 - 0.045), 1.15, d / 2 + 0.012], 'metal');
        });
      }
      break;
    }
    case 'open-wardrobe': {
      const h = 2.25;
      p.box(shade(OAK, -0.22), [w, h, 0.02], [0, h / 2, -d / 2 + 0.01]);
      const bays = Math.max(1, Math.round(w / 0.9));
      const bw = w / bays;
      for (let i = 0; i <= bays; i++) p.box(OAK, [0.03, h, d], [-w / 2 + 0.015 + (i * (w - 0.03)) / bays, h / 2, 0]);
      for (const y of [0.06, 1.95, h]) p.box(OAK, [w, 0.03, d], [0, y, 0]);
      addLight(p, [0, 1.85, d / 2 + 0.1], 0.6, 3, () => p.box(LIGHT, [w - 0.08, 0.012, 0.02], [0, 1.93, d / 2 - 0.05], 'glow'));
      const clothes = ['#EDE8DD', '#34506E', '#8A9A83', '#3B4048', '#B5674A', '#C9C6BD', '#6F7C8A', '#D8CBB6'];
      for (let b = 0; b < bays; b++) {
        const x0 = -w / 2 + bw * b;
        p.tube(STEEL, 0.012, 0.012, bw - 0.05, [x0 + bw / 2, 1.82, 0], 'metal', [0, 0, Math.PI / 2]);
        const low = b % 2 === 1;
        if (low) {
          // Drawers below shirts, long coats in the next section
          p.box(shade(OAK, -0.12), [bw - 0.05, 0.66, d - 0.06], [x0 + bw / 2, 0.4, -0.02]);
          for (let r = 0; r < 3; r++) {
            p.box(OAK, [bw - 0.06, 0.205, 0.02], [x0 + bw / 2, 0.19 + r * 0.215, d / 2 - 0.04]);
            p.box(BRASS, [0.14, 0.012, 0.02], [x0 + bw / 2, 0.24 + r * 0.215, d / 2 - 0.02], 'metal');
          }
        } else {
          for (let i = 0; i < 3; i++) p.soft([DARK, '#8B5E3C', WHITE][i], [0.2, 0.09, 0.27], [x0 + bw * (0.25 + i * 0.25), 0.12, 0.06]);
        }
        const n = Math.floor((bw - 0.12) / 0.075);
        for (let i = 0; i < n; i++) {
          const len = low ? 0.72 : 0.95 + ((seed + i * 3) % 4) * 0.1;
          p.soft(clothes[(seed + b * 3 + i * (i % 3 ? 1 : 2)) % clothes.length], [0.052, len, 0.4], [x0 + 0.09 + i * 0.075, 1.8 - len / 2, 0]);
        }
        p.box(['#D8CBB6', '#A9ABA8'][b % 2], [bw * 0.55, 0.2, 0.34], [x0 + bw / 2, 2.07, 0]);
      }
      break;
    }

    // --- Bathroom, sauna and laundry ---
    case 'toilet':
      p.box(WHITE, [w * 1.25, 1.1, 0.12], [0, 0.55, -d / 2 + 0.06]);
      p.box(STEEL, [0.24, 0.16, 0.01], [0, 0.96, -d / 2 + 0.125], 'metal');
      p.add(new THREE.CylinderGeometry(w / 2, w * 0.36, 0.32, 20).scale(1, 1, 1.3), '#FAFAF8', [0, 0.27, 0.07], 'gloss');
      p.add(new THREE.CylinderGeometry(w / 2 + 0.004, w / 2 + 0.004, 0.03, 20).scale(1, 1, 1.3), WHITE, [0, 0.445, 0.07], 'gloss');
      break;
    case 'vanity': {
      const sinks = w > 1.3 ? 2 : 1;
      p.box(shade(OAK, -0.12), [w, 0.48, d - 0.03], [0, 0.6, -0.015]);
      addFronts(p, OAK, w, d, 0.36, 0.84, sinks, 2);
      p.box(STONE, [w + 0.02, 0.03, d + 0.01], [0, 0.855, 0], 'gloss');
      for (let i = 0; i < sinks; i++) {
        const x = -w / 2 + (w / sinks) * (i + 0.5);
        p.add(new THREE.CylinderGeometry(0.2, 0.15, 0.11, 24), '#FAFAF8', [x, 0.925, 0.03], 'gloss');
        p.add(new THREE.CylinderGeometry(0.175, 0.175, 0.004, 24), '#D4D8DB', [x, 0.98, 0.03], 'gloss');
        addTap(p, x, 0.87, -d / 2 + 0.06);
        p.tube('#C7D8E2', 0.31, 0.31, 0.015, [x, 1.62, -d / 2 + 0.015], 'metal', [Math.PI / 2, 0, 0]);
        p.moving({ key: 'lampa', shine: true }, () =>
          p.tube(LIGHT, 0.33, 0.33, 0.008, [x, 1.62, -d / 2 + 0.006], 'glow', [Math.PI / 2, 0, 0])
        );
      }
      p.lights.push({ key: 'lampa', at: [0, 1.62, 0.1], power: 0.8, reach: 4 });
      p.tube('#6E8F78', 0.03, 0.03, 0.15, [w / 2 - 0.07, 0.945, -0.08], 'gloss');
      break;
    }
    case 'shower':
      p.box('#C3C7C9', [w, 0.012, d], [0, 0.008, 0], 'gloss');
      p.box(STEEL, [w * 0.6, 0.006, 0.06], [0, 0.018, -d / 2 + 0.1], 'metal');
      p.box('#CFE2EA', [w, 2.02, 0.012], [0, 1.03, d / 2 - 0.006], 'glass');
      p.box(DARK, [w, 0.025, 0.025], [0, 2.05, d / 2 - 0.006], 'metal');
      p.tube(BRASS, 0.012, 0.012, 1.15, [0, 1.55, -d / 2 + 0.05], 'metal');
      p.box(BRASS, [0.02, 0.02, 0.34], [0, 2.12, -d / 2 + 0.2], 'metal');
      p.tube(BRASS, 0.13, 0.13, 0.015, [0, 2.09, -d / 2 + 0.36], 'metal');
      p.box(BRASS, [0.24, 0.04, 0.05], [0, 1.05, -d / 2 + 0.05], 'metal');
      addRain(p, 0, -d / 2 + 0.36, 2.08, 0.02);
      break;
    case 'bathtub': {
      const height = 0.56;
      const rounded = (path: THREE.Path, bw: number, bd: number, r: number) => {
        const [x, y] = [bw / 2, bd / 2];
        path.moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y);
        path.lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
        return path;
      };
      const rim = rounded(new THREE.Shape(), w, d, 0.04) as THREE.Shape;
      rim.holes.push(rounded(new THREE.Path(), w - 0.14, d - 0.14, 0.2));
      const up: Vec3 = [-Math.PI / 2, 0, 0];
      p.add(new THREE.ExtrudeGeometry(rim, { depth: height, bevelEnabled: false, curveSegments: 10 }), '#FAFAF8', [0, 0, 0], 'gloss', up);
      p.box('#EEF1F1', [w - 0.1, 0.1, d - 0.1], [0, 0.09, 0], 'gloss');
      p.moving({ key: 'vatten', shift: [0, 0.255, 0], show: [0, 0.04] }, () =>
        p.add(new THREE.ShapeGeometry(rounded(new THREE.Shape(), w - 0.13, d - 0.13, 0.2) as THREE.Shape, 10), '#A9D3E0', [0, 0.145, 0], 'gloss', up)
      );
      // Mixer on the wall in the middle, a tray with a candle across the tub
      p.box(BRASS, [0.26, 0.04, 0.05], [0, 0.76, -d / 2 + 0.03], 'metal');
      p.box(BRASS, [0.03, 0.02, 0.2], [0, 0.74, -d / 2 + 0.12], 'metal');
      p.box(OAK, [0.18, 0.02, d - 0.04], [w * 0.14, height + 0.012, 0]);
      p.tube('#E9DFC9', 0.03, 0.03, 0.08, [w * 0.14, height + 0.062, -0.1]);
      p.soft('#8A9A83', [0.24, 0.05, 0.3], [w / 2 - 0.16, height + 0.03, 0.02]);
      break;
    }
    case 'corner-bath': {
      const height = 0.58;
      const up: Vec3 = [-Math.PI / 2, 0, 0];
      // The corner of the room is at the back left; the long front is cut off in a soft curve
      const outline = <T extends THREE.Path>(path: T, by: number, r: number) => {
        const [x0, x1] = [-w / 2 + by, w / 2 - by];
        // Shapes are drawn with y towards the back
        const [y1, y0] = [d / 2 - by, -d / 2 + by];
        const [cx, cy] = [x0 + (x1 - x0) * 0.52, y1 - (y1 - y0) * 0.52];
        path.moveTo(x0 + r, y1).lineTo(x1 - r, y1).quadraticCurveTo(x1, y1, x1, y1 - r).lineTo(x1, cy + r);
        path.bezierCurveTo(x1, cy - 0.2 * d, cx + 0.2 * w, y0, cx - r, y0);
        path.lineTo(x0 + r, y0).quadraticCurveTo(x0, y0, x0, y0 + r).lineTo(x0, y1 - r).quadraticCurveTo(x0, y1, x0 + r, y1);
        return path;
      };
      const rim = outline(new THREE.Shape(), 0, 0.03);
      rim.holes.push(outline(new THREE.Path(), 0.12, 0.16));
      p.add(new THREE.ExtrudeGeometry(rim, { depth: height, bevelEnabled: false, curveSegments: 16 }), '#FAFAF8', [0, 0, 0], 'gloss', up);
      p.add(new THREE.ShapeGeometry(outline(new THREE.Shape(), 0.1, 0.16), 16), '#EEF1F1', [0, 0.12, 0], 'gloss', up);
      p.moving({ key: 'vatten', shift: [0, 0.31, 0], show: [0, 0.04] }, () =>
        p.add(new THREE.ShapeGeometry(outline(new THREE.Shape(), 0.1, 0.16), 16), '#A9D3E0', [0, 0.13, 0], 'gloss', up)
      );
      // Mixer in the corner, and a headrest for each of the two on either side of it
      p.tube(BRASS, 0.018, 0.018, 0.2, [-w / 2 + 0.15, height + 0.1, -d / 2 + 0.15], 'metal');
      p.box(BRASS, [0.03, 0.025, 0.2], [-w / 2 + 0.21, height + 0.19, -d / 2 + 0.21], 'metal', [0, Math.PI / 4, 0]);
      p.soft('#E4E0D6', [0.07, 0.1, 0.32], [w / 2 - 0.1, height + 0.04, -d / 2 + 0.42]);
      p.soft('#E4E0D6', [0.32, 0.1, 0.07], [-w / 2 + 0.42, height + 0.04, d / 2 - 0.1]);
      break;
    }
    case 'bath-shower': {
      const back = -d / 2;
      // Thermostat, riser to a large rain shower, and a hand shower on its own rail with a hose
      p.box(BRASS, [0.28, 0.045, 0.06], [0, 1.05, back + 0.04], 'metal');
      p.tube(BRASS, 0.011, 0.011, 1.1, [0, 1.6, back + 0.04], 'metal');
      p.box(BRASS, [0.022, 0.022, d / 2 - 0.03], [0, 2.15, back / 2 + 0.02], 'metal');
      p.tube(BRASS, 0.012, 0.012, 0.05, [0, 2.12, 0], 'metal');
      p.tube(BRASS, 0.13, 0.13, 0.014, [0, 2.09, 0], 'metal');
      addRain(p, 0, 0, 2.08, 0.3);
      p.box(BRASS, [0.05, 0.03, 0.07], [0, 1.62, back + 0.07], 'metal');
      p.tube(BRASS, 0.012, 0.012, 0.2, [0, 1.6, back + 0.12], 'metal', [0.25, 0, 0]);
      p.tube(BRASS, 0.05, 0.03, 0.03, [0, 1.7, back + 0.16], 'metal', [1.2, 0, 0]);
      const hose = new THREE.CatmullRomCurve3(
        [[0, 1.5, 0.095], [0.05, 1.2, 0.12], [0.09, 0.85, 0.12], [0.12, 0.8, 0.1], [0.12, 1.03, 0.05]].map(
          ([x, y, z]) => new THREE.Vector3(x, y, back + z)
        )
      );
      p.add(new THREE.TubeGeometry(hose, 24, 0.007, 6), BRASS, [0, 0, 0], 'metal');
      break;
    }
    case 'shower-screen':
      p.box('#CFE2EA', [w, 1.45, 0.01], [0, 1.295, 0], 'glass');
      for (const y of [0.575, 2.02]) p.box(DARK, [w, 0.018, 0.02], [0, y, 0], 'metal');
      for (const s of [-1, 1]) p.box(DARK, [0.018, 1.46, 0.02], [s * (w / 2 - 0.009), 1.297, 0], 'metal');
      break;
    case 'towel-rail':
      for (const s of [-1, 1]) p.box(DARK, [0.02, 1.0, 0.02], [s * (w / 2 - 0.01), 1.3, 0], 'metal');
      for (let i = 0; i < 7; i++) p.box(DARK, [w, 0.018, 0.018], [0, 0.86 + i * 0.145, 0], 'metal');
      p.soft('#EDE8DD', [w * 0.7, 0.5, 0.05], [0, 1.2, 0.03]);
      p.soft('#8A9A83', [w * 0.6, 0.24, 0.05], [0, 1.63, 0.03]);
      break;
    case 'sauna-bench': {
      const wood = '#D9B98C';
      const tier = (y: number, z0: number, depth: number) => {
        const slats = Math.round(depth / 0.1);
        for (let i = 0; i < slats; i++) p.box(wood, [w, 0.03, depth / slats - 0.012], [0, y, z0 + (depth / slats) * (i + 0.5)]);
        p.box(shade(wood, -0.2), [w, 0.09, 0.03], [0, y - 0.06, z0 + depth - 0.02]);
        for (const s of [-1, 0, 1]) p.box(shade(wood, -0.2), [0.05, y - 0.02, 0.05], [s * (w / 2 - 0.06), (y - 0.02) / 2, z0 + depth - 0.05]);
      };
      tier(0.92, -d / 2, d * 0.54);
      tier(0.48, -d / 2 + d * 0.54, d * 0.46);
      for (const y of [1.28, 1.4]) p.box(wood, [w, 0.07, 0.025], [0, y, -d / 2 + 0.03]);
      p.box(LIGHT, [w - 0.1, 0.012, 0.012], [0, 0.86, -d / 2 + d * 0.54 - 0.05], 'glow');
      p.soft('#EDE8DD', [0.42, 0.02, d * 0.5], [-w * 0.22, 0.945, -d * 0.24]);
      break;
    }
    case 'sauna-heater':
      p.box(DARK, [w, 0.62, d], [0, 0.39, 0], 'metal');
      p.box('#FF9A4D', [w * 0.6, 0.02, 0.01], [0, 0.2, d / 2 + 0.003], 'glow');
      p.legs(DARK, w, d, 0.1);
      for (let i = 0; i < 22; i++) {
        const x = ((i * 37) % 100) / 100 - 0.5;
        const z = ((i * 61) % 100) / 100 - 0.5;
        p.ball(['#7E8287', '#6A6E73', '#93979B'][i % 3], 0.065, [x * (w - 0.12), 0.72 + (i % 3) * 0.035, z * (d - 0.12)], 'matte', [1, 0.75, 0.9]);
      }
      break;
    case 'bucket':
      p.tube('#C79F6E', w / 2, w * 0.42, 0.24, [0, 0.12, 0]);
      for (const y of [0.05, 0.19]) p.tube(DARK, w * 0.5, w * 0.49, 0.015, [0, y, 0], 'metal');
      p.box('#C79F6E', [0.025, 0.3, 0.025], [0.05, 0.28, 0], 'matte', [0, 0, -0.35]);
      break;
    case 'washer':
    case 'dryer':
      p.box('#F1F2F3', [w - 0.01, 0.88, d - 0.02], [0, 0.45, -0.01], 'gloss');
      p.box('#DADDE0', [w - 0.03, 0.12, 0.012], [0, 0.82, d / 2 - 0.014], 'gloss');
      p.tube('#A5ABB1', 0.175, 0.175, 0.01, [0, 0.43, d / 2 - 0.02], 'metal', [Math.PI / 2, 0, 0]);
      p.tube('#1E2328', 0.15, 0.15, 0.012, [0, 0.43, d / 2 - 0.019], 'matte', [Math.PI / 2, 0, 0]);
      for (let i = 0; i < 4; i++) p.ball(['#EDE8DD', '#34506E', '#B5674A', '#8A9A83'][i], 0.05, [-0.075 + i * 0.05, 0.35 + (i % 2) * 0.02, d / 2 - 0.018], 'matte', [1, 0.8, 0.3]);
      p.moving(swingDoor('lucka', -0.2, d, -1), () => {
        p.tube('#C3C7CB', 0.2, 0.2, 0.03, [0, 0.43, d / 2 + 0.006], 'metal', [Math.PI / 2, 0, 0]);
        p.tube('#2C343D', 0.155, 0.155, 0.042, [0, 0.43, d / 2 + 0.006], 'gloss', [Math.PI / 2, 0, 0]);
      });
      p.box('#7FD0E0', [0.1, 0.035, 0.004], [0.12, 0.82, d / 2 - 0.006], 'glow');
      break;
    case 'heat-pump':
      p.box('#EDEFF1', [w, 1.95, d], [0, 0.99, 0], 'gloss');
      p.box('#C9CDD2', [w, 0.012, 0.01], [0, 1.2, d / 2 + 0.002]);
      p.box('#17191C', [0.22, 0.13, 0.012], [0, 1.52, d / 2 + 0.004], 'gloss');
      p.box('#7FD0E0', [0.16, 0.07, 0.004], [0, 1.52, d / 2 + 0.011], 'glow');
      for (const x of [-0.12, 0, 0.12]) p.tube(STEEL, 0.022, 0.022, 0.6, [x, 2.26, -d / 4], 'metal');
      break;
    case 'basket':
      p.tube('#B98F62', w * 0.48, w * 0.4, 0.46, [0, 0.23, 0]);
      for (const y of [0.12, 0.24, 0.36]) p.tube('#A27B50', w * 0.475, w * 0.46, 0.02, [0, y, 0]);
      p.soft('#EDE8DD', [w * 0.62, 0.12, w * 0.55], [0, 0.48, 0]);
      break;

    // --- Decoration ---
    case 'rug': {
      const c = color ?? '#A89778';
      p.box(c, [w, 0.012, d], [0, 0.006, 0]);
      const m = Math.min(0.12, w * 0.1, d * 0.1);
      p.box(shade(c, -0.3), [w - m, 0.003, d - m], [0, 0.013, 0]);
      p.box(c, [w - m * 1.7, 0.003, d - m * 1.7], [0, 0.0145, 0]);
      break;
    }
    case 'round-rug': {
      const c = color ?? '#A89778';
      const disc = (r: number, y: number, tone: string) =>
        p.add(new THREE.CylinderGeometry(r, r, 0.004, 40).scale(1, 1, d / w), tone, [0, y, 0]);
      disc(w / 2, 0.006, c);
      disc(w * 0.42, 0.009, shade(c, -0.3));
      disc(w * 0.38, 0.012, c);
      break;
    }
    case 'plant':
      addPlant(p, w * 1.9, w, seed % 2 ? CLAY : '#DAD6CC');
      break;
    case 'tree':
      addPlant(p, 1.75, w * 1.15, seed % 2 ? '#4A4F55' : '#DAD6CC');
      break;
    case 'planter':
      p.box(WALNUT, [w, 0.42, d], [0, 0.21, 0]);
      p.box('#4A3A2C', [w - 0.05, 0.01, d - 0.05], [0, 0.422, 0]);
      for (let i = 0; i < Math.round(w / 0.11); i++) {
        const x = -w / 2 + 0.08 + ((w - 0.16) * i) / Math.max(1, Math.round(w / 0.11) - 1);
        p.ball(LEAVES[i % 3], 0.1, [x, 0.5 + (i % 3) * 0.05, ((i % 2) - 0.5) * d * 0.3], 'matte', [1, 1.15, 1]);
        if (i % 3 === 1) p.ball(['#C9A3C9', '#EDE8DD'][i % 2], 0.03, [x, 0.7, 0.03]);
      }
      break;
    case 'floor-lamp':
      p.tube(DARK, 0.14, 0.15, 0.02, [0, 0.01, 0], 'metal');
      p.tube(DARK, 0.011, 0.011, 1.45, [0, 0.74, 0], 'metal');
      addLight(p, [0, 1.5, 0], 0.9, 5, () => p.tube(LIGHT, w * 0.36, w * 0.5, 0.26, [0, 1.52, 0], 'glow'));
      break;
    case 'pendant': {
      const long = w > 1;
      const drop = getPendantHeight(w, standard);
      if (long) {
        p.box(DARK, [w, 0.05, 0.05], [0, drop, 0], 'metal');
        addLight(p, [0, drop - 0.12, 0], 1.3, 6.5, () => p.box(LIGHT, [w - 0.04, 0.012, 0.035], [0, drop - 0.03, 0], 'glow'));
        for (const s of [-1, 1]) p.tube(DARK, 0.004, 0.004, ceiling - drop, [s * w * 0.36, (ceiling + drop) / 2, 0]);
      } else {
        p.tube(DARK, 0.004, 0.004, ceiling - drop, [0, (ceiling + drop) / 2, 0]);
        p.tube(color ?? '#E9E3D6', w * 0.12, w / 2, w * 0.42, [0, drop, 0]);
        // Small lamps hang several together
        const power = Math.min(1.3, 0.45 + w * 1.4);
        addLight(p, [0, drop - w * 0.3, 0], power, 6, () => p.ball(LIGHT, w * 0.17, [0, drop - w * 0.2, 0], 'glow'));
      }
      p.tube(DARK, 0.05, 0.05, 0.02, [0, ceiling - 0.01, 0]);
      break;
    }
    case 'picture': {
      const h = w > 0.95 ? w * 0.68 : w * 1.3;
      const y = 1.58;
      const c = color ?? '#34506E';
      p.box(seed % 2 ? OAK : DARK, [w, h, 0.025], [0, y, -0.005]);
      p.box('#FAF7F0', [w - 0.03, h - 0.03, 0.006], [0, y, 0.01]);
      // Calm abstract shapes, a different layout for each picture
      const iw = w * 0.72;
      const ih = h * 0.76;
      p.box(shade(c, 0.72), [iw, ih, 0.004], [0, y, 0.013]);
      if (seed % 3 === 0) {
        p.tube(c, iw * 0.26, iw * 0.26, 0.004, [iw * 0.08, y + ih * 0.16, 0.016], 'matte', [Math.PI / 2, 0, 0]);
        p.box(shade(c, -0.35), [iw, ih * 0.24, 0.004], [0, y - ih * 0.38, 0.016]);
        p.box(shade(c, 0.35), [iw, ih * 0.1, 0.004], [0, y - ih * 0.21, 0.017]);
      } else if (seed % 3 === 1) {
        p.box(c, [iw * 0.42, ih * 0.62, 0.004], [-iw * 0.2, y - ih * 0.12, 0.016]);
        p.box('#C79A4B', [iw * 0.36, ih * 0.34, 0.004], [iw * 0.2, y + ih * 0.2, 0.017]);
        p.box(shade(c, -0.4), [iw * 0.5, ih * 0.14, 0.004], [iw * 0.16, y - ih * 0.3, 0.018]);
      } else {
        for (let i = 0; i < 4; i++) {
          p.box(shade(c, 0.45 - i * 0.24), [iw, ih * 0.15, 0.004], [0, y + ih * (0.02 - i * 0.142), 0.015 + i * 0.0005]);
        }
        p.tube('#C79A4B', iw * 0.13, iw * 0.13, 0.004, [-iw * 0.2, y + ih * 0.28, 0.016], 'matte', [Math.PI / 2, 0, 0]);
      }
      break;
    }
    case 'mirror':
      p.box(BRASS, [w, w * 1.7, 0.02], [0, 1.45, -0.008], 'metal');
      p.box('#C7D8E2', [w - 0.03, w * 1.7 - 0.03, 0.006], [0, 1.45, 0.006], 'metal');
      break;
    case 'coat-rack':
      p.box(OAK, [w, 0.12, 0.025], [0, 1.72, -d / 2 + 0.013]);
      for (let i = 0; i < 3; i++) {
        const x = (i - 1) * w * 0.32;
        p.box(DARK, [0.02, 0.05, 0.07], [x, 1.7, -d / 2 + 0.05], 'metal');
        p.soft(['#34506E', '#C9C6BD', '#8A9A83'][(seed + i) % 3], [Math.min(0.28, w * 0.29), 0.75 - (i % 2) * 0.12, 0.1], [x, 1.32 + (i % 2) * 0.06, -d / 2 + 0.09]);
      }
      break;
    case 'curtain': {
      const c = color ?? '#DDD8CC';
      p.tube(BRASS, 0.012, 0.012, w + 0.1, [0, 2.42, 0], 'metal', [0, 0, Math.PI / 2]);
      const panel = w * 0.14;
      const folds = Math.max(3, Math.round(panel / 0.07));
      for (const s of [-1, 1]) p.moving({ key: 'gardin', pivot: [(s * w) / 2, 0, 0], grow: [0.51 / 0.14, 1, 1] }, () => {
        for (let i = 0; i < folds; i++) {
          p.tube(i % 2 ? c : shade(c, -0.07), 0.036, 0.042, 2.36, [s * (w / 2 - (panel * (i + 0.5)) / folds), 1.21, (i % 2) * 0.02]);
        }
      });
      break;
    }
    case 'blind': {
      const c = color ?? '#DDD8CC';
      // Rolled up above the window until it is drawn down
      const cloth = 0.06;
      p.moving({ key: 'gardin', pivot: [0, 2.35, 0], grow: [1, 1.42 / cloth, 1] }, () => p.box(c, [w - 0.06, cloth, 0.004], [0, 2.35 - cloth / 2, 0.035]));
      p.tube(c, 0.045, 0.045, w - 0.04, [0, 2.35, 0], 'matte', [0, 0, Math.PI / 2]);
      for (const s of [-1, 1]) p.box(WHITE, [0.02, 0.1, 0.1], [s * (w / 2 - 0.01), 2.35, 0]);
      p.moving({ key: 'gardin', shift: [0, -1.36, 0] }, () => p.box(OAK, [w - 0.04, 0.025, 0.018], [0, 2.28, 0.035]));
      break;
    }

    // --- Outdoors ---
    case 'lounger':
      p.box(WALNUT, [w, 0.05, d], [0, 0.28, 0]);
      p.legs(WALNUT, w, d, 0.27, 0.05);
      p.soft('#E6E0D5', [w - 0.06, 0.1, d * 0.62], [0, 0.35, d * 0.18]);
      p.soft('#E6E0D5', [w - 0.06, 0.1, d * 0.42], [0, 0.5, -d * 0.28], [0.52, 0, 0]);
      p.soft('#C79A4B', [w * 0.6, 0.09, 0.2], [0, 0.7, -d * 0.36], [0.52, 0, 0]);
      break;
    case 'grill':
      p.box('#4A4F55', [w, 0.8, d - 0.06], [0, 0.46, 0]);
      p.box(STEEL, [w + 0.02, 0.03, d], [0, 0.88, 0], 'metal');
      addFronts(p, '#5B6168', w, d - 0.06, 0.08, 0.84, 2);
      p.box('#17191C', [w * 0.56, 0.12, d - 0.1], [0, 0.95, 0], 'metal');
      p.add(new THREE.CylinderGeometry(d * 0.42, d * 0.42, w * 0.56, 20, 1, false, 0, Math.PI), '#17191C', [0, 1.0, 0], 'gloss', [0, 0, Math.PI / 2]);
      p.box(STEEL, [w * 0.4, 0.02, 0.03], [0, 1.1, d * 0.42], 'metal');
      break;
    case 'outdoor-kitchen': {
      // Slate-coloured base with a stone top that turns down over both ends
      const base = '#4B4A46';
      const top = '#CFC8BC';
      const front = '#8C6544';
      p.box(base, [w - 0.08, 0.82, d - 0.06], [0, 0.45, -0.02]);
      p.box(DARK, [w - 0.1, 0.08, d - 0.12], [0, 0.04, -0.03]);
      p.box(top, [w, 0.06, d + 0.04], [0, 0.9, 0]);
      for (const s of [-1, 1]) p.box(top, [0.06, 0.9, d + 0.04], [s * (w / 2 - 0.03), 0.45, 0]);
      // Slatted doors in thermowood
      const doors = Math.max(3, Math.round(w / 0.62));
      const dw = (w - 0.16) / doors;
      for (let i = 0; i < doors; i++) {
        const x = -w / 2 + 0.08 + dw * (i + 0.5);
        for (let k = 0; k < 7; k++) {
          p.box(k % 2 ? front : shade(front, 0.08), [dw - 0.02, 0.098, 0.022], [x, 0.14 + k * 0.106, d / 2 - 0.04]);
        }
        p.box(STEEL, [0.014, 0.2, 0.025], [x + (i % 2 ? -1 : 1) * (dw / 2 - 0.05), 0.66, d / 2 - 0.015], 'metal');
      }
      // Gas grill with its hood closed, sunk into the top
      const gx = -w * 0.2;
      p.box('#1B1D21', [0.92, 0.28, 0.03], [gx, 0.75, d / 2 - 0.02], 'gloss');
      for (let i = 0; i < 4; i++) {
        p.tube(STEEL, 0.024, 0.026, 0.035, [gx - 0.3 + i * 0.2, 0.8, d / 2 + 0.01], 'metal', [Math.PI / 2, 0, 0]);
      }
      p.box(STEEL, [0.94, 0.06, d - 0.08], [gx, 0.955, 0], 'metal');
      p.add(new THREE.CylinderGeometry(d * 0.38, d * 0.38, 0.88, 24, 1, false, -Math.PI / 2, Math.PI), '#2A2D32', [gx, 0.98, -0.02], 'metal', [0, 0, Math.PI / 2]);
      p.tube(STEEL, 0.014, 0.014, 0.7, [gx, 1.1, d * 0.37], 'metal', [0, 0, Math.PI / 2]);
      p.tube(WHITE, 0.035, 0.035, 0.012, [gx, 1.14, d * 0.29], 'gloss', [Math.PI / 2.6, 0, 0]);
      // Sink, chopping board and herbs
      const sx = w * 0.13;
      p.box(STEEL, [0.48, 0.012, 0.38], [sx, 0.932, 0.02], 'metal');
      p.box('#6F757C', [0.42, 0.01, 0.32], [sx, 0.938, 0.02], 'metal');
      addTap(p, sx, 0.93, -d / 2 + 0.09);
      p.box(OAK, [0.4, 0.03, 0.26], [sx + 0.52, 0.945, 0.08]);
      for (let i = 0; i < 3; i++) p.ball('#B5392B', 0.032, [sx + 0.44 + i * 0.075, 0.99, 0.06 + (i % 2) * 0.05], 'gloss');
      // Pizza oven at the end
      const ox = w / 2 - 0.42;
      p.ball('#C98F6B', 0.33, [ox, 0.95, -0.02], 'matte', [1, 0.98, 0.94]);
      p.box('#2A1A12', [0.27, 0.16, 0.05], [ox, 1.02, 0.28]);
      p.box('#FF9A3C', [0.19, 0.06, 0.055], [ox, 0.98, 0.285], 'glow');
      p.box('#A9704F', [0.34, 0.035, 0.09], [ox, 1.115, 0.28]);
      p.tube(DARK, 0.055, 0.055, 0.36, [ox, 1.4, -0.08], 'metal');
      for (let i = 0; i < 3; i++) {
        const x = -w / 2 + 0.16 + i * 0.15;
        p.tube(CLAY, 0.06, 0.045, 0.11, [x, 0.985, -d / 2 + 0.13]);
        p.ball(LEAVES[i], 0.085, [x, 1.09, -d / 2 + 0.13], 'leaf');
      }
      // Light strip under the front edge
      p.box(LIGHT, [w - 0.2, 0.012, 0.012], [0, 0.862, d / 2 + 0.005], 'glow');
      break;
    }
    case 'parasol': {
      const canvas = color ?? '#B9A07A';
      p.tube('#55595E', 0.3, 0.32, 0.07, [0, 0.035, 0]);
      p.tube(OAK, 0.024, 0.024, 2.5, [0, 1.25, 0]);
      const roof = new THREE.ConeGeometry(w / 2, 0.42, 8, 1, true);
      p.add(roof, canvas, [0, 2.36, 0]);
      const inside = new THREE.ConeGeometry(w / 2 - 0.01, 0.41, 8, 1, true).toNonIndexed();
      // Turned inside out, so the canvas is seen from below as well
      inside.scale(-1, 1, 1);
      inside.computeVertexNormals();
      p.add(inside, shade(canvas, -0.18), [0, 2.35, 0]);
      for (let i = 0; i < 8; i++) {
        const a = ((i + 0.5) * Math.PI) / 4;
        p.box(shade(canvas, -0.06), [w * 0.383, 0.13, 0.012], [Math.sin(a) * w * 0.462, 2.1, Math.cos(a) * w * 0.462], 'matte', [0, a, 0]);
      }
      p.ball(OAK, 0.035, [0, 2.6, 0]);
      break;
    }
    case 'outdoor-shower':
      p.box(WALNUT, [w, 0.03, d], [0, 0.02, 0]);
      for (let i = 0; i < 8; i++) p.box(OAK, [w / 8 - 0.015, 0.02, d], [-w / 2 + (w * (i + 0.5)) / 8, 0.045, 0]);
      for (let i = 0; i < 7; i++) p.box(i % 2 ? '#8C6544' : '#99704D', [w / 7 - 0.02, 2.05, 0.03], [-w / 2 + (w * (i + 0.5)) / 7, 1.03, -d / 2 + 0.02]);
      p.tube(DARK, 0.02, 0.02, 2.2, [0, 1.1, -d / 2 + 0.07], 'metal');
      p.box(DARK, [0.025, 0.025, 0.36], [0, 2.18, -d / 2 + 0.24], 'metal');
      p.tube(DARK, 0.12, 0.12, 0.02, [0, 2.15, -d / 2 + 0.42], 'metal');
      break;
    case 'pool-ladder':
      for (const s of [-1, 1]) {
        const x = s * (w / 2 - 0.03);
        p.tube(STEEL, 0.02, 0.02, 0.75, [x, 0.36, -d / 2 + 0.05], 'metal');
        p.tube(STEEL, 0.02, 0.02, 1.5, [x, 0, d / 2 - 0.05], 'metal');
        p.tube(STEEL, 0.02, 0.02, d - 0.1, [x, 0.74, 0], 'metal', [Math.PI / 2, 0, 0]);
      }
      for (const y of [-0.25, -0.5]) p.box(STEEL, [w - 0.08, 0.03, 0.09], [0, y, d / 2 - 0.05], 'metal');
      break;
    case 'fire-pit':
      p.tube('#6E5A4B', w * 0.5, w * 0.34, 0.34, [0, 0.27, 0], 'metal');
      p.tube('#2A2320', w * 0.45, w * 0.45, 0.01, [0, 0.443, 0]);
      p.tube('#4A4038', w * 0.2, w * 0.26, 0.12, [0, 0.06, 0]);
      for (let i = 0; i < 5; i++) {
        p.tube(['#6B4A30', '#54382A'][i % 2], 0.05, 0.05, w * 0.6, [0, 0.49 + (i % 2) * 0.05, 0], 'matte', [Math.PI / 2 - 0.12, 0, (i * Math.PI) / 5]);
      }
      p.lights.push({ key: 'eld', at: [0, 1, 0], power: 1.1, reach: 5 });
      p.moving({ key: 'eld', pivot: [0, 0.48, 0], show: [0, 1] }, () => {
        for (let i = 0; i < 7; i++) {
          const a = i * 2.4;
          const r = i ? w * 0.13 : 0;
          const h = i ? 0.26 + (i % 3) * 0.07 : 0.5;
          p.add(new THREE.ConeGeometry(0.075, h, 7), ['#FFD25E', '#FF9A3C', '#FF7A2A'][i % 3], [Math.cos(a) * r, 0.5 + h / 2, Math.sin(a) * r], 'glow');
        }
      });
      break;
    case 'deck-step':
      p.box('#8E7356', [w, 0.05, d], [0, 0.17, 0]);
      p.box('#6E5A42', [w - 0.08, 0.145, d - 0.05], [0, 0.073, 0]);
      addLight(p, [0, 0.12, d / 2 + 0.1], 0.2, 1.4, () => p.box(LIGHT, [w - 0.2, 0.012, 0.012], [0, 0.135, d / 2 - 0.02], 'glow'));
      break;
    case 'stepping-stones': {
      const count = Math.max(2, Math.round(d / 0.72));
      for (let i = 0; i < count; i++) {
        const z = -d / 2 + (d * (i + 0.5)) / count;
        p.box(['#B4B2AC', '#A5A49F', '#BEBAB2'][(seed + i) % 3], [w, 0.05, (d / count) * 0.78], [((i % 2) - 0.5) * 0.06, 0.012, z]);
      }
      break;
    }
    case 'garden-light':
      p.tube(DARK, 0.035, 0.035, 0.5, [0, 0.25, 0], 'metal');
      addLight(p, [0, 0.52, 0], 0.4, 2.6, () => p.tube(LIGHT, 0.034, 0.034, 0.07, [0, 0.53, 0], 'glow'));
      p.tube(DARK, 0.075, 0.075, 0.02, [0, 0.575, 0], 'metal');
      break;
    case 'boulder':
      p.stone('#99978F', w / 2, [0, w * 0.2, 0], [1, 0.72, 0.86], seed);
      break;
    case 'workbench':
    case 'tool-wall':
    case 'table-saw':
    case 'timber-rack':
    case 'dust-extractor':
    case 'storage-shelf':
    case 'bicycle':
    case 'tire-rack':
    case 'lawn-mower':
    case 'garden-tools':
      addWorkshopPiece(p, item.kind, w, d, color);
      break;
    case 'car':
      addCar(p, w, d, color ?? '#D9DCDD');
      break;
    case 'hedge':
    case 'birch':
    case 'pine':
    case 'fruit-tree':
    case 'cherry':
    case 'maple':
      addTree(p, item.kind, w, d, seed);
      break;
    default:
      p.box(color ?? OAK, [w, 0.7, d], [0, 0.35, 0]);
  }
  return p;
}

/**
 * All furniture on one level as a handful of meshes, one for each kind of surface, so a fully
 * furnished house stays as quick to draw as an empty one.
 */
export function buildFurnishings(
  items: PlacedFurnishing[],
  baseY: number,
  ceiling: number,
  /** Set when lamps, doors and the like can be operated, see `getThingId` */
  level?: string,
  /** Height up to the roof, where there is no flat ceiling */
  getCeiling?: (item: PlacedFurnishing) => number
): THREE.Group {
  const fixed: { piece: Piece; place: THREE.Matrix4 }[] = [];
  const things = new THREE.Group();
  for (const item of items) {
    const whole = buildPiece(item, getCeiling?.(item) ?? ceiling, ceiling);
    const place = new THREE.Matrix4().makeRotationY(TURN[item.facing]).setPosition(item.x, baseY, item.y);
    const rest = new Piece();
    const moving = new Map<Move, Piece>();
    for (const part of whole.parts) {
      if (part.move && level) {
        const piece = moving.get(part.move) ?? new Piece();
        piece.parts.push(part);
        moving.set(part.move, piece);
      } else if (!part.move?.show) rest.parts.push(part);
    }
    fixed.push({ piece: rest, place });
    if (!level) continue;
    const starts = new Map(getThings(item, ceiling).map((t) => [t.key, t.start]));
    for (const [move, piece] of moving) {
      const part = mergePieces([{ piece, place: new THREE.Matrix4() }]);
      markMoving(part, getThingId(level, item, move.key), mountMove(part, move), starts.get(move.key));
      const frame = new THREE.Group();
      frame.applyMatrix4(place);
      frame.add(part);
      things.add(frame);
    }
    for (const light of whole.lights) {
      const source = new THREE.Object3D();
      source.position.set(...light.at).applyMatrix4(place);
      markLight(source, { id: getThingId(level, item, light.key), power: light.power, reach: light.reach });
      things.add(source);
    }
  }
  const group = mergePieces(fixed);
  if (things.children.length > 0) group.add(things);
  return group;
}

/** Shelves up to a sloping ceiling: the part that stands with the walls, and the part up in the roof */
export function buildTallLibrary(item: PlacedFurnishing, baseY: number, ceiling: number, wallTop: number) {
  const seed = Math.abs(Math.round(item.x * 10 + item.y * 7));
  const { pitch } = getLibraryRows(ceiling);
  const split = Math.floor(wallTop / pitch) * pitch;
  const part = (from: number, to: number) => {
    const piece = new Piece();
    addLibrary(piece, item, ceiling, from, to, seed);
    const place = new THREE.Matrix4().makeRotationY(TURN[item.facing]).setPosition(item.x, baseY, item.y);
    return mergePieces([{ piece, place }]);
  };
  return { lower: part(0, split), upper: part(split, ceiling) };
}
