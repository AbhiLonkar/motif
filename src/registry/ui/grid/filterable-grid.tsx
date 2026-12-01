import * as React from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import {
  Grid,
  gridItemFocusClassName,
  useGridItem,
  type GridLayoutProps,
  type SlotClassNames,
} from "./grid";

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

/** Minimum item shape: a stable id, plus categories / tags unless you pass `getCategories`. */
export interface FilterableGridItem {
  id: React.Key;
  categories?: readonly string[];
}

export interface FilterOption {
  value: string;
  /** Visible label. Default: the value. */
  label?: React.ReactNode;
}

export interface SortOption<T> {
  value: string;
  label: string;
  /** Array.prototype.sort comparator (the sort is stable). */
  compare: (a: T, b: T) => number;
}

/** Everything a custom control bar needs (`renderControls`). */
export interface FilterControlsApi<T> {
  /** Filter options with the number of items in each (over all items, not just visible ones). */
  categories: ReadonlyArray<FilterOption & { count: number }>;
  /** Active filter values; empty = show everything. */
  filter: readonly string[];
  setFilter: (filter: string[]) => void;
  /** Toggle one value (single mode: select it, or clear it if it was the only one). */
  toggle: (value: string) => void;
  clear: () => void;
  sort: string | null;
  setSort: (sort: string | null) => void;
  sortOptions: readonly SortOption<T>[];
  /** Visible / total item counts. */
  count: number;
  total: number;
}

export type FilterableGridSlot =
  "controls" | "filter" | "filterButton" | "sort" | "grid" | "item" | "empty" | "status";

export type FilterableGridProps<T extends FilterableGridItem> = Omit<
  React.ComponentProps<"div">,
  "children" | "defaultValue" | "onChange"
> &
  GridLayoutProps & {
    items: readonly T[];
    renderItem: (item: T, index: number) => React.ReactNode;
    /** Categories / tags of an item. Default `item.categories ?? []`. */
    getCategories?: (item: T) => readonly string[];
    /** Filter options and their order. Default: every category found in `items`, first-seen order. */
    categories?: readonly FilterOption[];

    /** Controlled filter (active category values; `[]` = all). */
    filter?: string[];
    defaultFilter?: string[];
    onFilterChange?: (filter: string[]) => void;
    /** Allow several categories at once (an item matches if it has any of them). Default false. */
    multiple?: boolean;

    sortOptions?: readonly SortOption<T>[];
    /** Controlled sort (`null` = source order). */
    sort?: string | null;
    defaultSort?: string | null;
    onSortChange?: (sort: string | null) => void;

    /** Replace the built-in control bar (return `null` to render none). */
    renderControls?: (api: FilterControlsApi<T>) => React.ReactNode;
    /** Show per-category counts in the built-in toggle buttons. Default false. */
    showCounts?: boolean;
    /** Accessible name of the filter button group. Default "Filter by category". */
    filterLabel?: string;
    /** Label of the "show everything" toggle. Default "All". */
    allLabel?: React.ReactNode;
    /** Visible label of the built-in sort select. Default "Sort". */
    sortLabel?: React.ReactNode;
    /** Option of the sort select for source order. Default "Default order". */
    defaultSortLabel?: string;

    /** Shown when nothing matches. Default: a message and a "Clear filter" button. */
    empty?: React.ReactNode;
    /** Polite announcement after the results change. Default "Showing 4 of 12 items". */
    resultsMessage?: (count: number, total: number) => string;
    /** Quiet period (ms) before announcing, so rapid toggling is announced once. Default 500. */
    announceDelay?: number;
    /** Above this many visible items, reorder animations are skipped for performance. Default 150. */
    layoutAnimationLimit?: number;

    /** Arrow-key navigation between items (see Grid). */
    keyboardNavigation?: boolean;
    /** Accessible name of the results list in keyboard mode. Default "Results". */
    gridLabel?: string;
    classNames?: SlotClassNames<FilterableGridSlot>;
  };

const DEFAULT_ANNOUNCE_DELAY = 500;
const DEFAULT_LAYOUT_LIMIT = 150;
const ENTER_SCALE = 0.96;

function defaultResultsMessage(count: number, total: number) {
  if (count === 0) return "No items match the filter";
  if (count === total) return `Showing all ${total} items`;
  return `Showing ${count} of ${total} items`;
}

const defaultGetCategories = (item: FilterableGridItem) => item.categories ?? [];

