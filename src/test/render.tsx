import type { ReactElement, ReactNode } from 'react';
import { render, type RenderOptions, type RenderResult } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DataProviderScope } from '../data/ProviderContext';
import { FavoritesScope } from '../data/favorites/FavoritesContext';
import { ToastScope } from '../components/Toast';
import type { FavoritesStore } from '../data/favorites/FavoritesStore';
import type { DataProvider } from '../data/provider';

interface Options extends Omit<RenderOptions, 'wrapper'> {
  /** Initial history entry, so a test can render a route as if navigated to. */
  route?: string;
  /** Route pattern to mount under, when the component reads URL params. */
  path?: string;
  /** Stub provider. Components get this instead of the real one. */
  provider?: DataProvider;
  /** In-memory favorites, so a test never reaches for localStorage. */
  favorites?: FavoritesStore;
  /**
   * Opt in to the toast host. It is deliberately off by default: the host
   * keeps an empty `role="status"` mounted so an announcement is never
   * inserted into a region that did not already exist, and a second status
   * role would make `getByRole('status')` ambiguous in every loading-state
   * test. The real app mounts it always — two live regions is legal, and
   * only the query is ambiguous, not the page.
   */
  toasts?: boolean;
}

/**
 * Renders with the providers every component in this app assumes: a router, a
 * query client, and a data provider. Query retries are off so a failing query
 * fails the test promptly instead of being retried into a timeout.
 */
function MaybeToasts({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return enabled ? <ToastScope>{children}</ToastScope> : <>{children}</>;
}

export function renderWithProviders(
  ui: ReactElement,
  options: Options = {},
): RenderResult {
  const {
    route = '/',
    path,
    provider,
    favorites,
    toasts = false,
    ...renderOptions
  } = options;

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <DataProviderScope {...(provider ? { provider } : {})}>
          <FavoritesScope {...(favorites ? { store: favorites } : {})}>
            <MaybeToasts enabled={toasts}>
              <MemoryRouter initialEntries={[route]}>
                {path ? (
                  <Routes>
                    <Route path={path} element={children} />
                  </Routes>
                ) : (
                  children
                )}
              </MemoryRouter>
            </MaybeToasts>
          </FavoritesScope>
        </DataProviderScope>
      </QueryClientProvider>
    );
  }

  return render(ui, { wrapper: Wrapper, ...renderOptions });
}
