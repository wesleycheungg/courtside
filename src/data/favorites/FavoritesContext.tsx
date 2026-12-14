import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { FavoritesStore } from './FavoritesStore';
import { createLocalFavoritesStore } from './localFavoritesStore';

const FavoritesContext = createContext<FavoritesStore | null>(null);

interface FavoritesScopeProps {
  /** Overridden in tests; defaults to localStorage. */
  store?: FavoritesStore;
  children: ReactNode;
}

/**
 * Makes the favorites store injectable, mirroring `DataProviderScope`.
 *
 * Component tests pass an in-memory store rather than reaching for
 * localStorage, so what they exercise is the same code path production runs.
 */
export function FavoritesScope({ store, children }: FavoritesScopeProps) {
  const value = useMemo(() => store ?? createLocalFavoritesStore(), [store]);
  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export interface Favorites {
  /** Followed team ids, oldest first. */
  teamIds: string[];
  isFollowing: (teamId: string) => boolean;
  follow: (teamId: string) => void;
  unfollow: (teamId: string) => void;
}

// A context plus its hook is the idiomatic pairing; splitting them across two
// files to satisfy fast-refresh would be worse than the warning.
// eslint-disable-next-line react-refresh/only-export-components
export function useFavorites(): Favorites {
  const store = useContext(FavoritesContext);
  if (!store) {
    throw new Error('useFavorites must be used inside a FavoritesScope');
  }

  // Subscribing rather than holding state means two components showing the
  // same team — the header button and the Following tab — cannot disagree,
  // and neither can two browser tabs.
  const teamIds = useSyncExternalStore(
    store.subscribe,
    store.read,
    // No favorites on a server render; there is no storage to read.
    () => EMPTY,
  );

  const follow = useCallback(
    (teamId: string) => {
      const current = store.read();
      // Appending keeps the Following tab in the order teams were followed,
      // and makes following something already followed a no-op rather than a
      // duplicate row.
      if (current.includes(teamId)) return;
      store.write([...current, teamId]);
    },
    [store],
  );

  const unfollow = useCallback(
    (teamId: string) => {
      store.write(store.read().filter((id) => id !== teamId));
    },
    [store],
  );

  const isFollowing = useCallback(
    (teamId: string) => teamIds.includes(teamId),
    [teamIds],
  );

  return useMemo(
    () => ({ teamIds, isFollowing, follow, unfollow }),
    [teamIds, isFollowing, follow, unfollow],
  );
}

/** Stable empty array, so the server snapshot never looks like a change. */
const EMPTY: string[] = [];
