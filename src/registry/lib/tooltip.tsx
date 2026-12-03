import * as React from "react";
import { FloatingPanel, type FloatingPanelProps } from "@/lib/floating";
import { useControllableState } from "@/lib/use-controllable-state";

/**
 * Tooltip behaviour shared by the Tooltip family and any component that shows tooltips
 * (Dock): hover with delay, keyboard focus, hoverable content with a close grace period,
 * persistence while hovered or focused, Escape (top-most layer only), a provider-wide
 * "skip delay" window and one open tooltip per group, no tooltip on tap (opt-in long press).
 * WCAG 1.4.13: hoverable, dismissible, persistent.
 */

/* -------------------------------------------------------------------------------------------------
 * Group / provider
 * -----------------------------------------------------------------------------------------------*/

export const TOOLTIP_DELAY = 600;
export const TOOLTIP_SKIP_DELAY = 300;
export const TOOLTIP_CLOSE_DELAY = 120;
export const TOOLTIP_LONG_PRESS = 500;

interface OpenEntry {
  id: symbol;
  close: () => void;
}

/** Mutable registry for one group of tooltips (which one is open, when the last one closed). */
export interface TooltipGroup {
  delayDuration: number;
  skipDelayDuration: number;
  closeDelay: number;
  registry: { current: OpenEntry | null; lastClosedAt: number };
}

/**
 * Page-level default group used outside a TooltipProvider (the allowed kind of module state:
 * it only remembers which tooltip is open, so only one shows at a time).
 */
const defaultGroup: TooltipGroup = {
  delayDuration: TOOLTIP_DELAY,
  skipDelayDuration: TOOLTIP_SKIP_DELAY,
  closeDelay: TOOLTIP_CLOSE_DELAY,
  registry: { current: null, lastClosedAt: Number.NEGATIVE_INFINITY },
};

const TooltipGroupContext = React.createContext<TooltipGroup>(defaultGroup);

export interface TooltipProviderProps {
  /** Hover delay before opening, ms. Default 600. */
  delayDuration?: number;
  /**
   * After a tooltip closes, others in this group open instantly (no delay, no enter animation)
   * for this long, ms. Default 300. 0 disables.
   */
  skipDelayDuration?: number;
  /** Grace period after the pointer leaves (so it can reach the content), ms. Default 120. */
  closeDelay?: number;
  children?: React.ReactNode;
}

