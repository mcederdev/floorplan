import type { GlassWall, HouseProject, WallSide } from '../types/architecture';
import {
  GLASS_WALL_H,
  getFireplaceShape,
  getFloorRooms,
  getGlassPillars,
  getOpeningHeights,
  getOpeningWorldSegment,
  getPocketDepth,
  WALL_THICK,
} from './geometry';
import { getNamedThingId, type Thing } from './things';

/** Width of a vertical slat, and the distance between two of them when they are drawn across the glass */
export const SLAT_W = 0.1;
export const SLAT_PITCH = 0.09;
const STACK_PITCH = 0.014;

/** A roller blind or vertical slats on the inside of a window or glass wall */
export interface Cover {
  id: string;
  kind: 'roller' | 'slats';
  floor: 1 | 2;
  /** Wall it hangs on, seen from the room */
  side: WallSide;
  /** Along the wall: the glass, and for slats the space they take when they are drawn aside */
  from: number;
  to: number;
  stack: [number, number];
  /** Line it hangs in, across the wall */
  line: number;
  /** Lower edge when it is down, and upper edge, above the floor */
  z0: number;
  z1: number;
  slats: number;
  thing: Thing;
}

/** Glass walls with slats. Those with only a pillar between them share one row of slats that passes the pillar. */
function getSlatRows(project: HouseProject): GlassWall[][] {
  const pillars = getGlassPillars(project);
  const rows: GlassWall[][] = [];
  for (const w of [...(project.glassWalls ?? [])].sort((a, b) => a.x - b.x)) {
    if (!w.slats) continue;
    const row = rows.find((r) => {
      const prev = r[r.length - 1];
      const end = prev.x + prev.width;
      return (
        prev.facing === w.facing &&
        Math.abs(prev.y - w.y) < 0.05 &&
        pillars.some((p) => Math.abs(p.x - end) < 0.01 && Math.abs(p.x + p.width - w.x) < 0.01)
      );
    });
    if (row) row.push(w);
    else rows.push([w]);
  }
  return rows;
}

/** Slats that are drawn aside must not hang by a stove */
const isNearStove = (project: HouseProject, x: number, y: number) =>
  (project.fireplaces ?? []).some((fp) => {
    const { cornerX, cornerY } = getFireplaceShape(fp);
    return fp.floor === 1 && Math.hypot(cornerX - x, cornerY - y) < 2.5;
  });

/** Every blind in the house. Shared by the 3D model and the walk. */
export function getCovers(project: HouseProject): Cover[] {
  const covers: Cover[] = [];
  const add = (
    base: Pick<Cover, 'id' | 'kind' | 'floor' | 'side' | 'line' | 'z0' | 'z1'>,
    from: number,
    to: number,
    end: 'start' | 'end'
  ) => {
    const slats = base.kind === 'slats' ? Math.ceil((to - from + 0.04) / SLAT_PITCH) : 0;
    const room = slats * STACK_PITCH + SLAT_W / 2;
    covers.push({
      ...base,
      id: getNamedThingId(`${base.id}-solskydd`),
      from,
      to,
      stack: end === 'start' ? [from - room, from] : [to, to + room],
      slats,
      thing: {
        key: base.kind,
        group: 'cover',
        actions:
          base.kind === 'slats'
            ? ['Dra för lamellerna', 'Stäng lamellerna', 'Dra ifrån lamellerna']
            : ['Rulla ner gardinen', 'Rulla upp gardinen'],
        z0: base.z0,
        z1: base.z1,
      },
    });
  };

  for (const floor of [1, 2] as const) {
    for (const room of getFloorRooms(project, floor)) {
      for (const op of room.openings) {
        if (!op.cover) continue;
        const seg = getOpeningWorldSegment(room, op);
        const [from, to] = seg.horizontal ? [seg.x1, seg.x2] : [seg.y1, seg.y2];
        const inward = op.side === 'north' || op.side === 'west' ? 1 : -1;
        const { sill, head } = getOpeningHeights(op);
        // Clear of the window frame, which stands out a little from the wall
        const off = WALL_THICK / 2 + (op.cover === 'slats' ? 0.105 : 0.07);
        add(
          {
            id: op.id,
            kind: op.cover,
            floor,
            side: op.side,
            line: (seg.horizontal ? seg.y1 : seg.x1) + inward * off,
            z0: sill < 0.1 ? 0.045 : sill - 0.05,
            z1: Math.min(head + 0.13, project.ceilingHeight - 0.02),
          },
          from - 0.06,
          to + 0.06,
          op.coverStack ?? 'end'
        );
      }
    }
  }
  for (const row of getSlatRows(project)) {
    const [first, last] = [row[0], row[row.length - 1]];
    const inward = first.facing === 'north' ? 1 : -1;
    const [from, to] = [first.x, last.x + last.width];
    // In front of a wall that hides the glass, so that nothing stands in the view, and well away from a stove
    const ends = [
      ...(first.pocket === 'west' ? (['start'] as const) : []),
      ...(last.pocket === 'east' ? (['end'] as const) : []),
    ];
    const clear = ends.find((end) => !isNearStove(project, end === 'start' ? from : to, first.y));
    add(
      {
        id: first.id,
        kind: 'slats',
        floor: 1,
        side: first.facing,
        line: first.y + inward * (Math.max(...row.map(getPocketDepth)) + 0.09),
        z0: 0.045,
        z1: Math.min(GLASS_WALL_H + 0.05, project.ceilingHeight - 0.02),
      },
      from,
      to,
      clear ?? ends[0] ?? 'end'
    );
  }
  return covers;
}
