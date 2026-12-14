import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastScope, useToast } from './Toast';

/** A short duration, so auto-dismiss is tested without waiting five seconds. */
const DURATION = 50;

function Harness({ undoable = true }: { undoable?: boolean } = {}) {
  const { show } = useToast();
  const undone = vi.fn();

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          show({
            message: 'Removed Boston Celtics from Following',
            ...(undoable ? { action: { label: 'Undo', onAction: undone } } : {}),
          });
        }}
      >
        Raise
      </button>
      <button
        type="button"
        onClick={() => {
          show({ message: 'Added Boston Celtics to Following' });
        }}
      >
        Raise plain
      </button>
    </div>
  );
}

function renderToast(ui: React.ReactElement, durationMs = DURATION) {
  return render(<ToastScope durationMs={durationMs}>{ui}</ToastScope>);
}

describe('Toast', () => {
  it('says nothing until something raises one', () => {
    renderToast(<Harness />);

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('keeps the live region mounted while it is empty', () => {
    // A region that appears at the same moment as its text is often not
    // announced at all — the assistive tech has to be watching it already.
    renderToast(<Harness />);

    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('announces the message through the live region', async () => {
    const user = userEvent.setup();
    renderToast(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Raise' }));

    expect(screen.getByRole('status')).toHaveTextContent(
      'Removed Boston Celtics from Following',
    );
  });

  it('offers Undo and a dismiss on a reversible action', async () => {
    const user = userEvent.setup();
    renderToast(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Raise' }));

    expect(screen.getByRole('button', { name: 'Undo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dismiss' })).toBeInTheDocument();
  });

  it('offers no Undo where there is nothing to undo', async () => {
    const user = userEvent.setup();
    renderToast(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Raise plain' }));

    expect(screen.getByRole('status')).toHaveTextContent('Added Boston Celtics');
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  it('runs the action and clears itself when Undo is pressed', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();

    function UndoHarness() {
      const { show } = useToast();
      return (
        <button
          type="button"
          onClick={() => {
            show({ message: 'Removed', action: { label: 'Undo', onAction } });
          }}
        >
          Raise
        </button>
      );
    }

    renderToast(<UndoHarness />);
    await user.click(screen.getByRole('button', { name: 'Raise' }));
    await user.click(screen.getByRole('button', { name: 'Undo' }));

    expect(onAction).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('clears on the dismiss control', async () => {
    const user = userEvent.setup();
    renderToast(<Harness />);

    await user.click(screen.getByRole('button', { name: 'Raise' }));
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('clears itself after its duration', () => {
    // fireEvent rather than userEvent: userEvent schedules its own work on
    // the timers we are faking, and the two deadlock.
    vi.useFakeTimers();
    try {
      renderToast(<Harness />, 5000);

      fireEvent.click(screen.getByRole('button', { name: 'Raise' }));
      expect(screen.getByRole('status')).toHaveTextContent('Removed');

      act(() => {
        vi.advanceTimersByTime(4999);
      });
      expect(screen.getByRole('status')).toHaveTextContent('Removed');

      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
    } finally {
      vi.useRealTimers();
    }
  });

  it('restarts the clock when a second toast replaces the first', () => {
    // Otherwise a quick follow-then-unfollow leaves a message that vanishes
    // part-way through being read.
    vi.useFakeTimers();
    try {
      renderToast(<Harness />, 5000);

      fireEvent.click(screen.getByRole('button', { name: 'Raise' }));
      act(() => {
        vi.advanceTimersByTime(4000);
      });

      fireEvent.click(screen.getByRole('button', { name: 'Raise plain' }));
      act(() => {
        vi.advanceTimersByTime(4000);
      });

      // 8s since the first, but only 4s since the one on screen.
      expect(screen.getByRole('status')).toHaveTextContent('Added Boston Celtics');
    } finally {
      vi.useRealTimers();
    }
  });

  it('refuses to be used outside a scope', () => {
    function Orphan() {
      useToast();
      return null;
    }

    expect(() => render(<Orphan />)).toThrow(/ToastScope/);
  });
});
