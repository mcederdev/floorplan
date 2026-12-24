import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Vec3 = [number, number, number];
/** Surface of a shape. `leaf` varies its colour a little and is darker underneath. */
export type Finish = 'matte' | 'leaf' | 'gloss' | 'metal' | 'glass' | 'glow';

/** How a part of a piece moves when its thing goes from off or shut (0) to on or open (1) */
export interface Move {
  /** Key of the thing in `things.ts` */
  key: string;
  /** Point that stays in place when the part turns or grows */
  pivot?: Vec3;
  /** Radians around each axis when open */
  turn?: Vec3;
  /** Meters to move when open. With `rise` the height comes last, once the part has slid out. */
  shift?: Vec3;
  rise?: number;
  /** Size when open, 1 is unchanged */
  grow?: Vec3;
  /** The part comes into being, or goes away, between these two positions */
  show?: [number, number];
  hide?: [number, number];
  /** Lampshade or other surface that shines when it is on */
  shine?: boolean;
}

export interface Light {
  key: string;
  at: Vec3;
  /** Brightness, 1 is an ordinary ceiling lamp */
  power: number;
  /** Meters that the light reaches */
  reach: number;
}

/**
 * Collects simple coloured shapes for one piece of furniture. The piece stands with its middle at
 * the origin, its back towards -z and its front towards +z.
 */
export class Piece {
  readonly parts: { geometry: THREE.BufferGeometry; color: string; finish: Finish; move?: Move }[] = [];
  /** Lights that burn while the thing with the same key is on */
  readonly lights: Light[] = [];
  private move?: Move;

  /** Shapes added by `draw` follow a thing that can be operated */
  moving(move: Move, draw: () => void) {
    const before = this.move;
    this.move = move;
    draw();
    this.move = before;
  }

  add(geometry: THREE.BufferGeometry, color: string, at: Vec3, finish: Finish = 'matte', turn: Vec3 = [0, 0, 0]) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    flat.applyMatrix4(
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn)).setPosition(...at)
    );
    this.parts.push({ geometry: flat, color, finish, move: this.move });
  }
  box(color: string, size: Vec3, at: Vec3, finish?: Finish, turn?: Vec3) {
    this.add(new THREE.BoxGeometry(...size), color, at, finish, turn);
  }
  /** Box with soft edges, for textiles and upholstery */
  soft(color: string, size: Vec3, at: Vec3, turn?: Vec3) {
    const radius = Math.min(0.06, Math.min(...size) * 0.42);
    this.add(new RoundedBoxGeometry(...size, 2, radius), color, at, 'matte', turn);
  }
  tube(color: string, top: number, bottom: number, height: number, at: Vec3, finish?: Finish, turn?: Vec3) {
    this.add(new THREE.CylinderGeometry(top, bottom, height, 16), color, at, finish, turn);
  }
  ball(color: string, radius: number, at: Vec3, finish?: Finish, scale: Vec3 = [1, 1, 1]) {
    this.add(new THREE.SphereGeometry(radius, 12, 9).scale(...scale), color, at, finish);
  }
  /** Rounded but uneven lump: leaves in a crown, a shrub or a rock */
  lump(color: string, radius: number, at: Vec3, scale: Vec3, seed: number, finish: Finish, rough: number, detail = 1) {
    const geometry = new THREE.IcosahedronGeometry(radius, detail);
    const position = geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      // Based on where the corner is, so faces that share a corner stay together
      const n = noise(x / radius, y / radius, z / radius, seed);
      const k = 1 + (n - 0.5) * rough;
      position.setXYZ(i, x * k, y * k, z * k);
    }
    this.add(geometry.scale(...scale), color, at, finish);
  }
  leaves(color: string, radius: number, at: Vec3, seed: number, scale: Vec3 = [1, 0.86, 1]) {
    this.lump(color, radius, at, scale, seed, 'leaf', 0.5);
  }
  /** Small loose leaves over the surface of a lump, which breaks up its outline */
  foliage(color: string, count: number, size: number, at: Vec3, radius: Vec3, seed: number) {
    const corners: number[] = [];
    const normals: number[] = [];
    const out = new THREE.Vector3();
    const u = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const h = 1 - (2 * (i + 0.5)) / count;
      const a = i * 2.39996 + seed;
      const flat = Math.sqrt(1 - h * h);
      out.set(Math.cos(a) * flat, h, Math.sin(a) * flat);
      u.set(noise(i, 1, seed) - 0.5, noise(i, 2, seed) - 0.5, noise(i, 3, seed) - 0.5).normalize();
      v.crossVectors(u, out).normalize();
      u.crossVectors(out, v).addScaledVector(out, noise(i, 4, seed) - 0.3).normalize();
      const s = size * (0.7 + noise(i, 5, seed) * 0.6);
      const k = 0.9 + noise(i, 6, seed) * 0.28;
      const corner = (a1: number, b1: number) =>
        corners.push(
          at[0] + out.x * radius[0] * k + (u.x * a1 + v.x * b1) * s,
          at[1] + out.y * radius[1] * k + (u.y * a1 + v.y * b1) * s,
          at[2] + out.z * radius[2] * k + (u.z * a1 + v.z * b1) * s
        );
      // Pointed leaf of two triangles
      corner(-1, 0); corner(0, 0.55); corner(1, 0);
      corner(-1, 0); corner(1, 0); corner(0, -0.55);
      for (let n = 0; n < 6; n++) normals.push(out.x, out.y, out.z);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    this.parts.push({ geometry, color, finish: 'leaf', move: this.move });
  }
  /** Low-detail speck, for the many small flowers and seed heads */
  speck(color: string, radius: number, at: Vec3, scale: Vec3 = [1, 1, 1]) {
    this.add(new THREE.OctahedronGeometry(radius).scale(...scale), color, at);
  }
  stone(color: string, radius: number, at: Vec3, scale: Vec3, seed: number) {
    this.lump(color, radius, at, scale, seed, 'leaf', 0.34);
  }
  legs(color: string, w: number, d: number, height: number, thick = 0.04) {
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) {
        this.box(color, [thick, height, thick], [x * (w / 2 - thick), height / 2, z * (d / 2 - thick)]);
      }
    }
  }
}

