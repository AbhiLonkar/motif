import * as React from "react";
import { cn } from "@/lib/utils";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { tabsTriggerClassName, useTabsTrigger, type TabsTriggerProps } from "./tabs";

export type BadgeTabsTriggerProps = TabsTriggerProps & {
  /** Count shown in a small badge. Hidden at 0 unless `showZero`; capped with `max` ("99+"). */
  count?: number;
  max?: number;
  showZero?: boolean;
  /** Accessible text appended to the tab name. Default: the shown count ("Inbox, 5"). */
  countLabel?: (count: number, display: string) => string;
  /** Replace the built-in badge (e.g. with your CountBadge). Rendered aria-hidden. */
  badge?: React.ReactNode;
};

function normalize(count: number | undefined) {
  return count !== undefined && Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
}

/**
 * Tab with a count badge. The visible badge is `aria-hidden`; the count is part of the tab's
 * accessible name through a visually hidden suffix, so screen readers hear "Inbox, 5 unread".
 *
 * (Registry components can't import across families, so this ships a minimal badge; pass
 * `badge={<CountBadge … />}` to use the Badges family instead.)
 */
export function BadgeTabsTrigger({
  value,
  disabled,
  count: countProp,
  max = 99,
  showZero = false,
  countLabel = (_, display) => display,
  badge,
  className,
  children,
  ref,
  onClick,
  onFocus,
  ...props
}: BadgeTabsTriggerProps) {
  const trigger = useTabsTrigger({ value, disabled });
  const mergedRef = useMergedRefs(ref, trigger.props.ref);
  const count = normalize(countProp);
  const cap = Number.isFinite(max) && max >= 1 ? Math.floor(max) : 99;
  const display = count > cap ? `${cap}+` : String(count);
  const show = badge !== undefined || count > 0 || showZero;

  return (
    <button
      data-slot="tabs-trigger"
      {...trigger.props}
      {...props}
      ref={mergedRef}
      onFocus={(event) => {
        onFocus?.(event);
        trigger.props.onFocus?.();
      }}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) trigger.props.onClick();
      }}
      className={cn(tabsTriggerClassName, "data-[state=active]:bg-accent", className)}
    >
      {children}
      {show &&
        (badge !== undefined ? (
          <span aria-hidden data-slot="badge-tabs-badge" className="inline-flex">
            {badge}
          </span>
        ) : (
          <span
            aria-hidden
            data-slot="badge-tabs-badge"
            className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[0.6875rem] leading-none font-semibold text-primary-foreground tabular-nums"
          >
            {display}
          </span>
        ))}
      {(count > 0 || showZero) && (
        <span className="sr-only">{`, ${countLabel(count, display)}`}</span>
      )}
    </button>
  );
}
