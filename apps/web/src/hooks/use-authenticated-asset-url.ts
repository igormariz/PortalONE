import { useEffect, useState } from 'react';
import { fetchContractAssetBlob } from '@/lib/resources';

type CacheEntry = {
  url: string | null;
  promise: Promise<string> | null;
  refs: number;
};

const cache = new Map<string, CacheEntry>();

function acquire(assetId: string): CacheEntry {
  const existing = cache.get(assetId);

  if (existing) {
    existing.refs += 1;
    return existing;
  }

  const entry: CacheEntry = {
    url: null,
    promise: null,
    refs: 1,
  };
  cache.set(assetId, entry);
  return entry;
}

function release(assetId: string, entry: CacheEntry): void {
  entry.refs -= 1;

  if (entry.refs > 0) {
    return;
  }

  cache.delete(assetId);

  if (entry.url) {
    URL.revokeObjectURL(entry.url);
  }
}

export function useAuthenticatedAssetUrl(assetId: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(() =>
    assetId ? (cache.get(assetId)?.url ?? null) : null,
  );

  useEffect(() => {
    if (!assetId) {
      setUrl(null);
      return;
    }

    let active = true;
    const entry = acquire(assetId);
    setUrl(entry.url);

    if (!entry.promise && !entry.url) {
      entry.promise = fetchContractAssetBlob(assetId)
        .then((blob) => {
          if (entry.refs <= 0) {
            throw new Error('Asset no longer in use');
          }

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
        if (active && resolved) {
          setUrl(resolved);
        }
      });
    }

    return () => {
      active = false;
      release(assetId, entry);
    };
  }, [assetId]);

  return url;
}

export function clearAuthenticatedAssetCache(): void {
  for (const entry of cache.values()) {
    if (entry.url) {
      URL.revokeObjectURL(entry.url);
    }
  }

  cache.clear();
}
