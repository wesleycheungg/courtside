import { describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GameDetailPage } from './GameDetailPage';
import { renderWithProviders } from '../../test/render';
import {
  aGameDetail,
  aRosterEntry,
  aStatLine,
  finalState,
  liveState,
  scheduledState,
  stubProvider,
} from '../../test/builders';
import type { GameDetail, RosterEntry } from '../../data/types';

/** Scheduled, with the empty box score a game before tip-off really has. */
const pregame = aGameDetail({
  id: 'g1',
  state: scheduledState,
  boxScore: { away: [], home: [] },
  topPerformers: [],
  statLeaders: [],
  periods: [],
  teamStats: [],
});

const celtics: RosterEntry[] = [
  aRosterEntry({ playerId: 'tatum', name: 'Jayson Tatum', jerseyNumber: '0' }),
  aRosterEntry({
    playerId: 'white',
    name: 'Derrick White',
    position: 'G',
    jerseyNumber: '9',
    seasonAverages: { points: 16.4, rebounds: 4.2, assists: 5.0, fieldGoalPercent: 44.1 },
  }),
];

const knicks: RosterEntry[] = [
  aRosterEntry({ playerId: 'brunson', name: 'Jalen Brunson', position: 'G' }),
];

function renderPregame(
  getTeamRoster: (teamId: string) => Promise<RosterEntry[]>,
  route = '/game/g1?tab=boxscore',
) {
  return renderWithProviders(<GameDetailPage />, {
    path: '/game/:gameId',
    route,
    provider: stubProvider({
      getGame: () => Promise.resolve(pregame),
      getTeamRoster,
    }),
  });
}

/** The home side is BOS and the away side NYK, per the game builders. */
const bothRosters = (teamId: string) =>
  Promise.resolve(teamId === 'bos' ? celtics : knicks);

describe('BoxScoreTab before tip-off', () => {
  it('announces that the roster is loading', async () => {
    renderPregame(() => new Promise<RosterEntry[]>(() => {}));

    // Wait for the game itself, so the status found is the roster's and not
    // the whole page's skeleton.
    await screen.findByRole('button', { name: 'BOS' });
    const status = screen.getByRole('status');

    expect(status).toHaveAttribute('aria-busy', 'true');
    expect(status).toHaveTextContent('Loading roster');
  });

  it('lists the home roster with its season averages', async () => {
    renderPregame(bothRosters);

    expect(await screen.findByRole('link', { name: 'J. Tatum' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'D. White' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '27.4' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: '46.2' })).toBeInTheDocument();
  });

  it('says these are season numbers, not numbers from a game not yet played', async () => {
    renderPregame(bothRosters);

    expect(await screen.findByText('Season averages')).toBeInTheDocument();
  });

  it('heads the table with the jersey, player, position and four averages', async () => {
    renderPregame(bothRosters);

    await screen.findByRole('link', { name: 'J. Tatum' });
    const headers = screen.getAllByRole('columnheader').map((th) => th.textContent);

    expect(headers).toEqual(['#', 'Player', 'POS', 'PTS', 'REB', 'AST', 'FG%']);
  });

  it('links a roster row to that player', async () => {
    renderPregame(bothRosters);

    expect(await screen.findByRole('link', { name: 'J. Tatum' })).toHaveAttribute(
      'href',
      '/player/tatum',
    );
  });

  it('shows the jersey number alongside the name', async () => {
    renderPregame(bothRosters);

    await screen.findByRole('link', { name: 'J. Tatum' });
    const row = screen.getByRole('row', { name: /J\. Tatum/ });

    expect(within(row).getByRole('cell', { name: '0' })).toBeInTheDocument();
  });

  it('fetches the other roster when the team chip changes', async () => {
    const user = userEvent.setup();
    const getTeamRoster = vi.fn(bothRosters);
    renderPregame(getTeamRoster);

    await screen.findByRole('link', { name: 'J. Tatum' });
    await user.click(screen.getByRole('button', { name: 'NYK' }));

    expect(await screen.findByRole('link', { name: 'J. Brunson' })).toBeInTheDocument();
    expect(getTeamRoster).toHaveBeenCalledWith('bos');
    expect(getTeamRoster).toHaveBeenCalledWith('nyk');
  });

  it('dashes every stat for a player with no games played', async () => {
    renderPregame(() =>
      Promise.resolve([
        aRosterEntry({ playerId: 'peat', name: 'Koa Peat', seasonAverages: undefined }),
      ]),
    );

    await screen.findByRole('link', { name: 'K. Peat' });
    const row = screen.getByRole('row', { name: /K\. Peat/ });

    // PTS, REB, AST and FG% — a zero would read as a player who scored none.
    expect(within(row).getAllByRole('cell', { name: '—' })).toHaveLength(4);
  });

  it('reports a roster failure without taking the rest of the page down', async () => {
    renderPregame(() => Promise.reject(new Error('upstream exploded')));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the BOS roster.',
    );
    // The game itself loaded fine, so its header is still there.
    expect(screen.getByText('Celtics')).toBeInTheDocument();
  });

  it('says so when a roster comes back empty', async () => {
    renderPregame(() => Promise.resolve([]));

    expect(await screen.findByText('No roster available yet.')).toBeInTheDocument();
  });
});

