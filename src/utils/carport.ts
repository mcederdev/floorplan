import type { GardenArea } from '../types/architecture';
import { getDoorWidth, getStorageDepth } from './garden';
import type { PlanRect } from './geometry';

export const CARPORT_WALL = 0.14;
const PARTITION = 0.1;

export interface CarportOpening {
  /** Along the wall, in project coordinates */
  from: number;
  to: number;
  sill: number;
  head: number;
  kind: 'window' | 'double-door' | 'door' | 'slide' | 'port';
  /** Set on everything that opens */
  id?: string;
}

export interface CarportWall {
  /** True for walls along x */
  across: boolean;
  /** Middle of the wall */
  line: number;
  from: number;
  to: number;
  thick: number;
  /** Direction of the outside at right angles to the wall, 0 for an inner wall */
  outside: -1 | 0 | 1;
  openings: CarportOpening[];
}

/** Which way the building stands: `screen` and `front` are the signs of the closed long side and the drive */
export const getCarportSigns = (a: GardenArea) => ({
  screen: a.screen === 'east' ? 1 : -1,
  front: a.facing === 'north' ? -1 : 1,
});

/**
 * Rooms and walls of the closed part of a carport. The workshop lies at the back with an optional
 * storeroom beside it, and one of the parking places can be a closed garage. Shared by the plan,
 * the 3D view and the walk.
 */
export function getCarportLayout(a: GardenArea) {
  const { screen: s, front: f } = getCarportSigns(a);
  const { width: w, depth: d } = a;
  const back = getStorageDepth(a);
  const garage = back > 0 && a.garage ? Math.min(Math.max(a.garage, 2.8), w - 2.4) : 0;
  const store = back > 0 && a.storeroom ? Math.min(Math.max(a.storeroom, 1.2), w - 2.6) : 0;
  const wall = CARPORT_WALL;
  // u runs from the closed long side towards the house, t from the back towards the drive
  const X = (u: number) => (s > 0 ? a.x + w - u : a.x + u);
  const Y = (t: number) => (f > 0 ? a.y + t : a.y + d - t);
  const rect = (u0: number, u1: number, t0: number, t1: number): PlanRect => ({
    x: Math.min(X(u0), X(u1)),
    y: Math.min(Y(t0), Y(t1)),
    width: u1 - u0,
    depth: t1 - t0,
  });
  const rooms = {
    workshop: back > 0 ? rect(store ? store + PARTITION / 2 : wall, w - wall, wall, back - wall) : undefined,
    storeroom: store ? rect(wall, store - PARTITION / 2, wall, back - wall) : undefined,
    garage: garage ? rect(wall, garage - wall, back, d - wall) : undefined,
    /** Open parking */
    bay: rect(garage, w, back, d),
  };

  const walls: CarportWall[] = [];
  const add = (
    across: boolean,
    line: number,
    from: number,
    to: number,
    outside: -1 | 0 | 1,
    openings: CarportOpening[] = [],
    thick = wall
  ) => {
    const [along, over] = across ? [X, Y] : [Y, X];
    const turn = (p: number, q: number) => {
      const [m, n] = [along(p), along(q)];
      return m < n ? { from: m, to: n } : { from: n, to: m };
    };
    // Positive `outside` means growing u or t
    const sign = across ? f : -s;
    walls.push({
      across,
      line: over(line),
      ...turn(from, to),
      thick,
      outside: (outside * sign) as -1 | 0 | 1,
      openings: openings.map((o) => ({ ...o, ...turn(o.from, o.to) })).sort((p, q) => p.from - q.from),
    });
  };
  const door = (kind: CarportOpening['kind'], from: number, to: number, head: number): CarportOpening => ({
    kind,
    from,
    to,
    sill: 0,
    head,
    id: { 'double-door': `${a.id}-door`, door: `${a.id}-garage-door`, slide: `${a.id}-slide`, port: `${a.id}-port`, window: undefined }[kind],
  });
  if (back > 0) {
    add(false, wall / 2, 0, garage ? d : back, -1);
    const middle = (store + w) / 2;
    const glass = Math.min(2.6, (w - store) * 0.55, w * 0.5);
    add(true, wall / 2, wall, w - wall, -1, [
      { kind: 'window', from: middle - glass / 2, to: middle + glass / 2, sill: 1.05, head: 2.2 },
    ]);
    const leaf = getDoorWidth(a) / 2;
    add(false, w - wall / 2, 0, back, 1, [door('double-door', back / 2 - leaf, back / 2 + leaf, 2.16)]);
    const inner = garage - wall - 0.05;
    const reach = inner - 0.9 > (store || wall) + 0.05;
    add(true, back - wall / 2, wall, w - wall, 1, garage && reach ? [door('door', inner - 0.9, inner, 2.08)] : []);
    if (garage) {
      const port = Math.min(2.6, garage - wall * 2 - 0.3) / 2;
      add(false, garage - wall / 2, back, d, 1);
      add(true, d - wall / 2, wall, garage - wall, 1, [door('port', garage / 2 - port, garage / 2 + port, 2.2)]);
    }
    if (store) add(false, store, wall, back - wall, 0, [door('slide', back - wall - 1.1, back - wall - 0.2, 2.08)], PARTITION);
  }
  return { rooms, walls };
}
