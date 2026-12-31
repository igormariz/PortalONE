import { useEffect, useState } from 'react';
import { fetchMaintenanceMediaBlob } from '@/lib/resources';

type CacheEntry = {
  url: string | null;
  promise: Promise<string> | null;
  refs: number;
};

const cache = new Map<string, CacheEntry>();

function acquire(filename: string): CacheEntry {
  const existing = cache.get(filename);
  if (existing) {
    existing.refs += 1;
    return existing;
  }
  const entry: CacheEntry = { url: null, promise: null, refs: 1 };
  cache.set(filename, entry);
  return entry;
}

function release(filename: string, entry: CacheEntry): void {
  entry.refs -= 1;
  if (entry.refs > 0) return;
  cache.delete(filename);
  if (entry.url) URL.revokeObjectURL(entry.url);
}

export function useMaintenanceMediaUrl(
  path: string | null | undefined,
): string | null {
  const filename = path?.split('/').pop() ?? null;
  const [url, setUrl] = useState<string | null>(() =>
    filename ? (cache.get(filename)?.url ?? null) : null,
  );

  useEffect(() => {
    if (!filename) {
      setUrl(null);
      return;
    }
    let active = true;
    const entry = acquire(filename);
    setUrl(entry.url);
    if (!entry.promise && !entry.url) {
      entry.promise = fetchMaintenanceMediaBlob(filename)
        .then((blob) => {
          if (entry.refs <= 0) throw new Error('media no longer in use');
          const objectUrl = URL.createObjectURL(blob);
          entry.url = objectUrl;
          return objectUrl;
        })
        .catch(() => {
          entry.promise = null;
          return '';
        });
    }
    if (entry.promise) {
      void entry.promise.then((resolved) => {
        if (active && resolved) setUrl(resolved);
      });
    }
    return () => {
      active = false;
      release(filename, entry);
    };
  }, [filename]);

  return url;
}