function resolveNonNegative(value: number, fallback: number) {
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

const toggleClass = cn(
  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3 text-sm font-medium whitespace-nowrap text-foreground",
  "transition-[color,background-color,border-color] duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
  "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground aria-pressed:hover:bg-primary/90",
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
);

/* -------------------------------------------------------------------------------------------------
 * Cell
 * -----------------------------------------------------------------------------------------------*/

interface FilterableCellProps {
  animateLayout: boolean;
  reduceMotion: boolean;
  className?: string;
  children?: React.ReactNode;
  ref?: React.Ref<HTMLDivElement>;
}

/** Direct AnimatePresence child: forwards `ref` (popLayout needs it) and leaves the tab order while exiting. */
function FilterableCell({
  animateLayout,
  reduceMotion,
  className,
  children,
  ref,
}: FilterableCellProps) {
  const present = useIsPresent();
  const item = useGridItem({ present });
  const mergedRef = useMergedRefs(ref, item.ref);
  const transition = { duration: reduceMotion ? 0 : duration.base, ease: ease.out };

  return (
    <motion.div
      ref={mergedRef}
      data-slot="filterable-grid-item"
      data-state={present ? "present" : "exiting"}
      {...item.props}
      inert={!present || undefined}
      layout={animateLayout ? "position" : false}
      initial={reduceMotion ? false : { opacity: 0, scale: ENTER_SCALE }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reduceMotion ? { opacity: 0, transition } : { opacity: 0, scale: ENTER_SCALE }}
      transition={transition}
      className={cn("min-w-0", item.navigable && gridItemFocusClassName, className)}
    >
      {children}
    </motion.div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * FilterableGrid
 * -----------------------------------------------------------------------------------------------*/

/**
 * A grid of items that can be filtered by category and sorted.
 *
 * - Filter and sort are controlled (`filter` + `onFilterChange`, `sort` + `onSortChange`) or
 *   uncontrolled (`defaultFilter`, `defaultSort`).
 * - Items enter, leave and reorder with motion layout animations (AnimatePresence `popLayout`);
 *   leaving items are inert. Reduced motion: no movement, instant changes.
 * - The built-in controls are a `role="group"` of toggle buttons (`aria-pressed`) plus a native
 *   `<select>` for sorting; replace them with `renderControls` (e.g. your own Badge / Button
 *   components) and keep the same API.
 * - After a change, "Showing 4 of 12 items" is announced in a polite sr-only live region,
 *   debounced by `announceDelay`.
 * - `empty` is shown when nothing matches (`data-state="empty"` on the root).
 * - With `keyboardNavigation`, focus survives filtering: if the focused item is filtered out,
 *   focus moves to the item now at the same position, else the last item, else the list.
 */
export function FilterableGrid<T extends FilterableGridItem>({
  className,
  classNames,
  items,
  renderItem,
  getCategories,
  categories: categoriesProp,
  filter: filterProp,
  defaultFilter,
  onFilterChange,
  multiple = false,
  sortOptions = [],
  sort: sortProp,
  defaultSort,
  onSortChange,
  renderControls,
  showCounts = false,
  filterLabel = "Filter by category",
  allLabel = "All",
  sortLabel = "Sort",
  defaultSortLabel = "Default order",
  empty,
  resultsMessage = defaultResultsMessage,
  announceDelay = DEFAULT_ANNOUNCE_DELAY,
  layoutAnimationLimit = DEFAULT_LAYOUT_LIMIT,
  keyboardNavigation = false,
  gridLabel = "Results",
  columns,
  minItemWidth,
  autoFit,
  gap,
  ...props
}: FilterableGridProps<T>) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const [filter, setFilter] = useControllableState<string[]>({
    value: filterProp,
    defaultValue: defaultFilter ?? [],
    onChange: onFilterChange,
  });
  const [sort, setSort] = useControllableState<string | null>({
    value: sortProp,
    defaultValue: defaultSort ?? null,
    onChange: onSortChange,
  });

  const categoriesOf = getCategories ?? defaultGetCategories;

  // Counts per category over all items, and the default option list (first-seen order).
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const category of categoriesOf(item))
      counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  const options = (categoriesProp ?? [...counts.keys()].map((value) => ({ value }))).map(
    (option) => ({ ...option, count: counts.get(option.value) ?? 0 }),
  );

  const matching =
    filter.length === 0
      ? items
      : items.filter((item) => categoriesOf(item).some((category) => filter.includes(category)));
  const sortOption = sort === null ? undefined : sortOptions.find((o) => o.value === sort);
  const shown = sortOption ? [...matching].sort(sortOption.compare) : matching;
  const isEmpty = shown.length === 0;

  const toggle = (value: string) => {
    if (multiple) {
      setFilter(filter.includes(value) ? filter.filter((v) => v !== value) : [...filter, value]);
    } else {
      setFilter(filter.length === 1 && filter[0] === value ? [] : [value]);
    }
  };
  const clear = () => {
    if (filter.length > 0) setFilter([]);
  };

  // Debounced polite announcement; nothing is announced on mount.
  const message = resultsMessage(shown.length, items.length);
  const [announced, setAnnounced] = React.useState(message);
  const delay = resolveNonNegative(announceDelay, DEFAULT_ANNOUNCE_DELAY);
  React.useEffect(() => {
    if (announced === message) return;
    const timer = setTimeout(() => setAnnounced(message), delay);
    return () => clearTimeout(timer);
  }, [announced, message, delay]);

  const api: FilterControlsApi<T> = {
    categories: options,
    filter,
    setFilter,
    toggle,
    clear,
    sort,
    setSort,
    sortOptions,
    count: shown.length,
    total: items.length,
  };

  const animateLayout =
    !reduceMotion && shown.length <= resolveNonNegative(layoutAnimationLimit, DEFAULT_LAYOUT_LIMIT);

  const defaultControls = (
    <div
      data-slot="filterable-grid-controls"
      className={cn(
        "flex min-w-0 flex-wrap items-center justify-between gap-3",
        classNames?.controls,
      )}
    >
      <div
        role="group"
        aria-label={filterLabel}
        data-slot="filterable-grid-filter"
        className={cn("flex min-w-0 flex-wrap gap-2", classNames?.filter)}
      >
        <button
          type="button"
          aria-pressed={filter.length === 0}
          data-state={filter.length === 0 ? "on" : "off"}
          data-slot="filterable-grid-filter-button"
          className={cn(toggleClass, classNames?.filterButton)}
          onClick={clear}
        >
          {allLabel}
        </button>
        {options.map((option) => {
          const pressed = filter.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={pressed}
              data-state={pressed ? "on" : "off"}
              data-slot="filterable-grid-filter-button"
              className={cn(toggleClass, classNames?.filterButton)}
              onClick={() => toggle(option.value)}
            >
              {option.label ?? option.value}
              {showCounts && (
                <span className="text-xs tabular-nums opacity-75">
                  <span className="sr-only">, </span>
                  {option.count}
                  <span className="sr-only"> items</span>
                </span>
              )}
            </button>
          );
        })}
      </div>
      {sortOptions.length > 0 && (
        <label
          data-slot="filterable-grid-sort"
          className={cn("flex items-center gap-2 text-sm text-muted-foreground", classNames?.sort)}
        >
          {sortLabel}
          <select
            value={sort ?? ""}
            onChange={(event) => setSort(event.target.value === "" ? null : event.target.value)}
            className="h-8 cursor-pointer rounded-md border border-input bg-background px-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <option value="">{defaultSortLabel}</option>
            {sortOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );

  return (
    <div
      data-slot="filterable-grid"
      data-state={isEmpty ? "empty" : "filled"}
      className={cn("flex max-w-full min-w-0 flex-col gap-4", className)}
      {...props}
    >
      {renderControls ? renderControls(api) : defaultControls}

      <Grid
        columns={columns}
        minItemWidth={minItemWidth}
        autoFit={autoFit}
        gap={gap}
        keyboardNavigation={keyboardNavigation}
        aria-label={keyboardNavigation ? gridLabel : undefined}
        className={cn("relative", isEmpty && "empty:hidden", classNames?.grid)}
      >
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map((item, index) => (
            <FilterableCell
              key={item.id}
              animateLayout={animateLayout}
              reduceMotion={reduceMotion}
              className={classNames?.item}
            >
              {renderItem(item, index)}
            </FilterableCell>
          ))}
        </AnimatePresence>
      </Grid>

      {isEmpty && (
        <div
          data-slot="filterable-grid-empty"
          data-state="empty"
          className={cn(
            "flex min-w-0 flex-col items-center gap-3 rounded-xl border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground",
            classNames?.empty,
          )}
        >
          {empty ?? (
            <>
              <p className="font-medium text-foreground">No items match this filter.</p>
              {filter.length > 0 && (
                <button type="button" className={toggleClass} onClick={clear}>
                  Clear filter
                </button>
              )}
            </>
          )}
        </div>
      )}

      <p
        role="status"
        aria-live="polite"
        aria-atomic
        data-slot="filterable-grid-status"
        className={cn("sr-only", classNames?.status)}
      >
        {announced}
      </p>
    </div>
  );
}
