/**
 * The team page's components, one rendering state at a time.
 *
 * The journeys are covered end to end in `e2e/tests/team.spec.ts`; what is
 * worth doing here is the states a journey never reaches — a failing tab, an
 * empty one, a team with no streak yet.
 */

import { describe, expect, it, vi } from 'vitest';
import type { UseQueryResult } from '@tanstack/react-query';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../test/render';
import { aScheduleEntry, aTeam, finalState } from '../../test/builders';
import { createLocalFavoritesStore } from '../../data/favorites/localFavoritesStore';
import type { Conference, Team, TeamScheduleEntry } from '../../data/types';
import { FollowButton } from './FollowButton';
import { FormList } from './FormList';
import { SeasonTrend } from './SeasonTrend';
import { StandingsSnippet } from './StandingsSnippet';
import { TabState } from './TabState';
import { TeamHeader } from './TeamHeader';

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

const CELTICS: Team = {
  ...aTeam(),
  conference: 'east',
  conferenceRank: 2,
};

/** A season that plays out to 5-2 with a W2 streak, as the design shows. */
function season(): TeamScheduleEntry[] {
  const game = (day: number, by: number, opponent: string) =>
    aScheduleEntry({
      gameId: `g${String(day)}`,
      startsAt: `2026-11-${String(day).padStart(2, '0')}T00:00:00.000Z`,
      state: finalState,
      opponent: aTeam({ id: opponent.toLowerCase(), abbreviation: opponent }),
      teamScore: 110,
      opponentScore: 110 - by,
    });

  return [
    game(1, -4, 'TOR'),
    game(3, 8, 'PHI'),
    game(5, 17, 'MIA'),
    game(7, 8, 'CHI'),
    game(9, -8, 'CLE'),
    game(11, 16, 'ORL'),
    game(13, 13, 'MIL'),
  ];
}

describe('TeamHeader', () => {
  it('shows the record, rank and streak the design draws', () => {
    renderWithProviders(<TeamHeader team={CELTICS} schedule={season()} />, {
      favorites: memoryStore(),
      toasts: true,
    });

    expect(screen.getByText('5-2')).toBeInTheDocument();
    expect(screen.getByText(/2nd in East/)).toBeInTheDocument();
    expect(screen.getByText('W2')).toBeInTheDocument();
  });

  it('derives the streak from the schedule, not from a stored field', () => {
    // Same team, a different run of games: the chip has to follow the games
    // the Form panel below it is reading.
    const losing = season().map((entry) => ({
      ...entry,
      teamScore: 100,
      opponentScore: 110,
    }));

    renderWithProviders(<TeamHeader team={CELTICS} schedule={losing} />, {
      favorites: memoryStore(),
      toasts: true,
    });

    expect(screen.getByText('L7')).toBeInTheDocument();
  });

  it('shows no streak chip before a team has played', () => {
    renderWithProviders(<TeamHeader team={CELTICS} schedule={[]} />, {
      favorites: memoryStore(),
      toasts: true,
    });

    expect(screen.queryByText(/^[WL]\d+$/)).not.toBeInTheDocument();
    // The record still shows; only the derived chip is absent.
    expect(screen.getByText('5-2')).toBeInTheDocument();
  });

  it('links the rank chip to the standings', () => {
    renderWithProviders(<TeamHeader team={CELTICS} schedule={season()} />, {
      favorites: memoryStore(),
      toasts: true,
    });

    expect(screen.getByRole('link', { name: /2nd in East/ })).toHaveAttribute(
      'href',
      '/leagues',
    );
  });

  it('omits the rank chip for a team the standings do not place', () => {
    const { conferenceRank: _omitted, ...unplaced } = CELTICS;

    renderWithProviders(<TeamHeader team={unplaced} schedule={season()} />, {
      favorites: memoryStore(),
      toasts: true,
    });

    expect(screen.queryByText(/in East/)).not.toBeInTheDocument();
  });
});

