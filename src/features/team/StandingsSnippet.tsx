import { Link } from 'react-router-dom';
import { TeamLogo } from '../../components/TeamLogo';
import { formatGamesBehind } from '../leagues/seeding';
import type { Conference, Standing, Team } from '../../data/types';

/** The team plus this many rows either side of it. */
const NEIGHBOURS = 2;

/**
 * A window onto the conference, centred on the team.
 *
 * Clamped to the ends rather than centred blindly, so the leader shows the
 * rows below it instead of a half-empty table, and the same number of rows
 * appears wherever the team sits.
 */
export function windowAround(standings: Standing[], teamId: string): Standing[] {
  const index = standings.findIndex((row) => row.team.id === teamId);
  if (index === -1) return [];

  const size = NEIGHBOURS * 2;
  const start = Math.max(0, Math.min(index - NEIGHBOURS + 1, standings.length - size));

  return standings.slice(start, start + size);
}

interface StandingsSnippetProps {
  team: Team;
  conferences: Conference[];
}

export function StandingsSnippet({ team, conferences }: StandingsSnippetProps) {
  const conference = conferences.find((entry) => entry.id === team.conference);
  if (!conference) return null;

  const rows = windowAround(conference.standings, team.id);
  if (rows.length === 0) return null;

  return (
    <section className="panel">
      <div className="panel__head">
        <h2 className="panel__title">{conference.name}</h2>
        <Link to="/leagues" className="panel__action panel__action--accent">
          Full table
        </Link>
      </div>

      <table className="snippet">
        <caption className="visually-hidden">
          {conference.name} around {team.displayName}
        </caption>
        <thead>
          <tr>
            <th scope="col">Team</th>
            <th scope="col">W-L</th>
            <th scope="col">GB</th>
            <th scope="col">STRK</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isTeam = row.team.id === team.id;

            return (
              <tr
                key={row.team.id}
                className={isTeam ? 'snippet__row snippet__row--team' : 'snippet__row'}
              >
                <th scope="row" className="snippet__team">
                  <span className="snippet__rank">{row.rank}</span>
                  <TeamLogo abbreviation={row.team.abbreviation} color={row.team.color} />
                  <Link to={`/team/${row.team.id}`} className="snippet__name">
                    {row.team.name}
                  </Link>
                  {/* The highlight is a background; this is what carries it
                      to a reader who cannot see one. */}
                  {isTeam ? <span className="visually-hidden"> — this team</span> : null}
                </th>
                <td>
                  {row.wins}-{row.losses}
                </td>
                <td className="snippet__muted">{formatGamesBehind(row.gamesBehind)}</td>
                <td
                  className={
                    row.streak.startsWith('W') ? 'snippet__win' : 'snippet__loss'
                  }
                >
                  {row.streak}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
