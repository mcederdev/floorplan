import * as THREE from 'three';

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

/** Dining table along x with chairs on both long sides */
export function buildDiningSet(w: number, d: number, m: FurnitureMaterials): THREE.Group {
  const g = buildTable(w, d, 0.74, m);
  const perSide = Math.max(2, Math.floor(w / 0.66));
  for (const s of [-1, 1]) {
    for (let i = 0; i < perSide; i++) {
      const x = (-w / 2) + (w / perSide) * (i + 0.5);
      const z = s * (d / 2 + 0.16);
      box(g, m.linen, [0.44, 0.05, 0.44], [x, 0.45, z]);
      box(g, m.wood, [0.44, 0.42, 0.04], [x, 0.7, z + s * 0.21]);
      for (const lx of [-0.18, 0.18]) {
        for (const lz of [-0.18, 0.18]) box(g, m.dark, [0.035, 0.43, 0.035], [x + lx, 0.215, z + lz]);
      }
    }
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
