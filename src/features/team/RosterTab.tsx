import { Link } from 'react-router-dom';
import type { RosterEntry } from '../../data/types';
import { abbreviateName } from './format';

export function RosterTab({ roster }: { roster: RosterEntry[] }) {
  return (
    <section className="panel">
      <h2 className="panel__title">Roster</h2>
      <div className="panel__scroll">
        <table className="roster-table">
          <caption className="visually-hidden">
            Players, with number, position, height and age
          </caption>
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Player</th>
              <th scope="col">Pos</th>
              <th scope="col">Ht</th>
              <th scope="col">Age</th>
            </tr>
          </thead>
          <tbody>
            {roster.map((player) => (
              <tr key={player.playerId}>
                {/* Empty rather than dashed where the source has no number:
                    a missing jersey is not a claim about the player. */}
                <td className="roster-table__jersey">{player.jerseyNumber}</td>
                <th scope="row" className="roster-table__name">
                  <Link to={`/player/${player.playerId}`}>
                    {abbreviateName(player.name)}
                  </Link>
                </th>
                <td>{player.position}</td>
                <td className="roster-table__muted">{player.height || '—'}</td>
                <td className="roster-table__muted">{player.age ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