/** A steady pseudo-random number between 0 and 1 */
export function noise(a: number, b = 0, c = 0, d = 0): number {
  const s = Math.sin(Math.round(a * 50) * 12.9898 + Math.round(b * 50) * 78.233 + Math.round(c * 50) * 37.719 + d * 4.581) * 43758.5453;
  return s - Math.floor(s);
}

export const shade = (color: string, amount: number) => {
  const c = new THREE.Color(color);
  return `#${c.lerp(new THREE.Color(amount > 0 ? '#ffffff' : '#000000'), Math.abs(amount)).getHexString()}`;
};

function createMaterial(finish: Finish): THREE.Material {
  if (finish === 'glow') return new THREE.MeshBasicMaterial({ vertexColors: true });
  if (finish === 'glass') {
    return new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.08,
      transparent: true,
      opacity: 0.3,
      depthWrite: false,
    });
  }
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: finish === 'leaf' ? THREE.DoubleSide : THREE.FrontSide,
    roughness: { matte: 0.84, leaf: 0.9, gloss: 0.28, metal: 0.36 }[finish],
    metalness: finish === 'metal' ? 0.55 : 0,
  });
}

/** Everything as a handful of meshes, one for each kind of surface, which keeps drawing quick */
export function mergePieces(entries: { piece: Piece; place: THREE.Matrix4 }[]): THREE.Group {
  const byFinish = new Map<Finish, THREE.BufferGeometry[]>();
  for (const { piece, place } of entries) {
    for (const { geometry, color, finish } of piece.parts) {
      geometry.applyMatrix4(place);
      geometry.deleteAttribute('uv');
      const { r, g, b } = new THREE.Color(color);
      const count = geometry.getAttribute('position').count;
      const colors = new Float32Array(count * 3);
      const normal = geometry.getAttribute('normal');
      for (let i = 0; i < count; i++) {
        const k = finish === 'leaf' ? 0.8 + normal.getY(i) * 0.2 + noise(Math.floor(i / 3), count) * 0.22 : 1;
        colors.set([r * k, g * k, b * k], i * 3);
      }
      geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const list = byFinish.get(finish);
      if (list) list.push(geometry);
      else byFinish.set(finish, [geometry]);
    }
  }
  const group = new THREE.Group();
  for (const [finish, geometries] of byFinish) {
    const merged = mergeGeometries(geometries);
    geometries.forEach((g) => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, createMaterial(finish));
    mesh.castShadow = finish !== 'glass' && finish !== 'glow';
    mesh.receiveShadow = finish !== 'glow';
    group.add(mesh);
  }
  return group;
}

const ramp = (value: number, [from, to]: [number, number]) => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** Hangs a part on its pivot and returns what puts it in place, from 0 to 1 */
export function mountMove(part: THREE.Object3D, move: Move): (value: number) => void {
  const { pivot = [0, 0, 0], turn, shift, rise, grow, show, hide, shine } = move;
  const glowing: THREE.MeshStandardMaterial[] = [];
  part.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.translate(-pivot[0], -pivot[1], -pivot[2]);
    if (!shine) return;
    (o.material as THREE.Material).dispose();
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, emissive: 0xffd9a0 });
    o.material = material;
    glowing.push(material);
  });
  return (value) => {
    const slid = rise ? ramp(value, [0, 0.75]) : value;
    part.position.set(
      pivot[0] + (shift?.[0] ?? 0) * slid,
      pivot[1] + (shift?.[1] ?? 0) * slid + (rise ?? 0) * ramp(value, [0.75, 0.9]),
      pivot[2] + (shift?.[2] ?? 0) * slid
    );
    if (turn) part.rotation.set(turn[0] * value, turn[1] * value, turn[2] * value);
    const size = (show ? ramp(value, show) : 1) * (hide ? 1 - ramp(value, hide) : 1);
    part.visible = size > 0.01;
    const k = Math.max(0.01, size);
    part.scale.set(...((grow ?? [1, 1, 1]).map((g) => (1 + (g - 1) * value) * k) as Vec3));
    for (const m of glowing) m.emissiveIntensity = value * 1.15;
  };
}
