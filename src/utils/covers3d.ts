import * as THREE from 'three';
import { SLAT_W, type Cover } from './covers';
import { markMoving } from './doors3d';

const FABRIC = 0xe4dfd3;

/** Roller blind: a cassette over the window with cloth that comes down to the sill */
function addRoller(g: THREE.Group, c: Cover, metal: THREE.Material) {
  const width = c.to - c.from;
  const cloth = new THREE.MeshStandardMaterial({ color: FABRIC, roughness: 0.95, side: THREE.DoubleSide });
  const box = new THREE.Mesh(new THREE.BoxGeometry(width + 0.02, 0.075, 0.07), metal);
  box.position.set(0, c.z1 - 0.037, 0);
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(width - 0.02, 1, 0.004).translate(0, -0.5, 0), cloth);
  sheet.position.y = c.z1 - 0.06;
  sheet.castShadow = true;
  sheet.receiveShadow = true;
  const bar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.02, 0.028, 0.018), metal);
  g.add(box, sheet, bar);
  const full = c.z1 - 0.06 - c.z0;
  markMoving(sheet, c.id, (down) => {
    const drop = 0.03 + down * (full - 0.03);
    sheet.scale.y = drop;
    bar.position.y = c.z1 - 0.06 - drop;
  });
}

/** Vertical slats on a rail. Halfway they stand at an angle, so that light and view come in between them. */
function addSlats(g: THREE.Group, c: Cover, metal: THREE.Material) {
  const mid = (c.from + c.to) / 2;
  const atStart = c.stack[0] < c.from;
  const height = c.z1 - 0.05 - c.z0;
  const railFrom = Math.min(c.from, c.stack[0]);
  const railTo = Math.max(c.to, c.stack[1]);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(railTo - railFrom, 0.045, 0.05), metal);
  rail.position.set((railFrom + railTo) / 2 - mid, c.z1 - 0.022, 0);
  const cloth = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, side: THREE.DoubleSide });
  const slats = new THREE.InstancedMesh(new THREE.BoxGeometry(SLAT_W, height, 0.003), cloth, c.slats);
  slats.castShadow = true;
  slats.receiveShadow = true;
  // Every other one a bit darker, so that they tell apart when they are shut
  const tones = [new THREE.Color(FABRIC), new THREE.Color(FABRIC).multiplyScalar(0.86)];
  for (let i = 0; i < c.slats; i++) slats.setColorAt(i, tones[i % 2]);
  // The slats move, so where they were first is no help in telling if they are in view
  slats.frustumCulled = false;
  g.add(rail, slats);
  const at = new THREE.Matrix4();
  markMoving(slats, c.id, (value) => {
    const spread = Math.min(1, value * 2);
    const shut = Math.max(0, value * 2 - 1);
    const open = Math.PI / 2 - spread * 0.45;
    const angle = open + (0.1 - open) * shut;
    for (let i = 0; i < c.slats; i++) {
      // Counted from the end where they are gathered
      const gathered = (c.stack[1] - c.stack[0] - SLAT_W / 2) * (1 - (i + 0.5) / c.slats);
      const from = atStart ? c.from - gathered : c.to + gathered;
      const across = ((i + 0.5) / c.slats) * (c.to - c.from);
      const to = atStart ? c.from + across : c.to - across;
      at.makeRotationY(angle).setPosition(from + (to - from) * spread - mid, c.z0 + height / 2, 0);
      slats.setMatrixAt(i, at);
    }
    slats.instanceMatrix.needsUpdate = true;
  });
}

export function buildCover(c: Cover, floorY: number, metal: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  if (c.kind === 'slats') addSlats(g, c, metal);
  else addRoller(g, c, metal);
  const mid = (c.from + c.to) / 2;
  const across = c.side === 'north' || c.side === 'south';
  g.position.set(across ? mid : c.line, floorY, across ? c.line : mid);
  // Local x runs along the wall the same way as the plan
  if (!across) g.rotation.y = -Math.PI / 2;
  return g;
}

