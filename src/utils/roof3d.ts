import * as THREE from 'three';
import { markShade } from './shading3d';
import type { Dormer, HouseProject, Skylight } from '../types/architecture';
import type { RoofModel, RoofWing, WallRun } from './geometry';
import { DORMER_EAVE, DORMER_NOSE, getDormerShape, getRoofHeightAt, getSkylightHeights, WALL_THICK } from './geometry';

interface GableMaterials {
  roof: THREE.Material;
  facade: THREE.Material;
  trim: THREE.Material;
  soffit: THREE.Material;
  lining: THREE.Material;
  ridgeBeam: THREE.Material;
}

const SLAB_T = 0.2;

/** Maps (a = along the ridge, b = across it) to world x/z for a wing */
function toWorld(wing: RoofWing, a: number, y: number, b: number): THREE.Vector3 {
  return wing.ridgeAxis === 'x' ? new THREE.Vector3(a, y, b) : new THREE.Vector3(b, y, a);
}

function isInside([px, py]: [number, number], outline: [number, number][]): boolean {
  let inside = false;
  outline.forEach(([x1, y1], i) => {
    const [x2, y2] = outline[(i + 1) % outline.length];
    if (y1 > py !== y2 > py && px < ((x2 - x1) * (py - y1)) / (y2 - y1) + x1) inside = !inside;
  });
  return inside;
}

/** Frame and glass of a skylight, following the slope of the roof under it */
export function buildSkylight(
  model: RoofModel,
  roofType: HouseProject['roofType'],
  s: Skylight,
  mats: { frame: THREE.Material; lining: THREE.Material; glass: THREE.Material; shade?: THREE.Material }
): THREE.Group | null {
  const h = getSkylightHeights(model, roofType, s);
  if (!h) return null;
  const u = new THREE.Vector3(s.width, h.ne - h.nw, 0);
  const v = new THREE.Vector3(0, h.sw - h.nw, s.depth);
  const w = u.length();
  const d = v.length();
  const n = new THREE.Vector3().crossVectors(v, u).normalize();
  const g = new THREE.Group();
  g.applyMatrix4(
    new THREE.Matrix4()
      .makeBasis(u.clone().normalize(), n, v.clone().normalize())
      .setPosition(s.x + s.width / 2, (h.nw + h.se) / 2, s.y + s.depth / 2)
  );
  const add = (size: [number, number, number], at: [number, number, number], mat: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
    mesh.position.set(...at);
    g.add(mesh);
  };
  // The hole is only cut in gable roofs, other roofs get the window on top
  for (const side of [-1, 1]) {
    if (roofType === 'gable') {
      add([0.03, 0.28, d], [side * (w / 2 - 0.015), -0.005, 0], mats.lining);
      add([w, 0.28, 0.03], [0, -0.005, side * (d / 2 - 0.015)], mats.lining);
    }
    add([0.09, 0.07, d + 0.12], [side * (w / 2 + 0.015), 0.145, 0], mats.frame);
    add([w + 0.12, 0.07, 0.09], [0, 0.145, side * (d / 2 + 0.015)], mats.frame);
  }
  add([w, 0.02, d], [0, 0.14, 0], mats.glass);
  // Outdoor screen, only where the roof slopes south towards the sun
  if (mats.shade && h.sw < h.nw - 0.02) {
    add([w + 0.08, 0.09, 0.1], [0, 0.215, -d / 2 + 0.03], mats.frame);
    add([w - 0.02, 0.01, d], [0, 0.195, 0], mats.shade);
    markShade(g.children[g.children.length - 1]);
  }
  return g;
}

/**
 * Hollow gable roof (`sadeltak` with `ryggåstak`). A perpendicular side wing is mitred into the
 * main wing along true valleys, so neither roof pokes into the rooms below the other.
 */
