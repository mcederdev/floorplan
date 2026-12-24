import type { HouseProject } from '../types/architecture';
import { PRESET_PROJECTS } from '../data/presets';

/** Bump whenever `PRESET_PROJECTS[0]` changes, so untouched copies of the old template go away */
export const STORAGE_VERSION = 38;
export const STORAGE_KEY = `ritstudio_projects_v${STORAGE_VERSION}`;
export const ACTIVE_KEY = `ritstudio_active_id_v${STORAGE_VERSION}`;

/** Templates carry a whole-second timestamp, saved edits always have milliseconds */
export const isEdited = (p: HouseProject) => /\.\d+Z$/.test(p.updatedAt ?? '');

/** An edited template from an older version is kept beside the new template, as its own project */
export function fromOlderVersion(p: HouseProject, version: number): HouseProject {
  return version < STORAGE_VERSION && PRESET_PROJECTS.some((preset) => preset.id === p.id)
    ? { ...p, id: `${p.id}-v${version}`, name: `${p.name} (tidigare version)` }
    : p;
}

/** Everything the user has drawn or changed, from the latest older storage version */
function loadOlderProjects(): HouseProject[] {
  const versionOf = (key: string) => Number(/^ritstudio_projects_v(\d+)$/.exec(key)?.[1] ?? NaN);
  const newest = Object.keys(localStorage)
    .filter((k) => versionOf(k) < STORAGE_VERSION)
    .sort((a, b) => versionOf(b) - versionOf(a))[0];
  const parsed: unknown = newest ? JSON.parse(localStorage.getItem(newest) ?? '[]') : [];
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((p): p is HouseProject => Array.isArray(p?.rooms) && isEdited(p))
    .map((p) => fromOlderVersion(p, versionOf(newest)));
}

export function loadInitialState(): { projects: HouseProject[]; active: HouseProject } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].rooms) {
        const activeId = localStorage.getItem(ACTIVE_KEY);
        const found = parsed.find((p: HouseProject) => p.id === activeId) ?? parsed[0];
        return { projects: parsed, active: found };
      }
    }
  } catch {
    // Fallback to default preset
  }
  const starter = JSON.parse(JSON.stringify(PRESET_PROJECTS[0])) as HouseProject;
  let older: HouseProject[] = [];
  try {
    older = loadOlderProjects();
  } catch {
    // Unreadable older data must never stop the app from starting
  }
  return { projects: [starter, ...older], active: starter };
}

/**
 * Newest version of every project wins. A project that has been in the cloud before but is
 * gone from it now was deleted on another device.
 */
export function mergeProjects(
  local: HouseProject[],
  remote: HouseProject[],
  syncedIds: ReadonlySet<string>
): HouseProject[] {
  const byId = new Map(remote.map((p) => [p.id, p]));
  const kept = local
    .filter((p) => byId.has(p.id) || !syncedIds.has(p.id))
    .map((p) => {
      const r = byId.get(p.id);
      return r && (r.updatedAt ?? '') > (p.updatedAt ?? '') ? r : p;
    });
  const known = new Set(local.map((p) => p.id));
  const merged = [...kept, ...[...byId.values()].filter((p) => !known.has(p.id))];
  return merged.length > 0 ? merged : local;
}
