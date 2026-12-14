import { useFavorites } from '../../data/favorites/FavoritesContext';
import { useToast } from '../../components/Toast';
import type { Team } from '../../data/types';

function Star({ filled }: { filled: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m12 3 2.6 5.6 6.4.8-4.7 4.3 1.2 6.3-5.5-3-5.5 3 1.2-6.3L3 9.4l6.4-.8Z" />
    </svg>
  );
}

/**
 * Follow / Following, on the team-coloured header.
 *
 * `aria-pressed` carries the state rather than the label alone, so the
 * control reads as a toggle rather than as two different buttons. The star
 * is filled only when following — colour is never the only signal.
 */
export function FollowButton({ team }: { team: Team }) {
  const { isFollowing, follow, unfollow } = useFavorites();
  const { show } = useToast();
  const following = isFollowing(team.id);

  function toggle() {
    if (following) {
      unfollow(team.id);
      show({
        message: `Removed ${team.displayName} from Following`,
        // Unfollowing is the destructive half, and the one a mis-tap on a
        // small control actually costs something.
        action: { label: 'Undo', onAction: () => follow(team.id) },
      });
      return;
    }

    follow(team.id);
    show({ message: `Added ${team.displayName} to Following` });
  }

  return (
    <button
      type="button"
      className={`follow-button${following ? ' follow-button--on' : ''}`}
      aria-pressed={following}
      onClick={toggle}
    >
      <Star filled={following} />
      {following ? 'Following' : 'Follow'}
    </button>
  );
}
