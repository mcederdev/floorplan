import type { HouseProject } from '../types/architecture';
import { getRoofHeightAt, getRoofModel, type PlanRect } from './geometry';

const RAD = Math.PI / 180;
/** Stockholm, until a project knows where its plot is */
const LATITUDE = 59.33;
const LONGITUDE = 18.07;

export type Season = 'summer' | 'equinox' | 'winter';

export const SEASONS: Record<Season, { label: string; day: number; summerTime: boolean }> = {
  summer: { label: 'Midsommar', day: 172, summerTime: true },
  equinox: { label: 'Vårdagjämning', day: 79, summerTime: false },
  winter: { label: 'Vintersolstånd', day: 355, summerTime: false },
};

export interface SunPosition {
  /** Degrees above the horizon */
  elevation: number;
  /** Unit vector towards the sun: x east, y south, z up */
  x: number;
  y: number;
  z: number;
}

/** Where the sun stands at a time on the clock, on one day of the season */
export function getSun(season: Season, clock: number): SunPosition {
  const { day, summerTime } = SEASONS[season];
  const b = ((360 / 365) * (day - 81)) * RAD;
  const declination = 23.44 * Math.sin(b) * RAD;
  // Difference between a sundial and a clock, in minutes
  const equation = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const solar = clock - (summerTime ? 1 : 0) + ((LONGITUDE - 15) * 4 + equation) / 60;
  const angle = (solar - 12) * 15 * RAD;
  const lat = LATITUDE * RAD;
  const z = Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(angle);
  const north = Math.cos(lat) * Math.sin(declination) - Math.sin(lat) * Math.cos(declination) * Math.cos(angle);
  const east = -Math.cos(declination) * Math.sin(angle);
  return { elevation: Math.asin(z) / RAD, x: east, y: -north, z };
}

/** Share of an area at ground level that the house leaves in the sun, from 0 to 1 */
export function getSunShare(project: HouseProject, area: PlanRect, sun: SunPosition): number {
  if (sun.elevation <= 0.5) return 0;
  const roof = getRoofModel(project);
  const flat = Math.hypot(sun.x, sun.y);
  const step = 0.4;
  const far = Math.min(90, (roof.ridgeY / sun.z) * flat + 1);
  const overhang = roof.overhang;
  const heightAt = (x: number, y: number) =>
    roof.wings.some(
      (w) => x > w.minX - overhang && x < w.maxX + overhang && y > w.minY - overhang && y < w.maxY + overhang
    )
      ? getRoofHeightAt(roof, project.roofType, x, y)
      : 0;
  let lit = 0;
  const n = 7;
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < n; k++) {
      const x = area.x + (area.width * (i + 0.5)) / n;
      const y = area.y + (area.depth * (k + 0.5)) / n;
      let free = true;
      for (let s = step; s < far && free; s += step) {
        free = heightAt(x + (sun.x / flat) * s, y + (sun.y / flat) * s) < 0.4 + (s * sun.z) / flat;
      }
      if (free) lit++;
    }
  }
  return lit / (n * n);
}

export const formatClock = (clock: number) =>
  `${String(Math.floor(clock)).padStart(2, '0')}.${String(Math.round((clock % 1) * 60)).padStart(2, '0')}`;
