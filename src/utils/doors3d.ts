import type * as THREE from 'three';

interface DoorMotion {
  id: string;
  /** Moves the part itself, for things that do more than turn or slide */
  apply?: (open: number) => void;
  /** Position from the start: 0 is closed, 1 is open */
  start?: number;
  /** Radians to turn around the hinge when fully open */
  swing?: number;
  /** Meters to slide along the local x axis when fully open */
  slide?: number;
  /** Height of a sectional door: its panels run up and in under the ceiling, towards `inward` along z */
  lift?: number;
  inward?: number;
}

/** Marks a door leaf as movable. Hinged leaves turn around their own origin. */
export function markDoor(leaf: THREE.Object3D, motion: DoorMotion): void {
  leaf.userData.door = { ...motion, x: leaf.position.x };
}

/** Marks a part that is put in place by `apply`, from 0 to 1 */
export const markMoving = (part: THREE.Object3D, id: string, apply: (open: number) => void, start = 0): void =>
  markDoor(part, { id, apply, start });

export const getDoorId = (o: THREE.Object3D): string | undefined => o.userData.door?.id;

export const getDoorStart = (o: THREE.Object3D): number => o.userData.door?.start ?? 0;

/** Puts a marked leaf in place: 0 is closed, 1 is open */
export function moveDoor(leaf: THREE.Object3D, open: number): void {
  const { x, swing, slide, lift, inward = 1, apply } = leaf.userData.door as DoorMotion & { x: number };
  apply?.(open);
  if (swing) leaf.rotation.y = swing * open;
  if (slide) leaf.position.x = x + slide * open;
  if (lift) {
    for (const panel of leaf.children) {
      const y = panel.userData.y + lift * open;
      const over = y > lift;
      panel.position.set(0, over ? lift + 0.1 : y, over ? inward * (y - lift + 0.1) : 0);
      panel.rotation.x = over ? Math.PI / 2 : 0;
    }
  }
}
