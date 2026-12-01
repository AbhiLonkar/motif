import * as React from "react";
import { cva } from "class-variance-authority";
import { useReducedMotionConfig } from "motion/react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import {
  getItemRange,
  pageForPageSize,
  usePagination,
  type PaginationItem,
  type PaginationOptions,
} from "./use-pagination";

export { dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Labels
 * -----------------------------------------------------------------------------------------------*/

export interface PaginationLabels {
  /** aria-label of the <nav>. */
  nav: string;
  previous: string;
  next: string;
  first: string;
  last: string;
  /** Accessible name of a page control. */
  page: (page: number) => string;
  /** Visible / announced "Page 3 of 20". */
  pageOf: (page: number, totalPages: number) => string;
}

export const DEFAULT_PAGINATION_LABELS: PaginationLabels = {
  nav: "Pagination",
  previous: "Previous page",
  next: "Next page",
  first: "First page",
  last: "Last page",
  page: (page) => `Page ${page}`,
  pageOf: (page, total) => `Page ${page} of ${total}`,
};

/* -------------------------------------------------------------------------------------------------
 * Styles
 * -----------------------------------------------------------------------------------------------*/

export const paginationItemVariants = cva(
  [
    "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 rounded-md font-medium whitespace-nowrap tabular-nums select-none",
    "transition-[color,background-color,border-color] duration-motion-fast ease-motion-out",
    "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "text-foreground hover:bg-accent hover:text-accent-foreground",
    "aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground aria-[current=page]:hover:bg-primary/90",
    "aria-disabled:pointer-events-none aria-disabled:opacity-50",
    "[&_svg]:size-4 [&_svg]:shrink-0 rtl:[&_svg]:-scale-x-100",
  ],
  {
    variants: {
      size: {
        sm: "h-8 min-w-8 px-2 text-xs",
        md: "h-9 min-w-9 px-2.5 text-sm",
        lg: "h-10 min-w-10 px-3 text-sm",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type PaginationSize = "sm" | "md" | "lg";

const KEYFRAMES =
  "@keyframes motif-pagination-progress{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}" +
  "@media (prefers-reduced-motion:reduce){[data-slot=pagination-indicator]>span{animation:none!important;transform:none!important;width:100%!important;opacity:.6}}";

/** Thin progress line under the controls while loading; absolutely positioned (no layout shift). */
export function PaginationIndicator({ className }: { className?: string }) {
  const reduceMotion = useReducedMotionConfig();
  return (
    <span
      aria-hidden
      data-slot="pagination-indicator"
      className={cn(
        "pointer-events-none absolute inset-x-0 -bottom-1.5 h-0.5 overflow-hidden rounded-full bg-primary/15",
        className,
      )}
    >
      <style href="motif-pagination-keyframes" precedence="motif">
        {KEYFRAMES}
      </style>
      <span
        className={cn(
          "block h-full w-1/3 rounded-full bg-primary",
          reduceMotion
            ? "w-full opacity-60"
            : "animate-[motif-pagination-progress_1.1s_ease-in-out_infinite]",
        )}
      />
    </span>
  );
}

/* -------------------------------------------------------------------------------------------------
 * State
 * -----------------------------------------------------------------------------------------------*/

export interface PaginationStateOptions {
  /** Controlled current page (1-based). */
  page?: number;
  /** Initial page when uncontrolled. Default 1. */
  defaultPage?: number;
  /**
   * Called when the user picks a page. May return a promise: while it is pending the controls
   * are busy and further clicks are **ignored** (not queued), so a slow request can't be
   * stacked. Errors are the caller's to handle (the busy state ends either way).
   */
  onPageChange?: (page: number) => unknown;
  /** External loading state (e.g. data fetching). Same effect as a pending promise. */
  loading?: boolean;
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

/**
 * Controlled / uncontrolled page + busy handling shared by every pagination variant.
 * `goTo` is a no-op while busy, for the current page, or when `canGoTo` rejects it.
 */
export function usePaginationState({
  page: pageProp,
  defaultPage = 1,
  onPageChange,
  loading = false,
}: PaginationStateOptions) {
  const [page, setPage] = useControllableState<number>({
    value: pageProp,
    defaultValue: defaultPage,
  });
  const [pending, setPending] = React.useState(false);
  const run = React.useRef(0);

  React.useEffect(() => {
    const current = run;
    return () => {
      current.current += 1; // Ignore promises settling after unmount.
    };
  }, []);

  const busy = loading || pending;

  const goTo = (next: number) => {
    if (busy || next === page) return;
    const result = onPageChange?.(next);
    setPage(next);
    if (isThenable(result)) {
      const id = ++run.current;
      setPending(true);
      const done = () => {
        if (run.current === id) setPending(false);
      };
      result.then(done, done);
    }
  };

  return { page, goTo, busy };
}

/* -------------------------------------------------------------------------------------------------
 * Control (button or link)
 * -----------------------------------------------------------------------------------------------*/

export interface PaginationLinkRenderProps {
  href: string;
  page: number;
  className: string;
  "aria-current"?: "page";
  "aria-label": string;
  "aria-disabled"?: true;
  "data-slot": string;
  onClick: (event: React.MouseEvent<HTMLAnchorElement>) => void;
  children: React.ReactNode;
}

interface ControlProps {
  page: number;
  label: string;
  current?: boolean;
  disabled?: boolean;
  busy: boolean;
  size: PaginationSize;
  slot: string;
  className?: string;
  getHref?: (page: number) => string;
  renderLink?: (props: PaginationLinkRenderProps) => React.ReactNode;
  onSelect: (page: number) => void;
  children: React.ReactNode;
}

/** A plain left click (no modifier keys): other clicks should open the link natively. */
function isPlainClick(event: React.MouseEvent) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

function PaginationControl({
  page,
  label,
  current = false,
  disabled = false,
  busy,
  size,
  slot,
  className,
  getHref,
  renderLink,
  onSelect,
  children,
}: ControlProps) {
  const inert = disabled || busy;
  const classes = cn(paginationItemVariants({ size }), className);

  if (getHref && !disabled) {
    const linkProps: PaginationLinkRenderProps = {
      href: getHref(page),
      page,
      className: classes,
      "aria-current": current ? "page" : undefined,
      "aria-label": label,
      "aria-disabled": busy ? true : undefined,
      "data-slot": slot,
      onClick: (event) => {
        if (busy) {
          event.preventDefault();
          return;
        }
        // Modified clicks (new tab / window) keep native behaviour and don't change state here.
        if (isPlainClick(event) && !current) onSelect(page);
      },
      children,
    };
    if (renderLink) return <>{renderLink(linkProps)}</>;
    return (
      <a
        href={linkProps.href}
        className={linkProps.className}
        aria-current={linkProps["aria-current"]}
        aria-label={linkProps["aria-label"]}
        aria-disabled={linkProps["aria-disabled"]}
        data-slot={linkProps["data-slot"]}
        onClick={linkProps.onClick}
      >
        {children}
      </a>
    );
  }

  return (
    <button
      type="button"
      data-slot={slot}
      className={classes}
      aria-label={label}
      aria-current={current ? "page" : undefined}
      // aria-disabled keeps focus on the control while busy (native disabled would drop it).
      aria-disabled={inert || undefined}
      tabIndex={disabled ? -1 : undefined}
      onClick={() => {
        if (!inert && !current) onSelect(page);
      }}
    >
      {children}
    </button>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Pagination (numbered)
 * -----------------------------------------------------------------------------------------------*/

export type PaginationSlot =
  | "list"
  | "item"
  | "page"
  | "ellipsis"
  | "prev"
  | "next"
  | "first"
  | "last"
  | "compact"
  | "indicator";

/** data-slot value per control slot (literal strings so tooling can find them). */
const CONTROL_SLOT = {
  page: "pagination-page",
  prev: "pagination-prev",
  next: "pagination-next",
  first: "pagination-first",
  last: "pagination-last",
} as const;

export type PaginationProps = Omit<React.ComponentProps<"nav">, "children"> &
  PaginationStateOptions &
  Omit<PaginationOptions, "page"> & {
    size?: PaginationSize;
    /**
     * Compact view (prev / "Page 3 of 20" / next). `"auto"` (default) switches below the `sm`
     * breakpoint; `true` / `false` force it.
     */
    compact?: boolean | "auto";
    /** Link mode: real `<a href>` controls (SEO, middle-click, open in new tab). */
    getHref?: (page: number) => string;
    /** Render links with your router (receives href, className, aria props, onClick, children). */
    renderLink?: (props: PaginationLinkRenderProps) => React.ReactNode;
    labels?: Partial<PaginationLabels>;
    classNames?: SlotClassNames<PaginationSlot>;
  };

/**
 * Numbered pagination: `<nav aria-label="Pagination">` with page controls, prev / next and
 * ellipses. Controlled (`page` + `onPageChange`) or uncontrolled (`defaultPage`).
 *
 * - Current page: `aria-current="page"`. Ellipses are `aria-hidden` and not focusable.
 * - Button mode by default; link mode with `getHref` (and `renderLink` for router links).
 * - `loading` or a pending `onPageChange` promise: controls are `aria-disabled` (focus kept),
 *   clicks are ignored, a thin indicator shows (no layout shift), the nav gets `aria-busy`.
 * - Responsive: compact view below `sm` by default.
 *
 * CSS: controls use `paginationItemVariants` (current page = `aria-[current=page]`).
 * Slots (`classNames` / `data-slot`): list, item, page, ellipsis, prev, next, first, last,
 * compact, indicator.
 */
export function Pagination({
  page: pageProp,
  defaultPage,
  onPageChange,
  loading,
  totalPages,
  totalItems,
  pageSize,
  siblingCount,
  boundaryCount,
  showFirstLast = false,
  showPrevNext = true,
  size = "md",
  compact = "auto",
  getHref,
  renderLink,
  labels: labelsProp,
  classNames,
  className,
  ...props
}: PaginationProps) {
  const labels = { ...DEFAULT_PAGINATION_LABELS, ...labelsProp };
  const state = usePaginationState({ page: pageProp, defaultPage, onPageChange, loading });
  const model = usePagination({
    page: state.page,
    totalPages,
    totalItems,
    pageSize,
    siblingCount,
    boundaryCount,
    showFirstLast,
    showPrevNext,
  });

  const control = (
    item: Extract<PaginationItem, { page: number }>,
    slot: keyof typeof CONTROL_SLOT,
    label: string,
    content: React.ReactNode,
  ) => (
    <PaginationControl
      page={item.page}
      label={label}
      current={item.type === "page" && item.selected}
      disabled={"disabled" in item ? item.disabled : false}
      busy={state.busy}
      size={size}
      slot={CONTROL_SLOT[slot]}
      className={classNames?.[slot]}
      getHref={getHref}
      renderLink={renderLink}
      onSelect={state.goTo}
    >
      {content}
    </PaginationControl>
  );

  const renderItem = (item: PaginationItem) => {
    switch (item.type) {
      case "page":
        return control(item, "page", labels.page(item.page), item.page);
      case "prev":
        return control(item, "prev", labels.previous, <ChevronLeft aria-hidden />);
      case "next":
        return control(item, "next", labels.next, <ChevronRight aria-hidden />);
      case "first":
        return control(item, "first", labels.first, <ChevronsLeft aria-hidden />);
      case "last":
        return control(item, "last", labels.last, <ChevronsRight aria-hidden />);
      default:
        return (
          <span
            aria-hidden
            data-slot="pagination-ellipsis"
            className={cn(
              "inline-flex min-w-6 items-end justify-center self-stretch pb-1 text-muted-foreground select-none",
              classNames?.ellipsis,
            )}
          >
            …
          </span>
        );
    }
  };

  const hasPages = model.totalPages > 0;
  const prev = model.items.find((i) => i.type === "prev");
  const next = model.items.find((i) => i.type === "next");

  return (
    <nav
      data-slot="pagination"
      data-loading={dataAttr(state.busy)}
      aria-label={labels.nav}
      aria-busy={state.busy || undefined}
      className={cn("relative inline-flex max-w-full items-center", className)}
      {...props}
    >
      {compact !== true && (
        <ul
          data-slot="pagination-list"
          className={cn(
            "flex max-w-full flex-wrap items-center gap-1",
            compact === "auto" && "max-sm:hidden",
            classNames?.list,
          )}
        >
          {model.items.map((item) => (
            <li key={item.key} data-slot="pagination-item" className={cn("flex", classNames?.item)}>
              {renderItem(item)}
            </li>
          ))}
        </ul>
      )}
      {compact !== false && (
        <div
          data-slot="pagination-compact"
          className={cn(
            "flex items-center gap-2",
            compact === "auto" && "sm:hidden",
            classNames?.compact,
          )}
        >
          {prev &&
            prev.type === "prev" &&
            control(prev, "prev", labels.previous, <ChevronLeft aria-hidden />)}
          <span className="px-1 text-sm text-muted-foreground tabular-nums">
            {hasPages ? labels.pageOf(model.page, model.totalPages) : labels.pageOf(0, 0)}
          </span>
          {next &&
            next.type === "next" &&
            control(next, "next", labels.next, <ChevronRight aria-hidden />)}
        </div>
      )}
      {state.busy && <PaginationIndicator className={classNames?.indicator} />}
    </nav>
  );
}

/* -------------------------------------------------------------------------------------------------
 * PageSizeSelect
 * -----------------------------------------------------------------------------------------------*/

export type PageSizeSelectProps = Omit<React.ComponentProps<"select">, "value" | "onChange"> & {
  pageSize: number;
  /** Current page, used to keep the user near the same items when the size changes. */
  page: number;
  options?: readonly number[];
  /** Receives the new size and the page that keeps the first visible item on screen. */
  onPageSizeChange: (pageSize: number, page: number) => void;
  label?: React.ReactNode;
  classNames?: SlotClassNames<"root" | "label" | "select">;
};

/** Native select for items per page. Recalculates the page so the first visible item stays. */
export function PageSizeSelect({
  pageSize,
  page,
  options = [10, 20, 50, 100],
  onPageSizeChange,
  label = "Rows per page",
  classNames,
  className,
  id,
  ...props
}: PageSizeSelectProps) {
  const autoId = React.useId();
  const selectId = id ?? autoId;
  const values = options.includes(pageSize)
    ? options
    : [...options, pageSize].sort((a, b) => a - b);
  return (
    <div
      data-slot="page-size-select"
      className={cn("inline-flex items-center gap-2", classNames?.root)}
    >
      <label htmlFor={selectId} className={cn("text-sm text-muted-foreground", classNames?.label)}>
        {label}
      </label>
      <select
        id={selectId}
        value={pageSize}
        onChange={(event) => {
          const next = Number(event.target.value);
          onPageSizeChange(next, pageForPageSize(page, pageSize, next));
        }}
        className={cn(
          "h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
          classNames?.select,
          className,
        )}
        {...props}
      >
        {values.map((v) => (
          <option key={v} value={v}>
            {v}
          </option>
        ))}
      </select>
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * JumpToPage
 * -----------------------------------------------------------------------------------------------*/

export type JumpToPageProps = Omit<React.ComponentProps<"form">, "onSubmit"> & {
  totalPages: number;
  onJump: (page: number) => void;
  label?: React.ReactNode;
  submitLabel?: React.ReactNode;
  /** Error text for invalid input. Receives the total page count. */
  errorMessage?: (totalPages: number) => string;
  disabled?: boolean;
  classNames?: SlotClassNames<"label" | "input" | "submit" | "error">;
};

/**
 * "Go to page" input. Enter or the button submits; out-of-range / non-integer input shows an
 * error (`aria-invalid` + `aria-describedby`) instead of jumping.
 */
export function JumpToPage({
  totalPages,
  onJump,
  label = "Go to page",
  submitLabel = "Go",
  errorMessage = (total) =>
    total < 1 ? "There are no pages." : `Enter a page between 1 and ${total}.`,
  disabled = false,
  classNames,
  className,
  ...props
}: JumpToPageProps) {
  const inputId = React.useId();
  const errorId = React.useId();
  const [value, setValue] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  return (
    <form
      data-slot="jump-to-page"
      noValidate
      className={cn("inline-flex flex-wrap items-start gap-2", className)}
      onSubmit={(event) => {
        event.preventDefault();
        const page = Number(value);
        if (value.trim() === "" || !Number.isInteger(page) || page < 1 || page > totalPages) {
          setError(errorMessage(totalPages));
          return;
        }
        setError(null);
        setValue("");
        onJump(page);
      }}
      {...props}
    >
      <label
        htmlFor={inputId}
        className={cn("pt-2 text-sm text-muted-foreground", classNames?.label)}
      >
        {label}
      </label>
      <div className="flex flex-col gap-1">
        <div className="flex gap-2">
          <input
            id={inputId}
            inputMode="numeric"
            autoComplete="off"
            value={value}
            disabled={disabled}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setValue(event.target.value);
              if (error) setError(null);
            }}
            className={cn(
              "h-9 w-20 rounded-md border border-input bg-background px-2 text-sm text-foreground tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive",
              classNames?.input,
            )}
          />
          <button
            type="submit"
            disabled={disabled}
            className={cn(
              paginationItemVariants({ size: "md" }),
              "border border-input",
              classNames?.submit,
            )}
          >
            {submitLabel}
          </button>
        </div>
        {error && (
          <p
            id={errorId}
            role="alert"
            className={cn("text-xs text-destructive", classNames?.error)}
          >
            {error}
          </p>
        )}
      </div>
    </form>
  );
}

/* -------------------------------------------------------------------------------------------------
 * RangeLabel
 * -----------------------------------------------------------------------------------------------*/

export type RangeLabelProps = Omit<React.ComponentProps<"p">, "children"> & {
  page: number;
  pageSize: number;
  totalItems: number;
  locale?: string;
  /** Custom text. Default "Showing 21–40 of 523" / "No results". */
  format?: (
    start: string,
    end: string,
    total: string,
    raw: { start: number; end: number; total: number },
  ) => string;
  emptyText?: string;
};

/** "Showing 21–40 of 523", numbers formatted with Intl.NumberFormat; handles 0 results. */
export function RangeLabel({
  page,
  pageSize,
  totalItems,
  locale,
  format = (start, end, total) => `Showing ${start}–${end} of ${total}`,
  emptyText = "No results",
  className,
  ...props
}: RangeLabelProps) {
  const [start, end] = getItemRange(page, pageSize, totalItems);
  const total = Number.isFinite(totalItems) ? Math.max(0, Math.floor(totalItems)) : 0;
  const nf = new Intl.NumberFormat(locale);
  return (
    <p
      data-slot="range-label"
      className={cn("text-sm text-muted-foreground tabular-nums", className)}
      {...props}
    >
      {total === 0
        ? emptyText
        : format(nf.format(start), nf.format(end), nf.format(total), { start, end, total })}
    </p>
  );
}

/* -------------------------------------------------------------------------------------------------
 * CursorPagination
 * -----------------------------------------------------------------------------------------------*/

export type CursorPaginationProps = Omit<React.ComponentProps<"nav">, "children"> & {
  hasPreviousPage: boolean;
  hasNextPage: boolean;
  /** May return a promise: busy until it settles; clicks while busy are ignored. */
  onPrevious: () => unknown;
  onNext: () => unknown;
  loading?: boolean;
  /** Optional label between the buttons, e.g. "Page 3". */
  pageLabel?: React.ReactNode;
  size?: PaginationSize;
  labels?: Partial<Pick<PaginationLabels, "nav" | "previous" | "next">>;
  classNames?: SlotClassNames<"prev" | "next" | "label" | "indicator">;
};

/** Cursor-based pagination (no total known): previous / next only. */
export function CursorPagination({
  hasPreviousPage,
  hasNextPage,
  onPrevious,
  onNext,
  loading = false,
  pageLabel,
  size = "md",
  labels: labelsProp,
  classNames,
  className,
  ...props
}: CursorPaginationProps) {
  const labels = { ...DEFAULT_PAGINATION_LABELS, ...labelsProp };
  const [pending, setPending] = React.useState(false);
  const busy = loading || pending;
  const run = React.useRef(0);

  React.useEffect(() => {
    const current = run;
    return () => {
      current.current += 1;
    };
  }, []);

  const trigger = (action: () => unknown) => {
    if (busy) return;
    const result = action();
    if (isThenable(result)) {
      const id = ++run.current;
      setPending(true);
      const done = () => {
        if (run.current === id) setPending(false);
      };
      result.then(done, done);
    }
  };

  const button = (direction: "prev" | "next", enabled: boolean, onClick: () => unknown) => (
    <button
      type="button"
      data-slot={`cursor-pagination-${direction}`}
      aria-label={direction === "prev" ? labels.previous : labels.next}
      aria-disabled={!enabled || busy || undefined}
      tabIndex={enabled ? undefined : -1}
      onClick={() => {
        if (enabled) trigger(onClick);
      }}
      className={cn(
        paginationItemVariants({ size }),
        "border border-input px-3",
        classNames?.[direction],
      )}
    >
      {direction === "prev" ? (
        <>
          <ChevronLeft aria-hidden />
          <span>Previous</span>
        </>
      ) : (
        <>
          <span>Next</span>
          <ChevronRight aria-hidden />
        </>
      )}
    </button>
  );

  return (
    <nav
      data-slot="cursor-pagination"
      data-loading={dataAttr(busy)}
      aria-label={labels.nav}
      aria-busy={busy || undefined}
      className={cn("relative inline-flex items-center gap-3", className)}
      {...props}
    >
      {button("prev", hasPreviousPage, onPrevious)}
      {pageLabel !== undefined && (
        <span className={cn("text-sm text-muted-foreground tabular-nums", classNames?.label)}>
          {pageLabel}
        </span>
      )}
      {button("next", hasNextPage, onNext)}
      {busy && <PaginationIndicator className={classNames?.indicator} />}
    </nav>
  );
}