export function buildGableRoof(
  model: RoofModel,
  mats: GableMaterials,
  target: THREE.Group,
  skylights: Skylight[] = [],
  dormers: Dormer[] = []
) {
  const { wings, rises, overhang, eaveY } = model;
  const main = wings[0];

  const dims = (w: RoofWing) => {
    const alongX = w.ridgeAxis === 'x';
    return {
      a0: (alongX ? w.minX : w.minY) - overhang,
      a1: (alongX ? w.maxX : w.maxY) + overhang,
      cb: alongX ? (w.minY + w.maxY) / 2 : (w.minX + w.maxX) / 2,
      half: (alongX ? w.depth : w.width) / 2 + overhang,
    };
  };
  const m = dims(main);
  const mainRise = rises[0];

  wings.forEach((wing, i) => {
    const { a0, a1, cb, half } = dims(wing);
    const rise = rises[i];
    const slopeLen = Math.hypot(half, rise);
    // Free height between wall top and roof underside at the wall line
    const wallGap = Math.max(0.02, (rise * overhang) / half - (SLAB_T / 2) * (slopeLen / half));

    const isSide = i > 0 && wing.ridgeAxis !== main.ridgeAxis;
    /** Which way the side wing projects from the main ridge */
    const dir = isSide ? Math.sign((a0 + a1) / 2 - m.cb) || 1 : 0;
    /** Where the side wing meets the main slope at height h above the eave */
    const valleyAt = (h: number) => m.cb + dir * m.half * (1 - h / mainRise);

    const start = dir > 0 ? null : a0;
    const end = dir < 0 ? null : a1;
    const outer = dir > 0 ? a1 : a0;

    for (const side of [-1, 1] as const) {
      let outline: [number, number][];
      if (isSide) {
        outline = [
          [outer, 0],
          [outer, rise],
          [valleyAt(rise), rise],
          [valleyAt(0), 0],
        ];
      } else {
        outline = [[a0, rise], [a0, 0]];
        wings.forEach((sw, j) => {
          if (j === 0 || i !== 0 || sw.ridgeAxis === wing.ridgeAxis) return;
          const s = dims(sw);
          if ((Math.sign((s.a0 + s.a1) / 2 - cb) || 1) !== side) return;
          outline.push([Math.max(a0, s.cb - s.half), 0], [s.cb, rises[j]], [Math.min(a1, s.cb + s.half), 0]);
        });
        outline.push([a1, 0], [a1, rise]);
      }

      // Holes for the skylights and dormers on this slope
      const cutouts = skylights.flatMap((s): [number, number][][] => {
        if (!getSkylightHeights(model, 'gable', s)) return [];
        const alongX = wing.ridgeAxis === 'x';
        const [s0, s1] = alongX ? [s.x, s.x + s.width] : [s.y, s.y + s.depth];
        const [b0, b1] = alongX ? [s.y, s.y + s.depth] : [s.x, s.x + s.width];
        const h = [b0, b1].map((b) => rise * (1 - (side * (b - cb)) / half)).sort((p, q) => p - q);
        const corners: [number, number][] = [[s0, h[0]], [s1, h[0]], [s1, h[1]], [s0, h[1]]];
        return h[1] < rise && corners.every((c) => isInside(c, outline)) ? [corners] : [];
      });
      if (i === 0) {
        for (const d of dormers) {
          const shape = getDormerShape(model, 'gable', d);
          if (!shape || shape.dir !== side) continue;
          cutouts.push(
            ([
              [d.x, shape.base],
              [d.x + d.width, shape.base],
              [d.x + d.width, shape.plate],
              [shape.cx, shape.ridge],
              [d.x, shape.plate],
            ] as [number, number][]).map(([a, y]) => [a, y - eaveY])
          );
        }
      }

      // Plane basis: u along the ridge, v up the slope, n outwards
      const u = toWorld(wing, 1, 0, 0);
      const v = toWorld(wing, 0, rise, -side * half).normalize();
      const n = new THREE.Vector3().crossVectors(u, v);
      const flip = n.y < 0 ? -1 : 1;
      if (flip < 0) {
        u.negate();
        n.negate();
      }
      const basis = new THREE.Matrix4()
        .makeBasis(u, v, n)
        .setPosition(toWorld(wing, 0, eaveY, cb + side * half));

      const layer = (t0: number, t1: number, mat: THREE.Material, uvScale: number) => {
        const shape = new THREE.Shape(
          outline.map(([a, h]) => new THREE.Vector2(a * flip, (h / rise) * slopeLen))
        );
        for (const hole of cutouts) {
          shape.holes.push(
            new THREE.Path(hole.map(([a, h]) => new THREE.Vector2(a * flip, (h / rise) * slopeLen)))
          );
        }
        const geo = new THREE.ExtrudeGeometry(shape, { depth: t1 - t0, bevelEnabled: false });
        geo.translate(0, 0, t0);
        geo.applyMatrix4(basis);
        const uv = geo.getAttribute('uv');
        for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * uvScale, uv.getY(k) * uvScale);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        target.add(mesh);
      };
      layer(-SLAB_T / 2, SLAB_T / 2, mats.roof, 1 / 18);
      layer(-SLAB_T / 2 - 0.025, -SLAB_T / 2, mats.soffit, 1);

      // Closes the gap between wall top and roof along the eaves
      const wallB = cb + side * (half - overhang);
      const stretches: [number, number][] = [];
      if (isSide) {
        const wallMeet = m.cb + dir * (m.half - overhang);
        stretches.push([outer - Math.sign(outer - wallMeet) * overhang, wallMeet]);
      } else {
        let cur = a0 + overhang;
        wings.forEach((sw, j) => {
          if (j === 0 || i !== 0 || sw.ridgeAxis === wing.ridgeAxis) return;
          const s = dims(sw);
          if ((Math.sign((s.a0 + s.a1) / 2 - cb) || 1) !== side) return;
          stretches.push([cur, s.cb - s.half + overhang]);
          cur = s.cb + s.half - overhang;
        });
        stretches.push([cur, a1 - overhang]);
      }
      for (const [s0, s1] of stretches) {
        const len = Math.abs(s1 - s0);
        if (len < 0.1) continue;
        const size: [number, number, number] =
          wing.ridgeAxis === 'x' ? [len, wallGap, WALL_THICK] : [WALL_THICK, wallGap, len];
        const frieze = new THREE.Mesh(new THREE.BoxGeometry(...size), mats.facade);
        frieze.position.copy(toWorld(wing, (s0 + s1) / 2, eaveY + wallGap / 2, wallB));
        target.add(frieze);
        const inside = new THREE.Mesh(
          new THREE.BoxGeometry(size[0] === len ? len : 0.02, wallGap, size[0] === len ? 0.02 : len),
          mats.lining
        );
        inside.position.copy(
          toWorld(wing, (s0 + s1) / 2, eaveY + wallGap / 2, wallB - side * (WALL_THICK / 2 + 0.005))
        );
        target.add(inside);
      }
    }

    // Gable walls at the free ends, clad outside and lined inside
    const wallHalf = half - overhang;
    const gable = new THREE.Shape([
      new THREE.Vector2(-wallHalf, 0),
      new THREE.Vector2(wallHalf, 0),
      new THREE.Vector2(wallHalf, wallGap),
      new THREE.Vector2(0, rise - SLAB_T / 2),
      new THREE.Vector2(-wallHalf, wallGap),
    ]);
    const addGable = (at: number, depth: number, mat: THREE.Material) => {
      const geo = new THREE.ExtrudeGeometry(gable, { depth, bevelEnabled: false });
      geo.translate(0, 0, -depth / 2);
      if (wing.ridgeAxis === 'x') geo.rotateY(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.copy(toWorld(wing, at, eaveY, cb));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      target.add(mesh);
    };
    if (start !== null) {
      addGable(a0 + overhang, WALL_THICK, mats.facade);
      addGable(a0 + overhang + WALL_THICK / 2 + 0.005, 0.02, mats.lining);
    }
    if (end !== null) {
      addGable(a1 - overhang, WALL_THICK, mats.facade);
      addGable(a1 - overhang - WALL_THICK / 2 - 0.005, 0.02, mats.lining);
    }

    // Exposed ridge beam inside and ridge cap outside
    const inner = isSide ? valleyAt(rise) : null;
    const addBar = (b0: number, b1: number, w: number, h: number, y: number, mat: THREE.Material) => {
      const len = Math.abs(b1 - b0);
      const size: [number, number, number] =
        wing.ridgeAxis === 'x' ? [len, h, w] : [w, h, len];
      const bar = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
      bar.position.copy(toWorld(wing, (b0 + b1) / 2, y, cb));
      target.add(bar);
    };
    const free = (e: number) => (inner !== null && e !== outer ? inner : e);
    const r0 = free(a0);
    const r1 = free(a1);
    addBar(
      r0 === a0 ? a0 + overhang : r0,
      r1 === a1 ? a1 - overhang : r1,
      0.18,
      0.28,
      eaveY + rise - 0.27,
      mats.ridgeBeam
    );
    addBar(r0, r1, 0.24, 0.14, eaveY + rise + 0.08, mats.roof);
  });
}

