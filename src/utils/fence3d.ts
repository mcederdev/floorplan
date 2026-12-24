import * as THREE from 'three';
import type { Garden } from '../types/architecture';
import { markDoor } from './doors3d';
import { FENCE_H, getFenceParts, isFenceAlongX, isFenceOnDeck } from './fence';
import { getGateId } from './walk';

/** Frameless glass fences with steel clamps, and gates that open away from the pool */
export function buildFences(garden: Garden, deckHeight: number): THREE.Group {
  const group = new THREE.Group();
  if (!garden.fences?.length) return group;
  const glass = new THREE.MeshStandardMaterial({
    color: 0xd3e8ea,
    roughness: 0.05,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const edge = new THREE.MeshStandardMaterial({ color: 0x9cc7c9, roughness: 0.3, transparent: true, opacity: 0.75 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.4, metalness: 0.5 });

  for (const f of garden.fences) {
    const fence = new THREE.Group();
    fence.position.set(f.x, isFenceOnDeck(garden, f) ? deckHeight : 0, f.y);
    // Local x runs along the fence, also when it stands north to south
    if (!isFenceAlongX(f)) fence.rotation.y = -Math.PI / 2;
    const add = (size: [number, number, number], at: [number, number, number], mat: THREE.Material, to: THREE.Group = fence) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
      mesh.position.set(...at);
      to.add(mesh);
    };
    const pane = (from: number, to: number, parent?: THREE.Group) => {
      const mid = (from + to) / 2;
      add([to - from, FENCE_H - 0.06, 0.012], [mid, FENCE_H / 2 + 0.03, 0], glass, parent);
      add([to - from, 0.014, 0.016], [mid, FENCE_H, 0], edge, parent);
      for (const x of [from, to]) add([0.008, FENCE_H - 0.06, 0.014], [x, FENCE_H / 2 + 0.03, 0], edge, parent);
    };
    // Local z points north to south along x, and east to west otherwise
    const pool = garden.areas.find((a) => a.kind === 'pool');
    const beside = !pool ? 1 : isFenceAlongX(f) ? pool.y + pool.depth / 2 - f.y : f.x - pool.x - pool.width / 2;
    getFenceParts(f).forEach(({ gate, from, to }, index) => {
      if (!gate) {
        const count = Math.max(1, Math.ceil((to - from) / 1.5));
        const w = (to - from) / count;
        for (let i = 0; i < count; i++) {
          const x = from + i * w;
          pane(x + 0.015, x + w - 0.015);
          for (const k of [0.2, 0.8]) add([0.05, 0.16, 0.05], [x + w * k, 0.08, 0], steel);
        }
        return;
      }
      // Posts, closer hinges and a latch on top, out of reach for small children
      for (const x of [from + 0.02, to - 0.02]) add([0.045, FENCE_H + 0.06, 0.045], [x, FENCE_H / 2 + 0.03, 0], steel);
      const leaf = new THREE.Group();
      leaf.position.x = from + 0.04;
      fence.add(leaf);
      pane(0.02, to - from - 0.1, leaf);
      markDoor(leaf, { id: getGateId(f.id, index), swing: beside > 0 ? 1.5 : -1.5 });
      for (const y of [0.25, FENCE_H - 0.25]) add([0.1, 0.09, 0.04], [from + 0.08, y, 0], steel);
      add([0.05, 0.2, 0.07], [to - from - 0.13, FENCE_H + 0.02, 0], steel, leaf);
    });
    group.add(fence);
  }
  return group;
}
