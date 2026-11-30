import * as React from "react";
import { cn } from "@/lib/utils";
import {
  LoaderKeyframes,
  dataAttr,
  useLoaderPresence,
  type LoaderPresenceProps,
  type SlotClassNames,
} from "./loader";
import { SpinnerLoader } from "./spinner-loader";

export type LoadingOverlaySlot = "content" | "backdrop" | "status" | "label";

export type LoadingOverlayProps = React.ComponentProps<"div"> &
  Omit<LoaderPresenceProps, "loading"> & {
    /** Whether the content is busy. Sets `aria-busy` immediately; the overlay honours `delay`. */
    loading: boolean;
    /** Visible text under the indicator, also announced. Default "Loading". */
    label?: string;
    /** Replaces the default spinner. Decorative: give it `aria-hidden`. */
    indicator?: React.ReactNode;
    /** Class names for `content` (wraps children), `backdrop`, `status` (focus target) and `label`. */
    classNames?: SlotClassNames<LoadingOverlaySlot>;
  };

/**
 * Covers one container (not the page) while it is busy.
 *
 * - The root is `relative` with `aria-busy`; the overlay covers it and blocks the pointer.
 * - The content is `inert` while the overlay shows, so keyboard and assistive-tech users
 *   can't reach what's behind it either. Nothing is trapped: Tab moves on past the container.
 * - **Focus:** if focus was inside the content when the overlay appears, it moves to the
 *   overlay's status region (which announces `label`); when loading ends it returns to the
 *   element that had it, if that element is still in the document and focus hasn't moved
 *   elsewhere in the meantime.
 * - `delay` / `minDuration` work as on every loader (fast loads never flash the overlay).
 *
 * CSS variables: `--loading-overlay-blur` (backdrop blur, default 2px).
 */
export function LoadingOverlay({
  loading,
  delay,
  minDuration,
  label = "Loading",
  indicator,
  className,
  classNames,
  children,
  ...props
}: LoadingOverlayProps) {
  const visible = useLoaderPresence({ loading, delay, minDuration });
  const contentRef = React.useRef<HTMLDivElement>(null);
  const statusRef = React.useRef<HTMLDivElement>(null);
  /** Last element focused inside the content (survives the blur caused by `inert`). */
  const lastFocused = React.useRef<HTMLElement | null>(null);
  /** Where to send focus back to when the overlay goes away. */
  const restoreTo = React.useRef<HTMLElement | null>(null);

  // Layout effect: runs in the same commit that adds `inert`, before the browser moves focus.
  React.useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const active = document.activeElement;
    const focusLost = active === null || active === document.body;

    if (visible) {
      let target: HTMLElement | null = null;
      if (active instanceof HTMLElement && content.contains(active)) target = active;
      else if (focusLost && lastFocused.current && content.contains(lastFocused.current)) {
        target = lastFocused.current;
      }
      restoreTo.current = target;
      if (target) statusRef.current?.focus({ preventScroll: true });
      return;
    }

    const target = restoreTo.current;
    restoreTo.current = null;
    // Don't steal focus if the user moved it somewhere else while loading.
    if (target && target.isConnected && focusLost) target.focus({ preventScroll: true });
  }, [visible]);

  return (
    <div
      data-slot="loading-overlay"
      data-state={visible ? "loading" : "idle"}
      data-loading={dataAttr(visible)}
      aria-busy={loading || undefined}
      className={cn("relative isolate min-w-0 [--loading-overlay-blur:2px]", className)}
      {...props}
    >
      <div
        ref={contentRef}
        data-slot="loading-overlay-content"
        inert={visible}
        className={classNames?.content}
        onFocus={(event) => {
          if (event.target instanceof HTMLElement) lastFocused.current = event.target;
        }}
        onBlur={(event) => {
          // Focus moved to another real element outside: forget it. A blur to nowhere (the
          // `inert` fix-up, or a click on empty space) keeps it.
          const next = event.relatedTarget;
          if (next instanceof Node && !event.currentTarget.contains(next)) {
            lastFocused.current = null;
          }
        }}
      >
        {children}
      </div>
      {visible && (
        <div
          data-slot="loading-overlay-backdrop"
          className={cn(
            "absolute inset-0 z-10 flex items-center justify-center rounded-[inherit] bg-background/70 p-4 backdrop-blur-(--loading-overlay-blur)",
            "animate-[motif-loader-fade-in_var(--motion-duration-base,250ms)_var(--motion-ease-out,ease-out)]",
            classNames?.backdrop,
          )}
        >
          <LoaderKeyframes />
          <div
            ref={statusRef}
            tabIndex={-1}
            role="status"
            aria-live="polite"
            data-slot="loading-overlay-status"
            className={cn(
              "flex max-w-full flex-col items-center gap-2 rounded-md p-2 text-center outline-none",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              classNames?.status,
            )}
          >
            {indicator ?? <SpinnerLoader aria-hidden size="lg" className="text-primary" />}
            <span
              data-slot="loading-overlay-label"
              className={cn("text-sm font-medium text-foreground", classNames?.label)}
            >
              {label}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
