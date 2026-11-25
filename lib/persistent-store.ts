type Listener = () => void;

export interface PersistentStore<T> {
  get(): T;
  getServerSnapshot(): T;
  subscribe(listener: Listener): () => void;
  set(next: T | ((prev: T) => T)): void;
}

/**
 * Factory for a localStorage-backed observable value (useSyncExternalStore-ready).
 * Snapshots are cached per raw string so React sees a stable reference, and
 * changes made in other tabs are picked up through the `storage` event.
 */
export function createPersistentStore<T>(
  key: string,
  fallback: T,
  /** Upgrades/validates what was stored (e.g. merge new default keys). */
  normalize: (stored: unknown) => T = (stored) => stored as T,
): PersistentStore<T> {
  const listeners = new Set<Listener>();
  let cachedRaw: string | null | undefined;
  let cached: T = fallback;

  const get = (): T => {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== cachedRaw) {
        cachedRaw = raw;
        cached = raw === null ? fallback : normalize(JSON.parse(raw));
      }
      return cached;
    } catch {
      return fallback;
    }
  };

  const notify = () => listeners.forEach((listener) => listener());

  return {
    get,
    getServerSnapshot: () => fallback,
    subscribe(listener) {
      listeners.add(listener);
      const onStorage = (event: StorageEvent) => event.key === key && listener();
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", onStorage);
      };
    },
    set(next) {
      const value = typeof next === "function" ? (next as (prev: T) => T)(get()) : next;
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Storage unavailable (private mode, quota): keep working for this visit.
      }
      notify();
    },
  };
}
