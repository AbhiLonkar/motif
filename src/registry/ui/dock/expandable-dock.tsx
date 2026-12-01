import * as React from "react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { Dock, DockItem, type DockItemProps, type DockProps } from "./dock";

export interface ExpandableDockPanel {
  /** Heading of the panel (its accessible name). */
  title: string;
  content: React.ReactNode;
}

export type ExpandableDockProps = Omit<DockProps, "position"> & {
  /** Panels by item value. An `<ExpandableDockItem value>` opens the matching panel. */
  panels: Record<string, ExpandableDockPanel>;
  /** Controlled open panel (`null` = the dock). */
  expanded?: string | null;
  defaultExpanded?: string | null;
  onExpandedChange?: (value: string | null) => void;
  /** Accessible name of the close button. Default "Close". */
  closeLabel?: string;
};

interface ExpandableDockContextValue {
  expanded: string | null;
  panelId: string;
  toggle: (value: string) => void;
  registerTrigger: (value: string, node: HTMLElement | null) => void;
}

const ExpandableDockContext = React.createContext<ExpandableDockContextValue | null>(null);

/**
 * A dock where some items morph the whole dock into a small panel (quick settings, a music
 * player…) with a layout animation. The panel is a labelled region; focus moves into it on
 * open, and Escape or the close button morphs back and returns focus to the trigger.
 * Reduced motion: the swap is instant.
 */
export function ExpandableDock({
  panels,
  expanded: expandedProp,
  defaultExpanded = null,
  onExpandedChange,
  closeLabel = "Close",
  className,
  children,
  ...props
}: ExpandableDockProps) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const baseId = React.useId();
  const panelId = `${baseId}-panel`;
  const titleId = `${baseId}-title`;
  const [expandedRaw, setExpanded] = useControllableState<string | null>({
    value: expandedProp,
    defaultValue: defaultExpanded,
    onChange: onExpandedChange,
  });
  const expanded = expandedRaw !== null && panels[expandedRaw] ? expandedRaw : null;
  const panel = expanded !== null ? panels[expanded] : undefined;

  const triggers = React.useRef(new Map<string, HTMLElement>());
  const panelRef = React.useRef<HTMLDivElement>(null);
  const returnTo = React.useRef<string | null>(null);

  const close = () => {
    if (expanded === null) return;
    returnTo.current = expanded;
    setExpanded(null);
  };

  // Focus into the panel on open; back to the trigger on close (not on mount).
  const mountedRef = React.useRef(false);
  React.useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      return;
    }
    if (expanded !== null) {
      const target =
        panelRef.current?.querySelector<HTMLElement>(
          "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])",
        ) ?? panelRef.current;
      target?.focus();
      return;
    }
    const value = returnTo.current;
    returnTo.current = null;
    if (value !== null) triggers.current.get(value)?.focus();
  }, [expanded]);

  const registerTrigger = React.useCallback((value: string, node: HTMLElement | null) => {
    if (node) triggers.current.set(value, node);
    else triggers.current.delete(value);
  }, []);

  const ctx: ExpandableDockContextValue = {
    expanded,
    panelId,
    toggle: (value) => {
      if (expanded === value) close();
      else setExpanded(value);
    },
    registerTrigger,
  };

  const transition = reduceMotion ? { duration: 0 } : spring.gentle;
  const fade = reduceMotion ? { duration: 0 } : { duration: duration.fast, ease: ease.out };

  return (
    <ExpandableDockContext value={ctx}>
      <motion.div
        layout
        transition={transition}
        data-slot="expandable-dock"
        data-state={expanded !== null ? "expanded" : "collapsed"}
        style={{ borderRadius: expanded !== null ? 20 : 24 }}
        className={cn(
          "relative w-fit max-w-full overflow-hidden border border-border bg-background/90 shadow-lg",
          className,
        )}
        onKeyDown={(event: React.KeyboardEvent<HTMLDivElement>) => {
          if (event.key === "Escape" && expanded !== null) {
            event.preventDefault();
            close();
          }
        }}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {panel ? (
            <motion.div
              key={`panel-${expanded}`}
              ref={panelRef}
              id={panelId}
              role="region"
              aria-labelledby={titleId}
              tabIndex={-1}
              data-slot="expandable-dock-panel"
              layout="position"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={fade}
              className="w-[min(20rem,calc(100vw-2rem))] p-4 outline-none"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 id={titleId} className="text-sm font-semibold">
                  {panel.title}
                </h2>
                <button
                  type="button"
                  aria-label={closeLabel}
                  onClick={close}
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4"
                >
                  <X aria-hidden />
                </button>
              </div>
              {panel.content}
            </motion.div>
          ) : null}
        </AnimatePresence>
        <motion.div
          layout="position"
          hidden={expanded !== null}
          data-slot="expandable-dock-items"
          transition={fade}
        >
          <Dock
            {...props}
            classNames={{
              ...props.classNames,
              background: cn(
                "border-none bg-transparent shadow-none",
                props.classNames?.background,
              ),
            }}
          >
            {children}
          </Dock>
        </motion.div>
      </motion.div>
    </ExpandableDockContext>
  );
}

export type ExpandableDockItemProps = Omit<DockItemProps, "value" | "href"> & {
  /** Key into `panels`. */
  value: string;
};

/** An item that opens its panel (`aria-expanded`, `aria-controls`). */
export function ExpandableDockItem({ value, onClick, ...props }: ExpandableDockItemProps) {
  const ctx = React.useContext(ExpandableDockContext);
  if (!ctx) throw new Error("<ExpandableDockItem> must be used inside <ExpandableDock>.");
  const { registerTrigger, toggle } = ctx;
  const ref = React.useCallback(
    (node: HTMLElement | null) => registerTrigger(value, node),
    [registerTrigger, value],
  );
  return (
    <DockItem
      ref={ref}
      value={value}
      aria-expanded={ctx.expanded === value}
      aria-controls={ctx.expanded === value ? ctx.panelId : undefined}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) toggle(value);
      }}
      {...props}
    />
  );
}
