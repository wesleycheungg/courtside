import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { resolveClock, systemClock, type Clock } from './clock';
import { getProvider } from './provider';
import type { DataProvider } from './provider';

const ProviderContext = createContext<DataProvider | null>(null);

interface DataProviderScopeProps {
  /** Overridden in tests; defaults to whatever VITE_DATA_PROVIDER selects. */
  provider?: DataProvider;
  children: ReactNode;
}

/**
 * Makes the data provider injectable.
 *
 * Component tests pass a stub here rather than mocking the network or the
 * module graph, so what they exercise is the same code path production runs.
 */
export function DataProviderScope({ provider, children }: DataProviderScopeProps) {
  const value = useMemo(() => provider ?? getProvider(), [provider]);
  return <ProviderContext.Provider value={value}>{children}</ProviderContext.Provider>;
}

/**
 * The same clock the provider runs on, for components that need to say how
 * long ago something was.
 *
 * Resolved from the query string exactly as `getProvider` does, so
 * `?simTime=` pins "3h ago" as firmly as it pins a live game — an e2e
 * assertion on a relative time would otherwise be a wall-clock dependency.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useClock(): Clock {
  const search = typeof window === 'undefined' ? '' : window.location.search;
  return useMemo(() => resolveClock(search, systemClock), [search]);
}

// A context plus its hook is the idiomatic pairing; splitting them across two
// files to satisfy fast-refresh would be worse than the warning.
// eslint-disable-next-line react-refresh/only-export-components
export function useDataProvider(): DataProvider {
  const provider = useContext(ProviderContext);
  if (!provider) {
    throw new Error('useDataProvider must be used inside a DataProviderScope');
  }
  return provider;
}
