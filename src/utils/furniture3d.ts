import * as THREE from 'three';
import type { MediaWall } from '../types/architecture';
import { buildFurnishings } from './furnishings3d';
import { getScreenSize, type getMediaLayout } from './geometry';
import { markMoving } from './doors3d';
import { markLight } from './roomLight';
import { getNamedThingId } from './things';

export interface FurnitureMaterials {
  linen: THREE.Material;
  accent: THREE.Material;
  wood: THREE.Material;
  dark: THREE.Material;
  rug: THREE.Material;
}

function box(
  g: THREE.Group,
  mat: THREE.Material,
  [w, h, d]: [number, number, number],
  [x, y, z]: [number, number, number]
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  g.add(mesh);
}

/** Sofa facing local -z, origin at floor centre */
export function buildSofa(width: number, m: FurnitureMaterials): THREE.Group {
  const g = new THREE.Group();
  const d = 0.92;
  box(g, m.accent, [width, 0.24, d], [0, 0.22, 0]);
  box(g, m.accent, [width, 0.46, 0.2], [0, 0.55, d / 2 - 0.1]);
  for (const s of [-1, 1]) box(g, m.accent, [0.18, 0.5, d], [s * (width / 2 - 0.09), 0.35, 0]);
  const seats = width > 2 ? 3 : 2;
  const seatW = (width - 0.4) / seats;
  for (let i = 0; i < seats; i++) {
    const x = -width / 2 + 0.2 + seatW * (i + 0.5);
    box(g, m.linen, [seatW - 0.03, 0.14, d - 0.26], [x, 0.41, -0.1]);
    box(g, m.linen, [seatW - 0.05, 0.36, 0.14], [x, 0.66, d / 2 - 0.27]);
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(g, m.dark, [0.05, 0.1, 0.05], [sx * (width / 2 - 0.12), 0.05, sz * (d / 2 - 0.1)]);
    }
  }
  return g;
}

export function buildTable(
  w: number,
  d: number,
  h: number,
  m: FurnitureMaterials
): THREE.Group {
  const g = new THREE.Group();
  box(g, m.wood, [w, 0.045, d], [0, h - 0.022, 0]);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(g, m.dark, [0.05, h - 0.045, 0.05], [sx * (w / 2 - 0.08), (h - 0.045) / 2, sz * (d / 2 - 0.08)]);
    }
  }
  return g;
}

/** Dining table along x with chairs on both long sides, and at the ends of large tables */
export function buildDiningSet(
  set: { length: number; depth: number; perSide: number; ends: boolean },
  m: FurnitureMaterials
): THREE.Group {
  const { length: w, depth: d, perSide, ends } = set;
  const g = buildTable(w, d, 0.74, m);
  const addChair = (x: number, z: number, turn: number) => {
    const chair = new THREE.Group();
    box(chair, m.linen, [0.44, 0.05, 0.44], [0, 0.45, 0]);
    box(chair, m.wood, [0.44, 0.42, 0.04], [0, 0.7, 0.21]);
    for (const lx of [-0.18, 0.18]) {
      for (const lz of [-0.18, 0.18]) box(chair, m.dark, [0.035, 0.43, 0.035], [lx, 0.215, lz]);
    }
    chair.position.set(x, 0, z);
    chair.rotation.y = turn;
    g.add(chair);
  };
  for (let i = 0; i < perSide; i++) {
    const x = -w / 2 + (w / perSide) * (i + 0.5);
    addChair(x, d / 2 + 0.16, 0);
    addChair(x, -d / 2 - 0.16, Math.PI);
  }
  if (ends) {
    addChair(w / 2 + 0.16, 0, Math.PI / 2);
    addChair(-w / 2 - 0.16, 0, -Math.PI / 2);
  }
  return g;
}

/**
 * Bed with its head towards local -x, origin at floor centre.
 * `length` runs along x, `width` along z.
 */
export function buildBed(length: number, width: number, m: FurnitureMaterials): THREE.Group {
  const g = new THREE.Group();
  box(g, m.wood, [length, 0.2, width], [0, 0.18, 0]);
  box(g, m.linen, [length - 0.06, 0.22, width - 0.06], [0, 0.39, 0]);
  box(g, m.accent, [length * 0.62, 0.07, width], [length * 0.18, 0.51, 0]);
  const pillows = width > 1.5 ? 2 : 1;
  const pw = (width - 0.2) / pillows;
  for (let i = 0; i < pillows; i++) {
    box(g, m.linen, [0.42, 0.12, pw - 0.08], [-length / 2 + 0.32, 0.55, -width / 2 + 0.1 + pw * (i + 0.5)]);
  }
  return g;
}

export function buildRug(w: number, d: number, m: FurnitureMaterials): THREE.Group {
  const g = new THREE.Group();
  box(g, m.rug, [w, 0.015, d], [0, 0.01, 0]);
  return g;
}

