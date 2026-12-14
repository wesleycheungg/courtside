/**
 * The favorites store.
 *
 * Everything that can go wrong with localStorage is silent — a private
 * window that throws, a full quota, a value someone edited by hand — so the
 * failure modes get as much attention here as the happy path.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FAVORITES_KEY,
  createLocalFavoritesStore,
  parseFavorites,
} from './localFavoritesStore';

/** A Storage that lives in a Map, so tests never touch the real one. */
function memoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => void map.delete(key),
    setItem: (key: string, value: string) => void map.set(key, value),
  };
}

describe('parseFavorites', () => {
  it('reads a stored list', () => {
    expect(parseFavorites('["bos","nyk"]')).toEqual(['bos', 'nyk']);
  });

  it('reads nothing from nothing', () => {
    expect(parseFavorites(null)).toEqual([]);
    expect(parseFavorites('')).toEqual([]);
  });

  it('survives a value someone edited by hand', () => {
    // Everything under our key is attacker- or devtools-controlled. None of
    // these should take down the page they are read on.
    expect(parseFavorites('{not json')).toEqual([]);
    expect(parseFavorites('"bos"')).toEqual([]);
    expect(parseFavorites('42')).toEqual([]);
    expect(parseFavorites('null')).toEqual([]);
    expect(parseFavorites('{"bos":true}')).toEqual([]);
  });

  it('drops entries that are not team ids', () => {
    expect(parseFavorites('["bos",null,7,"",{"a":1},"nyk"]')).toEqual(['bos', 'nyk']);
  });

  it('collapses duplicates, because following twice means nothing', () => {
    expect(parseFavorites('["bos","bos","nyk"]')).toEqual(['bos', 'nyk']);
  });
});

describe('createLocalFavoritesStore', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = memoryStorage();
  });

  it('starts with nothing followed', () => {
    expect(createLocalFavoritesStore({ storage }).read()).toEqual([]);
  });

  it('round-trips a write', () => {
    const store = createLocalFavoritesStore({ storage });
    store.write(['bos']);

    expect(store.read()).toEqual(['bos']);
    expect(storage.getItem(FAVORITES_KEY)).toBe('["bos"]');
  });

  it('is read by a second store over the same storage', () => {
    // Persistence means the next page load, which is a different instance.
    createLocalFavoritesStore({ storage }).write(['bos', 'nyk']);

    expect(createLocalFavoritesStore({ storage }).read()).toEqual(['bos', 'nyk']);
  });

  it('hands back the same array until storage actually changes', () => {
    // useSyncExternalStore re-renders forever if the snapshot is a new array
    // on every call.
    const store = createLocalFavoritesStore({ storage });
    store.write(['bos']);

    expect(store.read()).toBe(store.read());
  });

  it('hands back a different array once it does change', () => {
    const store = createLocalFavoritesStore({ storage });
    store.write(['bos']);
    const before = store.read();
    store.write(['bos', 'nyk']);

    expect(store.read()).not.toBe(before);
    expect(store.read()).toEqual(['bos', 'nyk']);
  });

  it('tells its listeners about a write', () => {
    const store = createLocalFavoritesStore({ storage });
    const listener = vi.fn();
    store.subscribe(listener);

    store.write(['bos']);

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('stops telling a listener that unsubscribed', () => {
    const store = createLocalFavoritesStore({ storage });
    const listener = vi.fn();
    store.subscribe(listener)();

    store.write(['bos']);

    expect(listener).not.toHaveBeenCalled();
  });

  it('keeps working when storage refuses to be written to', () => {
    // A private window, or a full quota. Losing a follow beats throwing out
    // of a click handler.
    const refusing = {
      ...memoryStorage(),
      setItem: () => {
        throw new DOMException('QuotaExceededError');
      },
    } as Storage;
    const store = createLocalFavoritesStore({ storage: refusing });
    const listener = vi.fn();
    store.subscribe(listener);

    expect(() => store.write(['bos'])).not.toThrow();
    // And still reports what is really stored, rather than pretending.
    expect(store.read()).toEqual([]);
    expect(listener).toHaveBeenCalled();
  });

  it('reads a corrupt stored value as nothing followed', () => {
    const store = createLocalFavoritesStore({
      storage: memoryStorage({ [FAVORITES_KEY]: '{not json' }),
    });

    expect(store.read()).toEqual([]);
  });
});
