import * as React from "react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { Check, CircleAlert, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, spring } from "@/lib/motion";
import {
  buttonVariants,
  getButtonStateProps,
  guardClick,
  type ButtonContentProps,
  type ButtonSizeProps,
  type ButtonSlot,
  type ButtonVariant,
  type SlotClassNames,
} from "./button";

export type AsyncButtonStatus = "idle" | "pending" | "success" | "error";

/** Inner parts of the async button that can be styled through `classNames`. */
export type AsyncButtonSlot = ButtonSlot | "icon" | "status";

export type AsyncButtonProps = Omit<React.ComponentProps<"button">, "onClick"> &
  ButtonSizeProps &
  Omit<ButtonContentProps, "loading" | "loadingText"> & {
    variant?: ButtonVariant | null;
    /** Variant used while `status === "error"`. `null` keeps `variant`. */
    errorVariant?: ButtonVariant | null;
    /**
     * Return a promise to drive the status: pending until it settles, then success or error.
     * Any non-promise return keeps the button idle. Calling `event.preventDefault()`
     * synchronously opts out entirely (the returned value is ignored).
     * Typed `unknown` so both `void` and promise-returning handlers fit.
     */
    onClick?: (event: React.MouseEvent<HTMLButtonElement>) => unknown;
    /** Controlled status. The button renders exactly this and reports changes via `onStatusChange`. */
    status?: AsyncButtonStatus;
    /** Initial status when uncontrolled. */
    defaultStatus?: AsyncButtonStatus;
    onStatusChange?: (status: AsyncButtonStatus) => void;
    /** Called with the resolved value of the current (non-stale) run. */
    onSuccess?: (result: unknown) => void;
    /** Called with the rejection reason (or synchronous throw) of the current run. */
    onError?: (error: unknown) => void;
    /** Visible label while pending. Default: the children stay (invisible) under a spinner. */
    pendingLabel?: React.ReactNode;
    /** Visible label after success. Default "Done" (none for `size="icon"`). */
    successLabel?: React.ReactNode;
    /** Visible label after an error. Default "Try again" (none for `size="icon"`). */
    errorLabel?: React.ReactNode;
    successIcon?: React.ReactNode;
    errorIcon?: React.ReactNode;
    /** Milliseconds before success / error returns to idle. `0` or `Infinity` never resets. */
    resetAfter?: number;
    /** Screen-reader messages announced through a polite live region. */
    announce?: { pending?: string; success?: string; error?: string };
    /** Class names for `content` (stacked labels), `spinner`, `icon` and `status` (live region). */
    classNames?: SlotClassNames<AsyncButtonSlot>;
  };

const DEFAULT_RESET_AFTER = 2000;
const DEFAULT_ANNOUNCE = { pending: "Working…", success: "Done", error: "Something went wrong" };
const ICON_ENTER_SCALE = 0.4;
const ICON_TRANSITION = { ...spring.bouncy, opacity: { duration: duration.fast } };
const SPINNER_CLASS = "animate-spin motion-reduce:[animation-duration:1.6s]";

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

/**
 * A button for async actions: idle → pending → success | error, then back to idle.
 *
 * Return a promise from `onClick` and the button shows a spinner (focus kept, `aria-busy`,
 * clicks ignored), then a success or error label + icon, then resets after `resetAfter` ms.
 * All state labels share one grid cell, so the width never jumps. Results of stale runs
 * (after unmount or an external controlled reset) are ignored; rejections are caught and
 * passed to `onError`. State changes are announced through a visually hidden live region.
 *
 * Uncontrolled by default (`defaultStatus`); pass `status` + `onStatusChange` to control it.
 *
 * Slots (`classNames` key → `data-slot`): `content` → `async-button-label` (the stacked
 * labels), `spinner` → `button-spinner`, `icon` → `async-button-icon` (success / error icon
 * wrapper), `status` → `async-button-status` (the live region, rendered next to the button).
 * The root carries `data-slot="button"` and `data-status`.
 *
 * @example
 * <AsyncButton
 *   onClick={() => saveDraft()}
 *   pendingLabel="Saving…"
 *   successLabel="Saved"
 *   onError={(error) => toast(String(error))}
 * >
 *   Save draft
 * </AsyncButton>
 */
