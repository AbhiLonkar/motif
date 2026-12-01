import * as React from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";

export type LoadMorePaginationProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Items currently shown. */
  shown: number;
  /** Total items (unknown → omit; the progress bar is then hidden). */
  total?: number;
  /** Load the next batch. May return a promise: busy until it settles; clicks while busy are ignored. */
  onLoadMore: () => unknown;
  /** Default: `shown < total` (or true when total is unknown). */
  hasMore?: boolean;
  loading?: boolean;
  locale?: string;
  loadMoreLabel?: React.ReactNode;
  loadingLabel?: string;
  /** Default "Showing 40 of 523" / "Showing 40". */
  format?: (shown: string, total: string | null) => string;
  /** Shown when there is nothing more to load. Default "You've seen all 523". */
  doneMessage?: (total: string) => string;
  classNames?: SlotClassNames<"label" | "progress" | "button">;
};

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

const count = (n: number | undefined) =>
  n !== undefined && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : undefined;

/**
 * "Load more" button with progress ("Showing 40 of 523"); pairs with InfiniteGrid's manual
 * mode or any list. The progress bar is a `progressbar` with current / max values.
 */
export function LoadMorePagination({
  shown: shownProp,
  total: totalProp,
  onLoadMore,
  hasMore: hasMoreProp,
  loading = false,
  locale,
  loadMoreLabel = "Load more",
  loadingLabel = "Loading more",
  format = (shown, total) => (total === null ? `Showing ${shown}` : `Showing ${shown} of ${total}`),
  doneMessage = (total) => `You've seen all ${total}`,
  classNames,
  className,
  ...props
}: LoadMorePaginationProps) {
  const shown = count(shownProp) ?? 0;
  const total = count(totalProp);
  const hasMore = hasMoreProp ?? (total === undefined ? true : shown < total);
  const [pending, setPending] = React.useState(false);
  const busy = loading || pending;
  const run = React.useRef(0);
  const nf = new Intl.NumberFormat(locale);

  React.useEffect(() => {
    const current = run;
    return () => {
      current.current += 1;
    };
  }, []);

  const load = () => {
    if (busy || !hasMore) return;
    const result = onLoadMore();
    if (isThenable(result)) {
      const id = ++run.current;
      setPending(true);
      const done = () => {
        if (run.current === id) setPending(false);
      };
      result.then(done, done);
    }
  };

  const percent = total ? Math.min(100, (shown / total) * 100) : 0;
  const text = format(nf.format(shown), total === undefined ? null : nf.format(total));

  return (
    <div
      data-slot="load-more-pagination"
      data-loading={dataAttr(busy)}
      className={cn("flex w-full max-w-xs flex-col items-center gap-3 text-center", className)}
      {...props}
    >
      <p
        aria-live="polite"
        className={cn("text-sm text-muted-foreground tabular-nums", classNames?.label)}
      >
        {!hasMore && total !== undefined ? doneMessage(nf.format(total)) : text}
      </p>
      {total !== undefined && total > 0 && (
        <div
          role="progressbar"
          aria-label="Items loaded"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={Math.min(shown, total)}
          className={cn("h-1 w-full overflow-hidden rounded-full bg-muted", classNames?.progress)}
        >
          <div
            className="h-full origin-left rounded-full bg-primary transition-transform duration-motion-slow ease-motion-out rtl:origin-right"
            style={{ transform: `scaleX(${percent / 100})` }}
          />
        </div>
      )}
      {hasMore && (
        <button
          type="button"
          data-slot="load-more-pagination-button"
          aria-disabled={busy || undefined}
          onClick={load}
          className={cn(
            "inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md border border-input bg-background px-4 text-sm font-medium text-foreground",
            "transition-colors duration-motion-fast hover:bg-accent hover:text-accent-foreground",
            "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            "aria-disabled:cursor-wait aria-disabled:opacity-70",
            classNames?.button,
          )}
        >
          {busy && (
            <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
          )}
          {busy ? loadingLabel : loadMoreLabel}
        </button>
      )}
    </div>
  );
}
