import * as React from "react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { Badge, dataAttr, type BadgeSize, type BadgeVariant, type SlotClassNames } from "./badge";

export interface BadgeListItem {
  /** Stable, unique id (used as the React key and to restore focus). */
  id: string;
  label: string;
  /** Overrides the list's `variant` for this badge. */
  variant?: BadgeVariant;
  icon?: React.ReactNode;
  /** This badge can't be removed (and is skipped when moving focus). */
  disabled?: boolean;
}

export type BadgeListSlot = "item" | "badge" | "empty" | "status";

export type BadgeListProps = Omit<React.ComponentProps<"ul">, "children" | "defaultValue"> & {
  /** Controlled items. */
  value?: BadgeListItem[];
  /** Initial items when uncontrolled. */
  defaultValue?: BadgeListItem[];
  /** Called with the remaining items after a removal, in both modes. */
  onValueChange?: (items: BadgeListItem[]) => void;
  /** Called with the removed item and its index. */
  onRemove?: (item: BadgeListItem, index: number) => void;
  variant?: BadgeVariant | null;
  size?: BadgeSize | null;
  /** Disables removal for every badge. */
  disabled?: boolean;
  /**
   * Focus target when the last removable badge is removed (e.g. the tag input). Without it,
   * focus goes to the list itself.
   */
  fallbackFocusRef?: React.RefObject<HTMLElement | null>;
  /** Accessible name of each remove button. Default `Remove <label>`. */
  removeLabel?: (item: BadgeListItem) => string;
  /** Polite announcement after a removal. Default `Removed <label>`. */
  removedMessage?: (item: BadgeListItem) => string;
  /** Rendered after the (empty) list when there are no items. */
  empty?: React.ReactNode;
  /** Class names for `item` (each `<li>`), `badge`, `empty` and `status` (live region). */
  classNames?: SlotClassNames<BadgeListSlot>;
};

/**
 * A wrapping list of removable badges, ready to sit next to a tag input.
 *
 * - Controlled (`value` + `onValueChange`) or uncontrolled (`defaultValue`).
 * - Each badge has a real remove button (Enter, Space, Delete or Backspace). After a removal,
 *   focus moves to the next badge's remove button, else the previous one, else
 *   `fallbackFocusRef`, else the list, so keyboard users never lose their place.
 * - Removals are announced through a visually hidden polite live region.
 * - Badges animate out (fade only with reduced motion) and the rest slide into place.
 * - Semantics: `<ul role="list">` of `<li>` items; long labels truncate inside the width.
 *
 * Slots (`classNames` / `data-slot`): root `badge-list`, `item` (badge-list-item), `badge`
 * (badge), `empty` (badge-list-empty), `status` (badge-list-status). The root has
 * `data-state="empty" | "filled"` and `data-disabled`.
 */
export function BadgeList({
  className,
  classNames,
  value,
  defaultValue,
  onValueChange,
  onRemove,
  variant,
  size,
  disabled = false,
  fallbackFocusRef,
  removeLabel,
  removedMessage,
  empty,
  ref,
  ...props
}: BadgeListProps) {
  const reduceMotion = useReducedMotionConfig();
  const [items, setItems] = useControllableState<BadgeListItem[]>({
    value,
    defaultValue: defaultValue ?? [],
    onChange: onValueChange,
  });
  const [status, setStatus] = React.useState<{ key: number; text: string } | null>(null);

  const listRef = React.useRef<HTMLUListElement>(null);
  const mergedRef = useMergedRefs(listRef, ref);

  /** Looked up at event time, so no per-item refs are needed. */
  const findRemoveButton = (id: string) =>
    listRef.current?.querySelector<HTMLButtonElement>(
      `[data-item-id="${CSS.escape(id)}"] [data-slot="badge-remove"]`,
    ) ?? null;

  const handleRemove = (item: BadgeListItem, index: number) => {
    if (disabled || item.disabled) return;
    const next = items.filter((candidate) => candidate.id !== item.id);
    const canFocus = (candidate: BadgeListItem) => !candidate.disabled;
    const target =
      next.slice(index).find(canFocus) ?? next.slice(0, index).reverse().find(canFocus);

    setItems(next);
    onRemove?.(item, index);
    const text = removedMessage?.(item) ?? `Removed ${item.label}`;
    setStatus((previous) => ({ key: (previous?.key ?? 0) + 1, text }));

    // The target's button is already mounted, so focus can move before the removed badge
    // finishes animating out (it turns inert while exiting).
    const button = target ? findRemoveButton(target.id) : null;
    if (button) button.focus();
    else if (fallbackFocusRef?.current) fallbackFocusRef.current.focus();
    else listRef.current?.focus();
  };

  const isEmpty = items.length === 0;

  return (
    <>
      <ul
        ref={mergedRef}
        role="list"
        tabIndex={-1}
        data-slot="badge-list"
        data-state={isEmpty ? "empty" : "filled"}
        data-disabled={dataAttr(disabled)}
        className={cn(
          "relative flex max-w-full min-w-0 flex-wrap items-center gap-2 outline-none",
          className,
        )}
        {...props}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {items.map((item, index) => (
            <motion.li
              key={item.id}
              data-item-id={item.id}
              layout={reduceMotion ? false : "position"}
              data-slot="badge-list-item"
              className={cn("flex max-w-full min-w-0", classNames?.item)}
            >
              <Badge
                presence
                variant={item.variant ?? variant}
                size={size}
                icon={item.icon}
                title={item.label}
                disabled={disabled || item.disabled}
                removeLabel={removeLabel?.(item)}
                onRemove={() => handleRemove(item, index)}
                className={classNames?.badge}
              >
                {item.label}
              </Badge>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {isEmpty && empty !== undefined && (
        <div
          data-slot="badge-list-empty"
          className={cn("text-sm text-muted-foreground", classNames?.empty)}
        >
          {empty}
        </div>
      )}
      <span
        role="status"
        aria-live="polite"
        aria-atomic
        data-slot="badge-list-status"
        className={cn("sr-only", classNames?.status)}
      >
        {status && <span key={status.key}>{status.text}</span>}
      </span>
    </>
  );
}