describe('BoxScoreTab after tip-off', () => {
  function renderPlayed(state = finalState, boxScore?: GameDetail['boxScore']) {
    return renderWithProviders(<GameDetailPage />, {
      path: '/game/:gameId',
      route: '/game/g1?tab=boxscore',
      provider: stubProvider({
        getGame: () =>
          Promise.resolve(
            aGameDetail({ id: 'g1', state, ...(boxScore ? { boxScore } : {}) }),
          ),
      }),
    });
  }

  it('never asks for a roster once there is a real box score', async () => {
    const getTeamRoster = vi.fn(() => Promise.resolve(celtics));

    renderWithProviders(<GameDetailPage />, {
      path: '/game/:gameId',
      route: '/game/g1?tab=boxscore',
      provider: stubProvider({
        getGame: () => Promise.resolve(aGameDetail({ id: 'g1', state: finalState })),
        getTeamRoster,
      }),
    });

    expect(await screen.findByRole('link', { name: 'J. Tatum' })).toBeInTheDocument();
    expect(screen.queryByText('Season averages')).not.toBeInTheDocument();
    expect(getTeamRoster).not.toHaveBeenCalled();
  });

  it('heads the table with the jersey, player and seven stat columns', async () => {
    renderPlayed();

    await screen.findByRole('link', { name: 'J. Tatum' });
    const headers = screen
      .getAllByRole('columnheader')
      // The rating header carries its explainer trigger, so read the
      // abbreviation rather than the whole cell's text.
      .map((th) => th.querySelector('abbr')?.textContent ?? th.textContent);

    expect(headers).toEqual([
      '#',
      'Player',
      'MIN',
      'PTS',
      'REB',
      'AST',
      'FG',
      '+/−',
      'RTG',
    ]);
  });

  it('shows the jersey number alongside the name of a finished game', async () => {
    renderPlayed();

    await screen.findByRole('link', { name: 'J. Tatum' });
    const row = screen.getByRole('row', { name: /J\. Tatum/ });

    expect(within(row).getByRole('cell', { name: '0' })).toBeInTheDocument();
  });

  it('shows the jersey number while the game is still live', async () => {
    const user = userEvent.setup();
    renderPlayed(liveState);

    // The away side, to cover the chip switch as well as the live state.
    await user.click(await screen.findByRole('button', { name: 'NYK' }));

    const row = screen.getByRole('row', { name: /J\. Brunson/ });
    expect(within(row).getByRole('cell', { name: '11' })).toBeInTheDocument();
  });

  /** A two-digit leading zero is why the field is a string and not a number. */
  it('keeps a jersey the source pads, rather than normalizing it to a number', async () => {
    renderPlayed(finalState, {
      away: [],
      home: [
        aStatLine({ playerId: 'kuminga', name: 'Jonathan Kuminga', jerseyNumber: '00' }),
      ],
    });

    await screen.findByRole('link', { name: 'J. Kuminga' });
    const row = screen.getByRole('row', { name: /J\. Kuminga/ });

    expect(within(row).getByRole('cell', { name: '00' })).toBeInTheDocument();
  });

  it('leaves the jersey cell empty when the source has no number', async () => {
    renderPlayed(finalState, {
      away: [],
      home: [aStatLine({ jerseyNumber: '' })],
    });

    await screen.findByRole('link', { name: 'J. Tatum' });
    const row = screen.getByRole('row', { name: /J\. Tatum/ });

    // Empty, not a dash: a missing jersey is nothing to report, unlike a
    // missing stat, which the roster dashes out.
    expect(within(row).getAllByRole('cell')[0]).toBeEmptyDOMElement();
  });
});

