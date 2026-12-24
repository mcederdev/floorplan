import * as THREE from 'three';
import type { HouseProject, Room } from '../types/architecture';
import { FLOOR_SLAB_H, getFloorRooms, getOpeningWorldSegment, PLINTH_H } from './geometry';

/**
 * Light from the lamps in the house. Every lamp shines in its own room only, through open sides and arches but
 * not through walls, which three.js can not do without a shadow map for each lamp. The light is therefore added
 * in the shader of the ordinary materials, for the lit lamps closest to the camera.
 */
const LAMPS = 14;
const BOXES = 6;
const COLOR = new THREE.Color(0xffd3a1);

interface LampInfo {
  id: string;
  power: number;
  reach: number;
}

export interface Lamp extends LampInfo {
  at: THREE.Vector3;
  outdoors: boolean;
  boxes: THREE.Box3[];
}

/** Marks a point that shines while the thing with this id is on */
export const markLight = (o: THREE.Object3D, info: LampInfo): void => {
  o.userData.lamp = info;
};

const vectors = (count: number) => Array.from({ length: count }, () => new THREE.Vector3());
const uniforms = {
  lampCount: { value: 0 },
  lampAt: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) },
  lampColor: { value: vectors(LAMPS) },
  lampLow: { value: vectors(LAMPS * BOXES) },
  lampHigh: { value: vectors(LAMPS * BOXES) },
};

const DECLARE = /* glsl */ `
uniform int lampCount;
uniform vec4 lampAt[${LAMPS}];
uniform vec3 lampColor[${LAMPS}];
uniform vec3 lampLow[${LAMPS * BOXES}];
uniform vec3 lampHigh[${LAMPS * BOXES}];
`;
const SHINE = /* glsl */ `
if (lampCount > 0) {
  vec3 lampWorld = cameraPosition - vViewPosition * mat3(viewMatrix);
  for (int i = 0; i < ${LAMPS}; i++) {
    if (i >= lampCount) break;
    vec3 toLamp = lampAt[i].xyz - lampWorld;
    float lampFar = length(toLamp);
    if (lampFar >= lampAt[i].w) continue;
    bool lampSeen = false;
    for (int j = 0; j < ${BOXES}; j++) {
      int k = i * ${BOXES} + j;
      if (all(greaterThan(lampWorld, lampLow[k])) && all(lessThan(lampWorld, lampHigh[k]))) { lampSeen = true; break; }
    }
    if (!lampSeen) continue;
    float lampFade = 1.0 - pow(lampFar / lampAt[i].w, 4.0);
    IncidentLight lampLight;
    lampLight.direction = normalize((viewMatrix * vec4(toLamp, 0.0)).xyz);
    lampLight.color = lampColor[i] * lampFade * lampFade / (lampFar * lampFar + 0.35);
    lampLight.visible = true;
    RE_Direct(lampLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
}
`;

// One function for all materials, so that they go on sharing their programs
function addLampLight(shader: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, uniforms);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${DECLARE}`)
    .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n${SHINE}`);
}

/** Lets the lamps shine on everything in a group */
export function receiveLampLight(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m instanceof THREE.MeshStandardMaterial) m.onBeforeCompile = addLampLight;
    }
  });
}

const boxOf = (r: { x: number; y: number; width: number; depth: number }, low: number, high: number) =>
  new THREE.Box3(new THREE.Vector3(r.x, low, r.y), new THREE.Vector3(r.x + r.width, high, r.y + r.depth));

