import { Link } from 'react-router-dom';
import { onTeamColor } from '../../lib/color';
import { calculateStreak } from '../../lib/teamForm';
import type { Team, TeamScheduleEntry } from '../../data/types';
import { FollowButton } from './FollowButton';
import { ordinal } from './format';

const CONFERENCE_LABEL = { east: 'East', west: 'West' } as const;

interface TeamHeaderProps {
  team: Team;
  /**
   * The streak is derived from these rather than carried on `Team`, so the
   * chip and the Form panel below it are reading the same games.
   */
  schedule: TeamScheduleEntry[];
}

export function TeamHeader({ team, schedule }: TeamHeaderProps) {
  const streak = calculateStreak(schedule);
  const rank = team.conferenceRank;

  return (
    <header
      className={`team-header team-header--on-${onTeamColor(team.color)}`}
      style={{ backgroundColor: team.color }}
    >
      <div className="team-header__bar">
        <Link to="/leagues" className="team-header__back" aria-label="Back to standings">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
        </Link>
        <FollowButton team={team} />
      </div>

      <div className="team-header__identity">
        <span className="team-header__crest" aria-hidden="true">
          {team.abbreviation}
        </span>
        <div className="team-header__naming">
          <h1 className="team-header__name">{team.displayName}</h1>
          <ul className="team-header__chips">
            {team.record ? (
              <li className="team-chip">
                <span className="visually-hidden">Record </span>
                {team.record}
              </li>
            ) : null}
            {rank === undefined ? null : (
              <li>
                {/* The one chip that goes somewhere: the standings it claims. */}
                <Link className="team-chip team-chip--link" to="/leagues">
                  {ordinal(rank)} in {CONFERENCE_LABEL[team.conference]}
                </Link>
              </li>
            )}
            {streak ? (
              <li className="team-chip">
                <span className="visually-hidden">
                  {streak.startsWith('W') ? 'Won' : 'Lost'} last{' '}
                </span>
                {streak}
              </li>
            ) : null}
          </ul>
        </div>
      </div>
    </header>
  );
}
