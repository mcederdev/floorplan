import type * as THREE from 'three';

interface DoorMotion {
  id: string;
  /** Radians to turn around the hinge when fully open */
  swing?: number;
  /** Meters to slide along the local x axis when fully open */
  slide?: number;
}

/** Marks a door leaf as movable. Hinged leaves turn around their own origin. */
export function markDoor(leaf: THREE.Object3D, motion: DoorMotion): void {
  leaf.userData.door = { ...motion, x: leaf.position.x };
}

export const getDoorId = (o: THREE.Object3D): string | undefined => o.userData.door?.id;

/** Puts a marked leaf in place: 0 is closed, 1 is open */
export function moveDoor(leaf: THREE.Object3D, open: number): void {
  const { x, swing, slide } = leaf.userData.door as DoorMotion & { x: number };
  if (swing) leaf.rotation.y = swing * open;
  if (slide) leaf.position.x = x + slide * open;
}
