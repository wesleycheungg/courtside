/**
 * Where followed teams live.
 *
 * Deliberately not a `DataProvider` method, for the same reason `/api/health`
 * is not one: this is the user's own state, not the league's. A mock
 * favorites list would not be standing in for anything.
 *
 * The interface exists so the localStorage implementation can be replaced by
 * an account-backed one without a component changing. Components never see
 * this type — they use `useFavorites`.
 */
export interface FavoritesStore {
  /** The followed team ids, in the order they were followed. */
  read(): string[];
  write(teamIds: string[]): void;
  /**
   * Notifies on every change, including one made in another tab, and returns
   * an unsubscribe. `useSyncExternalStore` needs exactly this shape.
   */
  subscribe(listener: () => void): () => void;
}
