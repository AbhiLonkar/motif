import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  clampInteger,
  dataAttr,
  Grid,
  GridItem,
  type GridLayoutProps,
  type SlotClassNames,
} from "./grid";

export interface InfiniteGridLoadContext {
  /** Aborted when `resetKey` changes or the grid unmounts: check it before appending results. */
  signal: AbortSignal;
}

export type InfiniteGridStatus = "idle" | "loading" | "error";

export type InfiniteGridSlot =
  | "grid"
  | "item"
  | "skeleton"
  | "sentinel"
  | "footer"
  | "loadMore"
  | "error"
  | "end"
  | "empty"
  | "status";

export type InfiniteGridProps<T extends { id: React.Key }> = Omit<
  React.ComponentProps<"div">,
  "children"
> &
  GridLayoutProps & {
    /** Everything loaded so far. You own the list: append to it inside `onLoadMore`. */
    items: readonly T[];
    renderItem: (item: T, index: number) => React.ReactNode;
    /**
     * Load the next page and append it to `items`. Must return a promise; resolve with the number
     * of items added to customise the announcement (otherwise it's derived from `items`). Never
     * called again while a previous call is pending.
     */
    onLoadMore: (context: InfiniteGridLoadContext) => Promise<unknown>;
    /** False once the end of the list is reached. */
    hasMore: boolean;
    /**
     * Change it when the query changes (search, filter): the pending request is aborted, its
     * result ignored, the error cleared and loading starts over for the new key.
     */
    resetKey?: React.Key | null;
    /** Load automatically when the sentinel nears the viewport. Default true. The button always works. */
    autoLoad?: boolean;
    /** IntersectionObserver rootMargin of the sentinel. Default "0px 0px 400px 0px" (preload). */
    rootMargin?: string;
    /** Placeholder cell while loading (e.g. your Skeleton). Default: a muted block. */
    renderSkeleton?: (index: number) => React.ReactNode;
    /** Placeholder cells per load, 0–24. Default 3. */
    skeletonCount?: number;
    /** Replaces the default error text above the retry button. */
    renderError?: (error: unknown) => React.ReactNode;
    /** Default "Couldn't load more items." */
    errorMessage?: string;
    /** Default "Load more". */
    loadMoreLabel?: React.ReactNode;
    /** Shown on the button while loading, and announced. Default "Loading more items". */
    loadingLabel?: string;
    /** Default "Try again". */
    retryLabel?: React.ReactNode;
    /** Shown after the last page (`null` hides it). Default "You've reached the end." */
    endMessage?: React.ReactNode;
    /** Shown when there are no items and nothing more to load. Default "Nothing here yet." */
    empty?: React.ReactNode;
    /** Polite announcement after a load. Default "12 more items loaded". */
    loadedMessage?: (count: number) => string;
    /** Arrow-key navigation between items (see Grid). */
    keyboardNavigation?: boolean;
    /** Accessible name of the list in keyboard mode. Default "Results". */
    gridLabel?: string;
    classNames?: SlotClassNames<InfiniteGridSlot>;
  };

interface RequestState {
  key: React.Key | null | undefined;
  status: InfiniteGridStatus;
  /** Request number; 0 = nothing requested for this key yet. */
  seq: number;
  /** items.length when the request started. */
  from: number;
  /** Count reported by onLoadMore's promise. */
  loaded?: number;
  error?: unknown;
}

const DEFAULT_SKELETONS = 3;
const MAX_SKELETONS = 24;

function defaultLoadedMessage(count: number) {
  return `${count} more ${count === 1 ? "item" : "items"} loaded`;
}

const buttonClass = cn(
  "inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-input bg-background px-4 text-sm font-medium text-foreground shadow-xs",
  "transition-[color,background-color,border-color] duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  "aria-busy:cursor-wait aria-disabled:opacity-70 [&_svg]:size-4 [&_svg]:shrink-0",
);

/**
 * A grid that loads more items as you scroll.
 *
 * - **Triggers:** an IntersectionObserver sentinel below the grid (preloads 400px early) **and** a
 *   real "Load more" button, so it works without IntersectionObserver, with the keyboard, and
 *   with `autoLoad={false}`.
 * - **States:** loading (placeholder cells from `renderSkeleton`, `aria-busy`), error (message +
 *   retry; never retried automatically), end of list (`hasMore={false}`), empty.
 * - **Races:** one request at a time (the IntersectionObserver and the button can't double-fire).
 *   Changing `resetKey` aborts the pending request (`signal`) and ignores its result. A load that
 *   adds nothing doesn't auto-repeat (no request loops); the button still works.
 * - **Scroll:** items are appended below and the placeholders occupy the space the new items
 *   take, so the scroll position doesn't jump. The button stays mounted (soft-disabled) while
 *   loading, so keyboard focus is kept; at the end focus moves to the footer.
 * - **Announcements:** "N more items loaded" / errors in a polite sr-only live region.
 *
 * `data-state` on the root: `idle | loading | error | end | empty`.
 */
