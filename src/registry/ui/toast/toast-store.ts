import { isValidElement, type MouseEvent, type ReactNode } from "react";
import type { MotionValue } from "motion/react";

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

export type ToastType = "default" | "success" | "error" | "warning" | "info" | "loading";
export type ToastId = string;

/** Why a toast closed. `auto` (timer) calls `onAutoClose`; everything else calls `onDismiss`. */
export type ToastCloseReason = "auto" | "dismiss" | "swipe" | "escape" | "close-button" | "action";

export interface ToastButton {
  label: ReactNode;
  /** Runs on click; the toast then closes unless the handler calls `event.preventDefault()`. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
}

/** What renderers (variants, `renderToast`, `toast.custom`) receive. */
export interface ToastRenderApi {
  id: ToastId;
  /** Close it (reason "dismiss"). */
  dismiss: () => void;
  /** 1 → 0 over the remaining time; stops while paused. A motion value: no re-render per frame. */
  progress: MotionValue<number>;
  /** Timers are paused (hover, focus inside the toaster, hidden tab). */
  paused: boolean;
  /** The stack is expanded (hover / focus / `expand`). */
  expanded: boolean;
  /** This is the newest (front) toast. */
  front: boolean;
  /** Auto-closes (finite duration and not loading). */
  timed: boolean;
  /** Reduced motion is on. */
  reduceMotion: boolean;
}

export interface ToastOptions {
  /** Same id = update in place (dedupe): content changes, no enter animation, timer restarts. */
  id?: ToastId;
  description?: ReactNode;
  /** Replaces the type icon; `null` hides it. */
  icon?: ReactNode;
  /** Primary action, e.g. Undo. */
  action?: ToastButton;
  /** Secondary button (closes by default). */
  cancel?: ToastButton;
  /** More buttons after `action` / `cancel`. */
  actions?: ToastButton[];
  /** ms before it closes. `Infinity` = persistent. Default: the Toaster's `duration`. */
  duration?: number;
  /** Announce assertively (`role="alert"`). Errors always are. */
  important?: boolean;
  /** Close button, swipe and Escape. Default true. */
  dismissible?: boolean;
  onDismiss?: (toast: ToastData) => void;
  onAutoClose?: (toast: ToastData) => void;
  /** Target a specific `<Toaster toasterId>`. Default: the global (id-less) Toaster. */
  toasterId?: string;
  className?: string;
  /** Free-form data for custom renderers (avatar URL, progress…). */
  data?: Record<string, unknown>;
}

export interface ToastData extends ToastOptions {
  id: ToastId;
  type: ToastType;
  title: ReactNode;
  /** `toast.custom`: renders this instead of the default content. */
  render?: (api: ToastRenderApi) => ReactNode;
  createdAt: number;
  /** Bumped on every update (restarts the timer, re-announces changed text). */
  version: number;
}

/** Fields `toast.update` can change. */
export type ToastUpdate = Partial<ToastOptions> & { title?: ReactNode; type?: ToastType };

/* -------------------------------------------------------------------------------------------------
 * Store (module-level, SSR-safe: nothing touches the DOM)
 * -----------------------------------------------------------------------------------------------*/

/** Oldest toasts are dropped beyond this, so a runaway loop can't grow memory without bound. */
export const MAX_TOASTS = 100;

const EMPTY: readonly ToastData[] = [];
let toasts: readonly ToastData[] = EMPTY;
const listeners = new Set<() => void>();
let counter = 0;

function emit(next: readonly ToastData[]) {
  toasts = next.length === 0 ? EMPTY : next;
  for (const listener of [...listeners]) listener();
}

/** useSyncExternalStore subscribe. */
export function subscribeToasts(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Current toasts, oldest first (immutable snapshot). */
export function getToasts() {
  return toasts;
}

/** Server snapshot: always empty. */
export function getServerToasts() {
  return EMPTY;
}

function upsert(
  type: ToastType,
  title: ReactNode,
  options: ToastOptions = {},
  render?: ToastData["render"],
): ToastId {
  const id = options.id ?? `toast-${++counter}`;
  const existing = toasts.find((t) => t.id === id);
  if (existing) {
    const next: ToastData = {
      ...existing,
      ...options,
      id,
      type,
      title,
      render,
      version: existing.version + 1,
    };
    emit(toasts.map((t) => (t.id === id ? next : t)));
    return id;
  }
  const created: ToastData = {
    ...options,
    id,
    type,
    title,
    render,
    createdAt: Date.now(),
    version: 0,
  };
  const next = [...toasts, created];
  emit(next.length > MAX_TOASTS ? next.slice(next.length - MAX_TOASTS) : next);
  return id;
}

/**
 * Close a toast with a reason (used by the Toaster). `auto` calls `onAutoClose`, anything else
 * `onDismiss`. Returns false when no toast has that id.
 */
export function closeToast(id: ToastId, reason: ToastCloseReason = "dismiss") {
  const found = toasts.find((t) => t.id === id);
  if (!found) return false;
  emit(toasts.filter((t) => t.id !== id));
  if (reason === "auto") found.onAutoClose?.(found);
  else found.onDismiss?.(found);
  return true;
}

function update(id: ToastId, patch: ToastUpdate) {
  const existing = toasts.find((t) => t.id === id);
  if (!existing) return false;
  const next: ToastData = { ...existing, ...patch, id, version: existing.version + 1 };
  emit(toasts.map((t) => (t.id === id ? next : t)));
  return true;
}

function dismiss(id?: ToastId) {
  if (id !== undefined) return closeToast(id, "dismiss");
  const all = toasts;
  emit(EMPTY);
  for (const t of all) t.onDismiss?.(t);
  return all.length > 0;
}

/* -------------------------------------------------------------------------------------------------
 * Promise toasts
 * -----------------------------------------------------------------------------------------------*/

/** A message, or a toast description object (`{ title, description, action… }`). */
export type ToastMessageObject = ToastOptions & { title: ReactNode; type?: ToastType };

export type ToastPromiseMessage<T> =
  | ReactNode
  | ((value: T) => ReactNode | ToastMessageObject);

export type ToastPromiseOptions<T> = Omit<ToastOptions, "id"> & {
  id?: ToastId;
  loading: ReactNode;
  /** Message on resolve (omit to just close the loading toast). */
  success?: ToastPromiseMessage<T>;
  /** Message on reject (omit to just close the loading toast). */
  error?: ToastPromiseMessage<unknown>;
};

function isMessageObject(value: unknown): value is ToastMessageObject {
  return (
    typeof value === "object" &&
    value !== null &&
    !isValidElement(value) &&
    !Array.isArray(value) &&
    "title" in value
  );
}

function settle<T>(
  id: ToastId,
  type: "success" | "error",
  message: ToastPromiseMessage<T> | undefined,
  value: T,
  options: ToastOptions,
) {
  if (message === undefined) {
    closeToast(id, "dismiss");
    return;
  }
  const resolved = typeof message === "function" ? message(value) : message;
  // `duration` is set explicitly so the loading toast's value never carries over.
  const shared: ToastOptions = { ...options, id, duration: options.duration };
  if (isMessageObject(resolved)) {
    const { title, type: overrideType, ...rest } = resolved;
    upsert(overrideType ?? type, title, { ...shared, ...rest, id });
  } else {
    // Re-shown even if the user closed the loading toast: the outcome matters.
    upsert(type, resolved, shared);
  }
}

/* -------------------------------------------------------------------------------------------------
 * Public API
 * -----------------------------------------------------------------------------------------------*/

function base(message: ReactNode, options?: ToastOptions) {
  return upsert("default", message, options);
}

/**
 * Imperative toasts, usable anywhere (event handlers, plain modules, outside React). Rendered by
 * the matching `<Toaster>` (the global one unless `toasterId` is set).
 *
 * ```ts
 * toast("Saved");
 * toast.error("Couldn't save", { description: "Check your connection." });
 * const id = toast.loading("Uploading…"); toast.update(id, { type: "success", title: "Done" });
 * toast.promise(save(), { loading: "Saving…", success: "Saved", error: (e) => `Failed: ${e}` });
 * ```
 */
export const toast = Object.assign(base, {
  success: (message: ReactNode, options?: ToastOptions) => upsert("success", message, options),
  error: (message: ReactNode, options?: ToastOptions) => upsert("error", message, options),
  warning: (message: ReactNode, options?: ToastOptions) => upsert("warning", message, options),
  info: (message: ReactNode, options?: ToastOptions) => upsert("info", message, options),
  /** Never auto-closes until updated (or resolved through `toast.promise`). */
  loading: (message: ReactNode, options?: ToastOptions) => upsert("loading", message, options),
  /** Your own content; the Toaster still handles stacking, timers, swipe and focus. */
  custom: (render: (api: ToastRenderApi) => ReactNode, options?: ToastOptions) =>
    upsert("default", null, options, render),
  /** Change a toast in place. Returns false when it no longer exists. */
  update,
  /** Close one toast (`onDismiss`), or all of them. */
  dismiss,
  /**
   * Loading toast → success / error toast. Returns the ORIGINAL promise (with the toast `id`
   * attached), so you can still await it. The rejection is handled for you (no unhandled
   * rejection when you don't await it).
   */
  promise<T>(
    input: Promise<T> | (() => Promise<T>),
    { loading, success, error, ...options }: ToastPromiseOptions<T>,
  ): Promise<T> & { id: ToastId } {
    const promise = typeof input === "function" ? input() : input;
    const id = upsert("loading", loading, options);
    promise.then(
      (value) => settle(id, "success", success, value, options),
      (reason: unknown) => settle(id, "error", error, reason, options),
    );
    return Object.assign(promise, { id });
  },
});
