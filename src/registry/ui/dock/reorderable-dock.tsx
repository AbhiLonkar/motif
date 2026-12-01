import * as React from "react";
import { Reorder, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { RovingFocusProvider, useRovingFocus, useRovingFocusItem } from "@/lib/use-roving-focus";
import { DockBadge, DockIcon, dataAttr, dockControlClassName } from "./dock";

export interface ReorderableDockItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  onClick?: () => void;
}

export interface ReorderInfo<T> {
  item: T;
  from: number;
  to: number;
}

type LabelProps =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-label"?: string; "aria-labelledby": string };

export type ReorderableDockSlot = "background" | "list" | "item" | "status";

export type ReorderableDockProps<T extends ReorderableDockItem> = Omit<
  React.ComponentProps<"div">,
  "children" | "defaultValue" | "aria-label" | "aria-labelledby" | "dir"
> &
  LabelProps & {
    /** Controlled order. */
    value?: readonly T[];
    defaultValue?: readonly T[];
    /** Every order change (live while dragging). */
    onValueChange?: (items: readonly T[]) => void;
    /** Once per completed move (drop), with the moved item and its old / new index. */
    onReorder?: (items: readonly T[], info: ReorderInfo<T>) => void;
    orientation?: "horizontal" | "vertical";
    dir?: "ltr" | "rtl";
    /** Announcement texts. */
    messages?: {
      instructions?: string;
      grabbed?: (label: string, position: number, count: number) => string;
      moved?: (label: string, position: number, count: number) => string;
      dropped?: (label: string, position: number, count: number) => string;
      cancelled?: (label: string, position: number, count: number) => string;
    };
    classNames?: SlotClassNames<ReorderableDockSlot>;
  };

const DEFAULT_MESSAGES = {
  instructions: "Press Space to pick up and reorder. Arrow keys move, Space drops, Escape cancels.",
  grabbed: (l: string, p: number, n: number) =>
    `${l} picked up, position ${p} of ${n}. Use the arrow keys to move, Space to drop, Escape to cancel.`,
  moved: (l: string, p: number, n: number) => `${l} moved to position ${p} of ${n}.`,
  dropped: (l: string, p: number, n: number) => `${l} dropped at position ${p} of ${n}.`,
  cancelled: (l: string, p: number, n: number) =>
    `Reorder cancelled. ${l} returned to position ${p} of ${n}.`,
};

function move<T>(list: readonly T[], from: number, to: number) {
  const next = [...list];
  const [item] = next.splice(from, 1);
  if (item !== undefined) next.splice(to, 0, item);
  return next;
}

/**
 * A dock whose items can be reordered by dragging (motion `Reorder`) or with the keyboard:
 * Space picks the focused item up, arrow keys (Home / End) move it, Space drops, Escape
 * cancels. Every step is announced in a polite live region. A toolbar (one tab stop, arrows
 * move focus when nothing is picked up). `onReorder` fires once per completed move.
 */
