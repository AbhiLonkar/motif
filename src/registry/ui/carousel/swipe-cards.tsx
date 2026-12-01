import * as React from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotionConfig,
  useTransform,
  type AnimationPlaybackControls,
} from "motion/react";
import { Heart, Undo2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/lib/motion";
import { type SlotClassNames } from "@/lib/compose";
import { useDrag } from "@/lib/use-drag";
import { useMergedRefs } from "@/lib/use-merged-refs";

export type SwipeCardDirection = "left" | "right";

export type SwipeCardsSlot = "stack" | "card" | "actions" | "action" | "empty" | "status";

type SwipeCardsLabelProps =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-label"?: string; "aria-labelledby": string };

export type SwipeCardsProps<T> = Omit<
  React.ComponentProps<"div">,
  "children" | "aria-label" | "aria-labelledby"
> &
  SwipeCardsLabelProps & {
    items: readonly T[];
    /** Stable key per item. */
    getKey: (item: T) => string;
    renderCard: (item: T) => React.ReactNode;
    /** Accessible name of a card (also used in announcements). */
    getCardLabel: (item: T) => string;
    /** A card was dismissed (drag, keyboard or button). */
    onSwipe?: (direction: SwipeCardDirection, item: T) => void;
    /** The last swipe was undone. */
    onUndo?: (item: T, direction: SwipeCardDirection) => void;
    /** Shown when every card has been dismissed. Default "You're all caught up". */
    empty?: React.ReactNode;
    /** Button labels and announcement verbs. */
    labels?: { left?: string; right?: string; undo?: string };
    /** Cards drawn behind the top one. Default 2. */
    peek?: number;
    classNames?: SlotClassNames<SwipeCardsSlot>;
  };

const FLING_DISTANCE = 1.5; // × card width
const ROTATE_PER_PX = 0.06; // degrees per px dragged
const MAX_ROTATE = 18;
const PEEK_SCALE_STEP = 0.05;
const PEEK_OFFSET_STEP = 10; // px

interface HistoryEntry {
  key: string;
  direction: SwipeCardDirection;
}

/**
 * A stack of cards to dismiss left or right (dating-app style). Never swipe-only: every swipe
 * has a keyboard (←/→ on the focused card) and a visible button equivalent, plus Undo. Each
 * action is announced in a polite live region. When the deck is empty, `empty` is shown and
 * focus moves to Undo.
 *
 * Drag uses `useDrag` (horizontal; `touch-action: pan-y` keeps page scrolling). Reduced
 * motion: cards leave with a short fade instead of flying away.
 *
 * Slots: `stack` (swipe-cards-stack), `card` (swipe-cards-card), `actions`
 * (swipe-cards-actions), `action` (swipe-cards-action), `empty` (swipe-cards-empty), `status`
 * (swipe-cards-status).
 */
export function SwipeCards<T>({
  items,
  getKey,
  renderCard,
  getCardLabel,
  onSwipe,
  onUndo,
  empty,
  labels,
  peek: peekProp = 2,
  classNames,
  className,
  ...props
}: SwipeCardsProps<T>) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const peek = Number.isFinite(peekProp) ? Math.min(Math.max(Math.floor(peekProp), 0), 4) : 2;
  const leftLabel = labels?.left ?? "Nope";
  const rightLabel = labels?.right ?? "Like";
  const undoLabel = labels?.undo ?? "Undo";

  const [history, setHistory] = React.useState<HistoryEntry[]>([]);
  const [announcement, setAnnouncement] = React.useState("");
  const [enterFrom, setEnterFrom] = React.useState<HistoryEntry | null>(null);
  const dismissed = new Set(history.map((h) => h.key));
  const remaining = items.filter((item) => !dismissed.has(getKey(item)));
  const top = remaining[0];

  const flingRef = React.useRef<((direction: SwipeCardDirection) => void) | null>(null);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const undoRef = React.useRef<HTMLButtonElement>(null);
  const restoreFocusRef = React.useRef(false);

  const commit = (direction: SwipeCardDirection, item: T) => {
    setHistory((prev) => [...prev, { key: getKey(item), direction }]);
    setEnterFrom(null);
    setAnnouncement(`${direction === "right" ? rightLabel : leftLabel}: ${getCardLabel(item)}`);
    onSwipe?.(direction, item);
  };

  const swipe = (direction: SwipeCardDirection) => {
    if (!top) return;
    restoreFocusRef.current = cardRef.current?.contains(document.activeElement) ?? false;
    if (flingRef.current) flingRef.current(direction);
    else commit(direction, top);
  };

  const undo = () => {
    const last = history[history.length - 1];
    if (!last) return;
    const item = items.find((i) => getKey(i) === last.key);
    setHistory((prev) => prev.slice(0, -1));
    setEnterFrom(last);
    restoreFocusRef.current = false;
    if (item) {
      setAnnouncement(`${undoLabel}: ${getCardLabel(item)}`);
      onUndo?.(item, last.direction);
    }
  };

  // After a keyboard swipe, keep focus on the new top card; when empty, on Undo.
  const topKey = top ? getKey(top) : null;
  React.useEffect(() => {
    if (!restoreFocusRef.current) return;
    restoreFocusRef.current = false;
    (cardRef.current ?? undoRef.current)?.focus();
  }, [topKey]);

  const actionClassName = cn(
    "inline-flex size-12 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-foreground shadow-sm",
    "transition-[background-color,scale,opacity] duration-motion-fast ease-motion-out hover:bg-accent active:scale-95",
    "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100 [&_svg]:size-5",
    classNames?.action,
  );

  return (
    <div
      role="region"
      aria-roledescription="card stack"
      data-slot="swipe-cards"
      data-state={top ? "active" : "empty"}
      className={cn("flex w-full max-w-sm flex-col items-center gap-4", className)}
      {...props}
    >
      <div data-slot="swipe-cards-stack" className={cn("relative grid w-full", classNames?.stack)}>
        {top === undefined ? (
          <div
            data-slot="swipe-cards-empty"
            data-state="empty"
            className={cn(
              "flex min-h-64 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border p-6 text-center text-muted-foreground [grid-area:1/1]",
              classNames?.empty,
            )}
          >
            {empty ?? <p>You&rsquo;re all caught up.</p>}
          </div>
        ) : (
          remaining
            .slice(0, peek + 1)
            .reverse()
            .map((item) => {
              const key = getKey(item);
              const depth = remaining.indexOf(item);
              if (depth === 0) {
                return (
                  <TopCard
                    key={key}
                    ref={cardRef}
                    label={getCardLabel(item)}
                    enterFrom={enterFrom?.key === key ? enterFrom.direction : null}
                    reduceMotion={reduceMotion}
                    flingRef={flingRef}
                    onCommit={(direction) => commit(direction, item)}
                    onKeyboardSwipe={swipe}
                    className={classNames?.card}
                  >
                    {renderCard(item)}
                  </TopCard>
                );
              }
              return (
                <div
                  key={key}
                  aria-hidden
                  inert
                  data-slot="swipe-cards-card"
                  data-depth={depth}
                  style={{
                    transform: `translateY(${depth * PEEK_OFFSET_STEP}px) scale(${1 - depth * PEEK_SCALE_STEP})`,
                  }}
                  className={cn(
                    "pointer-events-none origin-bottom [grid-area:1/1]",
                    !reduceMotion && "transition-transform duration-motion-base ease-motion-out",
                    classNames?.card,
                  )}
                >
                  {renderCard(item)}
                </div>
              );
            })
        )}
      </div>

      <div
        data-slot="swipe-cards-actions"
        className={cn("flex items-center gap-3", classNames?.actions)}
      >
        <button
          type="button"
          data-slot="swipe-cards-action"
          data-action="left"
          aria-label={leftLabel}
          title={`${leftLabel} (←)`}
          disabled={!top}
          onClick={() => swipe("left")}
          className={actionClassName}
        >
          <X aria-hidden />
        </button>
        <button
          ref={undoRef}
          type="button"
          data-slot="swipe-cards-action"
          data-action="undo"
          aria-label={undoLabel}
          title={undoLabel}
          disabled={history.length === 0}
          onClick={undo}
          className={cn(actionClassName, "size-10 [&_svg]:size-4")}
        >
          <Undo2 aria-hidden />
        </button>
        <button
          type="button"
          data-slot="swipe-cards-action"
          data-action="right"
          aria-label={rightLabel}
          title={`${rightLabel} (→)`}
          disabled={!top}
          onClick={() => swipe("right")}
          className={actionClassName}
        >
          <Heart aria-hidden />
        </button>
      </div>

      <p
        role="status"
        aria-live="polite"
        aria-atomic
        data-slot="swipe-cards-status"
        className={cn("sr-only", classNames?.status)}
      >
        {announcement}
      </p>
    </div>
  );
}

