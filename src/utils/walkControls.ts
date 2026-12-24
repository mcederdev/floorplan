import * as THREE from 'three';
import { DEFAULT_LOOK, type LookAxis } from './lookSettings';
import {
  EYE_H,
  getDoorAhead,
  getTarget,
  getThingAhead,
  getPlaceAt,
  walk,
  type Walker,
  type WalkDoor,
  type WalkMap,
  type WalkPlace,
  type WalkThing,
} from './walk';

const SPEED = 1.8;
const RUN = 3.2;
const TURN = 1.9;
const MAX_PITCH = 1.25;
/** Longest stretch between two checks for walls */
const STRIDE = 0.06;

const KEYS: Record<string, 'ahead' | 'back' | 'left' | 'right' | 'turnLeft' | 'turnRight' | 'run'> = {
  KeyW: 'ahead',
  ArrowUp: 'ahead',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  KeyD: 'right',
  ArrowLeft: 'turnLeft',
  ArrowRight: 'turnRight',
  ShiftLeft: 'run',
  ShiftRight: 'run',
};

interface WalkEvents {
  isOpen: (door: string) => boolean;
  onDoor: (door: WalkDoor) => void;
  onThing: (thing: WalkThing) => void;
  /** Called when the place, the door ahead or what you look at has changed */
  onSight: (place: WalkPlace | undefined, door: WalkDoor | undefined, thing: WalkThing | undefined) => void;
  requestRender: () => void;
}

/** Walks around at eye level: a thumb stick or the keyboard moves, dragging in the picture looks around */
export class WalkControls {
  /** Thumb stick, -1 to 1: right and forwards */
  stick = { x: 0, y: 0 };
  look = DEFAULT_LOOK;
  private at: Walker;
  private yaw: number;
  private pitch = 0;
  private eye: number;
  private keys = new Set<string>();
  private drag: { id: number; x: number; y: number; moved: number; time: number } | null = null;
  private last = 0;
  private seen: string | undefined;
  private ahead: WalkDoor | undefined;
  private facing: WalkThing | undefined;

  constructor(
    private map: WalkMap,
    private camera: THREE.PerspectiveCamera,
    private canvas: HTMLElement,
    private events: WalkEvents
  ) {
    this.at = map.start;
    this.yaw = map.start.yaw;
    this.eye = map.start.z + EYE_H;
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onDrag);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onCancel);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  dispose() {
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onDrag);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onCancel);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  get position(): Walker {
    return this.at;
  }

  goTo(spot: Walker & { yaw: number }) {
    this.at = spot;
    this.yaw = spot.yaw;
    this.pitch = -0.08;
    this.eye = spot.z + EYE_H;
    this.events.requestRender();
  }

  /** Moves on to this frame and places the camera. True while there is more movement to draw. */
  update(now: number): boolean {
    const time = now - this.last < 250 ? (now - this.last) / 1000 : 1 / 60;
    this.last = now;
    const on = (k: string) => (this.keys.has(k) ? 1 : 0);
    this.yaw += (on('turnLeft') - on('turnRight')) * TURN * time;
    let right = this.stick.x + on('right') - on('left');
    let ahead = this.stick.y + on('ahead') - on('back');
    const length = Math.hypot(right, ahead);
    if (length > 1) {
      right /= length;
      ahead /= length;
    }
    const moving = length > 0.05;
    if (moving) {
      const way = (on('run') ? RUN : SPEED) * time;
      const steps = Math.max(1, Math.ceil(way / STRIDE));
      const [sin, cos] = [Math.sin(this.yaw), Math.cos(this.yaw)];
      const dx = ((cos * right - sin * ahead) * way) / steps;
      const dy = ((-sin * right - cos * ahead) * way) / steps;
      for (let i = 0; i < steps; i++) this.at = walk(this.map, this.at, dx, dy, this.events.isOpen);
    }

    // Steps are taken softly
    const goal = this.at.z + EYE_H;
    this.eye += (goal - this.eye) * Math.min(1, time * 11);
    if (Math.abs(goal - this.eye) < 0.002) this.eye = goal;

    const { camera } = this;
    const fov = camera.aspect < 1 ? 76 : 64;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.position.set(this.at.x, this.eye, this.at.y);
    camera.rotation.set(this.pitch, this.yaw, 0, 'YXZ');

    const place = getPlaceAt(this.map, this.at);
    const door = getDoorAhead(this.map, this.at, this.yaw);
    this.ahead = door;
    const level = Math.cos(this.pitch);
    const thing = getThingAhead(
      this.map,
      { ...this.at, z: this.eye },
      { x: -Math.sin(this.yaw) * level, y: -Math.cos(this.yaw) * level, z: Math.sin(this.pitch) }
    );
    this.facing = thing;
    const sight = `${place?.id}/${door?.id}/${thing?.id}`;
    if (sight !== this.seen) {
      this.seen = sight;
      this.events.onSight(place, door, thing);
    }
    return moving || this.eye !== goal || on('turnLeft') + on('turnRight') > 0;
  }

  private onDown = (e: PointerEvent) => {
    if (this.drag) return;
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, time: e.timeStamp };
    this.canvas.setPointerCapture(e.pointerId);
  };

  private onDrag = (e: PointerEvent) => {
    const { drag } = this;
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    // You look the way you drag, unless the axis is flipped
    const rate = ({ speed, flip }: LookAxis) => (flip ? -speed : speed);
    const turn = (this.camera.fov * Math.PI) / 180 / (this.canvas.clientHeight || 600);
    this.yaw -= dx * turn * 1.6 * rate(this.look.x);
    this.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, this.pitch - dy * turn * 1.3 * rate(this.look.y)));
    this.events.requestRender();
  };

  private onUp = (e: PointerEvent) => {
    const { drag } = this;
    if (drag?.id !== e.pointerId) return;
    this.drag = null;
    if (drag.moved > 10 || e.timeStamp - drag.time > 500) return;
    const box = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2),
      this.camera
    );
    const { origin: o, direction: d } = ray.ray;
    const target = getTarget(this.map, { x: o.x, y: o.z, z: o.y }, { x: d.x, y: d.z, z: d.y }, this.events.isOpen);
    if (!target) return;
    if ('thing' in target) this.events.onThing(target);
    else this.events.onDoor(target);
  };

  private onCancel = (e: PointerEvent) => {
    if (this.drag?.id === e.pointerId) this.drag = null;
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
    if (e.code === 'KeyE' && !e.repeat) {
      if (this.ahead) this.events.onDoor(this.ahead);
      else if (this.facing) this.events.onThing(this.facing);
    }
    if (e.code === 'KeyF' && this.facing && !e.repeat) this.events.onThing(this.facing);
    const key = KEYS[e.code];
    if (!key) return;
    e.preventDefault();
    this.keys.add(key);
    this.events.requestRender();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const key = KEYS[e.code];
    if (key) this.keys.delete(key);
  };

  private onBlur = () => this.keys.clear();
}