export function AsyncButton({
  className,
  classNames,
  variant,
  errorVariant = "destructive",
  size,
  spinner,
  leftIcon,
  rightIcon,
  children,
  disabled,
  type = "button",
  onClick,
  status: statusProp,
  defaultStatus = "idle",
  onStatusChange,
  onSuccess,
  onError,
  pendingLabel,
  successLabel,
  errorLabel,
  successIcon,
  errorIcon,
  resetAfter = DEFAULT_RESET_AFTER,
  announce,
  "aria-disabled": ariaDisabled,
  ...props
}: AsyncButtonProps) {
  const reduceMotion = useReducedMotionConfig();
  const [internalStatus, setInternalStatus] = React.useState<AsyncButtonStatus>(defaultStatus);
  const status = statusProp ?? internalStatus;

  const mounted = React.useRef(false);
  const runId = React.useRef(0);
  const inFlight = React.useRef(false);
  const resetTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Last status this component emitted; anything else arriving via `status` is external. */
  const lastEmitted = React.useRef<AsyncButtonStatus>(status);
  const latest = React.useRef({ onStatusChange, onSuccess, onError, resetAfter });

  React.useEffect(() => {
    latest.current = { onStatusChange, onSuccess, onError, resetAfter };
  });

  React.useEffect(() => {
    mounted.current = true;
    const run = runId;
    const timer = resetTimer;
    return () => {
      mounted.current = false;
      run.current++;
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
    };
  }, []);

  // A controlled status we didn't emit (e.g. the parent reset to idle) invalidates the run.
  React.useEffect(() => {
    if (status === lastEmitted.current) return;
    lastEmitted.current = status;
    runId.current++;
    inFlight.current = false;
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = null;
  }, [status]);

  const emit = (next: AsyncButtonStatus) => {
    if (!mounted.current) return;
    lastEmitted.current = next;
    setInternalStatus(next);
    latest.current.onStatusChange?.(next);
  };

  const clearResetTimer = () => {
    if (resetTimer.current) clearTimeout(resetTimer.current);
    resetTimer.current = null;
  };

  const settle = (id: number, outcome: "success" | "error", value: unknown) => {
    if (id !== runId.current || !mounted.current) return;
    inFlight.current = false;
    emit(outcome);
    const { onSuccess: success, onError: error, resetAfter: ms } = latest.current;
    if (outcome === "success") success?.(value);
    else error?.(value);
    if (id === runId.current && ms > 0 && Number.isFinite(ms)) {
      resetTimer.current = setTimeout(() => {
        resetTimer.current = null;
        if (id === runId.current) emit("idle");
      }, ms);
    }
  };

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    // Covers controlled parents that don't echo "pending" back.
    if (inFlight.current) {
      event.preventDefault();
      return;
    }
    const start = () => {
      const id = ++runId.current;
      clearResetTimer();
      return id;
    };
    let result: unknown;
    try {
      result = onClick?.(event);
    } catch (error) {
      // A synchronous throw counts as a failed run (unless the consumer opted out).
      if (event.defaultPrevented) throw error;
      settle(start(), "error", error);
      return;
    }
    if (event.defaultPrevented || !isThenable(result)) return;

    const id = start();
    inFlight.current = true;
    emit("pending");
    Promise.resolve(result).then(
      (value) => settle(id, "success", value),
      (error: unknown) => settle(id, "error", error),
    );
  };

  const pending = status === "pending";
  const state = getButtonStateProps({ disabled, loading: pending, "aria-disabled": ariaDisabled });
  const inert = Boolean(state["data-disabled"]);
  const iconOnly = size === "icon";
  const messages = { ...DEFAULT_ANNOUNCE, ...announce };
  const message =
    status === "idle" ? "" : status === "pending" ? messages.pending : messages[status];

  const spinnerNode = spinner ?? <LoaderCircle className={SPINNER_CLASS} />;
  const idleContent = (
    <>
      {leftIcon}
      {children}
      {rightIcon}
    </>
  );

  /**
   * One stacked label. `shown`: visible. `faded`: transparent but still in the a11y tree
   * (the idle label under the spinner keeps the button's name). `hidden`: invisible + aria-hidden.
   */
  const layer = (
    key: AsyncButtonStatus,
    mode: "shown" | "faded" | "hidden",
    content: React.ReactNode,
  ) => (
    <span
      key={key}
      data-state={key}
      aria-hidden={mode === "hidden" || undefined}
      className={cn(
        "inline-flex min-w-0 items-center justify-center gap-[inherit] [grid-area:1/1]",
        "transition-[opacity,visibility] duration-motion-fast ease-motion-out",
        reduceMotion && "transition-none",
        mode === "faded" && "opacity-0",
        mode === "hidden" && "invisible opacity-0",
      )}
    >
      {content}
    </span>
  );
  const show = (active: boolean) => (active ? "shown" : "hidden");
  const spinnerOverlay = pending && pendingLabel === undefined;

  const resultIcon = (key: "success" | "error", icon: React.ReactNode) => {
    const active = status === key;
    return (
      <span data-slot="async-button-icon" className={cn("inline-grid", classNames?.icon)}>
        {/* Invisible copy reserves the icon's size while the animated one is unmounted. */}
        <span aria-hidden className="invisible inline-flex [grid-area:1/1]">
          {icon}
        </span>
        <AnimatePresence initial={false}>
          {active && (
            <motion.span
              key={key}
              aria-hidden
              className="inline-flex [grid-area:1/1]"
              initial={reduceMotion ? false : { scale: ICON_ENTER_SCALE, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={ICON_TRANSITION}
            >
              {icon}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    );
  };

  const success = successLabel ?? (iconOnly ? null : "Done");
  const failure = errorLabel ?? (iconOnly ? null : "Try again");

  return (
    <>
      <button
        type={type}
        data-slot="button"
        data-status={status}
        data-state={status}
        className={cn(
          buttonVariants({
            variant: status === "error" ? (errorVariant ?? variant) : variant,
            size,
          }),
          className,
        )}
        {...state}
        {...props}
        // guardClick is invoked inside the handler: handleClick touches refs, so it must not be
        // passed to a function during render (React Compiler rule).
        onClick={(event) => guardClick(inert, handleClick)(event)}
      >
        <span
          data-slot="async-button-label"
          className={cn("grid min-w-0 gap-[inherit]", classNames?.content)}
        >
          {layer("idle", spinnerOverlay ? "faded" : show(status === "idle"), idleContent)}
          {pendingLabel !== undefined &&
            layer(
              "pending",
              show(pending),
              <>
                <span
                  aria-hidden
                  data-slot="button-spinner"
                  className={cn("inline-flex", classNames?.spinner)}
                >
                  {spinnerNode}
                </span>
                {pendingLabel}
              </>,
            )}
          {layer(
            "success",
            show(status === "success"),
            <>
              {resultIcon("success", successIcon ?? <Check />)}
              {success}
            </>,
          )}
          {layer(
            "error",
            show(status === "error"),
            <>
              {resultIcon("error", errorIcon ?? <CircleAlert />)}
              {failure}
            </>,
          )}
        </span>
        {spinnerOverlay && (
          <span
            aria-hidden
            data-slot="button-spinner"
            className={cn("absolute inset-0 flex items-center justify-center", classNames?.spinner)}
          >
            {spinnerNode}
          </span>
        )}
      </button>
      <span
        role="status"
        aria-live="polite"
        aria-atomic
        data-slot="async-button-status"
        className={cn("sr-only", classNames?.status)}
      >
        {message}
      </span>
    </>
  );
}