export function ReorderableDock<T extends ReorderableDockItem>({
  value,
  defaultValue,
  onValueChange,
  onReorder,
  orientation = "horizontal",
  dir,
  messages: messagesProp,
  classNames,
  className,
  ...props
}: ReorderableDockProps<T>) {
  const messages = { ...DEFAULT_MESSAGES, ...messagesProp };
  const reduceMotion = Boolean(useReducedMotionConfig());
  const vertical = orientation === "vertical";
  const instructionsId = `${React.useId()}-instructions`;
  const [items, setItems] = useControllableState<readonly T[]>({
    value,
    defaultValue: defaultValue ?? [],
    onChange: onValueChange,
  });
  const [grabbed, setGrabbed] = React.useState<{
    id: string;
    from: number;
    original: readonly T[];
  } | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const buttons = React.useRef(new Map<string, HTMLButtonElement>());
  const dragRef = React.useRef<{ id: string; from: number } | null>(null);
  const justDraggedRef = React.useRef(false);
  const roving = useRovingFocus({ orientation, dir });
  const count = items.length;

  // Moving an element in the DOM can drop focus: keep it on the picked-up item.
  React.useEffect(() => {
    if (!grabbed) return;
    const button = buttons.current.get(grabbed.id);
    if (button && document.activeElement !== button) button.focus();
  }, [items, grabbed]);

  const indexOf = (id: string) => items.findIndex((i) => i.id === id);

  const drop = (item: T) => {
    if (!grabbed) return;
    const to = indexOf(item.id);
    setAnnouncement(messages.dropped(item.label, to + 1, count));
    if (to !== grabbed.from) onReorder?.(items, { item, from: grabbed.from, to });
    setGrabbed(null);
  };

  const onItemKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, item: T) => {
    const index = indexOf(item.id);
    const isGrabbed = grabbed?.id === item.id;
    if (event.key === " ") {
      event.preventDefault();
      if (event.repeat) return;
      if (isGrabbed) drop(item);
      else {
        setGrabbed({ id: item.id, from: index, original: items });
        setAnnouncement(messages.grabbed(item.label, index + 1, count));
      }
      return;
    }
    if (!isGrabbed) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      const original = grabbed.original;
      setItems(original);
      setGrabbed(null);
      setAnnouncement(messages.cancelled(item.label, grabbed.from + 1, original.length));
      return;
    }
    const rtl = (dir ?? getComputedStyle(event.currentTarget).direction) === "rtl";
    let to = index;
    if (vertical ? event.key === "ArrowDown" : event.key === (rtl ? "ArrowLeft" : "ArrowRight"))
      to = index + 1;
    else if (vertical ? event.key === "ArrowUp" : event.key === (rtl ? "ArrowRight" : "ArrowLeft"))
      to = index - 1;
    else if (event.key === "Home") to = 0;
    else if (event.key === "End") to = count - 1;
    else if (event.key === "Tab") {
      drop(item);
      return;
    } else return;
    // Handled here: the toolbar's roving focus must not also move focus.
    event.preventDefault();
    to = Math.min(Math.max(to, 0), count - 1);
    if (to === index) return;
    setItems(move(items, index, to));
    setAnnouncement(messages.moved(item.label, to + 1, count));
  };

  return (
    <div
      role="toolbar"
      aria-orientation={orientation}
      data-slot="reorderable-dock"
      data-orientation={orientation}
      data-reordering={dataAttr(grabbed !== null)}
      dir={dir}
      className={cn(
        "[--dock-gap:0.375rem] [--dock-icon-size:1.375rem] [--dock-item-size:2.75rem] [--dock-padding:0.375rem] [--dock-radius:1.25rem]",
        "relative isolate flex w-fit max-w-full min-w-0",
        className,
      )}
      onKeyDown={roving.onKeyDown}
      onBlur={roving.onBlur}
      {...props}
    >
      <span
        aria-hidden
        data-slot="reorderable-dock-background"
        className={cn(
          "pointer-events-none absolute inset-0 -z-10 rounded-(--dock-radius) border border-border bg-background/85 shadow-lg",
          classNames?.background,
        )}
      />
      <RovingFocusProvider value={roving}>
        <Reorder.Group
          as="div"
          axis={vertical ? "y" : "x"}
          values={items as T[]}
          onReorder={(next: T[]) => setItems(next)}
          data-slot="reorderable-dock-list"
          className={cn(
            "flex min-w-0 items-center gap-(--dock-gap) p-(--dock-padding)",
            vertical ? "flex-col" : "flex-row",
            classNames?.list,
          )}
        >
          {items.map((item) => (
            <ReorderableItem
              key={item.id}
              item={item}
              grabbed={grabbed?.id === item.id}
              reduceMotion={reduceMotion}
              instructionsId={instructionsId}
              className={classNames?.item}
              registerButton={(node) => {
                if (node) buttons.current.set(item.id, node);
                else buttons.current.delete(item.id);
              }}
              onKeyDown={(event) => onItemKeyDown(event, item)}
              onDragStart={() => {
                dragRef.current = { id: item.id, from: indexOf(item.id) };
                justDraggedRef.current = true;
              }}
              onDragEnd={() => {
                const start = dragRef.current;
                dragRef.current = null;
                // The click that follows the release must not activate the item.
                window.setTimeout(() => {
                  justDraggedRef.current = false;
                }, 0);
                if (!start) return;
                const to = indexOf(item.id);
                if (to !== start.from) {
                  setAnnouncement(messages.dropped(item.label, to + 1, count));
                  onReorder?.(items, { item, from: start.from, to });
                }
              }}
              onActivate={() => {
                if (justDraggedRef.current || grabbed) return;
                item.onClick?.();
              }}
            />
          ))}
        </Reorder.Group>
      </RovingFocusProvider>
      <span id={instructionsId} className="sr-only">
        {messages.instructions}
      </span>
      <p
        role="status"
        aria-live="polite"
        aria-atomic
        data-slot="reorderable-dock-status"
        className={cn("sr-only", classNames?.status)}
      >
        {announcement}
      </p>
    </div>
  );
}

