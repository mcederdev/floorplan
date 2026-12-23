/**
 * What the Claude viewer offers when Ritstudio runs as a published page there: Claude itself,
 * storage that follows the user between devices, and file downloads. Elsewhere, such as in
 * `npm run dev`, everything resolves to null and the app works without it.
 */

export interface SampleError {
  code: string;
  message?: string;
}

export interface Sample {
  json<T = unknown>(
    input: string | { role: 'user' | 'assistant'; content: string }[],
    options?: {
      modelTier?: 'quick' | 'default' | 'complex';
      cache?: boolean;
      signal?: AbortSignal;
    }
  ): Promise<T>;
}

interface DocSnapshot {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}

export interface CloudDb {
  collection(path: string): {
    doc(id: string): {
      set(data: Record<string, unknown>): Promise<void>;
      delete(): Promise<void>;
    };
    onSnapshot(
      next: (snap: { docs: DocSnapshot[]; metadata: { fromCache: boolean } }) => void,
      error?: (e: { code: string }) => void
    ): () => void;
  };
}

interface Downloads {
  save(request: { filename: string; data: string | Blob }): Promise<unknown>;
}

interface Capabilities {
  sample: Sample;
  db: CloudDb;
  downloads: Downloads;
}

interface ClaudeHost {
  use<K extends keyof Capabilities>(name: K): Promise<Capabilities[K] | null>;
}

const host = () => (window as unknown as { claude?: ClaudeHost }).claude;

/** True in the Claude viewer, where the page can neither print nor start downloads by itself */
export const isInClaude = () => typeof host()?.use === 'function';

export async function getCapability<K extends keyof Capabilities>(
  name: K
): Promise<Capabilities[K] | null> {
  try {
    return (await host()?.use(name)) ?? null;
  } catch {
    return null;
  }
}

/** Saves a generated file. Resolves to false if the user declined or it is not possible here. */
export async function saveFile(filename: string, data: Blob): Promise<boolean> {
  if (isInClaude()) {
    const downloads = await getCapability('downloads');
    if (!downloads) return false;
    try {
      await downloads.save({ filename, data });
      return true;
    } catch {
      return false;
    }
  }
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // The browser reads the file after the click
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}
