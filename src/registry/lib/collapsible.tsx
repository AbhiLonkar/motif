import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "./utils";

/*
 * Technique: CSS grid rows `0fr` → `1fr` with a transition on grid-template-rows.
 * Why not motion's `height: auto`: the grid technique needs no JS measuring, animates content
 * of unknown height, keeps working when content changes size while open (the row simply
 * follows), costs nothing per frame in JS, and leaves the content in the DOM so
 * `hidden="until-found"` (browser find-in-page) can apply once closed.
 */

const supportsBeforeMatch = () =>
  typeof document !== "undefined" && "onbeforematch" in document.body;

export type CollapsibleProps = Omit<React.ComponentProps<"div">, "hidden"> & {
  open: boolean;
  /**
   * Unmount children after closing (saves memory for heavy content). Default false: content
   * stays mounted (state preserved, and findable with Ctrl+F when `findable`).
   */
  unmountOnClose?: boolean;
  /**
   * Closed content uses `hidden="until-found"` where supported, so browser find-in-page can
   * reveal it; the browser fires `beforematch` and `onFind` is called (open the item there).
   * Falls back to the regular `hidden` attribute. Default true. Ignored with unmountOnClose.
   */
  findable?: boolean;
  /** Called when find-in-page matched text inside the closed content. */
  onFind?: () => void;
  /** Class for the inner content wrapper (the element that clips). */
  contentClassName?: string;
  /**
   * Props for the inner content element: the one that becomes `hidden` when closed. Put
   * semantics here (`id` for aria-controls, `role="region"`, `aria-labelledby`) so a closed
   * panel is removed from the accessibility tree along with its content.
   */
  contentProps?: Omit<React.ComponentProps<"div">, "hidden" | "ref" | "children">;
};

/** Duration fallback in case `transitionend` never fires (e.g. an ancestor is display:none). */
const SETTLE_FALLBACK_MS = 600;

/**
 * Animated open / close for content of unknown height. The root is the grid wrapper
 * (`data-state="open" | "closed"`); `children` render inside a clipping element that gets
 * `hidden` once fully closed. Reduced motion: instant. Accessible names / ids belong on the
 * root (it receives all native props, e.g. `id`, `role="region"`, `aria-labelledby`).
 */
export function Collapsible({
  open,
  unmountOnClose = false,
  findable = true,
  onFind,
  className,
  contentClassName,
  contentProps,
  children,
  onTransitionEnd,
  ref,
  ...props
}: CollapsibleProps) {
  const reduceMotion = useReducedMotionConfig();
  const contentRef = React.useRef<HTMLDivElement>(null);
  // "Fully closed" (transition finished). Reset during render when reopening.
  const [settled, setSettled] = React.useState(!open);
  if (open && settled) setSettled(false);
  const closedNow = !open && (settled || Boolean(reduceMotion));

  const onFindRef = React.useRef(onFind);
  React.useEffect(() => {
    onFindRef.current = onFind;
  });

  // Fallback: settle even if transitionend doesn't fire.
  React.useEffect(() => {
    if (open || settled) return;
    const timer = window.setTimeout(() => setSettled(true), SETTLE_FALLBACK_MS);
    return () => window.clearTimeout(timer);
  }, [open, settled]);

  // hidden="until-found" isn't in React's types; set the attribute directly.
  const useUntilFound = findable && !unmountOnClose && supportsBeforeMatch();
  React.useEffect(() => {
    const node = contentRef.current;
    if (!node) return;
    if (!closedNow) {
      node.removeAttribute("hidden");
      return;
    }
    node.setAttribute("hidden", useUntilFound ? "until-found" : "");
  }, [closedNow, useUntilFound]);

  React.useEffect(() => {
    const node = contentRef.current;
    if (!node || !useUntilFound) return;
    const handler = () => onFindRef.current?.();
    node.addEventListener("beforematch", handler);
    return () => node.removeEventListener("beforematch", handler);
  }, [useUntilFound]);

  const renderChildren = !(unmountOnClose && closedNow);

  return (
    <div
      ref={ref}
      data-slot="collapsible"
      data-state={open ? "open" : "closed"}
      className={cn(
        "grid transition-[grid-template-rows] duration-motion-base ease-motion-out",
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        reduceMotion && "transition-none",
        className,
      )}
      onTransitionEnd={(event) => {
        onTransitionEnd?.(event);
        if (event.target === event.currentTarget && !open) setSettled(true);
      }}
      {...props}
    >
      <div
        {...contentProps}
        ref={contentRef}
        data-slot="collapsible-content"
        className={cn("min-h-0 overflow-hidden", contentClassName, contentProps?.className)}
      >
        {renderChildren ? children : null}
      </div>
    </div>
  );
}
