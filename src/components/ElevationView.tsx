import React, { useMemo } from 'react';
import {
  FACADE_META,
  ROOF_TYPE_LABELS,
  type HouseProject,
  type Room,
  type WallSide,
} from '../types/architecture';
import {
  FLOOR_SLAB_H,
  PLINTH_H,
  DORMER_EAVE,
  DORMER_NOSE,
  getBounds,
  getExteriorRuns,
  getBalconyRails,
  getChimney,
  getGlassPanels,
  getGlassPillars,
  getDormerShape,
  getSkylightHeights,
  getVoidWindows,
  GLASS_WALL_H,
  VOID_WINDOW_SILL,
  getOpeningHeights,
  VOID_WINDOW_TOP,
  getFloorRooms,
  getPorch,
  getRoofModel,
  getShellRooms,
  getVoidGlazing,
  hasSecondFloor,
  isExteriorSide,
  isTerraceSouth,
  PORCH_DEPTH,
  SIDE_NORMAL,
  getStairwell,
  getStairwellWalls,
} from '../utils/geometry';
import { getRoofPanels } from '../utils/solar';
import { getDeckHeight } from '../utils/garden';
import { getJacuzzi, getStairPosts, getTerraceStairs } from '../utils/terraceStairs';

interface ElevationViewProps {
  project: HouseProject;
}

const DIRECTIONS: { side: WallSide; title: string }[] = [
  { side: 'south', title: 'Söderfasad' },
  { side: 'north', title: 'Norrfasad' },
  { side: 'east', title: 'Österfasad' },
  { side: 'west', title: 'Västerfasad' },
];

const LIGHT: Record<WallSide, string> = {
  south: 'Sol mitt på dagen',
  north: 'Skuggsida',
  east: 'Morgonsol',
  west: 'Kvällssol',
};

const GLASS = '#BCD3E4';
const S = 40; // drawing units per meter

const sv = (n: number, digits = 1) => n.toFixed(digits).replace('.', ',');

/** One drawn part of the facade; parts are painted from the furthest to the nearest */
interface Part {
  near: number;
  el: React.ReactNode;
}