describe('FollowButton', () => {
  it('carries aria-pressed in both states', async () => {
    const user = userEvent.setup();
    renderWithProviders(<FollowButton team={CELTICS} />, {
      favorites: memoryStore(),
      toasts: true,
    });

    const button = screen.getByRole('button', { name: 'Follow' });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await user.click(button);

    const following = screen.getByRole('button', { name: 'Following' });
    expect(following).toHaveAttribute('aria-pressed', 'true');
  });

  it('names the team in the toast it raises', async () => {
    const user = userEvent.setup();
    renderWithProviders(<FollowButton team={CELTICS} />, {
      favorites: memoryStore(),
      toasts: true,
    });

    await user.click(screen.getByRole('button', { name: 'Follow' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Added Boston Celtics to Following',
    );

    await user.click(screen.getByRole('button', { name: 'Following' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Removed Boston Celtics from Following',
    );
  });

  it('offers Undo only on the half that loses something', async () => {
    const user = userEvent.setup();
    renderWithProviders(<FollowButton team={CELTICS} />, {
      favorites: memoryStore(),
      toasts: true,
    });

    await user.click(screen.getByRole('button', { name: 'Follow' }));
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Following' }));
    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
  });
});

describe('FormList', () => {
  it('shows the last five and expands to the whole season', async () => {
    const user = userEvent.setup();
    renderWithProviders(<FormList schedule={season()} />);

    expect(screen.getAllByRole('listitem')).toHaveLength(5);

    await user.click(screen.getByRole('button', { name: 'Show all' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(7);

    await user.click(screen.getByRole('button', { name: 'Show last 5' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(5);
  });

  it('offers no expander when there is nothing more to show', () => {
    renderWithProviders(<FormList schedule={season().slice(0, 3)} />);

    expect(screen.queryByRole('button', { name: /Show/ })).not.toBeInTheDocument();
  });

  it('says so before a team has played', () => {
    renderWithProviders(<FormList schedule={[]} />);

    expect(screen.getByText(/No games played yet/)).toBeInTheDocument();
  });

  it('links each result to its game', () => {
    renderWithProviders(<FormList schedule={season()} />);

    expect(screen.getAllByRole('link')[0]).toHaveAttribute('href', '/game/g13');
  });
});

describe('SeasonTrend', () => {
  it('summarises the chart in words', () => {
    // The bars are aria-hidden; this sentence is the whole of what a screen
    // reader gets, so it has to carry the same facts.
    const { container } = renderWithProviders(<SeasonTrend schedule={season()} />);
    const summary = container.querySelector('.visually-hidden');

    expect(summary?.textContent).toMatch(/7 games/);
    expect(summary?.textContent).toMatch(/5 won, 2 lost/);
    expect(summary?.textContent).toMatch(/Best \+17 against MIA/);
    expect(summary?.textContent).toMatch(/worst −8 against CLE/);
  });

  it('keeps the bars out of the accessible tree', () => {
    const { container } = renderWithProviders(<SeasonTrend schedule={season()} />);

    expect(container.querySelector('.trend')).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws nothing at all before a team has played', () => {
    const { container } = renderWithProviders(<SeasonTrend schedule={[]} />);

    expect(container.querySelector('.trend')).toBeNull();
  });
});

describe('StandingsSnippet', () => {
  const conferences: Conference[] = [
    {
      id: 'east',
      name: 'Eastern Conference',
      standings: ['cle', 'bos', 'nyk', 'orl', 'ind'].map((id, index) => ({
        rank: index + 1,
        team: aTeam({ id, name: id.toUpperCase(), abbreviation: id.toUpperCase() }),
        wins: 6 - index,
        losses: index,
        winPercent: 0.5,
        gamesBehind: index,
        streak: 'W1',
      })),
    },
  ];

  it('marks its own row for a reader who cannot see the highlight', () => {
    renderWithProviders(<StandingsSnippet team={CELTICS} conferences={conferences} />);

    const row = screen.getByRole('row', { name: /BOS/ });
    expect(within(row).getByText(/this team/)).toBeInTheDocument();
  });

  it('shows the team with its neighbours rather than the whole table', () => {
    renderWithProviders(<StandingsSnippet team={CELTICS} conferences={conferences} />);

    // Four rows of a five-team conference, centred on second place.
    expect(screen.getAllByRole('row')).toHaveLength(5); // 4 + the header
  });

  it('renders nothing for a team its conference does not list', () => {
    const { container } = renderWithProviders(
      <StandingsSnippet team={{ ...CELTICS, id: 'nope' }} conferences={conferences} />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});

describe('TabState', () => {
  const pending = { isPending: true, isError: false } as UseQueryResult<string[], Error>;
  const failed = {
    isPending: false,
    isError: true,
    error: new Error('upstream exploded'),
  } as UseQueryResult<string[], Error>;
  const empty = {
    isPending: false,
    isError: false,
    data: [],
  } as unknown as UseQueryResult<string[], Error>;

  it('announces what is loading', () => {
    renderWithProviders(
      <TabState query={pending} label="the schedule">
        {() => <p>never</p>}
      </TabState>,
    );

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Loading the schedule');
    expect(status).toHaveAttribute('aria-busy', 'true');
  });

  it('reports a failure without taking the page down', () => {
    renderWithProviders(
      <TabState query={failed} label="news">
        {() => <p>never</p>}
      </TabState>,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Could not load news');
    expect(alert).toHaveTextContent('upstream exploded');
  });

  it('says so when a tab comes back empty', () => {
    renderWithProviders(
      <TabState
        query={empty}
        label="the roster"
        isEmpty={(rows) => rows.length === 0}
        empty="No roster available for this team."
      >
        {() => <p>never</p>}
      </TabState>,
    );

    expect(screen.getByText('No roster available for this team.')).toBeInTheDocument();
  });

  it('shows the content once there is some', () => {
    const loaded = {
      isPending: false,
      isError: false,
      data: ['a'],
    } as unknown as UseQueryResult<string[], Error>;

    renderWithProviders(
      <TabState query={loaded} label="the roster">
        {(rows) => <p>{rows.length} rows</p>}
      </TabState>,
    );

    expect(screen.getByText('1 rows')).toBeInTheDocument();
  });

  it('shows an empty list as content when the tab has no empty message', () => {
    // Overview's panels handle their own emptiness, so TabState must not
    // swallow an empty array on their behalf.
    const spy = vi.fn(() => <p>panel decides</p>);

    renderWithProviders(
      <TabState query={empty} label="the schedule">
        {spy}
      </TabState>,
    );

    expect(spy).toHaveBeenCalled();
    expect(screen.getByText('panel decides')).toBeInTheDocument();
  });
});