/** Upper part of an inner wall, from the top of the storey up into the roof above it */
export function buildWallToRoof(
  model: RoofModel,
  run: WallRun & { horizontal: boolean; thick: number },
  mat: THREE.Material
): THREE.Mesh {
  const { wings, eaveY } = model;
  const { horizontal, coord, from, to, thick } = run;
  const min = Math.min(...wings.map((w) => (horizontal ? w.minX : w.minY)));
  const max = Math.max(...wings.map((w) => (horizontal ? w.maxX : w.maxY)));
  // The top ends inside the roof, whose surface is highest at a ridge and lowest at a valley
  const heightAt = (s: number) => {
    const at = Math.min(max, Math.max(min, s));
    return getRoofHeightAt(model, 'gable', horizontal ? at : coord, horizontal ? coord : at) - eaveY;
  };
  const count = Math.max(2, Math.ceil((to - from) / 0.05));
  const top = Array.from({ length: count + 1 }, (_, i) => {
    const s = from + ((to - from) * i) / count;
    return new THREE.Vector2(s, heightAt(s));
  }).filter((p, i, all) => {
    const [a, b] = [all[i - 1], all[i + 1]];
    return !a || !b || Math.abs(a.y + b.y - 2 * p.y) > 1e-4;
  });
  const shape = new THREE.Shape([new THREE.Vector2(from, 0), new THREE.Vector2(to, 0), ...top.reverse()]);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false });
  geo.translate(0, 0, -thick / 2);
  if (!horizontal) geo.rotateY(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(horizontal ? 0 : coord, eaveY, horizontal ? coord : 0);
  mesh.receiveShadow = true;
  return mesh;
}

