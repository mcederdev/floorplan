import * as THREE from 'three';
import type { GardenArea } from '../types/architecture';
import { getStorageDepth } from './garden';
import { mergePieces, noise, Piece } from './piece3d';

export interface CarportMaterials {
  facade: THREE.Material;
  trim: THREE.Material;
}

const WALL_H = 2.5;
const ROOF_H = 0.3;
const OVERHANG = 0.25;
const POST = 0.14;
const SLAT = '#A97B4F';
const STEEL = '#25282C';

/** Large concrete slabs with open joints, with its middle at the origin */
export function addPaving(p: Piece, w: number, d: number): void {
  p.box('#77787A', [w, 0.04, d], [0, 0.005, 0]);
  const cols = Math.max(1, Math.round(w / 0.8));
  const rows = Math.max(1, Math.round(d / 0.8));
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const tone = ['#AEB0B1', '#A5A7A9', '#B6B7B7'][Math.floor(noise(c, r) * 3)];
      p.box(tone, [w / cols - 0.02, 0.04, d / rows - 0.02], [(w * (c + 0.5)) / cols - w / 2, 0.018, (d * (r + 0.5)) / rows - d / 2]);
    }
  }
}

/** Carport with a storeroom at the back, in the same panel as the house and with a green roof */
export function buildCarport(area: GardenArea, { facade, trim }: CarportMaterials): THREE.Group {
  const group = new THREE.Group();
  const { width: w, depth: d } = area;
  const back = getStorageDepth(area);
  /** Towards the drive, and towards the side with slats */
  const front = area.facing === 'north' ? -1 : 1;
  const screen = area.screen === 'east' ? 1 : -1;
  const solid = (material: THREE.Material, size: [number, number, number], x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };
  const p = new Piece();

  const parking = d - back;
  const parkingZ = front * (d / 2 - parking / 2);
  p.box('#B3B4B4', [w, 0.06, parking], [0, 0.02, parkingZ]);
  if (back > 0) {
    const z = front * (-d / 2 + back / 2);
    p.box('#8E9194', [w - 0.06, 0.12, back - 0.06], [0, 0.06, z]);
    solid(facade, [w, WALL_H - 0.1, back], 0, WALL_H / 2 + 0.05, z);
    // Double door towards the house, with a light above it
    const side = -screen * (w / 2);
    for (const s of [-1, 1]) {
      p.box(SLAT, [0.05, 2.05, 0.78], [side, 1.13, z + s * 0.4]);
      p.box(STEEL, [0.04, 0.3, 0.025], [side - screen * 0.045, 1.12, z + s * 0.07], 'metal');
    }
    p.box(STEEL, [0.045, 2.13, 1.7], [side - screen * 0.002, 1.13, z]);
    p.box(STEEL, [0.1, 0.07, 0.36], [side - screen * 0.05, 2.34, z], 'metal');
    p.box('#FFE2AE', [0.07, 0.012, 0.3], [side - screen * 0.055, 2.3, z], 'glow');
    // Charger between the cars
    const wallZ = front * (-d / 2 + back);
    p.box('#F1F2F2', [0.24, 0.38, 0.1], [0, 1.25, wallZ + front * 0.05], 'gloss');
    p.box('#58C08A', [0.12, 0.014, 0.01], [0, 1.34, wallZ + front * 0.102], 'glow');
    p.add(new THREE.TorusGeometry(0.13, 0.016, 6, 20), STEEL, [0, 0.95, wallZ + front * 0.05]);
  }

  // Slats on one long side, posts and beams around the rest
  const slats = Math.round(parking / 0.13);
  for (let i = 0; i < slats; i++) {
    p.box(SLAT, [0.07, WALL_H - 0.12, 0.05], [screen * (w / 2 - 0.05), WALL_H / 2 + 0.04, parkingZ + ((i + 0.5) / slats - 0.5) * (parking - POST * 2)]);
  }
  const frontZ = front * (d / 2 - POST / 2);
  for (const [x, z] of [
    [screen * (w / 2 - POST / 2), frontZ],
    [-screen * (w / 2 - POST / 2), frontZ],
    [-screen * (w / 2 - POST / 2), parkingZ],
  ]) {
    solid(trim, [POST, WALL_H, POST], x, WALL_H / 2, z);
  }

  const roofW = w + OVERHANG * 2;
  const roofD = d + OVERHANG * 2;
  const roofY = WALL_H + ROOF_H / 2;
  for (const s of [-1, 1]) {
    solid(trim, [roofW, ROOF_H, 0.06], 0, roofY, s * (roofD / 2 - 0.03));
    solid(trim, [0.06, ROOF_H, roofD - 0.12], s * (roofW / 2 - 0.03), roofY, 0);
  }
  // Timber ceiling with recessed lights
  const boards = Math.round((roofW - 0.12) / 0.16);
  for (let i = 0; i < boards; i++) {
    const width = (roofW - 0.12) / boards;
    p.box(['#C39A6B', '#BA9062', '#CAA274'][i % 3], [width - 0.008, 0.03, roofD - 0.12], [-roofW / 2 + 0.06 + width * (i + 0.5), WALL_H + 0.02, 0]);
  }
  for (const x of [-0.25, 0.25]) {
    for (const z of [-0.28, 0.28]) {
      p.tube('#FFE9C4', 0.06, 0.06, 0.012, [x * w, WALL_H, parkingZ + z * parking], 'glow');
    }
  }
  // Sedum, seen from the bedrooms upstairs
  const top = WALL_H + ROOF_H - 0.06;
  p.box('#69743F', [roofW - 0.12, 0.08, roofD - 0.12], [0, top - 0.03, 0]);
  for (let i = 0; i < roofW * roofD * 9; i++) {
    const tone = ['#7D8A48', '#93994F', '#6C7C42', '#A8804F', '#B06A5B', '#879553'][Math.floor(noise(i, 4) * 6)];
    const size = 0.1 + noise(i, 3) * 0.13;
    p.speck(tone, size, [(noise(i, 1) - 0.5) * (roofW - 0.4), top + 0.01, (noise(i, 2) - 0.5) * (roofD - 0.4)], [1, 0.32, 1]);
  }
  group.add(mergePieces([{ piece: p, place: new THREE.Matrix4() }]));
  group.position.set(area.x + w / 2, 0, area.y + d / 2);
  return group;
}

