import * as THREE from 'three';
import type { GardenArea } from '../types/architecture';
import { getCarportLayout, getCarportSigns, type CarportWall } from './carport';
import { markDoor, moveDoor } from './doors3d';
import { getStorageDepth } from './garden';
import { getCarportPanels, PANEL_LONG } from './solar';
import { addPanel } from './solar3d';
import { mergePieces, noise, Piece, type Vec3 } from './piece3d';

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

const GLASS = '#A9C4D2';
const PLYWOOD = '#D8C09A';

/** Carport with a workshop, a storeroom and a garage, in the same panel as the house, with a green roof or solar panels */
export function buildCarport(area: GardenArea, { facade, trim }: CarportMaterials): THREE.Group {
  const group = new THREE.Group();
  // Everything that goes when the roofs are hidden
  const cover = new THREE.Group();
  cover.userData.roof = true;
  const { width: w, depth: d } = area;
  const cx = area.x + w / 2;
  const cz = area.y + d / 2;
  const back = getStorageDepth(area);
  const { rooms, walls } = getCarportLayout(area);
  const { screen, front } = getCarportSigns(area);
  const solid = (
    material: THREE.Material,
    size: [number, number, number],
    x: number,
    y: number,
    z: number,
    target = group
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    target.add(mesh);
  };
  const p = new Piece();
  const top = new Piece();
  /** Middle and size of a room, measured from the middle of the building */
  const local = (r: { x: number; y: number; width: number; depth: number }) => ({
    x: r.x + r.width / 2 - cx,
    z: r.y + r.depth / 2 - cz,
    w: r.width,
    d: r.depth,
  });

  const parking = d - back;
  const parkingZ = front * (d / 2 - parking / 2);
  p.box('#B3B4B4', [w, 0.06, parking], [0, 0.02, parkingZ]);
  if (back > 0) p.box('#A3A5A6', [w - 0.06, 0.06, back - 0.06], [0, 0.03, front * (-d / 2 + back / 2)]);

  for (const wall of walls) buildWall(group, p, wall, area, facade, solid);

  // Lamps along the ceiling of each room, and a rooflight over the workshop
  for (const room of [rooms.workshop, rooms.storeroom, rooms.garage]) {
    if (!room) continue;
    const r = local(room);
    for (const s of r.w > 2.4 ? [-1, 1] : [0]) {
      top.box('#FFF3DC', [0.08, 0.03, r.d * 0.6], [r.x + s * r.w * 0.36, WALL_H - 0.02, r.z], 'glow');
    }
    if (room === rooms.garage) p.box('#8E9396', [r.w, 0.012, r.d], [r.x, 0.056, r.z], 'gloss');
  }
  const solar = area.solar ? getCarportPanels(area) : undefined;
  if (rooms.workshop) {
    // Between the solar panels, if there are any
    const { x, z, w: rw, d: rd } = local(solar?.rooflight ?? rooms.workshop);
    const [lw, ld] = solar?.rooflight ? [rw, rd] : [1.4, 1.4];
    solid(trim, [lw, 0.2, ld], x, WALL_H + ROOF_H + 0.08, z, cover);
    top.box('#6F93A8', [lw - 0.16, 0.02, ld - 0.16], [x, WALL_H + ROOF_H + 0.19, z], 'gloss');
    top.box('#F4F9FC', [lw - 0.2, 0.02, ld - 0.2], [x, WALL_H - 0.005, z], 'glow');
  }

  // Charger on the wall in front of the open parking, and one inside the garage
  const bay = local(rooms.bay);
  if (back > 0) {
    const spots = [{ x: bay.x, z: front * (-d / 2 + back) }];
    if (rooms.garage) {
      const r = local(rooms.garage);
      spots.push({ x: r.x + screen * (r.w / 2 - 0.25), z: r.z - (front * r.d) / 2 + front * 0.02 });
    }
    for (const { x, z } of spots) {
      p.box('#F1F2F2', [0.24, 0.38, 0.1], [x, 1.25, z + front * 0.05], 'gloss');
      p.box('#58C08A', [0.12, 0.014, 0.01], [x, 1.34, z + front * 0.102], 'glow');
      p.add(new THREE.TorusGeometry(0.13, 0.016, 6, 20), STEEL, [x, 0.95, z + front * 0.05]);
    }
  }

  // Slats on the long side unless there is a garage, posts and beams around the rest
  const frontZ = front * (d / 2 - POST / 2);
  const posts = [
    [-screen * (w / 2 - POST / 2), frontZ],
    [-screen * (w / 2 - POST / 2), parkingZ],
  ];
  if (!rooms.garage) {
    const slats = Math.round(parking / 0.13);
    for (let i = 0; i < slats; i++) {
      p.box(SLAT, [0.07, WALL_H - 0.12, 0.05], [screen * (w / 2 - 0.05), WALL_H / 2 + 0.04, parkingZ + ((i + 0.5) / slats - 0.5) * (parking - POST * 2)]);
    }
    posts.push([screen * (w / 2 - POST / 2), frontZ]);
  }
  for (const [x, z] of posts) solid(trim, [POST, WALL_H, POST], x, WALL_H / 2, z);

  const roofW = w + OVERHANG * 2;
  const roofD = d + OVERHANG * 2;
  const roofY = WALL_H + ROOF_H / 2;
  for (const s of [-1, 1]) {
    solid(trim, [roofW, ROOF_H, 0.06], 0, roofY, s * (roofD / 2 - 0.03), cover);
    solid(trim, [0.06, ROOF_H, roofD - 0.12], s * (roofW / 2 - 0.03), roofY, 0, cover);
  }
  // Timber ceiling with recessed lights
  top.box('#6E5236', [roofW - 0.12, 0.02, roofD - 0.12], [0, WALL_H + 0.05, 0]);
  const boards = Math.round((roofW - 0.12) / 0.16);
  for (let i = 0; i < boards; i++) {
    const width = (roofW - 0.12) / boards;
    top.box(['#C39A6B', '#BA9062', '#CAA274'][i % 3], [width - 0.008, 0.03, roofD - 0.12], [-roofW / 2 + 0.06 + width * (i + 0.5), WALL_H + 0.02, 0]);
  }
  for (const x of [-0.25, 0.25]) {
    for (const z of [-0.28, 0.28]) {
      top.tube('#FFE9C4', 0.06, 0.06, 0.012, [bay.x + x * bay.w, WALL_H, parkingZ + z * parking], 'glow');
    }
  }
  const surface = WALL_H + ROOF_H - 0.06;
  if (solar) {
    top.box('#33373C', [roofW - 0.12, 0.08, roofD - 0.12], [0, surface - 0.03, 0]);
    // Slightly raised towards the south, so that rain washes them
    const tilt = (5 * Math.PI) / 180;
    const raised = 0.1 + (PANEL_LONG / 2) * Math.sin(tilt);
    const panels = solar.panels.map((panel) => {
      const { x, z } = local(panel);
      const piece = new Piece();
      addPanel(piece, panel.width, panel.depth);
      for (const s of [-1, 1]) {
        const high = raised - 0.03 - s * (PANEL_LONG / 2 - 0.12) * Math.sin(tilt);
        top.box('#5D6268', [panel.width, high, 0.05], [x, surface + 0.01 + high / 2, z + s * (panel.depth / 2 - 0.12)], 'metal');
      }
      return { piece, place: new THREE.Matrix4().makeRotationX(tilt).setPosition(x, surface + raised, z) };
    });
    cover.add(mergePieces(panels));
  } else {
    // Sedum, seen from the bedrooms upstairs
    top.box('#69743F', [roofW - 0.12, 0.08, roofD - 0.12], [0, surface - 0.03, 0]);
    for (let i = 0; i < roofW * roofD * 9; i++) {
      const tone = ['#7D8A48', '#93994F', '#6C7C42', '#A8804F', '#B06A5B', '#879553'][Math.floor(noise(i, 4) * 6)];
      const size = 0.1 + noise(i, 3) * 0.13;
      top.speck(tone, size, [(noise(i, 1) - 0.5) * (roofW - 0.4), surface + 0.01, (noise(i, 2) - 0.5) * (roofD - 0.4)], [1, 0.32, 1]);
    }
  }
  group.add(mergePieces([{ piece: p, place: new THREE.Matrix4() }]));
  cover.add(mergePieces([{ piece: top, place: new THREE.Matrix4() }]));
  group.add(cover);
  group.position.set(cx, 0, cz);
  return group;
}

