import { ratingTone } from './playerRating';
import './RatingBadge.css';

/** Filled star, so it reads at 12px where an outline would not. */
function Star() {
  return (
    <svg
      width={10}
      height={10}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden={true}
      focusable={false}
      className="rating__star"
    >
      <path d="M12 2.5l2.9 6.1 6.6.9-4.8 4.7 1.2 6.6-5.9-3.2-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z" />
    </svg>
  );
}

interface RatingBadgeProps {
  rating: number;
  isPlayerOfTheGame: boolean;
}

/**
 * The 1–10 pill.
 *
 * The number carries the meaning, so the band colour is decoration that
 * repeats it — nothing here depends on a user being able to tell teal from
 * green. Player of the Game is the exception: colour and a star are all it has
 * visually, so it also says so in text only a screen reader reads.
 */
export function RatingBadge({ rating, isPlayerOfTheGame }: RatingBadgeProps) {
  const tone = ratingTone(rating, isPlayerOfTheGame);

  return (
    <span className={`rating rating--${tone}`}>
      {isPlayerOfTheGame && <Star />}
      {rating.toFixed(1)}
      {isPlayerOfTheGame && <span className="visually-hidden">Player of the game</span>}
    </span>
  );
}

/**
 * What a player too briefly on the floor to rate gets instead. A dash rather
 * than a blank: the column was not skipped, the number just is not meaningful
 * yet, which is the same distinction the pre-game roster draws.
 */
export function RatingPending() {
  return (
    <>
      <span aria-hidden={true}>—</span>
      <span className="visually-hidden">Not enough minutes to rate</span>
    </>
  );
}
