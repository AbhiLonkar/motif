import * as React from "react";
import { toast, type ToastId, type ToastOptions } from "./toast-store";

export type ToastUndoOptions = Omit<ToastOptions, "action"> & {
  /** Revert the optimistic change. */
  onUndo: () => void;
  /** The toast closed without Undo (timer, ×, swipe, Escape): make the change final. */
  onCommit?: () => void;
  /** Default "Undo". */
  undoLabel?: React.ReactNode;
};

/**
 * A toast with an Undo action. Exactly one of `onUndo` / `onCommit` runs, once. Defaults to a
 * 6 s duration so there is time to react (timers pause on hover / focus).
 */
export function toastUndo(
  message: React.ReactNode,
  { onUndo, onCommit, undoLabel = "Undo", duration = 6000, ...options }: ToastUndoOptions,
): ToastId {
  let settled = false;
  const settle = (undo: boolean) => {
    if (settled) return;
    settled = true;
    if (undo) onUndo();
    else onCommit?.();
  };
  return toast(message, {
    duration,
    ...options,
    action: { label: undoLabel, onClick: () => settle(true) },
    onDismiss: (t) => {
      options.onDismiss?.(t);
      settle(false);
    },
    onAutoClose: (t) => {
      options.onAutoClose?.(t);
      settle(false);
    },
  });
}

export interface UseUndoableListOptions<T> {
  /** Toast text for a removed item, e.g. (file) => `Deleted ${file.name}`. */
  message: (item: T) => React.ReactNode;
  /**
   * Persist the deletion once the Undo window has passed. If it rejects, the item is put back
   * and an error toast is shown.
   */
  onCommit?: (item: T) => unknown;
  /** Error toast text. Default "Couldn't delete. It was restored." */
  errorMessage?: (item: T, error: unknown) => React.ReactNode;
  toastOptions?: Omit<ToastUndoOptions, "onUndo" | "onCommit">;
}

/**
 * Optimistic delete with Undo: `remove(item)` takes it out of the list at once and shows an
 * Undo toast. Undo puts it back at its original position; otherwise `onCommit` runs, and a
 * failed commit restores it with an error toast.
 */
export function useUndoableList<T>(
  initial: T[] | (() => T[]),
  { message, onCommit, errorMessage, toastOptions }: UseUndoableListOptions<T>,
) {
  const [items, setItems] = React.useState<T[]>(initial);
  const latest = React.useRef({ message, onCommit, errorMessage, toastOptions });
  const itemsRef = React.useRef(items);
  React.useEffect(() => {
    latest.current = { message, onCommit, errorMessage, toastOptions };
    itemsRef.current = items;
  });

  const remove = React.useCallback((item: T) => {
    const index = itemsRef.current.indexOf(item);
    setItems((current) => current.filter((i) => i !== item));
    const restore = () =>
      setItems((current) => {
        if (current.includes(item)) return current;
        const next = [...current];
        next.splice(Math.min(Math.max(index, 0), next.length), 0, item);
        return next;
      });
    const options = latest.current;
    return toastUndo(options.message(item), {
      ...options.toastOptions,
      onUndo: restore,
      onCommit: () => {
        const commit = latest.current.onCommit;
        if (!commit) return;
        void Promise.resolve()
          .then(() => commit(item))
          .catch((error: unknown) => {
            restore();
            toast.error(
              latest.current.errorMessage?.(item, error) ?? "Couldn't delete. It was restored.",
            );
          });
      },
    });
  }, []);

  return { items, setItems, remove };
}