describe('BoxScoreTab player ratings', () => {
  /** A line that rates below 6.0 — see playerRating.test.ts for the maths. */
  const poor = {
    minutes: 20,
    points: 4,
    rebounds: 2,
    assists: 1,
    fieldGoalsMade: 1,
    fieldGoalsAttempted: 8,
    freeThrowsMade: 2,
    freeThrowsAttempted: 4,
    steals: 0,
    blocks: 0,
    turnovers: 3,
  };

  function renderRatings(boxScore: GameDetail['boxScore'], state = finalState) {
    return renderWithProviders(<GameDetailPage />, {
      path: '/game/:gameId',
      route: '/game/g1?tab=boxscore',
      provider: stubProvider({
        getGame: () => Promise.resolve(aGameDetail({ id: 'g1', state, boxScore })),
      }),
    });
  }

  /** The badge inside a player's row, whatever band it falls in. */
  function badgeFor(player: RegExp) {
    return within(screen.getByRole('row', { name: player })).getByText(/^\d+\.\d$/);
  }

  it('rates every player in the table', async () => {
    renderRatings({
      away: [],
      home: [
        aStatLine({ playerId: 'tatum', name: 'Jayson Tatum' }),
        aStatLine({ playerId: 'kornet', name: 'Luke Kornet', ...poor }),
      ],
    });

    await screen.findByRole('link', { name: 'J. Tatum' });

    expect(badgeFor(/J\. Tatum/)).toHaveTextContent('9.0');
    expect(badgeFor(/L\. Kornet/)).toHaveTextContent('3.7');
  });

  it('colours a rating under 6.0 differently from the best in the game', async () => {
    renderRatings({
      away: [],
      home: [
        aStatLine({ playerId: 'tatum', name: 'Jayson Tatum' }),
        aStatLine({ playerId: 'kornet', name: 'Luke Kornet', ...poor }),
      ],
    });

    await screen.findByRole('link', { name: 'J. Tatum' });

    expect(badgeFor(/L\. Kornet/)).toHaveClass('rating--below');
    // Tatum is the only player who can be best here, so he takes the star
    // band rather than the plain one.
    expect(badgeFor(/J\. Tatum/)).toHaveClass('rating--best');
  });

  it('keeps a par rating in the middle band when someone else is best', async () => {
    renderRatings({
      away: [],
      home: [
        aStatLine({ playerId: 'tatum', name: 'Jayson Tatum', points: 44, rebounds: 14 }),
        aStatLine({ playerId: 'white', name: 'Derrick White', points: 15 }),
      ],
    });

    await screen.findByRole('link', { name: 'D. White' });

    expect(badgeFor(/D\. White/)).toHaveClass('rating--par');
  });

  /**
   * The table shows one side at a time, so a star picked per team would award
   * two of them in the same game.
   */
  it('stars the best player in the game even when they are the away side', async () => {
    const user = userEvent.setup();
    renderRatings({
      away: [aStatLine({ playerId: 'brunson', name: 'Jalen Brunson', points: 45 })],
      home: [aStatLine({ playerId: 'tatum', name: 'Jayson Tatum' })],
    });

    await screen.findByRole('link', { name: 'J. Tatum' });

    // Nobody on the home side is player of the game.
    expect(badgeFor(/J\. Tatum/)).not.toHaveClass('rating--best');
    expect(screen.queryByText('Player of the game')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'NYK' }));

    expect(badgeFor(/J\. Brunson/)).toHaveClass('rating--best');
    expect(screen.getByText('Player of the game')).toBeInTheDocument();
  });

  it('dashes a player who has not been on long enough to rate', async () => {
    renderRatings({
      away: [],
      home: [
        aStatLine({ playerId: 'tatum', name: 'Jayson Tatum' }),
        aStatLine({ playerId: 'cameo', name: 'Baylor Scheierman', minutes: 3 }),
      ],
    });

    await screen.findByRole('link', { name: 'B. Scheierman' });
    const row = screen.getByRole('row', { name: /B\. Scheierman/ });

    expect(within(row).getByText('Not enough minutes to rate')).toBeInTheDocument();
    expect(within(row).queryByText(/^\d+\.\d$/)).not.toBeInTheDocument();
  });

  it('never stars a player too brief to rate, however well they played', async () => {
    renderRatings({
      away: [],
      home: [
        aStatLine({ playerId: 'starter', name: 'Jayson Tatum' }),
        aStatLine({
          playerId: 'cameo',
          name: 'Baylor Scheierman',
          minutes: 2,
          points: 9,
          fieldGoalsMade: 3,
          fieldGoalsAttempted: 3,
        }),
      ],
    });

    await screen.findByRole('link', { name: 'B. Scheierman' });

    expect(badgeFor(/J\. Tatum/)).toHaveClass('rating--best');
  });

  it('rates a game that is still being played', async () => {
    renderRatings(
      { away: [], home: [aStatLine({ playerId: 'tatum', name: 'Jayson Tatum' })] },
      liveState,
    );

    await screen.findByRole('link', { name: 'J. Tatum' });

    expect(badgeFor(/J\. Tatum/)).toHaveTextContent('9.0');
  });
});