interface DormerMaterials extends Omit<GableMaterials, 'ridgeBeam'> {
  glass: THREE.Material;
  gutter: THREE.Material;
}

/** Moves every edge of a convex outline inwards by the same distance */
function shrink(outline: THREE.Vector2[], by: number): THREE.Vector2[] {
  const sign = THREE.ShapeUtils.area(outline) > 0 ? 1 : -1;
  const lines = outline.map((p, i) => {
    const q = outline[(i + 1) % outline.length];
    const d = q.clone().sub(p).normalize();
    return { p: p.clone().add(new THREE.Vector2(-d.y, d.x).multiplyScalar(by * sign)), d };
  });
  return lines.map((l, i) => {
    const k = lines[(i + lines.length - 1) % lines.length];
    const t = ((l.p.x - k.p.x) * l.d.y - (l.p.y - k.p.y) * l.d.x) / (k.d.x * l.d.y - k.d.y * l.d.x);
    return k.p.clone().addScaledVector(k.d, t);
  });
}

/** Dormer (`takkupa`) with side walls, a gable with windows and a steep roof that meets the main one */
export function buildDormer(model: RoofModel, d: Dormer, mats: DormerMaterials): THREE.Group | null {
  const shape = getDormerShape(model, 'gable', d);
  if (!shape) return null;
  const { dir, cx, ridge, base, plate, tan, roofAt, meets, panes } = shape;
  const g = new THREE.Group();
  const wall = 0.16;
  const front = d.y;
  const slab = 0.14;
  /** Roof underside, measured straight down from the middle of the slab */
  const under = slab / 2 + 0.02;

  const addMesh = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mat !== mats.glass;
    mesh.receiveShadow = true;
    g.add(mesh);
  };
  /** Outline standing across the front, from `y0` metres inside the front wall to `y1` */
  const across = (pts: THREE.Vector2[], y0: number, y1: number, mat: THREE.Material, holes: THREE.Vector2[][] = []) => {
    const s = new THREE.Shape(pts);
    s.holes = holes.map((h) => new THREE.Path(h));
    const geo = new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false });
    geo.translate(0, 0, dir > 0 ? front - y1 : front + y0);
    addMesh(geo, mat);
  };
  const v = (x: number, y: number) => new THREE.Vector2(x, y);

  // Gable with its windows
  const x0 = d.x;
  const x1 = d.x + d.width;
  const foot = base - 0.13;
  const holes = panes.map((p) => p.map(([x, y]) => v(x, y)));
  const gable = [v(x0, foot), v(x1, foot), v(x1, plate), v(cx, ridge), v(x0, plate)];
  across(gable, 0, wall, mats.facade, holes);
  across(gable, wall, wall + 0.02, mats.lining, holes);
  across([v(x0, foot - 0.03), v(x1, foot - 0.03), v(x1, foot), v(x0, foot)], 0, wall + 0.02, mats.lining);
  for (const [i, hole] of holes.entries()) {
    across(shrink(hole, -0.05), -0.03, wall + 0.035, mats.trim, [shrink(hole, 0.035)]);
    across(shrink(hole, 0.03), 0.07, 0.09, mats.glass);
    const xs = hole.map((p) => p.x);
    const [a, b] = [Math.min(...xs), Math.max(...xs)];
    const low = hole[0].y;
    const bar = low + (Math.min(...hole.slice(2).map((p) => p.y)) - low) * 0.6;
    across([v(a, bar - 0.014), v(b, bar - 0.014), v(b, bar + 0.014), v(a, bar + 0.014)], 0.055, 0.105, mats.trim);
    if (i === 0) {
      across([v(cx - 0.014, low), v(cx + 0.014, low), v(cx + 0.014, hole[2].y), v(cx - 0.014, hole[2].y)], 0.055, 0.105, mats.trim);
    }
  }

  // Side walls, resting on the main roof
  const sideWall = (from: number, thick: number, start: number, top: number, low: number, mat: THREE.Material) => {
    const back = meets(top);
    // Height of the lower edge, which follows the main roof
    const slopeAt = (y: number) => base + ((plate - base) * (y - front)) / (meets(plate) - front) - low;
    const geo = new THREE.ExtrudeGeometry(
      new THREE.Shape([v(start, slopeAt(start)), v(start, top), v(back, top), v(back, slopeAt(back))]),
      { depth: thick, bevelEnabled: false }
    );
    geo.rotateY(-Math.PI / 2);
    geo.translate(from + thick, 0, 0);
    addMesh(geo, mat);
  };
  for (const [edge, s] of [[x0, 1], [x1, -1]] as const) {
    sideWall(s > 0 ? edge : edge - wall, wall, front, plate, 0.13, mats.facade);
    sideWall(s > 0 ? edge + wall : edge - wall - 0.02, 0.02, front - dir * wall, roofAt(edge + s * wall) - 0.04, 0.13, mats.lining);
    // Lining under the wall, seen from the room below
    const strip = new THREE.BoxGeometry(wall + 0.02, 0.035, Math.hypot(meets(plate) - front, plate - base) + 0.04);
    strip.translate(0, 0, -dir * 0.08);
    strip.rotateX(-Math.atan((plate - base) / (meets(plate) - front)));
    strip.translate(edge + (s * (wall + 0.02)) / 2, (base + plate) / 2 - 0.145, (front + meets(plate)) / 2);
    addMesh(strip, mats.lining);
  }

  // Roof: one slab on each side of the ridge, cut along the valley where it meets the main roof
  const nose = front + dir * DORMER_NOSE;
  for (const s of [-1, 1]) {
    const edge = cx + s * (d.width / 2 + DORMER_EAVE);
    const outline: [number, number][] = [[cx, nose], [edge, nose], [edge, meets(roofAt(edge))], [cx, meets(ridge)]];
    const sheet = (from: number, to: number, mat: THREE.Material) => {
      const flat = new THREE.Shape(outline.map(([x, y]) => v(x, -y)));
      const geo = new THREE.ExtrudeGeometry(flat, { depth: to - from, bevelEnabled: false });
      geo.rotateX(-Math.PI / 2);
      const pos = geo.getAttribute('position');
      const uv = geo.getAttribute('uv');
      const along = Math.hypot(1, tan);
      for (let k = 0; k < pos.count; k++) {
        uv.setXY(k, pos.getZ(k) / 18, ((s * (edge - pos.getX(k))) * along) / 18);
        pos.setY(k, pos.getY(k) + from + roofAt(pos.getX(k)));
      }
      geo.computeVertexNormals();
      addMesh(geo, mat);
    };
    sheet(-slab / 2, slab / 2, mats.roof);
    sheet(-under, -slab / 2, mats.soffit);

    // Inside, a board along the valley covers the edge of the opening in the main roof
    const low = new THREE.Vector3(cx + (s * d.width) / 2, 0, 0);
    low.set(low.x, roofAt(low.x) - 0.13, meets(roofAt(low.x)));
    const high = new THREE.Vector3(cx, ridge - 0.13, meets(ridge));
    const valley = new THREE.BoxGeometry(0.2, 0.06, low.distanceTo(high) + 0.1);
    valley.applyMatrix4(new THREE.Matrix4().lookAt(high, low, new THREE.Vector3(0, 1, 0)));
    valley.translate((low.x + high.x) / 2, (low.y + high.y) / 2, (low.z + high.z) / 2);
    addMesh(valley, mats.soffit);

    // Bargeboard along the front and a gutter along the eave
    const board = (x: number, dy: number) => v(x, roofAt(x) + dy);
    across([board(cx, 0.09), board(edge, 0.09), board(edge, -0.15), board(cx, -0.15)], -DORMER_NOSE - 0.03, -DORMER_NOSE + 0.01, mats.trim);
    const back = meets(roofAt(edge) - 0.04);
    const gutter = new THREE.CylinderGeometry(0.055, 0.055, Math.abs(back - nose), 12, 1, false, Math.PI, Math.PI);
    gutter.rotateZ(Math.PI / 2);
    gutter.rotateY(Math.PI / 2);
    gutter.translate(edge + s * 0.045, roofAt(edge) - 0.01, (back + nose) / 2);
    addMesh(gutter, mats.gutter);
  }
  const cap = new THREE.BoxGeometry(0.18, 0.05, Math.abs(meets(ridge) - nose));
  cap.translate(cx, ridge + slab / 2, (meets(ridge) + nose) / 2);
  addMesh(cap, mats.roof);
  return g;
}

