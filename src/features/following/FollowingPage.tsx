import { Link } from 'react-router-dom';
import { useQueries } from '@tanstack/react-query';
import { Page } from '../../components/Page';
import { TeamLogo } from '../../components/TeamLogo';
import { LoadingState, Skeleton } from '../../components/Skeleton';
import { useDataProvider } from '../../data/ProviderContext';
import { useFavorites } from '../../data/favorites/FavoritesContext';
import type { Team } from '../../data/types';
import './FollowingPage.css';

export function FollowingPage() {
  const { teamIds } = useFavorites();
  const provider = useDataProvider();

  // One query per team, sharing the keys the team page uses, so opening a
  // followed team from here is instant.
  const results = useQueries({
    queries: teamIds.map((teamId) => ({
      queryKey: ['team', teamId],
      queryFn: () => provider.getTeam(teamId),
      staleTime: 5 * 60_000,
    })),
  });

  if (teamIds.length === 0) {
    return (
      <Page title="Following">
        <p className="panel__empty">
          No teams followed yet. Open a team and tap Follow to see it here.
        </p>
      </Page>
    );
  }

  if (results.some((result) => result.isPending)) {
    return (
      <Page title="Following">
        <LoadingState label="Loading followed teams" className="following">
          {teamIds.map((teamId) => (
            <Skeleton key={teamId} className="following__skeleton" />
          ))}
        </LoadingState>
      </Page>
    );
  }

  // A team that fails to load is left out rather than taking the list down;
  // the rest of someone's teams are still worth showing.
  const teams = results
    .map((result) => result.data)
    .filter((team): team is Team => team !== undefined);

  return (
    <Page title="Following">
      <ul className="following">
        {teams.map((team) => (
          <li className="following__item" key={team.id}>
            <Link to={`/team/${team.id}`} className="following__link">
              <TeamLogo abbreviation={team.abbreviation} color={team.color} />
              <span className="following__name">{team.displayName}</span>
              {team.record ? (
                <span className="following__record">{team.record}</span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}
