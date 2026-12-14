import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toFormResults, type FormResult } from '../../lib/teamForm';
import type { TeamScheduleEntry } from '../../data/types';
import { formatMargin } from './format';

const DEFAULT_SHOWN = 5;

function FormRow({ result }: { result: FormResult }) {
  const won = result.result === 'win';

  return (
    <li className="form-row">
      <Link to={`/game/${result.gameId}`} className="form-row__link">
        <span className={`form-row__badge form-row__badge--${won ? 'win' : 'loss'}`}>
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
        <span className={`form-row__margin form-row__margin--${won ? 'win' : 'loss'}`}>
          {formatMargin(result.margin)}
        </span>
      </Link>
    </li>
  );
}

/**
 * Last five results, expandable to the whole season.
 *
 * The heading changes with the control, so a screen reader that has just
 * heard "Show all" is then told what it is looking at rather than having to
 * infer it from a list that silently grew.
 */
export function FormList({ schedule }: { schedule: TeamScheduleEntry[] }) {
  const [expanded, setExpanded] = useState(false);
  const results = toFormResults(schedule);

  if (results.length === 0) {
    return (
      <section className="panel">
        <h2 className="panel__title">Form</h2>
        <p className="panel__empty">No games played yet this season.</p>
      </section>
    );
  }

  const canExpand = results.length > DEFAULT_SHOWN;
  const shown = expanded ? results : results.slice(0, DEFAULT_SHOWN);

  return (
    <section className="panel">
      <div className="panel__head">
        <h2 className="panel__title">
          Form
          <span className="panel__title-muted"> · {expanded ? 'season' : 'last 5'}</span>
        </h2>
        {canExpand ? (
          <button
            type="button"
            className="panel__action"
            onClick={() => {
              setExpanded((open) => !open);
            }}
          >
            {expanded ? 'Show last 5' : 'Show all'}
          </button>
        ) : null}
      </div>

      <ul className="form-list">
        {shown.map((result) => (
          <FormRow key={result.gameId} result={result} />
        ))}
      </ul>
    </section>
  );
}
