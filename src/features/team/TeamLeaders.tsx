import { Link } from 'react-router-dom';
import type { RosterEntry } from '../../data/types';
import { pickTeamLeaders } from '../../data/roster';
import { abbreviateName, initialsOf } from './format';

const STAT_LABEL = {
  points: 'Points',
  rebounds: 'Rebounds',
  assists: 'Assists',
} as const;

export function TeamLeaders({ roster }: { roster: RosterEntry[] }) {
  const leaders = pickTeamLeaders(roster);
  if (leaders.length === 0) return null;

  return (
    <section className="panel">
      <h2 className="panel__title">Team leaders</h2>
      <ul className="team-leaders">
        {leaders.map((leader) => (
          <li className="team-leaders__card" key={leader.stat}>
            <Link to={`/player/${leader.playerId}`} className="team-leaders__link">
              <span className="team-leaders__stat">{STAT_LABEL[leader.stat]}</span>
              <span className="team-leaders__crest" aria-hidden="true">
                {initialsOf(leader.name)}
              </span>
              <span className="team-leaders__name">{abbreviateName(leader.name)}</span>
              <span className="team-leaders__value">{leader.value.toFixed(1)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
