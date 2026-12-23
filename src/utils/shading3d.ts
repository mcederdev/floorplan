import * as THREE from 'three';
import type { GlassWall } from '../types/architecture';
import { GLASS_WALL_H, PLINTH_H, WALL_THICK, type PlanRect } from './geometry';

/** Marks the parts that only show while the sun shading is down */
export const markShade = <T extends THREE.Object3D>(o: T): T => {
  o.userData.shade = true;
  return o;
};

/** Woven screen fabric that lets some of the view through */
export const createScreenMaterial = () =>
  new THREE.MeshStandardMaterial({
    color: 0x4b4f55,
    roughness: 0.95,
    transparent: true,
    opacity: 0.74,
    side: THREE.DoubleSide,
  });

const createAwningMaterial = () =>
  new THREE.MeshStandardMaterial({ color: 0xe2d6c0, roughness: 1, side: THREE.DoubleSide });

/** Outdoor screen: a slim box over the glass wall, and the fabric that runs down in front of it */
export function buildGlassShade(w: GlassWall, trim: THREE.Material, fabric: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const out = w.facing === 'north' ? -1 : 1;
  const mid = w.x + w.width / 2;
  const z = w.y + out * (WALL_THICK / 2 + 0.1);
  const top = PLINTH_H + GLASS_WALL_H + 0.06;
  const add = (size: [number, number, number], y: number, x: number, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    g.add(mesh);
    return mesh;
  };
  add([w.width + 0.06, 0.13, 0.13], top + 0.065, mid, trim);
  const drop = GLASS_WALL_H - 0.02;
  markShade(add([w.width - 0.04, drop, 0.012], top - drop / 2, mid, fabric));
  markShade(add([w.width - 0.04, 0.04, 0.03], top - drop, mid, trim));
  for (const s of [-1, 1]) add([0.025, drop, 0.025], top - drop / 2, mid + s * (w.width / 2 - 0.01), trim);
  return g;
}

/** Fabric in soft waves under the rafters of a pergola, gathered against the house when it is not in use */
export function buildAwning(terrace: PlanRect, houseSouth: boolean, height: number): THREE.Group {
  const g = new THREE.Group();
  const mat = createAwningMaterial();
  const from = terrace.y + 0.32;
  const depth = terrace.depth - 0.64;
  const bays = 2;
  const bay = (terrace.width - 0.4) / bays;
  for (let i = 0; i < bays; i++) {
    const x = terrace.x + 0.2 + bay * (i + 0.5);
    const waves = Math.max(3, Math.round(depth / 0.6));
    const geo = new THREE.PlaneGeometry(bay - 0.12, depth, 1, waves * 8);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const t = (pos.getZ(k) + depth / 2) / depth;
      pos.setY(k, -Math.abs(Math.sin(t * waves * Math.PI)) * 0.11);
    }
    geo.computeVertexNormals();
    const sheet = markShade(new THREE.Mesh(geo, mat));
    sheet.position.set(x, height, from + depth / 2);
    sheet.castShadow = true;
    sheet.receiveShadow = true;
    g.add(sheet);
    const bundle = new THREE.Mesh(new THREE.BoxGeometry(bay - 0.12, 0.14, 0.16), mat);
    bundle.position.set(x, height - 0.05, houseSouth ? from + depth - 0.08 : from + 0.08);
    bundle.castShadow = true;
    g.add(bundle);
  }
  return g;
}