const finiteOr = (value: number | undefined, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : fallback;

/** Shares delays across tooltips and makes moving between adjacent triggers instant. */
export function TooltipProvider({
  delayDuration,
  skipDelayDuration,
  closeDelay,
  children,
}: TooltipProviderProps) {
  const [registry] = React.useState<TooltipGroup["registry"]>(() => ({
    current: null,
    lastClosedAt: Number.NEGATIVE_INFINITY,
  }));
  const group = React.useMemo<TooltipGroup>(
    () => ({
      delayDuration: finiteOr(delayDuration, TOOLTIP_DELAY),
      skipDelayDuration: finiteOr(skipDelayDuration, TOOLTIP_SKIP_DELAY),
      closeDelay: finiteOr(closeDelay, TOOLTIP_CLOSE_DELAY),
      registry,
    }),
    [delayDuration, skipDelayDuration, closeDelay, registry],
  );
  return <TooltipGroupContext.Provider value={group}>{children}</TooltipGroupContext.Provider>;
}

export function useTooltipGroup() {
  return React.useContext(TooltipGroupContext);
}

/* -------------------------------------------------------------------------------------------------
 * useTooltip
 * -----------------------------------------------------------------------------------------------*/

export interface UseTooltipOptions {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Override the group's hover delay, ms. */
  delayDuration?: number;
  /** Override the group's close grace period, ms. */
  closeDelay?: number;
  /** Never open (e.g. nothing to show). */
  disabled?: boolean;
  /** Touch: open on long press (ms, or true for 500). Default false: no tooltip on tap. */
  longPress?: boolean | number;
}

/**
 * State + handlers for one tooltip. Spread `triggerHandlers` on the trigger (or a focusable
 * wrapper) and `contentHandlers` on the content, set the anchor with `setAnchor`, and render
 * `<TooltipPanel>` with `open`, `anchor`, `instant` and `onDismiss`.
 */
export function useTooltip({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  delayDuration,
  closeDelay,
  disabled = false,
  longPress = false,
}: UseTooltipOptions = {}) {
  const group = useTooltipGroup();
  const [open, setOpenState] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const [instant, setInstant] = React.useState(false);
  const [anchor, setAnchor] = React.useState<HTMLElement | null>(null);
  const [id] = React.useState(() => Symbol("tooltip"));

  const timers = React.useRef({ open: 0, close: 0, press: 0 });
  const hover = React.useRef({
    trigger: false,
    content: false,
    focused: false,
    pointerDown: false,
  });

  const delay = finiteOr(delayDuration, group.delayDuration);
  const grace = finiteOr(closeDelay, group.closeDelay);
  const pressDelay =
    longPress === false
      ? 0
      : longPress === true
        ? TOOLTIP_LONG_PRESS
        : finiteOr(longPress, TOOLTIP_LONG_PRESS);

  const clearTimers = React.useCallback(() => {
    window.clearTimeout(timers.current.open);
    window.clearTimeout(timers.current.close);
    window.clearTimeout(timers.current.press);
  }, []);

  // Latest open setter for the registry's close callback.
  const setOpenRef = React.useRef(setOpenState);
  React.useEffect(() => {
    setOpenRef.current = setOpenState;
  });

  const doClose = React.useCallback(() => {
    clearTimers();
    const registry = group.registry;
    if (registry.current?.id === id) {
      registry.current = null;
      registry.lastClosedAt = Date.now();
    }
    setOpenRef.current(false);
  }, [clearTimers, group.registry, id]);

  const doOpen = React.useCallback(
    (immediate: boolean) => {
      if (disabled) return;
      clearTimers();
      const registry = group.registry;
      const other = registry.current;
      if (other && other.id !== id) other.close();
      registry.current = { id, close: doClose };
      setInstant(immediate);
      setOpenRef.current(true);
    },
    [clearTimers, disabled, doClose, group.registry, id],
  );

  /** Within the skip window (or while another tooltip in the group is open): open instantly. */
  const shouldSkipDelay = () => {
    const registry = group.registry;
    if (registry.current && registry.current.id !== id) return true;
    return Date.now() - registry.lastClosedAt < group.skipDelayDuration;
  };

  const scheduleOpen = () => {
    if (disabled) return;
    window.clearTimeout(timers.current.close);
    if (open) return;
    if (shouldSkipDelay() || delay === 0) {
      doOpen(true);
      return;
    }
    window.clearTimeout(timers.current.open);
    timers.current.open = window.setTimeout(() => doOpen(false), delay);
  };

  const scheduleClose = () => {
    window.clearTimeout(timers.current.open);
    const state = hover.current;
    if (state.trigger || state.content || state.focused) return;
    if (!open) return;
    window.clearTimeout(timers.current.close);
    timers.current.close = window.setTimeout(() => {
      const now = hover.current;
      if (!now.trigger && !now.content && !now.focused) doClose();
    }, grace);
  };

  // Close (and forget timers) when disabled or unmounted.
  React.useEffect(() => {
    if (disabled && open) doClose();
  }, [disabled, open, doClose]);
  React.useEffect(() => {
    const registry = group.registry;
    return () => {
      clearTimers();
      if (registry.current?.id === id) {
        registry.current = null;
        registry.lastClosedAt = Date.now();
      }
    };
  }, [clearTimers, group.registry, id]);

  const triggerHandlers = {
    onPointerEnter: (event: React.PointerEvent<HTMLElement>) => {
      if (event.pointerType === "touch") return;
      hover.current.trigger = true;
      scheduleOpen();
    },
    onPointerLeave: (event: React.PointerEvent<HTMLElement>) => {
      if (event.pointerType === "touch") return;
      hover.current.trigger = false;
      scheduleClose();
    },
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      hover.current.pointerDown = true;
      if (event.pointerType === "touch") {
        if (open) {
          doClose();
          return;
        }
        if (pressDelay > 0) {
          window.clearTimeout(timers.current.press);
          timers.current.press = window.setTimeout(() => doOpen(true), pressDelay);
        }
        return;
      }
      // Activating the trigger hides its tooltip (APG).
      if (open) doClose();
      else window.clearTimeout(timers.current.open);
    },
    onPointerUp: () => {
      hover.current.pointerDown = false;
      window.clearTimeout(timers.current.press);
    },
    onPointerCancel: () => {
      hover.current.pointerDown = false;
      window.clearTimeout(timers.current.press);
    },
    onFocus: () => {
      hover.current.focused = true;
      // Focus from a pointer press doesn't open it (the hover path handles pointers); any other
      // focus (keyboard, programmatic) does. Tracking the press is more reliable than
      // `:focus-visible`, which engines report inconsistently for programmatic focus.
      if (hover.current.pointerDown) return;
      doOpen(true);
    },
    onBlur: () => {
      hover.current.focused = false;
      hover.current.pointerDown = false;
      if (open) doClose();
      else clearTimers();
    },
  };

  const contentHandlers = {
    onPointerEnter: () => {
      hover.current.content = true;
      window.clearTimeout(timers.current.close);
    },
    onPointerLeave: () => {
      hover.current.content = false;
      scheduleClose();
    },
  };

  return {
    open: open && !disabled,
    /** Opened without delay (skip window / keyboard): render without the enter animation. */
    instant,
    anchor,
    setAnchor,
    triggerHandlers,
    contentHandlers,
    /** Close now (Escape, outside press, programmatic). */
    close: doClose,
    /** Open now, without delay. */
    show: () => doOpen(true),
  };
}

export type TooltipController = ReturnType<typeof useTooltip>;

/* -------------------------------------------------------------------------------------------------
 * TooltipPanel
 * -----------------------------------------------------------------------------------------------*/

export type TooltipPanelProps = Omit<
  FloatingPanelProps,
  "open" | "anchor" | "onOpenChange" | "layer" | "returnFocus" | "animate"
> & {
  tooltip: TooltipController;
};

/**
 * The positioned tooltip surface: FloatingPanel on the tooltip z-index layer, Escape closes it
 * (top-most layer only, so a parent dialog stays open), never takes focus, keeps the pointer
 * "inside" while it hovers the content, and skips the enter animation for instant opens.
 */
export function TooltipPanel({
  tooltip,
  side = "top",
  align = "center",
  offset = 6,
  onPointerEnter,
  onPointerLeave,
  ...props
}: TooltipPanelProps) {
  return (
    <FloatingPanel
      open={tooltip.open}
      anchor={tooltip.anchor}
      onOpenChange={(next) => {
        if (!next) tooltip.close();
      }}
      layer="tooltip"
      side={side}
      align={align}
      offset={offset}
      returnFocus={false}
      animate={!tooltip.instant}
      fitViewport={false}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        tooltip.contentHandlers.onPointerEnter();
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event);
        tooltip.contentHandlers.onPointerLeave();
      }}
      {...props}
    />
  );
}
