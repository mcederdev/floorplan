import { useEffect, useRef, useState } from 'react';
import type { HouseProject } from '../types/architecture';
import { getCapability, type CloudDb } from './claudeHost';
import { STORAGE_VERSION, fromOlderVersion, isEdited, mergeProjects } from './projectStore';

const COLLECTION = 'projects';
const SYNCED_KEY = 'ritstudio_synced_ids';
const WRITE_DELAY_MS = 1200;

const docId = (id: string) => id.replace(/[^\w.~:@+-]/g, '_').slice(0, 150);

function readSynced(): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(SYNCED_KEY) ?? '[]');
    return new Set(Array.isArray(ids) ? ids.map(String) : []);
  } catch {
    return new Set();
  }
}

/**
 * Keeps the saved projects in step with the storage of the Claude viewer, so the same drawings
 * show up on the phone and the computer. Does nothing outside the viewer.
 */
export function useCloudProjects(
  projects: HouseProject[],
  onRemote: (merge: (local: HouseProject[]) => HouseProject[]) => void
) {
  const [db, setDb] = useState<CloudDb | null>(null);
  const synced = useRef<Set<string> | null>(null);
  if (!synced.current) synced.current = readSynced();
  /** `updatedAt` per project as last seen in the cloud */
  const cloud = useRef(new Map<string, string>());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const onRemoteRef = useRef(onRemote);
  onRemoteRef.current = onRemote;

  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    getCapability('db').then((store) => {
      if (!store || cancelled) return;
      stop = store.collection(COLLECTION).onSnapshot(
        (snap) => {
          // A cached list may be out of date, so it must neither overwrite nor delete anything
          if (snap.metadata.fromCache) return;
          const remote: HouseProject[] = [];
          cloud.current.clear();
          for (const doc of snap.docs) {
            const body = doc.data() as { version?: number; project?: HouseProject } | undefined;
            if (!Array.isArray(body?.project?.rooms)) continue;
            const version = Number(body.version) || 0;
            const project = fromOlderVersion(structuredClone(body.project), version);
            remote.push(project);
            if (project.id === body.project.id) {
              cloud.current.set(project.id, project.updatedAt ?? '');
            }
          }
          const before = new Set(synced.current);
          onRemoteRef.current((local) => mergeProjects(local, remote, before));
          synced.current = new Set(cloud.current.keys());
          try {
            localStorage.setItem(SYNCED_KEY, JSON.stringify([...synced.current]));
          } catch {
            // Without local storage there is nothing to compare with next time either
          }
          setDb(store);
        },
        () => setDb(null)
      );
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  // Writes wait for the first real read, then go out one at a time
  useEffect(() => {
    if (!db) return;
    const timer = window.setTimeout(() => {
      for (const project of projects) {
        const stamp = project.updatedAt ?? '';
        if (!isEdited(project) || stamp <= (cloud.current.get(project.id) ?? '')) continue;
        cloud.current.set(project.id, stamp);
        queue.current = queue.current
          .then(() =>
            db.collection(COLLECTION).doc(docId(project.id)).set({ version: STORAGE_VERSION, project })
          )
          .catch(() => {
            // Still saved in this browser; sent again with the next change
            if (cloud.current.get(project.id) === stamp) cloud.current.delete(project.id);
          });
      }
    }, WRITE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [db, projects]);

  return {
    deleteFromCloud(id: string) {
      if (!db) return;
      const ids = [id];
      // A kept template from an older version may still live under the template's own id
      const base = id.replace(/-v\d+$/, '');
      if (base !== id && !cloud.current.has(base)) ids.push(base);
      for (const each of ids) {
        queue.current = queue.current
          .then(() => db.collection(COLLECTION).doc(docId(each)).delete())
          .catch(() => {});
      }
    },
  };
}