function buildFacade(project: HouseProject, side: WallSide) {
  const f1 = getFloorRooms(project, 1);
  const twoStory = hasSecondFloor(project);
  const shell = getShellRooms(project);
  const roof = getRoofModel(project);
  const horizontal = side === 'south' || side === 'north';
  const porch = getPorch(project);
  // The entrance canopy sticks out from the house and has to fit inside the frame
  const canopy = porch
    ? [
        {
          x: porch.x0 - 0.12,
          y: porch.dir > 0 ? porch.wall : porch.wall - 1.97,
          width: porch.x1 - porch.x0 + 0.24,
          depth: 1.97,
        },
      ]
    : [];
  const stairs = project.terraces.flatMap((t) => getTerraceStairs(project, t) ?? []);
  const all = getBounds([...f1, ...shell], [...project.terraces, ...canopy, ...stairs]);
  const house = getBounds([...f1, ...shell]);
  const facade = FACADE_META[project.facadeMaterial];
  const cladding = `url(#cladding-${side})`;
  const trim = project.trimColor;
  // Thin outlines have to stand out against dark cladding
  const line = '#0F1114';

  const min = horizontal ? all.minX : all.minY;
  const max = horizontal ? all.maxX : all.maxY;
  // Seen from outside: the west end is to the left on the south facade, and so on
  const mirrored = side === 'north' || side === 'east';
  const at = (v: number) => (mirrored ? max - v : v - min) * S;
  const nearness = (coord: number) => (side === 'south' || side === 'east' ? coord : -coord);
  const Y = (h: number) => -h * S;
  const parts: Part[] = [];

  const rect = (
    key: string,
    v0: number,
    v1: number,
    h0: number,
    h1: number,
    props: React.SVGProps<SVGRectElement>
  ) => (
    <rect
      key={key}
      x={Math.min(at(v0), at(v1))}
      y={Y(h1)}
      width={Math.abs(v1 - v0) * S}
      height={Math.max(0, h1 - h0) * S}
      {...props}
    />
  );
  const poly = (key: string, pts: [number, number][], props: React.SVGProps<SVGPolygonElement>) => (
    <polygon key={key} points={pts.map(([v, h]) => `${at(v)},${Y(h)}`).join(' ')} {...props} />
  );

  // --- Walls -------------------------------------------------------------
  const f2Base = PLINTH_H + project.ceilingHeight + FLOOR_SLAB_H;
  const f1Top = twoStory ? f2Base : roof.eaveY;
  getExteriorRuns(f1, side).forEach((run, i) => {
    parts.push({
      near: nearness(run.coord),
      el: (
        <g key={`w1-${i}`}>
          {rect('plinth', run.from, run.to, 0, PLINTH_H, { fill: '#B4B8BE', stroke: '#4D525B', strokeWidth: 0.8 })}
          {rect('wall', run.from, run.to, PLINTH_H, f1Top, { fill: cladding, stroke: line, strokeWidth: 0.8 })}
        </g>
      ),
    });
  });
  if (twoStory) {
    getExteriorRuns(shell, side).forEach((run, i) => {
      parts.push({
        near: nearness(run.coord),
        el: rect(`w2-${i}`, run.from, run.to, f2Base, roof.eaveY, {
          fill: cladding,
          stroke: line,
          strokeWidth: 0.8,
        }),
      });
    });
  }

  // --- Windows & doors ---------------------------------------------------
  const drawOpenings = (rooms: Room[], base: number) => {
    for (const room of rooms) {
      if (!isExteriorSide(room, side, rooms)) continue;
      const wall = horizontal
        ? side === 'north'
          ? room.y
          : room.y + room.depth
        : side === 'west'
        ? room.x
        : room.x + room.width;
      const start = horizontal ? room.x : room.y;
      for (const op of room.openings) {
        if (op.side !== side || op.type === 'arch' || op.type === 'pocket-door') continue;
        const v0 = start + op.offset;
        const v1 = v0 + op.width;
        const isDoor = op.type === 'door' || op.type === 'front-door';
        const { sill, head } = getOpeningHeights(op);
        const tall = sill === 0;
        const h0 = base + sill;
        const h1 = base + head;
        const mid = (v0 + v1) / 2;
        parts.push({
          near: nearness(wall) + 0.01,
          el: (
            <g key={op.id}>
              {rect('f', v0 - 0.06, v1 + 0.06, tall ? h0 : h0 - 0.06, h1 + 0.06, { fill: trim, stroke: line, strokeWidth: 0.6 })}
              {rect('p', v0, v1, h0, h1, { fill: op.type === 'front-door' ? '#9A7550' : isDoor ? '#5A6069' : GLASS })}
              {!isDoor && op.width >= 1.5 && rect('m', mid - 0.03, mid + 0.03, h0, h1, { fill: trim })}
              {!isDoor && (
                <line
                  x1={at(v0 + op.width * 0.12)}
                  y1={Y(h0 + (h1 - h0) * 0.62)}
                  x2={at(v0 + op.width * 0.34)}
                  y2={Y(h0 + (h1 - h0) * 0.92)}
                  stroke="#FFFFFF"
                  strokeOpacity={0.7}
                  strokeWidth={1.2}
                />
              )}
            </g>
          ),
        });
      }
    }
  };
  drawOpenings(f1, PLINTH_H);
  if (twoStory) drawOpenings(getFloorRooms(project, 2), f2Base);

  // Tall glazing in front of double-height voids
  if (horizontal && twoStory) {
    for (const v of project.voids ?? []) {
      const { side: glassSide, y, x0, x1 } = getVoidGlazing(project, v);
      if (glassSide !== side) continue;
      const small = getVoidWindows(v, x0, x1);
      if (small.length > 0) {
        parts.push({
          near: nearness(y) + 0.01,
          el: (
            <g key={v.id}>
              {small.map(([w0, w1]) => (
                <g key={w0}>
                  {rect('g', w0, w1, f2Base + VOID_WINDOW_SILL, f2Base + VOID_WINDOW_TOP, {
                    fill: GLASS,
                    stroke: trim,
                    strokeWidth: 2.4,
                  })}
                  {rect('m', (w0 + w1) / 2 - 0.03, (w0 + w1) / 2 + 0.03, f2Base + VOID_WINDOW_SILL, f2Base + VOID_WINDOW_TOP, { fill: trim })}
                </g>
              ))}
            </g>
          ),
        });
        continue;
      }
      const bays = Math.max(3, Math.round((x1 - x0) / 2.1));
      const h0 = f2Base - FLOOR_SLAB_H + 0.04;
      const h1 = roof.eaveY - 0.2;
      parts.push({
        near: nearness(y) + 0.01,
        el: (
          <g key={v.id}>
            {rect('g', x0, x1, h0, h1, { fill: GLASS, stroke: trim, strokeWidth: 2.4 })}
            {Array.from({ length: bays - 1 }, (_, b) => {
              const mx = x0 + ((x1 - x0) * (b + 1)) / bays;
              return rect(`m${b}`, mx - 0.05, mx + 0.05, h0, h1, { fill: trim });
            })}
          </g>
        ),
      });
    }
  }

  // Sliding glass walls, drawn closed
  for (const w of project.glassWalls ?? []) {
    if (w.facing !== side) continue;
    parts.push({
      near: nearness(w.y) + 0.01,
      el: (
        <g key={w.id}>
          {rect('f', w.x - 0.05, w.x + w.width + 0.05, PLINTH_H, PLINTH_H + GLASS_WALL_H + 0.05, { fill: trim, stroke: line, strokeWidth: 0.6 })}
          {getGlassPanels(w, 0).map((p) => (
            <g key={p.x}>
              {rect('p', p.x + 0.035, p.x + p.width - 0.035, PLINTH_H + 0.05, PLINTH_H + GLASS_WALL_H - 0.02, { fill: GLASS })}
            </g>
          ))}
          {/* Box of the outdoor screen, rolled up */}
          {project.shading?.glassWalls &&
            rect('s', w.x - 0.03, w.x + w.width + 0.03, PLINTH_H + GLASS_WALL_H + 0.06, PLINTH_H + GLASS_WALL_H + 0.19, { fill: trim, stroke: line, strokeWidth: 0.6 })}
        </g>
      ),
    });
  }

  for (const p of getGlassPillars(project)) {
    if (p.facing !== side) continue;
    parts.push({
      near: nearness(p.y) + 0.02,
      el: (
        <g key={`pelare-${p.x}`}>
          {rect('p', p.x, p.x + p.width, PLINTH_H, PLINTH_H + GLASS_WALL_H + 0.05, { fill: trim, stroke: line, strokeWidth: 0.6 })}
        </g>
      ),
    });
  }

  // Daylight window of a stairwell that is not part of any upper-floor room
  if ((side === 'east' || side === 'west') && twoStory) {
    for (const st of project.staircases ?? []) {
      if (!getStairwellWalls(project, st).includes(side)) continue;
      const well = getStairwell(st);
      const w = Math.min(1.2, well.depth - 0.8);
      const c = well.y + well.depth / 2;
      parts.push({
        near: nearness(side === 'east' ? st.x + st.width : st.x) + 0.01,
        el: rect(st.id, c - w / 2, c + w / 2, f2Base + 0.83, f2Base + 2.21, {
          fill: GLASS,
          stroke: trim,
          strokeWidth: 3,
        }),
      });
    }
  }

  // --- Roof --------------------------------------------------------------
  const { wings, rises, eaveY, overhang } = roof;
  const roofFill = { fill: project.roofColor, stroke: line, strokeWidth: 1 };
  const main = wings[0];
  wings.forEach((wing, i) => {
    const rise = rises[i];
    const v0 = (horizontal ? wing.minX : wing.minY) - overhang;
    const v1 = (horizontal ? wing.maxX : wing.maxY) + overhang;
    const mid = (v0 + v1) / 2;
    const nearEdge = horizontal
      ? nearness(side === 'south' ? wing.maxY : wing.minY)
      : nearness(side === 'east' ? wing.maxX : wing.minX);
    const ridgeNear = horizontal
      ? nearness((wing.minY + wing.maxY) / 2)
      : nearness((wing.minX + wing.maxX) / 2);
    const ridgeAlongView = (wing.ridgeAxis === 'x') === horizontal;

    if (project.roofType === 'flat') {
      parts.push({ near: nearEdge + 0.02, el: rect(`r${i}`, v0, v1, eaveY, eaveY + 0.42, roofFill) });
      return;
    }
    if (project.roofType === 'hip') {
      parts.push({ near: ridgeNear, el: poly(`r${i}`, [[v0, eaveY], [mid, eaveY + rise], [v1, eaveY]], roofFill) });
      return;
    }
    if (project.roofType === 'shed') {
      // The high side faces north (ridge along x) or east (ridge along y)
      if (ridgeAlongView) {
        const highSide = horizontal ? side === 'north' : side === 'east';
        parts.push({
          near: highSide ? nearEdge + 0.02 : ridgeNear,
          el: (
            <g key={`r${i}`}>
              {rect('a', v0, v1, eaveY, eaveY + rise, { ...roofFill, ...(highSide ? { fill: cladding } : {}) })}
              {highSide && rect('b', v0, v1, eaveY + rise - 0.26, eaveY + rise, roofFill)}
            </g>
          ),
        });
      } else {
        const high = horizontal ? v1 : v0;
        const low = horizontal ? v0 : v1;
        parts.push({
          near: nearEdge + 0.02,
          el: (
            <g key={`r${i}`}>
              {poly('a', [[low, eaveY], [high, eaveY], [high, eaveY + rise - 0.26]], { fill: cladding })}
              {poly('b', [[low, eaveY], [low, eaveY + 0.26], [high, eaveY + rise], [high, eaveY + rise - 0.26]], roofFill)}
            </g>
          ),
        });
      }
      return;
    }

    if (ridgeAlongView) {
      const isSide = i > 0 && wing.ridgeAxis !== main.ridgeAxis;
      let pts: [number, number][] = [[v0, eaveY - 0.1], [v0, eaveY + rise + 0.12], [v1, eaveY + rise + 0.12], [v1, eaveY - 0.1]];
      if (isSide) {
        // The side wing ends along the valley where it meets the main roof
        const mc = horizontal ? (main.minX + main.maxX) / 2 : (main.minY + main.maxY) / 2;
        const mHalf = (horizontal ? main.width : main.depth) / 2 + overhang;
        const dir = Math.sign(mid - mc) || 1;
        const valley = (h: number) => mc + dir * mHalf * (1 - h / rises[0]);
        const outer = dir > 0 ? v1 : v0;
        pts = [[outer, eaveY - 0.1], [outer, eaveY + rise + 0.12], [valley(rise), eaveY + rise + 0.12], [valley(0), eaveY - 0.1]];
      }
      parts.push({ near: ridgeNear, el: poly(`r${i}`, pts, roofFill) });
    } else {
      const edge = 0.24;
      const heel = eaveY + (rise * overhang) / ((v1 - v0) / 2);
      parts.push({
        near: nearEdge + 0.02,
        el: (
          <g key={`r${i}`}>
            {poly('gable', [[v0 + overhang, eaveY], [v0 + overhang, heel], [mid, eaveY + rise], [v1 - overhang, heel], [v1 - overhang, eaveY]], { fill: cladding })}
            {poly(
              'edge',
              [
                [v0, eaveY - edge / 2],
                [v0, eaveY + edge / 2],
                [mid, eaveY + rise + edge / 2],
                [v1, eaveY + edge / 2],
                [v1, eaveY - edge / 2],
                [mid, eaveY + rise - edge / 2],
              ],
              roofFill
            )}
          </g>
        ),
      });
    }
  });

  // Skylights on the roof slope facing the viewer
  for (const s of project.skylights ?? []) {
    const h = getSkylightHeights(roof, project.roofType, s);
    if (!h || project.roofType === 'flat') continue;
    const [near0, near1, far0, far1] = {
      south: [h.sw, h.se, h.nw, h.ne],
      north: [h.nw, h.ne, h.sw, h.se],
      east: [h.ne, h.se, h.nw, h.sw],
      west: [h.nw, h.sw, h.ne, h.se],
    }[side];
    if (far0 < near0 + 0.05 || far1 < near1 + 0.05) continue;
    const v0 = horizontal ? s.x : s.y;
    const v1 = v0 + (horizontal ? s.width : s.depth);
    const mid = horizontal ? s.y + s.depth / 2 : s.x + s.width / 2;
    // Part of the slope, so it is hidden by whatever stands in front of the roof
    const ridge = Math.max(
      ...wings.map((w) => nearness(horizontal ? (w.minY + w.maxY) / 2 : (w.minX + w.maxX) / 2))
    );
    parts.push({
      near: Math.max(nearness(mid), ridge) + 0.02,
      el: poly(s.id, [[v0, near0], [v1, near1], [v1, far1], [v0, far0]], {
        fill: GLASS,
        stroke: '#6B7280',
        strokeWidth: 1.6,
      }),
    });
  }

  // Solar panels on the roof slope facing the viewer
  getRoofPanels(project).forEach(({ corners: [nw, ne, se, sw], at }, i) => {
    const [a, b, c, d] = { south: [sw, se, ne, nw], north: [nw, ne, se, sw], east: [ne, se, sw, nw], west: [nw, sw, se, ne] }[side];
    if (d[2] < a[2] + 0.05) return;
    const ridge = Math.max(
      ...wings.map((w) => nearness(horizontal ? (w.minY + w.maxY) / 2 : (w.minX + w.maxX) / 2))
    );
    parts.push({
      near: Math.max(nearness(horizontal ? at[1] : at[0]), ridge) + 0.02,
      el: poly(`sol${i}`, [a, b, c, d].map((p): [number, number] => [horizontal ? p[0] : p[1], p[2]]), {
        fill: '#1B2433',
        stroke: '#5A6780',
        strokeWidth: 0.9,
      }),
    });
  });

  // Dormers: the gable from the front, side wall and roof in profile from the sides
  for (const d of project.dormers ?? []) {
    const shape = getDormerShape(roof, project.roofType, d);
    if (!shape || (horizontal && side !== d.facing)) continue;
    const { cx, ridge, base, plate, roofAt, meets, panes } = shape;
    const eaves = [d.x - DORMER_EAVE, d.x + d.width + DORMER_EAVE];
    const nose = d.y + shape.dir * DORMER_NOSE;
    parts.push({
      near: horizontal ? nearness((main.minY + main.maxY) / 2) + 0.03 : nearness(side === 'east' ? d.x + d.width : d.x),
      el: horizontal ? (
        <g key={d.id}>
          {poly('w', [[d.x, base], [d.x, plate], [cx, ridge], [d.x + d.width, plate], [d.x + d.width, base]], { fill: cladding, stroke: line, strokeWidth: 0.8 })}
          {panes.map((p, i) => (
            <g key={i}>{poly('g', p, { fill: GLASS, stroke: trim, strokeWidth: 2.4 })}</g>
          ))}
          {rect('m', cx - 0.015, cx + 0.015, panes[0][0][1], panes[0][2][1], { fill: trim })}
          {poly(
            'r',
            [
              [eaves[0], roofAt(eaves[0]) - 0.13],
              [eaves[0], roofAt(eaves[0]) + 0.09],
              [cx, ridge + 0.09],
              [eaves[1], roofAt(eaves[1]) + 0.09],
              [eaves[1], roofAt(eaves[1]) - 0.13],
              [cx, ridge - 0.13],
            ],
            roofFill
          )}
        </g>
      ) : (
        <g key={d.id}>
          {poly('w', [[d.y, base], [d.y, plate], [meets(plate), plate]], { fill: cladding, stroke: line, strokeWidth: 0.8 })}
          {poly('r', [[nose, roofAt(eaves[0]) - 0.1], [nose, ridge + 0.09], [meets(ridge), ridge + 0.09], [meets(roofAt(eaves[0])), roofAt(eaves[0]) - 0.1]], roofFill)}
        </g>
      ),
    });
  }

  // --- Chimneys ----------------------------------------------------------
  for (const fp of project.fireplaces ?? []) {
    const { flue, base, top } = getChimney(project, fp, roof);
    const v = horizontal ? flue.x : flue.y;
    parts.push({
      near: nearness(horizontal ? flue.y : flue.x),
      el: (
        <g key={fp.id}>
          {rect('p', v - 0.15, v + 0.15, base, top, { fill: '#3A3E44', stroke: line, strokeWidth: 0.8 })}
          {rect('c', v - 0.23, v + 0.23, top + 0.05, top + 0.11, { fill: '#3A3E44', stroke: line, strokeWidth: 0.6 })}
        </g>
      ),
    });
  }

  // --- Outdoor stairs up to a balcony -------------------------------------
  for (const [k, s] of stairs.entries()) {
    const near = horizontal
      ? nearness(side === 'south' ? s.y + s.depth : s.y)
      : nearness(side === 'east' ? s.x + s.width : s.x);
    const steel = { fill: trim, stroke: line, strokeWidth: 0.5 };
    const wood = { fill: '#C9AE88', stroke: '#7D6645', strokeWidth: 0.5 };
    const start = s.down > 0 ? s.flight.y : s.flight.y + s.flight.depth;
    const end = start + s.down * s.flight.depth;
    const land = s.landing;
    parts.push({
      near: near + 0.05,
      el: (
        <g key={`trappa-${k}`}>
          {horizontal ? (
            <>
              {[s.x, s.x + s.width - 0.07].map((x, i) => rect(`s${i}`, x, x + 0.07, 0, s.top + 1.03, steel))}
              {Array.from({ length: s.risers - 1 }, (_, i) =>
                rect(`t${i}`, s.x + 0.05, s.x + s.width - 0.05, s.top - (i + 1) * s.rise - 0.05, s.top - (i + 1) * s.rise, wood)
              )}
              {rect('r', s.x, s.x + s.width, s.top + 0.98, s.top + 1.03, steel)}
              {rect('l', s.x, s.x + s.width, s.top - 0.2, s.top, steel)}
            </>
          ) : (
            <>
              {getStairPosts(s).map((p, i) => rect(`p${i}`, p.y - 0.045, p.y + 0.045, 0, p.height, steel))}
              {rect('l', land.y, land.y + land.depth, s.top - 0.2, s.top, steel)}
              {rect('r', land.y, land.y + land.depth, s.top + 0.98, s.top + 1.03, steel)}
              <path d={`M${at(start)} ${Y(s.top)}L${at(end)} ${Y(s.rise)}V${Y(0)}H${at(end - s.down * 0.35)}L${at(start)} ${Y(s.top - 0.3)}Z`} {...steel} />
              <path d={`M${at(start)} ${Y(s.top + 1)}L${at(end)} ${Y(s.rise + 1)}`} stroke={trim} strokeWidth={0.05 * S} fill="none" />
              {Array.from({ length: 13 }, (_, i) => {
                const y = start + (end - start) * (i / 12);
                const foot = s.top + (s.rise - s.top) * (i / 12);
                return <line key={i} x1={at(y)} x2={at(y)} y1={Y(foot)} y2={Y(foot + 1)} stroke={trim} strokeWidth={0.02 * S} />;
              })}
            </>
          )}
        </g>
      ),
    });
  }

  // --- Terraces, balconies and pergola ------------------------------------
  for (const t of project.terraces) {
    const v0 = horizontal ? t.x : t.y;
    const v1 = v0 + (horizontal ? t.width : t.depth);
    const near = horizontal
      ? nearness(side === 'south' ? t.y + t.depth : t.y)
      : nearness(side === 'east' ? t.x + t.width : t.x);
    const wood = { fill: '#C9AE88', stroke: '#7D6645', strokeWidth: 0.8 };
    if ((t.floor ?? 1) === 2) {
      const deck = f2Base - 0.12;
      const under = f1.filter(
        (r) => r.x < t.x + t.width - 0.1 && r.x + r.width > t.x + 0.1 && r.y + r.depth > t.y + 0.1 && r.y < t.y + t.depth
      );
      const south = isTerraceSouth(project, t);
      const tub = t.hasJacuzzi && getJacuzzi(project, t);
      const projects =
        under.length > 0 &&
        (south
          ? t.y + t.depth - Math.max(...under.map((r) => r.y + r.depth))
          : Math.min(...under.map((r) => r.y)) - t.y) > 0.15;
      parts.push({
        near: near + 0.03,
        el: (
          <g key={t.id}>
            {projects &&
              (horizontal ? [v0 + 0.12, v1 - 0.12] : [south ? v1 - 0.12 : v0 + 0.12]).map((c, k) => (
                <g key={k}>{rect('c', c - 0.06, c + 0.06, 0, deck, { fill: trim, stroke: line, strokeWidth: 0.6 })}</g>
              ))}
            {tub &&
              rect('j', horizontal ? tub.x : tub.y, (horizontal ? tub.x : tub.y) + tub.size, deck + 0.18, deck + 1.0, { fill: '#A9825A' })}
            {rect('d', v0, v1, deck - 0.1, deck + 0.18, { fill: trim, stroke: line, strokeWidth: 0.8 })}
          </g>
        ),
      });
      // Railings one by one: seen from the front as glass, from the end as a post
      getBalconyRails(project, t).forEach((rail, k) => {
        const alongX = rail.side === 'north' || rail.side === 'south';
        if (alongX !== horizontal) {
          const n = SIDE_NORMAL[rail.side];
          const c = rail.coord - (alongX ? n.y : n.x) * 0.03;
          parts.push({
            near: Math.max(nearness(rail.from), nearness(rail.to)) + 0.035,
            el: rect(`${t.id}-e${k}`, c - 0.03, c + 0.03, deck + 0.18, deck + 1.25, { fill: trim }),
          });
          return;
        }
        const posts = Math.max(2, Math.round((rail.to - rail.from) / 1.8));
        parts.push({
          near: nearness(rail.coord) + 0.04,
          el: (
            <g key={`${t.id}-r${k}`}>
              {rect('g', rail.from, rail.to, deck + 0.18, deck + 1.2, { fill: '#D4E6F0', fillOpacity: 0.45 })}
              {Array.from({ length: posts + 1 }, (_, i) => {
                const p = rail.from + 0.03 + ((rail.to - rail.from - 0.06) * i) / posts;
                return rect(`p${i}`, p - 0.03, p + 0.03, deck + 0.18, deck + 1.2, { fill: trim });
              })}
              {rect('h', rail.from, rail.to, deck + 1.18, deck + 1.25, { fill: trim })}
            </g>
          ),
        });
      });
    } else {
      const deckTop = getDeckHeight(project);
      const beam = deckTop + project.ceilingHeight - 0.1;
      const cols = Math.max(2, Math.round((v1 - v0) / 5.4) + 1);
      parts.push({
        near: near + 0.03,
        el: (
          <g key={t.id}>
            {rect('d', v0, v1, 0, deckTop, wood)}
            {t.hasPergola && (
              <>
                {Array.from({ length: cols }, (_, k) => {
                  const p = v0 + 0.15 + ((v1 - v0 - 0.3) * k) / (cols - 1);
                  // End view: only the outer row of posts, the other end rests on the house
                  if (!horizontal && k !== (isTerraceSouth(project, t) ? cols - 1 : 0)) return null;
                  return rect(`p${k}`, p - 0.08, p + 0.08, deckTop, beam, { fill: trim, stroke: line, strokeWidth: 0.6 });
                })}
                {rect('b', v0, v1, beam - 0.1, beam + 0.19, horizontal ? { fill: trim, stroke: line, strokeWidth: 0.6 } : wood)}
              </>
            )}
          </g>
        ),
      });
    }
  }

  // --- Entrance canopy ---------------------------------------------------
  if (porch) {
    const { wall, dir: out } = porch;
    const edge = wall + out * PORCH_DEPTH;
    const [v0, v1] = horizontal ? [porch.x0, porch.x1] : [Math.min(wall, edge), Math.max(wall, edge)];
    const visible = !horizontal || side === porch.door.side;
    if (visible) {
      const top = PLINTH_H + 2.48;
      const posts = horizontal ? [v0 + 0.12, v1 - 0.12] : [out > 0 ? v1 - 0.12 : v0 + 0.12];
      parts.push({
        near: horizontal ? nearness(edge) : nearness(side === 'east' ? porch.x1 : porch.x0),
        el: (
          <g key="entry">
            {rect('s', v0, v1, 0, PLINTH_H - 0.06, { fill: '#C9AE88', stroke: '#7D6645', strokeWidth: 0.8 })}
            {posts.map((p, k) => (
              <g key={k}>{rect('p', p - 0.055, p + 0.055, PLINTH_H - 0.06, top, { fill: trim, stroke: line, strokeWidth: 0.6 })}</g>
            ))}
            {rect('c', v0 - 0.12, v1 + 0.12, top, top + 0.18, { fill: trim, stroke: line, strokeWidth: 0.8 })}
          </g>
        ),
      });
    }
  }

  parts.sort((a, b) => a.near - b.near);
  const h0 = horizontal ? house.minX : house.minY;
  const h1 = horizontal ? house.maxX : house.maxY;
  return {
    parts,
    facade,
    totalW: (max - min) * S,
    houseLeft: Math.min(at(h0), at(h1)),
    houseRight: Math.max(at(h0), at(h1)),
    span: h1 - h0,
    eaveY,
    ridgeY: roof.ridgeY,
  };
}