interface TopCardProps {
  ref: React.Ref<HTMLDivElement>;
  label: string;
  enterFrom: SwipeCardDirection | null;
  reduceMotion: boolean;
  flingRef: React.RefObject<((direction: SwipeCardDirection) => void) | null>;
  onCommit: (direction: SwipeCardDirection) => void;
  onKeyboardSwipe: (direction: SwipeCardDirection) => void;
  className?: string;
  children: React.ReactNode;
}

function TopCard({
  ref,
  label,
  enterFrom,
  reduceMotion,
  flingRef,
  onCommit,
  onKeyboardSwipe,
  className,
  children,
}: TopCardProps) {
  const nodeRef = React.useRef<HTMLDivElement | null>(null);
  const x = useMotionValue(0);
  const opacity = useMotionValue(1);
  const rotate = useTransform(x, (v) =>
    reduceMotion ? 0 : Math.max(-MAX_ROTATE, Math.min(MAX_ROTATE, v * ROTATE_PER_PX)),
  );
  const controlsRef = React.useRef<AnimationPlaybackControls | null>(null);
  const leavingRef = React.useRef(false);
  const onCommitRef = React.useRef(onCommit);
  React.useEffect(() => {
    onCommitRef.current = onCommit;
  });

  const width = () => nodeRef.current?.offsetWidth ?? 320;

  const fling = React.useCallback(
    (direction: SwipeCardDirection) => {
      if (leavingRef.current) return;
      leavingRef.current = true;
      controlsRef.current?.stop();
      const finish = () => onCommitRef.current(direction);
      if (reduceMotion) {
        controlsRef.current = animate(opacity, 0, { duration: duration.fast, ease: ease.out });
      } else {
        const target = (direction === "right" ? 1 : -1) * width() * FLING_DISTANCE;
        controlsRef.current = animate(x, target, { duration: duration.base, ease: ease.in });
      }
      void controlsRef.current.then(finish);
    },
    [opacity, x, reduceMotion],
  );

  // Expose fling to the buttons; stop animations on unmount.
  React.useEffect(() => {
    flingRef.current = fling;
    return () => {
      if (flingRef.current === fling) flingRef.current = null;
    };
  }, [fling, flingRef]);
  React.useEffect(() => () => controlsRef.current?.stop(), []);

  // An undone card flies back in from the side it left.
  React.useEffect(() => {
    if (!enterFrom) return;
    if (reduceMotion) {
      opacity.jump(0);
      controlsRef.current = animate(opacity, 1, { duration: duration.fast, ease: ease.out });
      return;
    }
    x.jump((enterFrom === "right" ? 1 : -1) * width() * FLING_DISTANCE);
    controlsRef.current = animate(x, 0, spring.gentle);
    // Only on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const drag = useDrag({
    axis: "x",
    dir: "ltr",
    swipeDistance: 100,
    onDrag: (state) => {
      if (!leavingRef.current) x.set(state.dx);
    },
    onDragEnd: (state) => {
      if (leavingRef.current) return;
      if (state.swipe === 0) {
        controlsRef.current = animate(x, 0, spring.snappy);
        return;
      }
      const sign = state.flick ? Math.sign(state.vx) : Math.sign(state.dx);
      fling(sign > 0 ? "right" : "left");
    },
    onDragCancel: () => {
      controlsRef.current = animate(x, 0, spring.snappy);
    },
  });

  const setRefs = useMergedRefs(nodeRef, ref);

  return (
    <motion.div
      ref={setRefs}
      role="group"
      aria-roledescription="card"
      aria-label={label}
      aria-keyshortcuts="ArrowLeft ArrowRight"
      tabIndex={0}
      data-slot="swipe-cards-card"
      data-depth={0}
      onPointerDown={drag.bind.onPointerDown}
      onPointerMove={drag.bind.onPointerMove}
      onPointerUp={drag.bind.onPointerUp}
      onPointerCancel={drag.bind.onPointerCancel}
      onLostPointerCapture={drag.bind.onLostPointerCapture}
      onClickCapture={drag.bind.onClickCapture}
      onDragStartCapture={(event) => event.preventDefault()}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          onKeyboardSwipe(event.key === "ArrowRight" ? "right" : "left");
        }
      }}
      style={{ x, rotate, opacity }}
      className={cn(
        "relative z-10 cursor-grab touch-pan-y rounded-xl outline-none select-none [grid-area:1/1] data-dragging:cursor-grabbing",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className,
      )}
    >
      {children}
    </motion.div>
  );
}
