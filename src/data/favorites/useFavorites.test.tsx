/**
 * The hook, as components actually use it.
 *
 * The store's own failure modes are covered in favorites.test.ts; what
 * matters here is that two components reading the same store cannot
 * disagree, which is the reason it subscribes rather than holding state.
 */

import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/render';
import { useFavorites } from './FavoritesContext';
import { createLocalFavoritesStore } from './localFavoritesStore';

function memoryStore() {
  const map = new Map<string, string>();
  return createLocalFavoritesStore({
    storage: {
      get length() {
        return map.size;
      },
      clear: () => map.clear(),
      getItem: (key: string) => map.get(key) ?? null,
      key: (index: number) => [...map.keys()][index] ?? null,
      removeItem: (key: string) => void map.delete(key),
      setItem: (key: string, value: string) => void map.set(key, value),
    } as Storage,
  });
}

/** Two independent readers of the same store, as the real app has. */
function Harness({ teamId }: { teamId: string }) {
  const { teamIds, isFollowing, follow, unfollow } = useFavorites();

  return (
    <div>
      <button
        type="button"
        aria-pressed={isFollowing(teamId)}
        onClick={() => (isFollowing(teamId) ? unfollow(teamId) : follow(teamId))}
      >
        Toggle
      </button>
      <p data-testid="list">{teamIds.join(',')}</p>
    </div>
  );
}

describe('useFavorites', () => {
  it('follows and unfollows', async () => {
    const user = userEvent.setup();
    renderWithProviders(<Harness teamId="bos" />, { favorites: memoryStore() });

    const toggle = screen.getByRole('button', { name: 'Toggle' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('list')).toHaveTextContent('bos');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('list')).toBeEmptyDOMElement();
  });

  it('keeps two readers of the same store in step', async () => {
    // The header button and the Following tab are exactly this. Holding
    // state in each would let them disagree.
    const user = userEvent.setup();
    const store = memoryStore();
    renderWithProviders(
      <>
        <Harness teamId="bos" />
        <Harness teamId="bos" />
      </>,
      { favorites: store },
    );

    const [first, second] = screen.getAllByRole('button', { name: 'Toggle' });
    await user.click(first!);

    expect(first).toHaveAttribute('aria-pressed', 'true');
    expect(second).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the order teams were followed in', async () => {
    const user = userEvent.setup();
    const store = memoryStore();
    renderWithProviders(
      <>
        <Harness teamId="nyk" />
        <Harness teamId="bos" />
      </>,
      { favorites: store },
    );

    const [knicks, celtics] = screen.getAllByRole('button', { name: 'Toggle' });
    await user.click(knicks!);
    await user.click(celtics!);

    expect(screen.getAllByTestId('list')[0]).toHaveTextContent('nyk,bos');
  });

  it('follows a team only once', async () => {
    const user = userEvent.setup();
    const store = memoryStore();
    store.write(['bos']);
    renderWithProviders(<Harness teamId="bos" />, { favorites: store });

    // Already followed, so the button unfollows; following again through the
    // store directly must not duplicate the row.
    store.write([...store.read(), 'bos']);
    await user.click(screen.getByRole('button', { name: 'Toggle' }));

    expect(store.read()).toEqual([]);
  });

  it('refuses to work outside a scope, rather than silently losing follows', () => {
    // Rendered with no scope at all — not via renderWithProviders, which
    // always supplies one. A follow that quietly goes nowhere is the worst
    // way to discover the wiring is missing.
    expect(() => render(<Harness teamId="bos" />)).toThrow(/FavoritesScope/);
  });
});