/** A shape seen from the side (length, height), pulled out over the width of the car */
function sideways(shape: THREE.Shape, width: number, bevel: number): THREE.BufferGeometry {
  const depth = width - bevel * 2;
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: 10,
  });
  geometry.translate(0, 0, -depth / 2);
  return geometry.rotateY(-Math.PI / 2);
}

/** Family car with its front towards +z */
export function addCar(p: Piece, w: number, d: number, color: string): void {
  const k = d / 4.6;
  const axle = 1.36 * k;
  const body = new THREE.Shape();
  body.moveTo(-2.18 * k, 0.32);
  for (const x of [-axle, axle]) {
    body.lineTo(x - 0.38, 0.32);
    body.absarc(x, 0.34, 0.38, Math.PI, 0, true);
    body.lineTo(x + 0.38, 0.32);
  }
  body.lineTo(2.2 * k, 0.32);
  body.quadraticCurveTo(2.26 * k, 0.62, 2.1 * k, 0.74);
  body.quadraticCurveTo(1.6 * k, 0.9, 1.0 * k, 0.94);
  body.lineTo(-1.95 * k, 0.98);
  body.quadraticCurveTo(-2.26 * k, 0.92, -2.24 * k, 0.6);
  body.closePath();
  p.add(sideways(body, w - 0.06, 0.05), color, [0, 0, 0], 'gloss');

  const cabin = new THREE.Shape();
  cabin.moveTo(-2.0 * k, 0.95);
  cabin.quadraticCurveTo(-1.75 * k, 1.38, -1.3 * k, 1.44);
  cabin.quadraticCurveTo(-0.5 * k, 1.52, 0.12 * k, 1.42);
  cabin.lineTo(1.08 * k, 0.93);
  cabin.closePath();
  p.add(sideways(cabin, w - 0.34, 0.07), '#1B2228', [0, 0, 0], 'gloss');
  const roof = new THREE.Shape();
  roof.moveTo(-1.42 * k, 1.47);
  roof.quadraticCurveTo(-0.5 * k, 1.58, 0.12 * k, 1.49);
  roof.lineTo(0.12 * k, 1.44);
  roof.lineTo(-1.42 * k, 1.42);
  roof.closePath();
  p.add(sideways(roof, w - 0.38, 0.03), color, [0, 0, 0], 'gloss');

  for (const x of [-1, 1]) {
    for (const z of [-axle, axle]) {
      p.tube('#17191B', 0.33, 0.33, 0.21, [x * (w / 2 - 0.12), 0.33, z], 'matte', [0, 0, Math.PI / 2]);
      p.tube('#B9BDC1', 0.21, 0.21, 0.015, [x * (w / 2 - 0.01), 0.33, z], 'metal', [0, 0, Math.PI / 2]);
    }
    p.box('#F4F6F4', [0.4, 0.07, 0.06], [x * (w / 2 - 0.33), 0.68, 2.17 * k], 'gloss');
    p.box('#A3231E', [0.42, 0.07, 0.05], [x * (w / 2 - 0.33), 0.82, -2.25 * k], 'gloss');
    p.box(color, [0.18, 0.12, 0.1], [x * (w / 2 + 0.03), 1.0, 0.72 * k], 'gloss');
  }
  p.box('#F3F3EF', [0.52, 0.11, 0.02], [0, 0.56, -2.3 * k]);
}
