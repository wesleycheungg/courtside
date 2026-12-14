/**
 * Followed teams in localStorage.
 *
 * There is no account yet, so this is the whole of persistence. It is
 * written defensively because the one thing stored here is also the one
 * thing a user would be annoyed to lose, and because everything that can go
 * wrong with localStorage is silent: a private window that throws on write,
 * a quota that is full, another tab writing at the same time, or a value
 * someone edited by hand in devtools.
 */

import type { FavoritesStore } from './FavoritesStore';

export const FAVORITES_KEY = 'courtside:favorites';

/**
 * Keeps only what the rest of the app can use.
 *
 * Anything stored under our key might have been written by an older build or
 * by a person poking at devtools, so a malformed value is treated as "no
 * favorites" rather than allowed to crash the page it is read on. Duplicates
 * are collapsed because following twice is not a thing a user can mean.
 */
export function parseFavorites(raw: string | null): string[] {
  if (!raw) return [];

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return [
      ...new Set(
        parsed.filter(
          (entry): entry is string => typeof entry === 'string' && entry.length > 0,
        ),
      ),
    ];
  } catch {
    return [];
  }
}

export interface LocalFavoritesStoreOptions {
  /** Overridden in tests; omitted where there is no storage to speak of. */
  storage?: Storage | undefined;
}

/**
 * Reads what is actually in storage on every call rather than holding a
 * copy, so a second tab following a team is reflected here without any
 * reconciliation. `subscribe` covers both that case, via the `storage`
 * event, and our own writes, which fire no event in the tab that made them.
 */
export function createLocalFavoritesStore({
  storage,
}: LocalFavoritesStoreOptions = {}): FavoritesStore {
  const listeners = new Set<() => void>();

  // A getter rather than a captured value: `window` does not exist when this
  // module is first evaluated in a non-browser environment.
  function backing(): Storage | null {
    if (storage) return storage;
    try {
      return typeof window === 'undefined' ? null : window.localStorage;
    } catch {
      // Accessing localStorage itself throws when cookies are blocked.
      return null;
    }
  }

  // Read-through caching exists only to keep the snapshot referentially
  // stable: useSyncExternalStore re-renders forever if handed a new array
  // every time it asks.
  let cached: string[] = [];
  let cachedRaw: string | null = null;
  let primed = false;

  function read(): string[] {
    const raw = backing()?.getItem(FAVORITES_KEY) ?? null;
    if (primed && raw === cachedRaw) return cached;

    cachedRaw = raw;
    cached = parseFavorites(raw);
    primed = true;
    return cached;
  }

  function write(teamIds: string[]): void {
    try {
      backing()?.setItem(FAVORITES_KEY, JSON.stringify(teamIds));
    } catch {
      // Full quota or a private window. Losing a follow is a far better
      // outcome than throwing out of a click handler, and the next read
      // simply reports what is actually stored.
    }

    for (const listener of listeners) listener();
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    // Only fires for writes from *other* tabs, which is exactly the gap our
    // own notify above leaves.
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === FAVORITES_KEY) listener();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', onStorage);
    }

    return () => {
      listeners.delete(listener);
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', onStorage);
      }
    };
  }

  return { read, write, subscribe };
}