function ReorderableItem<T extends ReorderableDockItem>({
  item,
  grabbed,
  reduceMotion,
  instructionsId,
  className,
  registerButton,
  onKeyDown,
  onDragStart,
  onDragEnd,
  onActivate,
}: {
  item: T;
  grabbed: boolean;
  reduceMotion: boolean;
  instructionsId: string;
  className?: string;
  registerButton: (node: HTMLButtonElement | null) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onActivate: () => void;
}) {
  const roving = useRovingFocusItem({ value: item.id });
  const rovingRef = roving.ref;
  const ref = React.useCallback(
    (node: HTMLButtonElement | null) => {
      registerButton(node);
      const cleanup = rovingRef?.(node);
      return () => {
        registerButton(null);
        if (typeof cleanup === "function") cleanup();
      };
    },
    // registerButton is recreated each render but only writes to a Map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rovingRef, item.id],
  );
  return (
    <Reorder.Item
      as="div"
      value={item}
      // motion makes draggable elements focusable (tabindex=0); the button is the tab stop.
      tabIndex={-1}
      data-slot="reorderable-dock-item"
      data-grabbed={dataAttr(grabbed)}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      transition={reduceMotion ? { duration: 0 } : undefined}
      className={cn(
        "group/dock-item relative flex size-(--dock-item-size) shrink-0 cursor-grab touch-none active:cursor-grabbing",
        className,
      )}
    >
      <button
        ref={ref}
        type="button"
        tabIndex={roving.tabIndex}
        onFocus={roving.onFocus}
        aria-describedby={instructionsId}
        data-slot="dock-item-control"
        data-grabbed={dataAttr(grabbed)}
        onKeyDown={onKeyDown}
        onKeyUp={(event) => {
          // Space activates buttons on keyup; it is reserved for pick up / drop here.
          if (event.key === " ") event.preventDefault();
        }}
        onClick={onActivate}
        className={cn(
          dockControlClassName,
          "data-grabbed:-translate-y-1 data-grabbed:bg-accent data-grabbed:ring-2 data-grabbed:ring-primary",
          !reduceMotion && "transition-[translate,background-color]",
        )}
      >
        <DockIcon>{item.icon}</DockIcon>
        <span className="sr-only">{item.label}</span>
        {item.badge !== undefined && <DockBadge value={item.badge} />}
      </button>
      <span
        aria-hidden
        className="pointer-events-none absolute start-1/2 bottom-full mb-2 -translate-x-1/2 rounded-md border border-border bg-popover px-2 py-1 text-xs font-medium whitespace-nowrap text-popover-foreground opacity-0 shadow-md transition-opacity duration-motion-fast group-hover/dock-item:opacity-100 group-has-[:focus-visible]/dock-item:opacity-100 rtl:translate-x-1/2"
      >
        {item.label}
      </span>
    </Reorder.Item>
  );
}
