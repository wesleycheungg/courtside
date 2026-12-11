import { Link, useParams, useSearchParams } from 'react-router-dom';
import { LoadingState, Skeleton } from '../../components/Skeleton';
import { useClock } from '../../data/ProviderContext';
import { FormList } from './FormList';
import { InjuryReport } from './InjuryReport';
import { NewsTab } from './NewsTab';
import { RosterTab } from './RosterTab';
import { ScheduleTab } from './ScheduleTab';
import { SeasonTrend } from './SeasonTrend';
import { StandingsSnippet } from './StandingsSnippet';
import { StatsTab } from './StatsTab';
import { TabState } from './TabState';
import { TeamHeader } from './TeamHeader';
import { TeamLeaders } from './TeamLeaders';
import {
  useStandingsForTeam,
  useTeam,
  useTeamInjuries,
  useTeamNews,
  useTeamRoster,
  useTeamSchedule,
  useTeamStats,
} from './useTeam';
import './TeamPage.css';

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'roster', label: 'Roster' },
  { id: 'stats', label: 'Stats' },
  { id: 'news', label: 'News' },
] as const;

type TabId = (typeof TABS)[number]['id'];

function isTabId(value: string | null): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

export function TeamPage() {
  const { teamId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const now = useClock().now();

  const tabParam = params.get('tab');
  const activeTab: TabId = isTabId(tabParam) ? tabParam : 'overview';

  const team = useTeam(teamId);
  // The header needs the schedule for its streak chip, so this is the one
  // query that is not gated on a tab.
  const schedule = useTeamSchedule(teamId);

  const isOverview = activeTab === 'overview';
  const roster = useTeamRoster(teamId, {
    enabled: isOverview || activeTab === 'roster',
  });
  const standings = useStandingsForTeam({ enabled: isOverview });
  const injuries = useTeamInjuries(teamId, { enabled: isOverview });
  const stats = useTeamStats(teamId, { enabled: activeTab === 'stats' });
  const news = useTeamNews(teamId, { enabled: activeTab === 'news' });

  function selectTab(tab: TabId) {
    const next = new URLSearchParams(params);
    // Overview is the default, so it stays out of the URL.
    if (tab === 'overview') next.delete('tab');
    else next.set('tab', tab);
    setParams(next, { replace: true });
  }

  if (team.isPending) {
    return (
      <LoadingState label="Loading team" className="team-skeleton">
        <Skeleton className="team-skeleton__header" />
        <Skeleton className="team-skeleton__row" />
        <Skeleton className="team-skeleton__row" />
        <Skeleton className="team-skeleton__row" />
      </LoadingState>
    );
  }

  if (team.isError) {
    return (
      <div className="team-page__failure">
        <p className="panel__empty" role="alert">
          Could not load this team. {team.error.message}
        </p>
        <p className="team-page__back-link">
          <Link to="/leagues">Back to standings</Link>
        </p>
      </div>
    );
  }

  return (
    <article className="team-page">
      <TeamHeader team={team.data} schedule={schedule.data ?? []} />

      <div className="team-page__tabs" role="tablist" aria-label="Team sections">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`team-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`team-panel-${tab.id}`}
            className={`team-page__tab${
              activeTab === tab.id ? ' team-page__tab--active' : ''
            }`}
            onClick={() => {
              selectTab(tab.id);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        className="team-page__panel"
        role="tabpanel"
        id={`team-panel-${activeTab}`}
        aria-labelledby={`team-tab-${activeTab}`}
      >
        {activeTab === 'overview' && (
          <>
            <TabState query={schedule} label="the schedule">
              {(entries) => (
                <>
                  <FormList schedule={entries} />
                  <SeasonTrend schedule={entries} />
                </>
              )}
            </TabState>
            <TabState query={roster} label="team leaders">
              {(entries) => <TeamLeaders roster={entries} />}
            </TabState>
            <TabState query={standings} label="the standings">
              {(conferences) => (
                <StandingsSnippet team={team.data} conferences={conferences} />
              )}
            </TabState>
            <TabState query={injuries} label="the injury report">
              {(entries) => <InjuryReport injuries={entries} />}
            </TabState>
          </>
        )}

        {activeTab === 'schedule' && (
          <TabState
            query={schedule}
            label="the schedule"
            isEmpty={(entries) => entries.length === 0}
            empty="No games scheduled."
          >
            {(entries) => <ScheduleTab schedule={entries} />}
          </TabState>
        )}

        {activeTab === 'roster' && (
          <TabState
            query={roster}
            label="the roster"
            isEmpty={(entries) => entries.length === 0}
            empty="No roster available for this team."
          >
            {(entries) => <RosterTab roster={entries} />}
          </TabState>
        )}

        {activeTab === 'stats' && (
          <TabState
            query={stats}
            label="season stats"
            isEmpty={(entries) => entries.length === 0}
            empty="No season stats yet."
          >
            {(entries) => <StatsTab stats={entries} />}
          </TabState>
        )}

        {activeTab === 'news' && (
          <TabState
            query={news}
            label="news"
            isEmpty={(entries) => entries.length === 0}
            empty="No recent news for this team."
          >
            {(entries) => <NewsTab items={entries} now={now} />}
          </TabState>
        )}
      </div>
    </article>
  );
}
