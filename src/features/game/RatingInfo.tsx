import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { RATING_MINUTES_FLOOR } from './playerRating';

function Panel() {
  return (
    <div className="rating-info__panel" role="dialog" aria-label="How ratings work">
      <p className="rating-info__title">How ratings work</p>

      <p className="rating-info__body">
        Every stat line gets a Game Score, which rewards scoring, rebounds, assists,
        steals and blocks, and charges for missed shots and turnovers.
      </p>

      <code className="rating-info__formula">
        {'PTS + 0.4·FGM − 0.7·FGA\n'}
        {'− 0.4·(FTA − FTM) + 0.5·REB\n'}
        {'+ 0.7·AST + STL + 0.7·BLK − TOV'}
      </code>

      <p className="rating-info__body">
        That score is then judged against the minutes played and placed on a 1.0–10.0
        scale, so a short stint is not punished for being short. An ordinary night is
        about 6.5. Under {RATING_MINUTES_FLOOR} minutes there is too little to go on, and
        the rating shows a dash.
      </p>

      <div className="rating-info__bands">
        <p className="rating-info__band">
          <span
            className="rating-info__swatch rating-info__swatch--below"
            aria-hidden={true}
          />
          Below 6.0 — under par
        </p>
        <p className="rating-info__band">
          <span
            className="rating-info__swatch rating-info__swatch--par"
            aria-hidden={true}
          />
          6.0 and above — par or better
        </p>
        <p className="rating-info__band">
          <span
            className="rating-info__swatch rating-info__swatch--best"
            aria-hidden={true}
          />
          Best in the game — player of the game
        </p>
      </div>
    </div>
  );
}

interface RatingInfoProps {
  /**
   * Receives the column-header trigger, to place inside the RTG `<th>`. A
   * render prop rather than a plain child because trigger and panel cannot be
   * siblings: the trigger belongs in the table header, but the header sits
   * inside `panel__scroll`, and an `overflow-x: auto` box clips both axes — a
   * panel rendered in there would be cut off by the very container that lets
   * the table scroll sideways.
   */
  children: (trigger: ReactNode) => ReactNode;
}

/**
 * The RTG column's explainer. A rating nobody can account for is just a number
 * we are asserting, so the explanation ships beside it rather than living in a
 * docs page.
 *
 * Dismissal follows the date picker: Escape hands focus back to the trigger, a
 * press outside does not, since the press has already moved the user's
 * attention somewhere deliberate.
 */
export function RatingInfo({ children }: RatingInfoProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    function dismiss(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }

    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Escape' || !open) return;

    setOpen(false);
    triggerRef.current?.focus();
  }

  const trigger = (
    <button
      type="button"
      className="rating-info__trigger"
      ref={triggerRef}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={() => setOpen((isOpen) => !isOpen)}
    >
      <abbr title="Player rating">RTG</abbr>
      <span className="rating-info__mark" aria-hidden={true}>
        i
      </span>
      <span className="visually-hidden">How ratings are calculated</span>
    </button>
  );

  return (
    <div className="rating-info" ref={containerRef} onKeyDown={handleKeyDown}>
      {children(trigger)}
      {open && <Panel />}
    </div>
  );
}