/** Where the light from a lamp in a room gets to: the room first, then what lies open to it */
function getLitBoxes(project: HouseProject, room: Room): THREE.Box3[] {
  const upper = PLINTH_H + project.ceilingHeight + FLOOR_SLAB_H;
  const [low, high] = room.floor === 1 ? [-0.1, upper - 0.1] : [upper - 0.1, 30];
  const rooms = getFloorRooms(project, room.floor);
  const touches = (a: Pick<Room, 'x' | 'y' | 'width' | 'depth'>, b: typeof a) =>
    a.x < b.x + b.width + 0.1 && b.x < a.x + a.width + 0.1 && a.y < b.y + b.depth + 0.1 && b.y < a.y + a.depth + 0.1;
  const open = [room];
  for (const r of open) {
    for (const next of rooms) {
      if (open.includes(next) || !touches(r, next)) continue;
      const isOpen = (['north', 'south', 'west', 'east'] as const).some((side) => {
        if (!r.openPlanSides?.includes(side)) return false;
        const line = { north: r.y, south: r.y + r.depth, west: r.x, east: r.x + r.width }[side];
        const facing = { north: next.y + next.depth, south: next.y, west: next.x + next.width, east: next.x }[side];
        return Math.abs(line - facing) < 0.1;
      });
      if (isOpen) open.push(next);
    }
  }
  const boxes = open.map((r) => boxOf(r, low, high));
  for (const v of project.voids ?? []) {
    if (open.some((r) => touches(r, v) && (room.floor === 1 || r.openSides?.length))) boxes.push(boxOf(v, -0.1, 30));
  }
  // Through an arch, a bit into the next room
  for (const r of rooms) {
    for (const op of r.openings) {
      if (op.type !== 'arch') continue;
      const seg = getOpeningWorldSegment(r, op);
      const [x, y] = [Math.min(seg.x1, seg.x2), Math.min(seg.y1, seg.y2)];
      const width = Math.abs(seg.x2 - seg.x1);
      const depth = Math.abs(seg.y2 - seg.y1);
      const span = seg.horizontal ? { x, y: y - 2.5, width, depth: 5 } : { x: x - 2.5, y, width: 5, depth };
      const at = { x: x + width / 2, y: y + depth / 2, width: 0, depth: 0 };
      if (open.some((o) => touches(o, at))) boxes.push(boxOf(span, low, high));
    }
  }
  return boxes.slice(0, BOXES);
}

/** The marked lamps of a finished house, with the space that each of them lights */
export function collectLamps(root: THREE.Object3D, project: HouseProject): Lamp[] {
  root.updateMatrixWorld(true);
  const upper = PLINTH_H + project.ceilingHeight + FLOOR_SLAB_H;
  const lamps: Lamp[] = [];
  root.traverse((o) => {
    const info = o.userData.lamp as LampInfo | undefined;
    if (!info) return;
    const at = o.getWorldPosition(new THREE.Vector3());
    const room = getFloorRooms(project, at.y > upper ? 2 : 1).find(
      (r) => at.x > r.x && at.x < r.x + r.width && at.z > r.y && at.z < r.y + r.depth
    );
    const everywhere = new THREE.Box3(new THREE.Vector3(-1e3, -1e3, -1e3), new THREE.Vector3(1e3, 1e3, 1e3));
    lamps.push({ ...info, at, outdoors: !room, boxes: room ? getLitBoxes(project, room) : [everywhere] });
  });
  return lamps;
}

/** Hands the lamps that matter most from here over to the shaders. `getLevel` is 0 for a lamp that is off. */
export function shineLamps(lamps: Lamp[], getLevel: (id: string) => number, eye: THREE.Vector3): void {
  const lit = lamps
    .map((lamp) => {
      const level = getLevel(lamp.id);
      // Lamps in the same room come first
      const isHere = !lamp.outdoors && lamp.boxes.some((b) => b.containsPoint(eye));
      const near = eye.distanceTo(lamp.at) + (isHere ? 0 : lamp.outdoors ? 8 : 5);
      return { lamp, level, near };
    })
    .filter((l) => l.level > 0.01)
    .sort((a, b) => a.near - b.near)
    .slice(0, LAMPS);
  uniforms.lampCount.value = lit.length;
  lit.forEach(({ lamp, level }, i) => {
    uniforms.lampAt.value[i].set(lamp.at.x, lamp.at.y, lamp.at.z, lamp.reach);
    const strength = lamp.power * level * 5;
    uniforms.lampColor.value[i].set(COLOR.r * strength, COLOR.g * strength, COLOR.b * strength);
    for (let j = 0; j < BOXES; j++) {
      const box = lamp.boxes[j];
      // An empty box lights nothing
      uniforms.lampLow.value[i * BOXES + j].copy(box ? box.min : eye).addScalar(box ? 0 : 1e4);
      uniforms.lampHigh.value[i * BOXES + j].copy(box ? box.max : eye);
    }
  });
}
