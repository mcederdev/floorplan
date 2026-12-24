import type { GardenArea, HouseProject } from '../types/architecture';
import { getCarportLayout } from './carport';
import { getChimney, getDormerShape, getRoofHeightAt, getRoofModel, type PlanRect, type RoofModel } from './geometry';

/** A common all-black panel */
export const PANEL_LONG = 1.722;
export const PANEL_SHORT = 1.134;
const PANEL_KW = 0.44;
const GAP = 0.02;

export type Point3 = [number, number, number];

export interface RoofPanel {
  /** Middle of the panel on the roof surface: x, y in the plan and height above ground */
  at: Point3;
  /** Rise of the roof per meter towards the east and the south */
  slope: [number, number];
  /** Size along x and y, measured on the slope */
  size: [number, number];
  /** Corners on the roof surface: north-west, north-east, south-east, south-west */
  corners: [Point3, Point3, Point3, Point3];
}

/** Roof surface with its eaves, or undefined beside the roof */
function getSurface(roof: RoofModel, roofType: HouseProject['roofType'], x: number, y: number): number | undefined {
  if (roofType !== 'gable') {
    return roof.wings.some((w) => x > w.minX && x < w.maxX && y > w.minY && y < w.maxY)
      ? getRoofHeightAt(roof, roofType, x, y)
      : undefined;
  }
  let top: number | undefined;
  roof.wings.forEach((w, i) => {
    const dx = Math.abs(x - (w.minX + w.maxX) / 2) / (w.width / 2 + roof.overhang);
    const dy = Math.abs(y - (w.minY + w.maxY) / 2) / (w.depth / 2 + roof.overhang);
    if (dx > 1 || dy > 1) return;
    top = Math.max(top ?? 0, roof.eaveY + roof.rises[i] * (1 - (w.ridgeAxis === 'x' ? dy : dx)));
  });
  return top;
}

const overlaps = (a: PlanRect, b: PlanRect, gap: number) =>
  a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.depth + gap && b.y < a.y + a.depth + gap;

/**
 * The solar panels on the roof of the house. Each group is a rectangle seen from above, filled with
 * panels; those that would lie over a ridge, a valley, a skylight, a dormer or a chimney are left out.
 */
export function getRoofPanels(project: HouseProject): RoofPanel[] {
  if (!project.solarPanels?.length) return [];
  const roof = getRoofModel(project);
  const surface = (x: number, y: number) => getSurface(roof, project.roofType, x, y);
  const taken: PlanRect[] = [...(project.skylights ?? [])];
  for (const fp of project.fireplaces ?? []) {
    const { flue } = getChimney(project, fp, roof);
    taken.push({ x: flue.x - 0.15, y: flue.y - 0.15, width: 0.3, depth: 0.3 });
  }
  for (const d of project.dormers ?? []) {
    const shape = getDormerShape(roof, project.roofType, d);
    if (!shape) continue;
    const end = shape.meets(shape.ridge);
    taken.push({ x: d.x - 0.25, y: Math.min(d.y, end), width: d.width + 0.5, depth: Math.abs(end - d.y) });
  }

  return project.solarPanels.flatMap((group) => {
    const cx = group.x + group.width / 2;
    const cy = group.y + group.depth / 2;
    const [e, w, s, n] = [surface(cx + 0.05, cy), surface(cx - 0.05, cy), surface(cx, cy + 0.05), surface(cx, cy - 0.05)];
    if (e === undefined || w === undefined || s === undefined || n === undefined) return [];
    const slope: [number, number] = [(e - w) / 0.1, (s - n) / 0.1];
    // Panels lie with their long side along the eaves, unless the group says otherwise
    const eavesAlongX = Math.abs(slope[1]) >= Math.abs(slope[0]);
    const longAlongX = eavesAlongX !== Boolean(group.portrait);
    const size: [number, number] = longAlongX ? [PANEL_LONG, PANEL_SHORT] : [PANEL_SHORT, PANEL_LONG];
    const stepX = (size[0] + GAP) / Math.hypot(1, slope[0]);
    const stepY = (size[1] + GAP) / Math.hypot(1, slope[1]);
    const cols = Math.floor(group.width / stepX + 0.04);
    const rows = Math.floor(group.depth / stepY + 0.04);
    const panels: RoofPanel[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = cx + (c - (cols - 1) / 2) * stepX;
        const y = cy + (r - (rows - 1) / 2) * stepY;
        const middle = surface(x, y);
        if (middle === undefined) continue;
        const [hx, hy] = [stepX / 2 - 0.01, stepY / 2 - 0.01];
        const corners = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(
          ([dx, dy]): Point3 => [x + dx, y + dy, middle + dx * slope[0] + dy * slope[1]]
        ) as RoofPanel['corners'];
        const flat = corners.every(([px, py, h]) => Math.abs((surface(px, py) ?? -1) - h) < 0.02);
        const outline = { x: x - hx, y: y - hy, width: hx * 2, depth: hy * 2 };
        if (flat && !taken.some((t) => overlaps(outline, t, 0.08))) panels.push({ at: [x, y, middle], slope, size, corners });
      }
    }
    return panels;
  });
}

/** Panels over the whole flat roof of a carport, seen from above, with a free place for the rooflight */
export function getCarportPanels(area: GardenArea): { panels: PlanRect[]; rooflight?: PlanRect } {
  const { workshop } = getCarportLayout(area).rooms;
  const roof = { width: area.width + 0.3, depth: area.depth + 0.3 };
  const middle = { x: area.x + area.width / 2, y: area.y + area.depth / 2 };
  const target = workshop && { x: workshop.x + workshop.width / 2, y: workshop.y + workshop.depth / 2 };
  // Room for the shadow of the row in front
  const [stepX, stepY] = [PANEL_SHORT + GAP, PANEL_LONG + 0.12];
  const cols = Math.floor((roof.width + GAP) / stepX);
  const rows = Math.floor((roof.depth + 0.12) / stepY);
  const places = Array.from({ length: cols * rows }, (_, i) => ({
    x: middle.x + ((i % cols) - (cols - 1) / 2) * stepX - PANEL_SHORT / 2,
    y: middle.y + (Math.floor(i / cols) - (rows - 1) / 2) * stepY - PANEL_LONG / 2,
    width: PANEL_SHORT,
    depth: PANEL_LONG,
  }));
  if (!target) return { panels: places };
  const away = (p: PlanRect) => Math.hypot(p.x + p.width / 2 - target.x, p.y + p.depth / 2 - target.y);
  const rooflight = places.reduce((a, b) => (away(b) < away(a) - 0.01 ? b : a));
  return { panels: places.filter((p) => p !== rooflight), rooflight };
}

/** Number of panels and their peak power in kW, for the house and its carport together */
export function getSolarTotals(project: HouseProject): { count: number; kw: number } {
  const carports = (project.garden?.areas ?? []).filter((a) => a.kind === 'carport' && a.solar);
  const count = getRoofPanels(project).length + carports.reduce((n, a) => n + getCarportPanels(a).panels.length, 0);
  return { count, kw: count * PANEL_KW };
}