type AddSolid = (material: THREE.Material, size: [number, number, number], x: number, y: number, z: number) => void;

/** One wall with its windows and doors, clad outside and lined with plywood inside */
function buildWall(group: THREE.Group, p: Piece, wall: CarportWall, area: GardenArea, facade: THREE.Material, solid: AddSolid) {
  const { across, thick, outside, openings } = wall;
  const { screen, front } = getCarportSigns(area);
  const [alongMid, overMid] = across
    ? [area.x + area.width / 2, area.y + area.depth / 2]
    : [area.y + area.depth / 2, area.x + area.width / 2];
  const line = wall.line - overMid;
  const place = (along: number, y: number, over: number): Vec3 => (across ? [along, y, over] : [over, y, along]);
  const size = (long: number, high: number, deep: number): Vec3 => (across ? [long, high, deep] : [deep, high, long]);
  /** Part of the wall between two points along it and two heights */
  const part = (from: number, to: number, y0: number, y1: number) => {
    if (to - from < 0.02 || y1 - y0 < 0.02) return;
    const mid = (from + to) / 2 - alongMid;
    const y = (y0 + y1) / 2;
    if (outside === 0) {
      p.box(PLYWOOD, size(to - from, y1 - y0, thick), place(mid, y, line));
      return;
    }
    solid(facade, size(to - from, y1 - y0, thick), ...place(mid, y, line));
    // Ends just short of the corners, where it would show from outside
    const start = from === wall.from ? from + 0.02 : from;
    const end = to === wall.to ? to - 0.02 : to;
    p.box(PLYWOOD, size(end - start, y1 - y0, 0.02), place((start + end) / 2 - alongMid, y, line - outside * (thick / 2 + 0.01)));
  };
  let cur = wall.from;
  for (const o of openings) {
    part(cur, o.from, 0.05, WALL_H);
    part(o.from, o.to, 0.05, o.sill);
    part(o.from, o.to, o.head, WALL_H);
    cur = o.to;
  }
  part(cur, wall.to, 0.05, WALL_H);

  // The back wall of the garage is indoors on both sides
  const { garage } = getCarportLayout(area).rooms;
  if (garage && across && outside === front && Math.abs(wall.line - (front > 0 ? garage.y : garage.y + garage.depth)) < 0.2) {
    const at = line + outside * (thick / 2 + 0.01);
    let from = garage.x;
    for (const o of [...openings, { from: garage.x + garage.width, to: 0, head: WALL_H }]) {
      if (o.from > from) p.box(PLYWOOD, size(o.from - from, WALL_H - 0.05, 0.02), place((from + o.from) / 2 - alongMid, WALL_H / 2 + 0.02, at));
      if (o.head < WALL_H) p.box(PLYWOOD, size(o.to - o.from, WALL_H - o.head, 0.02), place((o.from + o.to) / 2 - alongMid, (WALL_H + o.head) / 2, at));
      from = o.to;
    }
  }

  for (const o of openings) {
    const mid = (o.from + o.to) / 2 - alongMid;
    const long = o.to - o.from;
    const deep = thick + 0.05;
    const high = o.head - o.sill;
    // Frame
    for (const s of [-1, 1]) p.box(STEEL, size(0.05, high, deep), place(mid + s * (long / 2 - 0.025), o.sill + high / 2, line));
    p.box(STEEL, size(long, 0.05, deep), place(mid, o.head - 0.01, line));
    const hang = (piece: Piece) => mergePieces([{ piece, place: new THREE.Matrix4() }]);
    if (o.kind === 'window') {
      p.box(STEEL, size(long, 0.06, deep), place(mid, o.sill + 0.03, line));
      for (const k of [-1 / 6, 1 / 6]) p.box(STEEL, size(0.05, high, deep), place(mid + k * long, o.sill + high / 2, line));
      p.box(GLASS, size(long, high, 0.02), place(mid, o.sill + high / 2, line), 'glass');
    } else if (o.kind === 'double-door') {
      // Wide enough for sheets, with a light above it
      const leaf = long / 2;
      const face = line + outside * (thick / 2);
      for (const s of [-1, 1]) {
        const door = new Piece();
        door.box(SLAT, [0.05, o.head - 0.12, leaf - 0.06], [0, o.head / 2 + 0.02, (-s * (leaf - 0.05)) / 2]);
        for (const x of [-0.045, 0.045]) door.box(STEEL, [0.04, 0.3, 0.025], [x, 1.1, -s * (leaf - 0.13)], 'metal');
        const hinged = hang(door);
        hinged.position.set(face - outside * 0.03, 0, mid + s * (leaf - 0.05));
        markDoor(hinged, { id: o.id!, swing: s * screen * 1.7 });
        group.add(hinged);
      }
      p.box(STEEL, size(0.36, 0.07, 0.1), place(mid, 2.34, face + outside * 0.05), 'metal');
      p.box('#FFE2AE', size(0.3, 0.012, 0.07), place(mid, 2.3, face + outside * 0.055), 'glow');
    } else if (o.kind === 'door') {
      // Hinged at the end next to the garage wall, opens into the garage
      const door = new Piece();
      const leaf = long - 0.1;
      door.box('#E7E3DA', [leaf, o.head - 0.1, 0.045], [(screen * leaf) / 2, o.head / 2 + 0.01, 0]);
      for (const z of [-0.05, 0.05]) door.box(STEEL, [0.13, 0.02, 0.03], [screen * (leaf - 0.1), 1.05, z], 'metal');
      const hinged = hang(door);
      hinged.position.set(mid - (screen * leaf) / 2, 0, line + front * (thick / 2));
      markDoor(hinged, { id: o.id!, swing: -front * screen * 1.5 });
      group.add(hinged);
    } else if (o.kind === 'slide') {
      // Hangs on a rail on the workshop side
      const away = -screen * (thick / 2 + 0.05);
      const door = new Piece();
      door.box(SLAT, [long + 0.06, o.head - 0.03, 0.04], [0, o.head / 2 + 0.04, 0]);
      for (const y of [0.35, 1.75]) door.box('#8A6440', [long + 0.06, 0.12, 0.052], [0, y, 0]);
      door.box(STEEL, [0.025, 0.3, 0.09], [front * (long / 2 - 0.08), 1.1, 0], 'metal');
      for (const x of [-0.3, 0.3]) door.box(STEEL, [0.04, 0.2, 0.05], [x, o.head + 0.06, 0], 'metal');
      const panel = hang(door);
      markDoor(panel, { id: o.id!, slide: -front * (long + 0.04) });
      const track = new THREE.Group();
      track.rotation.y = -Math.PI / 2;
      track.position.set(line + away, 0, mid);
      track.add(panel);
      group.add(track);
      p.box(STEEL, size(long * 2 + 0.2, 0.04, 0.02), place(mid - front * (long / 2), o.head + 0.13, line + away), 'metal');
    } else {
      // Sectional door that runs up under the ceiling, with a row of glass at eye level
      const port = new THREE.Group();
      const count = 5;
      const h = o.head / count;
      for (let i = 0; i < count; i++) {
        const panel = new Piece();
        if (i === 3) {
          panel.box(STEEL, [long - 0.1, h + 0.004, 0.03], [0, 0, 0]);
          for (const k of [-0.375, -0.125, 0.125, 0.375]) {
            panel.box('#BFD6E2', [(long - 0.1) / 4 - 0.1, h - 0.12, 0.04], [k * (long - 0.1), 0, 0], 'gloss');
          }
        } else {
          panel.box('#3A3F45', [long - 0.1, h + 0.004, 0.045], [0, 0, 0]);
          panel.box('#2F3439', [long - 0.1, 0.012, 0.05], [0, 0, 0]);
        }
        const mesh = hang(panel);
        mesh.userData.y = h * (i + 0.5) + 0.03;
        port.add(mesh);
      }
      port.position.set(mid, 0, line - outside * 0.02);
      markDoor(port, { id: o.id!, lift: o.head, inward: -outside });
      moveDoor(port, 0);
      group.add(port);
    }
  }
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