export function InfiniteGrid<T extends { id: React.Key }>({
  className,
  classNames,
  items,
  renderItem,
  onLoadMore,
  hasMore,
  resetKey,
  autoLoad = true,
  rootMargin = "0px 0px 400px 0px",
  renderSkeleton,
  skeletonCount = DEFAULT_SKELETONS,
  renderError,
  errorMessage = "Couldn't load more items.",
  loadMoreLabel = "Load more",
  loadingLabel = "Loading more items",
  retryLabel = "Try again",
  endMessage = "You've reached the end.",
  empty = "Nothing here yet.",
  loadedMessage = defaultLoadedMessage,
  keyboardNavigation = false,
  gridLabel = "Results",
  columns,
  minItemWidth,
  autoFit,
  gap,
  ...props
}: InfiniteGridProps<T>) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const [request, setRequest] = React.useState<RequestState>({
    key: resetKey,
    status: "idle",
    seq: 0,
    from: 0,
  });
  // State recorded for an older resetKey is stale: start fresh (derived, no effect).
  const current: RequestState = Object.is(request.key, resetKey)
    ? request
    : { key: resetKey, status: "idle", seq: 0, from: 0 };

  const inFlight = React.useRef<{ seq: number; controller: AbortController } | null>(null);
  const seqRef = React.useRef(0);
  const sentinelRef = React.useRef<HTMLDivElement>(null);
  const footerRef = React.useRef<HTMLDivElement>(null);
  const buttonHadFocus = React.useRef(false);

  const loadMore = () => {
    if (!hasMore || inFlight.current) return;
    seqRef.current += 1;
    const seq = seqRef.current;
    const controller = new AbortController();
    const key = resetKey;
    const from = items.length;
    inFlight.current = { seq, controller };
    setRequest({ key, status: "loading", seq, from });

    let promise: Promise<unknown>;
    try {
      promise = Promise.resolve(onLoadMore({ signal: controller.signal }));
    } catch (error) {
      promise = Promise.reject(error);
    }
    promise.then(
      (result) => {
        if (inFlight.current?.seq !== seq) return; // aborted / superseded: ignore
        inFlight.current = null;
        const loaded = typeof result === "number" && Number.isFinite(result) ? result : undefined;
        setRequest({ key, status: "idle", seq, from, loaded });
      },
      (error: unknown) => {
        if (inFlight.current?.seq !== seq) return;
        inFlight.current = null;
        setRequest({ key, status: "error", seq, from, error });
      },
    );
  };

  // Abort the pending request when the key changes or on unmount; its result is then ignored.
  React.useEffect(
    () => () => {
      const pending = inFlight.current;
      if (!pending) return;
      pending.controller.abort();
      inFlight.current = null;
    },
    [resetKey],
  );

  // Latest loadMore for the observer callback (updated after each commit, never during render).
  const loadMoreRef = React.useRef<() => void>(() => {});
  React.useEffect(() => {
    loadMoreRef.current = loadMore;
  });

  const loading = current.status === "loading";
  const failed = current.status === "error";
  // A finished load that added nothing: don't auto-load again until items change.
  const stalled = current.status === "idle" && current.seq > 0 && items.length <= current.from;
  const canAutoLoad = autoLoad && hasMore && current.status === "idle" && !stalled;

  // A fresh observer each time loading becomes possible again: its first callback reports the
  // current intersection, so a sentinel that is still visible after a load triggers the next one.
  React.useEffect(() => {
    const node = sentinelRef.current;
    if (!canAutoLoad || !node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadMoreRef.current();
      },
      { rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [canAutoLoad, rootMargin, items.length, resetKey]);

  // The button unmounts at the end of the list: keep keyboard users in place.
  React.useLayoutEffect(() => {
    if (hasMore || !buttonHadFocus.current) return;
    buttonHadFocus.current = false;
    const focused = document.activeElement;
    if (focused === null || focused === document.body) footerRef.current?.focus();
  }, [hasMore]);

  const isEmpty = items.length === 0 && !hasMore && !loading && !failed;
  const showSkeletons = loading || (items.length === 0 && hasMore && !failed);
  const skeletons = showSkeletons
    ? (clampInteger(skeletonCount, 0, MAX_SKELETONS) ?? DEFAULT_SKELETONS)
    : 0;

  let announcement = "";
  if (loading) announcement = loadingLabel;
  else if (failed) announcement = errorMessage;
  else if (current.seq > 0) {
    const count = current.loaded ?? Math.max(0, items.length - current.from);
    if (count > 0) announcement = loadedMessage(count);
  }

  const state = loading
    ? "loading"
    : failed
      ? "error"
      : isEmpty
        ? "empty"
        : !hasMore
          ? "end"
          : "idle";

  return (
    <div
      data-slot="infinite-grid"
      data-state={state}
      aria-busy={loading || undefined}
      className={cn("flex max-w-full min-w-0 flex-col gap-4", className)}
      {...props}
    >
      <Grid
        columns={columns}
        minItemWidth={minItemWidth}
        autoFit={autoFit}
        gap={gap}
        keyboardNavigation={keyboardNavigation}
        aria-label={keyboardNavigation ? gridLabel : undefined}
        className={cn(isEmpty && "hidden", classNames?.grid)}
      >
        {items.map((item, index) => (
          <GridItem key={item.id} data-slot="infinite-grid-item" className={classNames?.item}>
            {renderItem(item, index)}
          </GridItem>
        ))}
        {Array.from({ length: skeletons }, (_, index) => (
          <div
            key={`skeleton-${index}`}
            aria-hidden
            data-slot="infinite-grid-skeleton"
            className={cn("min-w-0", classNames?.skeleton)}
          >
            {renderSkeleton ? (
              renderSkeleton(index)
            ) : (
              <div
                className={cn(
                  "h-40 rounded-xl bg-muted",
                  !reduceMotion && "animate-pulse",
                )}
              />
            )}
          </div>
        ))}
      </Grid>

      <div
        ref={sentinelRef}
        aria-hidden
        data-slot="infinite-grid-sentinel"
        className={cn("pointer-events-none h-px w-full", classNames?.sentinel)}
      />

      <div
        ref={footerRef}
        tabIndex={-1}
        data-slot="infinite-grid-footer"
        className={cn(
          "flex min-w-0 flex-col items-center gap-3 text-center text-sm text-muted-foreground outline-none",
          classNames?.footer,
        )}
      >
        {failed && (
          <div
            data-slot="infinite-grid-error"
            data-state="error"
            className={cn("flex items-center gap-2 text-destructive", classNames?.error)}
          >
            {renderError ? (
              renderError(current.error)
            ) : (
              <>
                <CircleAlert aria-hidden className="size-4 shrink-0" />
                <span>{errorMessage}</span>
              </>
            )}
          </div>
        )}
        {hasMore && (
          <button
            type="button"
            data-slot="infinite-grid-load-more"
            data-loading={dataAttr(loading)}
            aria-busy={loading || undefined}
            aria-disabled={loading || undefined}
            className={cn(buttonClass, classNames?.loadMore)}
            onClick={loadMore}
            onFocus={() => {
              buttonHadFocus.current = true;
            }}
            onBlur={(event) => {
              if (event.relatedTarget !== null) buttonHadFocus.current = false;
            }}
          >
            {loading && (
              <LoaderCircle aria-hidden className={cn(!reduceMotion && "animate-spin")} />
            )}
            {loading ? loadingLabel : failed ? retryLabel : loadMoreLabel}
          </button>
        )}
        {!hasMore && items.length > 0 && endMessage !== null && (
          <p data-slot="infinite-grid-end" className={classNames?.end}>
            {endMessage}
          </p>
        )}
        {isEmpty && (
          <div
            data-slot="infinite-grid-empty"
            data-state="empty"
            className={cn(
              "w-full rounded-xl border border-dashed border-border px-4 py-10",
              classNames?.empty,
            )}
          >
            {empty}
          </div>
        )}
      </div>

      <p
        role="status"
        aria-live="polite"
        aria-atomic
        data-slot="infinite-grid-status"
        className={cn("sr-only", classNames?.status)}
      >
        {announcement && <span key={`${current.status}-${current.seq}`}>{announcement}</span>}
      </p>
    </div>
  );
}
