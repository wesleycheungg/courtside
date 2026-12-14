import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import './Toast.css';

/** How long a toast stays before clearing itself. */
export const TOAST_DURATION_MS = 5000;

export interface ToastAction {
  label: string;
  onAction: () => void;
}

export interface ToastRequest {
  message: string;
  /** Offered where the action is reversible; omitted where it is not. */
  action?: ToastAction;
}

interface ActiveToast extends ToastRequest {
  /** Changes on every show, so repeating the same message re-announces it. */
  id: number;
}

interface ToastApi {
  show: (toast: ToastRequest) => void;
  dismiss: () => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export interface ToastScopeProps {
  children: ReactNode;
  /**
   * Overridden in tests. Real timers in a component test mean either a real
   * five-second wait or a fake-timer setup that fights user-event.
   */
  durationMs?: number;
}

/**
 * One toast at a time, held at the app root.
 *
 * A single slot rather than a queue: the only thing that raises one is
 * following or unfollowing, and a stack of "Removed X" messages would be
 * noise. A second toast replaces the first, which also restarts the clock,
 * so a quick sequence of taps does not leave a message that vanishes
 * mid-read.
 */
export function ToastScope({
  children,
  durationMs = TOAST_DURATION_MS,
}: ToastScopeProps) {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const nextId = useRef(0);

  const dismiss = useCallback(() => {
    setToast(null);
  }, []);

  const show = useCallback((request: ToastRequest) => {
    nextId.current += 1;
    setToast({ ...request, id: nextId.current });
  }, []);

  // Keyed on the id rather than the object, so the timer restarts when a new
  // toast replaces one still on screen.
  const toastId = toast?.id;
  useEffect(() => {
    if (toastId === undefined) return;

    const timer = setTimeout(() => {
      setToast(null);
    }, durationMs);
    return () => {
      clearTimeout(timer);
    };
  }, [toastId, durationMs]);

  const api = useMemo(() => ({ show, dismiss }), [show, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastHost toast={toast} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function ToastHost({
  toast,
  onDismiss,
}: {
  toast: ActiveToast | null;
  onDismiss: () => void;
}) {
  return (
    /*
     * The live region is always in the DOM, empty when there is nothing to
     * say. A region that appears at the same moment as its text is often
     * not announced at all — the assistive tech has to be watching it
     * already.
     */
    <div className="toast-host" role="status" aria-live="polite">
      {toast ? (
        <div className="toast" key={toast.id}>
          <p className="toast__message">{toast.message}</p>
          {toast.action ? (
            <button
              type="button"
              className="toast__action"
              onClick={() => {
                toast.action?.onAction();
                onDismiss();
              }}
            >
              {toast.action.label}
            </button>
          ) : null}
          <button
            type="button"
            className="toast__dismiss"
            onClick={onDismiss}
            aria-label="Dismiss"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      ) : null}
    </div>
  );
}

// A context plus its hook is the idiomatic pairing; splitting them across two
// files to satisfy fast-refresh would be worse than the warning.
// eslint-disable-next-line react-refresh/only-export-components
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) {
    throw new Error('useToast must be used inside a ToastScope');
  }
  return api;
}