/** Evening over a lake, for a TV that is on */
function createTvPicture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const c = canvas.getContext('2d')!;
  const sky = c.createLinearGradient(0, 0, 0, 170);
  sky.addColorStop(0, '#2F5C93');
  sky.addColorStop(0.6, '#E59A6B');
  sky.addColorStop(1, '#FBD9A0');
  c.fillStyle = sky;
  c.fillRect(0, 0, 512, 170);
  c.fillStyle = '#FFF3D0';
  c.beginPath();
  c.arc(330, 138, 20, 0, Math.PI * 2);
  c.fill();
  const lake = c.createLinearGradient(0, 170, 0, 288);
  lake.addColorStop(0, '#E8AE7C');
  lake.addColorStop(1, '#274A6E');
  c.fillStyle = lake;
  c.fillRect(0, 170, 512, 118);
  for (const [color, base, height, step] of [['#54688A', 170, 52, 90], ['#2C4650', 172, 26, 37]] as const) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, base);
    for (let x = 0; x <= 512; x += 8) {
      c.lineTo(x, base - height * (0.45 + 0.35 * Math.sin(x / step) + 0.2 * Math.sin(x / (step * 0.37) + 1)));
    }
    c.lineTo(512, base);
    c.fill();
  }
  c.fillStyle = '#FFE9BC';
  for (let i = 0; i < 12; i++) c.fillRect(330 - 22 + (i % 3) * 5, 178 + i * 8, 44 - (i % 4) * 8, 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * TV on a wall with a bench, sofa and either 5.1 speakers or a wall-mounted soundbar. The wall face is at local z = 0
 * and the screen faces local +z.
 */
export function buildMediaCorner(
  wall: MediaWall,
  layout: ReturnType<typeof getMediaLayout>,
  m: FurnitureMaterials
): THREE.Group {
  const g = new THREE.Group();
  const black = new THREE.MeshStandardMaterial({ color: 0x131518, roughness: 0.6 });
  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x10161f,
    roughness: 0.18,
    metalness: 0.3,
    emissive: 0xffffff,
    emissiveMap: createTvPicture(),
    emissiveIntensity: 0,
  });
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x3c4148, roughness: 0.5 });

  const screen = getScreenSize(wall.screenInches);
  const tvY = 1.28;
  // Oak panel behind the screen hides the cables
  box(g, m.wood, [layout.benchWidth + 0.02, 1.5, 0.03], [0, 1.18, 0.015]);
  box(g, black, [screen.width + 0.03, screen.height + 0.03, 0.05], [0, tvY, 0.06]);
  const picture = new THREE.Mesh(new THREE.BoxGeometry(screen.width, screen.height, 0.01), screenMat);
  picture.position.set(0, tvY, 0.088);
  g.add(picture);
  const id = getNamedThingId(wall.id);
  markMoving(picture, id, (on) => {
    screenMat.emissiveIntensity = on * 0.9;
  });
  const shine = new THREE.Object3D();
  shine.position.set(0, tvY, 0.5);
  markLight(shine, { id, power: 0.35, reach: 3.5 });
  g.add(shine);
  box(g, m.wood, [layout.benchWidth, 0.3, 0.4], [0, 0.33, 0.21]);

  const cone = (r: number, x: number, y: number, z: number, towards: 1 | -1) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.012, 20), coneMat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(x, y, z + towards * 0.006);
    g.add(mesh);
  };
  if (wall.surround) {
    // Centre speaker on the bench, floor-standing fronts, bass and rears behind the sofa
    box(g, black, [0.62, 0.16, 0.24], [0, 0.56, 0.24]);
    for (const x of [-0.2, 0, 0.2]) cone(x === 0 ? 0.035 : 0.06, x, 0.56, 0.36, 1);
    for (const { u, v } of layout.fronts) {
      box(g, black, [0.22, 1.05, 0.3], [u, 0.545, v]);
      cone(0.035, u, 0.97, v + 0.15, 1);
      cone(0.08, u, 0.8, v + 0.15, 1);
      cone(0.08, u, 0.58, v + 0.15, 1);
    }
    box(g, black, [0.38, 0.4, 0.38], [layout.sub.u, 0.23, layout.sub.v]);
    cone(0.14, layout.sub.u, 0.23, layout.sub.v + 0.19, 1);
    for (const { u, v } of layout.rears) {
      box(g, m.dark, [0.24, 0.02, 0.24], [u, 0.035, v]);
      box(g, m.dark, [0.035, 0.95, 0.035], [u, 0.5, v]);
      box(g, black, [0.16, 0.26, 0.17], [u, 1.1, v]);
      cone(0.055, u, 1.07, v - 0.085, -1);
    }
  } else {
    // Soundbar on the wall, a few centimetres below the screen and clear of the bench
    const { width, depth } = layout.soundbar;
    const barY = tvY - screen.height / 2 - 0.085;
    box(g, black, [width, 0.08, depth], [0, barY, 0.03 + depth / 2]);
    box(g, coneMat, [width - 0.04, 0.05, 0.006], [0, barY, 0.03 + depth]);
  }

  const seat = wall.seatDistance;
  g.add(
    buildFurnishings(
      [
        { kind: 'rug', x: 0, y: seat - 0.75, facing: 'north', width: layout.sofaWidth + 0.5, depth: 2.1, color: '#A89778' },
        { kind: 'sofa', x: 0, y: seat, facing: 'north', width: layout.sofaWidth, depth: 0.95 },
        { kind: 'coffee-table', x: 0, y: seat - 1.15, facing: 'north', width: 1.2, depth: 0.62 },
      ],
      0.027,
      0
    )
  );
  return g;
}
