import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { LoadingState, Skeleton } from '../../components/Skeleton';

interface TabStateProps<T> {
  query: UseQueryResult<T, Error>;
  /** What is loading, for the announcement — "the schedule", "news". */
  label: string;
  /**
   * Both or neither. A panel that can be empty has to say what empty means;
   * one that cannot should not carry a message it will never show.
   */
  isEmpty?: (data: T) => boolean;
  empty?: string;
  children: (data: T) => ReactNode;
}

/**
 * Loading, failure and empty for one tab's query.
 *
 * Shared because every tab owes the same three states, and getting one of
 * them wrong is exactly how a panel ends up blank. A failure reports itself
 * and stops here — it never takes the rest of the page down, which is why
 * each tab has its own query rather than one that fails together.
 *
 * `UseQueryResult` is a discriminated union, so once pending and error are
 * out of the way `data` really is `T` — no non-null assertion needed.
 */
export function TabState<T>({
  query,
  label,
  isEmpty,
  empty,
  children,
}: TabStateProps<T>) {
  if (query.isPending) {
    return (
      <LoadingState label={`Loading ${label}`} className="tab-loading">
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} className="tab-loading__row" />
        ))}
      </LoadingState>
    );
  }

  if (query.isError) {
    return (
      <p className="panel__empty" role="alert">
        Could not load {label}. {query.error.message}
      </p>
    );
  }

  if (empty !== undefined && isEmpty?.(query.data)) {
    return <p className="panel__empty">{empty}</p>;
  }

  return <>{children(query.data)}</>;
}