describe('the rating explainer', () => {
  function renderExplainer() {
    return renderWithProviders(<GameDetailPage />, {
      path: '/game/:gameId',
      route: '/game/g1?tab=boxscore',
      provider: stubProvider({
        getGame: () => Promise.resolve(aGameDetail({ id: 'g1', state: finalState })),
      }),
    });
  }

  const trigger = () =>
    screen.getByRole('button', { name: /How ratings are calculated/ });

  it('stays out of the way until it is asked for', async () => {
    renderExplainer();

    await screen.findByRole('link', { name: 'J. Tatum' });

    expect(trigger()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('explains the formula and the bands when opened', async () => {
    const user = userEvent.setup();
    renderExplainer();

    await screen.findByRole('link', { name: 'J. Tatum' });
    await user.click(trigger());

    const panel = screen.getByRole('dialog', { name: 'How ratings work' });

    expect(trigger()).toHaveAttribute('aria-expanded', 'true');
    expect(panel).toHaveTextContent('Game Score');
    expect(panel).toHaveTextContent('judged against the minutes played');
    // The floor is stated rather than left for a user to infer from a dash.
    expect(panel).toHaveTextContent('Under 5 minutes');
    expect(panel).toHaveTextContent('Below 6.0');
    expect(panel).toHaveTextContent('player of the game');
  });

  it('closes on Escape and hands focus back to the header', async () => {
    const user = userEvent.setup();
    renderExplainer();

    await screen.findByRole('link', { name: 'J. Tatum' });
    await user.click(trigger());
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
  });

  it('closes on a press outside it', async () => {
    const user = userEvent.setup();
    renderExplainer();

    await screen.findByRole('link', { name: 'J. Tatum' });
    await user.click(trigger());
    await user.click(screen.getByRole('button', { name: 'NYK' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('can be dismissed with the same control that opened it', async () => {
    const user = userEvent.setup();
    renderExplainer();

    await screen.findByRole('link', { name: 'J. Tatum' });
    await user.click(trigger());
    await user.click(trigger());

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
