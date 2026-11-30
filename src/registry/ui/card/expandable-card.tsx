import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { Card, composeEventHandlers, dataAttr, type CardProps } from "./card";

interface ExpandableCardContextValue {
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  disabled: boolean;
  triggerId: string;
  contentId: string;
}

const ExpandableCardContext = React.createContext<ExpandableCardContextValue | null>(null);

function useExpandableCard(part: string) {
  const ctx = React.useContext(ExpandableCardContext);
  if (!ctx) throw new Error(`<${part}> must be used inside <ExpandableCard>.`);
  return ctx;
}

export type ExpandableCardProps = CardProps & {
  /** Controlled expanded state. */
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
};

/** Height grows with the content; opacity follows a little faster so text never smears. */
const EXPAND_TRANSITION = {
  height: { duration: duration.slow, ease: ease.out },
  opacity: { duration: duration.base, ease: ease.out },
};
/** Reduced motion: no height travel, just a quick fade. */
const REDUCED_TRANSITION = {
  height: { duration: 0 },
  opacity: { duration: duration.fast },
};

/**
 * A card with a collapsible region. Compose with `ExpandableCardTrigger` (a real button with
 * `aria-expanded` + `aria-controls`) and `ExpandableCardContent` (the region; height animates
 * with motion, collapsed content is `inert` so it is neither focusable nor read).
 * Controlled (`expanded` + `onExpandedChange`) or uncontrolled (`defaultExpanded`).
 * The root carries `data-state="expanded" | "collapsed"` and `data-expanded`.
 *
 * CSS variables: none of its own (uses the card's `--card-padding` / `--card-gap`).
 *
 * Slots: `trigger` (`expandable-card-trigger`), `icon` (`expandable-card-icon`),
 * `content` (`expandable-card-content`). Each part takes `className`.
 */
export function ExpandableCard({
  expanded: expandedProp,
  defaultExpanded = false,
  onExpandedChange,
  disabled,
  loading,
  children,
  ...props
}: ExpandableCardProps) {
  const [expanded, setExpanded] = useControllableState({
    value: expandedProp,
    defaultValue: defaultExpanded,
    onChange: onExpandedChange,
  });
  const id = React.useId();
  const isDisabled = Boolean(disabled || loading);

  const context = React.useMemo<ExpandableCardContextValue>(
    () => ({
      expanded,
      setExpanded,
      disabled: isDisabled,
      triggerId: `${id}-trigger`,
      contentId: `${id}-content`,
    }),
    [expanded, setExpanded, isDisabled, id],
  );

  return (
    <Card
      data-state={loading ? "loading" : expanded ? "expanded" : "collapsed"}
      data-expanded={dataAttr(expanded)}
      disabled={disabled}
      loading={loading}
      {...props}
    >
      <ExpandableCardContext value={context}>{children}</ExpandableCardContext>
    </Card>
  );
}

export type ExpandableCardTriggerProps = React.ComponentProps<"button"> & {
  /** Replaces the chevron. Pass `null` for no icon. */
  icon?: React.ReactNode;
};

/** Toggles the card. Rotates its chevron when expanded. Sits above a CardLink overlay. */
export function ExpandableCardTrigger({
  className,
  icon,
  children,
  disabled,
  onClick,
  ...props
}: ExpandableCardTriggerProps) {
  const ctx = useExpandableCard("ExpandableCardTrigger");
  const reduceMotion = useReducedMotionConfig();
  return (
    <button
      type="button"
      id={ctx.triggerId}
      aria-expanded={ctx.expanded}
      aria-controls={ctx.contentId}
      data-slot="expandable-card-trigger"
      data-state={ctx.expanded ? "expanded" : "collapsed"}
      disabled={disabled ?? ctx.disabled}
      className={cn(
        "group/expand-trigger relative z-10 inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md text-sm font-medium text-primary",
        "underline-offset-4 hover:underline",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      {...props}
      onClick={composeEventHandlers(onClick, () => ctx.setExpanded(!ctx.expanded))}
    >
      {children}
      {icon === undefined ? (
        <ChevronDown
          aria-hidden
          data-slot="expandable-card-icon"
          className={cn(
            "size-4 shrink-0 transition-[rotate] duration-motion-base ease-motion-out group-data-[state=expanded]/expand-trigger:rotate-180",
            reduceMotion && "transition-none",
          )}
        />
      ) : (
        icon
      )}
    </button>
  );
}

export type ExpandableCardContentProps = Omit<
  React.ComponentProps<"div">,
  "onAnimationStart" | "onDrag" | "onDragStart" | "onDragEnd"
>;

/**
 * The collapsible region (`role="region"`, labelled by the trigger). Always mounted so
 * `aria-controls` stays valid; collapsed it has zero height and is `inert`.
 */
export function ExpandableCardContent({
  className,
  children,
  ...props
}: ExpandableCardContentProps) {
  const ctx = useExpandableCard("ExpandableCardContent");
  const reduceMotion = useReducedMotionConfig();
  return (
    <motion.div
      id={ctx.contentId}
      role="region"
      aria-labelledby={ctx.triggerId}
      data-slot="expandable-card-content"
      data-state={ctx.expanded ? "expanded" : "collapsed"}
      inert={!ctx.expanded}
      initial={false}
      animate={ctx.expanded ? { height: "auto", opacity: 1 } : { height: 0, opacity: 0 }}
      transition={reduceMotion ? REDUCED_TRANSITION : EXPAND_TRANSITION}
      // Cancels the card's gap while collapsed; the inner padding restores it when open.
      className={cn("-mt-(--card-gap) min-w-0 overflow-hidden", className)}
      {...props}
    >
      <div className="px-(--card-padding) pt-(--card-gap)">{children}</div>
    </motion.div>
  );
}
