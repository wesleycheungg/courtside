import type { Injury, InjuryStatus } from '../../data/types';

const STATUS_CLASS: Record<InjuryStatus, string> = {
  out: 'injury__status--out',
  questionable: 'injury__status--questionable',
  probable: 'injury__status--probable',
  unknown: 'injury__status--unknown',
};

export function InjuryReport({ injuries }: { injuries: Injury[] }) {
  return (
    <section className="panel">
      <h2 className="panel__title">Injury report</h2>

      {injuries.length === 0 ? (
        // The common case, not an error: most teams have nobody out, and
        // ESPN says so by omitting the team entirely.
        <p className="panel__empty">No reported injuries.</p>
      ) : (
        <ul className="injuries">
          {injuries.map((injury) => (
            <li className="injury" key={`${injury.playerName}-${injury.injury}`}>
              <div className="injury__who">
                {/* No link: the source carries no player id. */}
                <p className="injury__name">{injury.playerName}</p>
                <p className="injury__detail">
                  {[injury.injury, injury.note].filter(Boolean).join(' · ')}
                </p>
              </div>
              <span className={`injury__status ${STATUS_CLASS[injury.status]}`}>
                {injury.statusLabel}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
