import * as THREE from 'three';
import type { Staircase } from '../types/architecture';
import { getStairLayout } from './stairs';

interface StairMaterials {
  wood: THREE.Material;
  steel: THREE.Material;
  glass: THREE.Material;
}

const RAIL_H = 0.95;

export function buildStairs(st: Staircase, rise: number, mats: StairMaterials): THREE.Group {
  const g = new THREE.Group();
  const layout = getStairLayout(st, rise);
  const { riser } = layout;
  const baseMat = new THREE.MeshStandardMaterial({ color: 0xb98f61, roughness: 0.8 });
  const lightMat = new THREE.MeshStandardMaterial({ color: 0xffe2ae, emissive: 0xffc987, emissiveIntensity: 0.9 });

  const slab = (points: [number, number][], top: number, thick: number, mat: THREE.Material) => {
    const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, -y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = top - thick;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  };
  const inset = (points: [number, number][], by: number) => {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const my = (Math.min(...ys) + Math.max(...ys)) / 2;
    return points.map(([x, y]): [number, number] => [x - Math.sign(x - mx) * by, y - Math.sign(y - my) * by]);
  };
  /** A bar between two points given as x, y in the plan and height */
  const bar = (a: number[], b: number[], w: number, h: number, mat: THREE.Material) => {
    const from = new THREE.Vector3(a[0], a[2], a[1]);
    const to = new THREE.Vector3(b[0], b[2], b[1]);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, from.distanceTo(to) + 0.01), mat);
    mesh.position.copy(from).lerp(to, 0.5);
    mesh.lookAt(to);
    mesh.castShadow = true;
    g.add(mesh);
  };

  // Thick treads leave less than 10 cm between them
  const treadH = Math.max(0.05, riser - 0.095);
  for (const s of layout.steps) {
    if (!s.solid) {
      slab(s.points, s.top, treadH, mats.wood);
      continue;
    }
    // Platform with a line of light under the edge
    slab(s.points, s.top, 0.06, mats.wood);
    slab(inset(s.points, 0.03), s.top - 0.06, 0.012, lightMat);
    slab(inset(s.points, 0.04), s.top - 0.072, riser - 0.072, baseMat);
  }
  for (const [a, b] of layout.stringers) bar(a, b, 0.04, 0.2, mats.steel);

  const lift = ([x, y, h]: number[], by: number) => [x, y, h + by];
  const rods = st.shape === 'spiral' || st.floating;
  for (const rail of layout.rails) {
    for (let i = 0; i < rail.length - 1; i++) {
      const [a, b] = [rail[i], rail[i + 1]];
      bar(lift(a, RAIL_H), lift(b, RAIL_H), rods ? 0.045 : 0.08, rods ? 0.045 : 0.06, rods ? mats.wood : mats.steel);
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const along = (t: number) => a.map((v, k) => v + (b[k] - v) * t);
      if (rods) {
        const count = Math.max(1, Math.round(length / 0.095));
        for (let k = 0; k < count; k++) {
          const p = along((k + 0.5) / count);
          bar(lift(p, -0.06), lift(p, RAIL_H), 0.014, 0.014, mats.steel);
        }
        continue;
      }
      const panel = new THREE.BufferGeometry();
      const corners = [a, b, lift(b, RAIL_H), lift(a, RAIL_H)].map(([x, y, h]) => [x, h, y]);
      panel.setAttribute('position', new THREE.Float32BufferAttribute([0, 1, 2, 0, 2, 3, 2, 1, 0, 3, 2, 0].flatMap((k) => corners[k]), 3));
      panel.computeVertexNormals();
      g.add(new THREE.Mesh(panel, mats.glass));
      for (const t of [0.01, 0.33, 0.67, 0.99]) {
        const p = along(t);
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, RAIL_H + 0.1, 0.06), mats.steel);
        post.position.set(p[0], p[2] + (RAIL_H - 0.1) / 2, p[1]);
        g.add(post);
      }
    }
  }
  if (layout.column) {
    const { x, y, radius } = layout.column;
    const column = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, rise + RAIL_H, 20), mats.steel);
    column.position.set(x, (rise + RAIL_H) / 2, y);
    column.castShadow = true;
    g.add(column);
  }
  return g;
}