export function ElevationView({ project }: ElevationViewProps) {
  const drawings = useMemo(
    () => DIRECTIONS.map((d) => ({ ...d, ...buildFacade(project, d.side) })),
    [project]
  );
  const { eaveY, ridgeY, facade } = drawings[0];
  const pad = 1.3 * S;
  // Same frame for all four facades keeps them in the same scale
  const frameW = Math.max(...drawings.map((d) => d.totalW)) + pad * 2 + 0.8 * S;
  const top = (ridgeY + 1.5) * S;
  const bottom = 1.45 * S;

  const subtitle = (side: WallSide) => {
    const extras: string[] = [];
    if (project.rooms.some((r) => r.floor === 1 && r.openings.some((o) => o.type === 'front-door' && o.side === side))) {
      extras.push('Entrésida');
    }
    if (
      project.glassWalls?.some((w) => w.facing === side) ||
      project.rooms.some((r) => r.floor === 1 && r.openings.some((o) => o.type === 'sliding-door' && o.side === side))
    ) {
      extras.push('Mot altanen');
    }
    return [...extras, LIGHT[side]].join(' · ');
  };

  return (
    <div className="h-full overflow-auto p-4 sm:p-6 bg-[#F4F5F7]">
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[#17191D]">
            Fasadritningar
          </h2>
          <p className="text-sm text-[#555B66] mt-1">
            {project.name} · {facade.label} · {ROOF_TYPE_LABELS[project.roofType]}
            {project.roofType !== 'flat' && ` ${project.roofPitchDeg}°`} · Takfot {sv(eaveY)} m · Nock{' '}
            {sv(ridgeY)} m över mark
          </p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {drawings.map(({ side, title, parts, totalW, houseLeft, houseRight, span }) => {
            const x0 = -(frameW - totalW) / 2;
            const dimY = 0.75 * S;
            const markX = Math.min(houseRight + 1.5 * S, x0 + frameW - 0.3 * S);
            return (
              <div key={side} className="bg-white border border-[#DADDE2] rounded-lg overflow-hidden break-inside-avoid">
                <div className="px-4 py-3 border-b border-[#EBEDF0]">
                  <h3 className="text-sm font-semibold text-[#17191D]">{title}</h3>
                  <p className="text-xs text-[#555B66]">{subtitle(side)}</p>
                </div>
                <svg
                  viewBox={`${x0} ${-top} ${frameW} ${top + bottom}`}
                  className="w-full h-auto block"
                  role="img"
                  aria-label={`${title} för ${project.name}`}
                >
                  <defs>
                    <pattern id={`cladding-${side}`} width={0.14 * S} height={S} patternUnits="userSpaceOnUse">
                      <rect width={0.14 * S} height={S} fill={facade.hex} />
                      {project.facadeMaterial !== 'plaster' && (
                        <line x1="0" y1="0" x2="0" y2={S} stroke={facade.secondaryHex} strokeWidth="1.3" />
                      )}
                    </pattern>
                  </defs>
                  <rect x={x0} y={-top} width={frameW} height={top} fill="#EFF3F7" />
                  <rect x={x0} y={0} width={frameW} height={bottom} fill="#E4E9E1" />
                  {parts.map((p) => p.el)}
                  <line x1={x0} y1={0} x2={x0 + frameW} y2={0} stroke="#17191D" strokeWidth={1.6} />

                  <g stroke="#5E6672" strokeWidth={0.9} fontFamily="JetBrains Mono, monospace" fontSize={13}>
                    <line x1={houseLeft} y1={dimY} x2={houseRight} y2={dimY} />
                    <line x1={houseLeft} y1={dimY - 6} x2={houseLeft} y2={dimY + 6} />
                    <line x1={houseRight} y1={dimY - 6} x2={houseRight} y2={dimY + 6} />
                    <text x={(houseLeft + houseRight) / 2} y={dimY + 17} textAnchor="middle" fill="#3A404A" stroke="none">
                      {sv(span)} m
                    </text>
                    {[
                      [ridgeY, 'Nock'],
                      [eaveY, 'Takfot'],
                    ].slice(0, ridgeY - eaveY < 0.6 ? 1 : 2).map(([h, label]) => (
                      <g key={label as string}>
                        <line x1={markX - 14} y1={-(h as number) * S} x2={markX + 4} y2={-(h as number) * S} />
                        <text x={markX + 4} y={-(h as number) * S - 5} textAnchor="end" fill="#3A404A" stroke="none" fontSize={11}>
                          +{sv(h as number)}
                        </text>
                      </g>
                    ))}
                  </g>
                </svg>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
