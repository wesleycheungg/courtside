import { toFormResults } from '../../lib/teamForm';
import type { TeamScheduleEntry } from '../../data/types';
import { formatMargin, summarizeTrend } from './format';

/**
 * Past this many games the bars get too thin to read on a phone, so the
 * chart scrolls sideways instead of squeezing. Seven games fit; eighty-two
 * at four pixels each would not be a chart.
 */
const SCROLL_AFTER = 20;

export function SeasonTrend({ schedule }: { schedule: TeamScheduleEntry[] }) {
  // Oldest first: a season reads left to right, unlike the form list.
  const results = [...toFormResults(schedule)].reverse();
  const margins = results.map((result) => ({
    margin: result.margin,
    opponent: result.opponent.abbreviation,
  }));

  if (results.length === 0) return null;

  const peak = Math.max(...results.map((result) => Math.abs(result.margin)), 1);

  return (
    <section className="panel">
      <div className="panel__head">
        <h2 className="panel__title">Season trend</h2>
        <p className="panel__note">Point margin by game</p>
      </div>

      {/* The chart is decoration over this sentence, not a replacement. */}
      <p className="visually-hidden">{summarizeTrend(margins)}</p>

      <div
        className={`trend__scroll${results.length > SCROLL_AFTER ? ' trend__scroll--wide' : ''}`}
      >
        <ul className="trend" aria-hidden="true">
          {results.map((result) => {
            const won = result.margin > 0;
            const height = `${String(Math.max(8, (Math.abs(result.margin) / peak) * 100))}%`;

            return (
              <li className="trend__col" key={result.gameId}>
                <div className="trend__half trend__half--up">
                  {won ? (
                    <>
                      <span className="trend__value">{formatMargin(result.margin)}</span>
                      <span className="trend__bar trend__bar--win" style={{ height }} />
                    </>
                  ) : null}
                </div>
                <div className="trend__half trend__half--down">
                  {won ? null : (
                    <>
                      <span className="trend__bar trend__bar--loss" style={{ height }} />
                      <span className="trend__value">{formatMargin(result.margin)}</span>
                    </>
                  )}
                </div>
                <span className="trend__label">
                  {result.isHome ? '' : '@'}
                  {result.opponent.abbreviation}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
