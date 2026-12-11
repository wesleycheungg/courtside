import { Link } from 'react-router-dom';
import { formatTipoff } from '../../lib/date';
import { toFormResults } from '../../lib/teamForm';
import type { TeamScheduleEntry } from '../../data/types';
import { formatMargin } from './format';

function dayLabel(startsAt: string): string {
  return new Date(startsAt).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function Upcoming({ entries }: { entries: TeamScheduleEntry[] }) {
  if (entries.length === 0) return null;

  return (
    <section className="panel">
      <h2 className="panel__title">Upcoming</h2>
      <ul className="fixtures">
        {entries.map((entry) => {
          const live = entry.state.status === 'live';

          return (
            <li className="fixture" key={entry.gameId}>
              <Link to={`/game/${entry.gameId}`} className="fixture__link">
                <span className="fixture__date">{dayLabel(entry.startsAt)}</span>
                <span className="fixture__opponent">
                  {entry.isHome ? 'vs' : '@'} {entry.opponent.abbreviation}
                </span>
                <span className="fixture__when">
                  {live ? (
                    <span className="fixture__live">
                      <span className="fixture__live-dot" aria-hidden="true" />
                      Live
                    </span>
                  ) : (
                    formatTipoff(entry.startsAt)
                  )}
                  {entry.broadcast ? (
                    <span className="fixture__tv">{entry.broadcast}</span>
                  ) : null}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Results({ schedule }: { schedule: TeamScheduleEntry[] }) {
  const results = toFormResults(schedule);
  if (results.length === 0) return null;

  return (
    <section className="panel">
      <h2 className="panel__title">Results</h2>
      <ul className="form-list">
        {results.map((result) => {
          const won = result.result === 'win';

          return (
            <li className="form-row" key={result.gameId}>
              <Link to={`/game/${result.gameId}`} className="form-row__link">
                <span
                  className={`form-row__badge form-row__badge--${won ? 'win' : 'loss'}`}
                >
                  {won ? 'W' : 'L'}
                  <span className="visually-hidden">{won ? 'Won' : 'Lost'}</span>
                </span>
                <span className="form-row__opponent">
                  {result.isHome ? 'vs' : '@'} {result.opponent.abbreviation}
                </span>
                <span className="form-row__score">
                  {result.teamScore}
                  <span aria-hidden="true">–</span>
                  <span className="visually-hidden"> to </span>
                  {result.opponentScore}
                </span>
                <span
                  className={`form-row__margin form-row__margin--${won ? 'win' : 'loss'}`}
                >
                  {formatMargin(result.margin)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Fixtures first, then results newest first — what is next matters most. */
export function ScheduleTab({ schedule }: { schedule: TeamScheduleEntry[] }) {
  const upcoming = schedule
    .filter((entry) => entry.state.status !== 'final')
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

  return (
    <>
      <Upcoming entries={upcoming} />
      <Results schedule={schedule} />
    </>
  );
}