/**
 * Gives box and extruded meshes texture coordinates in meters, so planks keep the same width on
 * every wall instead of stretching with its length.
 */
export function applyMetricUv(root: THREE.Object3D, metersPerUnit: Map<THREE.Material, number>) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const scale = metersPerUnit.get(mesh.material);
    if (!scale) return;
    const pos = mesh.geometry.getAttribute('position');
    const nor = mesh.geometry.getAttribute('normal');
    const uv = mesh.geometry.getAttribute('uv');
    if (!pos || !nor || !uv) return;
    // Floor planes are laid flat by rotation: use their world x/z
    if (mesh.rotation.x !== 0) {
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) + mesh.position.x) / scale, (mesh.position.z - pos.getY(i)) / scale);
      }
      uv.needsUpdate = true;
      return;
    }
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + mesh.position.x;
      const y = pos.getY(i) + mesh.position.y;
      const z = pos.getZ(i) + mesh.position.z;
      const nx = Math.abs(nor.getX(i));
      const ny = Math.abs(nor.getY(i));
      const nz = Math.abs(nor.getZ(i));
      if (ny > nx && ny > nz) uv.setXY(i, x / scale, z / scale);
      else if (nx > nz) uv.setXY(i, z / scale, y / scale);
      else uv.setXY(i, x / scale, y / scale);
    }
    uv.needsUpdate = true;
  });
}
