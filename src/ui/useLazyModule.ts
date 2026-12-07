import { useLayoutEffect, useRef, useState } from 'preact/hooks';

const moduleCache = new WeakMap<() => Promise<unknown>, unknown>();
const inFlightCache = new WeakMap<() => Promise<unknown>, Promise<unknown>>();

interface LoadedEntry<T> {
  readonly loader: () => Promise<T>;
  readonly value: T;
}

export function preloadLazyModule<T>(loader: () => Promise<T>): Promise<T> {
  const cached = moduleCache.get(loader) as T | undefined;
  if (cached !== undefined) {
    return Promise.resolve(cached);
  }
  const existing = inFlightCache.get(loader) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }
  const pending = loader()
    .then((mod) => {
      moduleCache.set(loader, mod);
      return mod;
    })
    .finally(() => {
      if (inFlightCache.get(loader) === pending) {
        inFlightCache.delete(loader);
      }
    });
  inFlightCache.set(loader, pending);
  return pending;
}

export function useLazyModule<T>(
  shouldLoad: boolean,
  loader: () => Promise<T>,
  onError?: (error: unknown) => void
): T | null {
  const cached = moduleCache.get(loader) as T | undefined;
  const [loaded, setLoaded] = useState<LoadedEntry<T> | null>(() =>
    cached !== undefined ? { loader, value: cached } : null
  );
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useLayoutEffect(() => {
    if (!shouldLoad) {
      return;
    }
    const existing = moduleCache.get(loader) as T | undefined;
    if (existing !== undefined) {
      setLoaded((prev) =>
        prev && prev.loader === loader && prev.value === existing
          ? prev
          : { loader, value: existing }
      );
      return;
    }
    let cancelled = false;
    preloadLazyModule(loader)
      .then((mod) => {
        if (!cancelled) {
          setLoaded({ loader, value: mod });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          onErrorRef.current?.(error);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [shouldLoad, loader]);

  if (cached !== undefined) {
    return cached;
  }
  return loaded && loaded.loader === loader ? loaded.value : null;
}
