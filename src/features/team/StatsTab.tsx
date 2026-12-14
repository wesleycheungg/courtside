import { rankFill } from '../../lib/statRank';
import { ordinal } from './format';
import type { TeamStatLine } from '../../data/types';

/**
 * Season measures with their standing in the league.
 *
 * The bar is filled by rank rather than by value, so a reader compares the
 * team to the league rather than to an arbitrary maximum — and because rank
 * already accounts for direction, a fuller bar is better in every row even
 * though a lower defensive rating earns it.
 */
export function StatsTab({ stats }: { stats: TeamStatLine[] }) {
  return (
    <section className="panel">
      <h2 className="panel__title">Season stats</h2>
      <ul className="season-stats">
        {stats.map((stat) => (
          <li className="season-stat" key={stat.label}>
            <span className="season-stat__label">{stat.label}</span>
            <span className="season-stat__value">{stat.value}</span>
            <span className="season-stat__rank">
              {ordinal(stat.rank)}
              <span className="visually-hidden"> of {stat.outOf} in the league</span>
            </span>
            <span className="season-stat__track">
              <span
                className="season-stat__fill"
                style={{ width: `${String(rankFill(stat.rank, stat.outOf) * 100)}%` }}
              />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
