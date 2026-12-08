import * as React from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useVirtualList } from "@/lib/use-virtual-list";
import { matchItem, type FilterMode, type MatchRange } from "@/lib/filter";
import { Highlight } from "@/lib/highlight";
import {
  useListNavigation,
  usePointerMoveHighlight,
  useResultAnnouncement,
} from "@/lib/use-list-navigation";
import {
  formatHotkey,
  useHotkeyPlatform,
  useHotkeys,
  type HotkeyHandler,
} from "@/lib/use-hotkeys";

export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Model
 * -----------------------------------------------------------------------------------------------*/

export type CommandSlot =
  | "input"
  | "list"
  // No "group" slot: a group renders as a heading row plus its items, with no wrapper element.
  | "group-heading"
  | "item"
  | "empty"
  | "loading"
  | "separator"
  | "shortcut"
  | "footer";

/** How a row draws itself, supplied by its `<CommandItem>`. */
export type CommandItemRenderer = (state: {
  ranges: readonly MatchRange[];
  pending: boolean;
  failed: boolean;
  active: boolean;
}) => React.ReactNode;

/** A registered item. Items register themselves so filtering works before they render. */
interface CommandEntry {
  id: string;
  /** Stable identity used by the highlight. */
  value: string;
  label: string;
  keywords: readonly string[] | undefined;
  disabled: boolean;
  /** Group registration order, so groups keep their authored order. */
  groupId: string | null;
  /** Hidden when the item belongs to a page other than the current one. */
  page: string | null;
  onSelect: ((event: CommandSelectEvent) => void | Promise<void>) | undefined;
  forceMount: boolean;
  /** The item's `className`, applied to the row root (not the content column). */
  className: string | undefined;
  /**
   * The item's JSX. Kept on the entry (not in a module map) so two Command instances on one
   * page never share rows.
   */
  render: CommandItemRenderer | undefined;
}

export interface CommandSelectEvent {
  /** Keeps the palette open after selecting. */
  preventDefault: () => void;
  defaultPrevented: boolean;
  /** The item's value. */
  value: string;
}

interface GroupEntry {
  id: string;
  heading: string | undefined;
  page: string | null;
  order: number;
}

/** Rows the list renders, after filtering and grouping. */
interface RenderRow {
  type: "heading" | "item";
  key: string;
  groupId: string | null;
  heading?: string | undefined;
  entry?: CommandEntry;
  ranges?: readonly MatchRange[] | undefined;
  score?: number;
}

function createStore() {
  let items: CommandEntry[] = [];
  let groups: GroupEntry[] = [];
  let snapshot = { items: items as readonly CommandEntry[], groups: groups as readonly GroupEntry[] };
  const listeners = new Set<() => void>();
  const emit = () => {
    snapshot = { items, groups };
    for (const listener of listeners) listener();
  };
  let order = 0;
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    registerItem(entry: CommandEntry) {
      items = [...items, entry];
      emit();
      return () => {
        items = items.filter((item) => item !== entry);
        emit();
      };
    },
    registerGroup(entry: Omit<GroupEntry, "order">) {
      const withOrder: GroupEntry = { ...entry, order: order++ };
      groups = [...groups, withOrder];
      emit();
      return () => {
        groups = groups.filter((group) => group !== withOrder);
        emit();
      };
    },
    notify() {
      items = [...items];
      emit();
    },
  };
}
type Store = ReturnType<typeof createStore>;

/* -------------------------------------------------------------------------------------------------
 * Pages
 * -----------------------------------------------------------------------------------------------*/

export interface CommandPage {
  id: string;
  /** Shown as a breadcrumb chip in the input row. */
  label: string;
}

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

interface CommandContextValue {
  /** Per-part classes from the root, merged last on each part. */
  classNames: SlotClassNames<CommandSlot> | undefined;
  baseId: string;
  listId: string;
  store: Store;
  query: string;
  setQuery: (value: string) => void;
  /** Debounced + deferred copy used for filtering (keeps typing responsive). */
  deferredQuery: string;
  rows: readonly RenderRow[];
  activeValue: string | null;
  activeId: string | undefined;
  pointerProps: (key: string) => Record<string, unknown>;
  select: (entry: CommandEntry) => void;
  pendingValue: string | null;
  errorValue: string | null;
  errorMessage: string | null;
  pages: readonly CommandPage[];
  pushPage: (page: CommandPage) => void;
  popPage: () => void;
  currentPage: string | null;
  loading: boolean;
  filterMode: FilterMode;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onInputKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  announcement: string;
  liveMessage: string;
  virtualized: boolean;
  rowHeight: number;
  emptyRendered: React.RefObject<boolean>;
  onEscape: (() => void) | undefined;
}

const CommandContext = React.createContext<CommandContextValue | null>(null);

function useCommand() {
  const ctx = React.useContext(CommandContext);
  if (!ctx) throw new Error("Command parts must be rendered inside <Command>.");
  return ctx;
}

/** Public hook: build custom parts, or read the current page / query. */
export function useCommandContext() {
  return useCommand();
}

const GroupIdContext = React.createContext<string | null>(null);
const PageContext = React.createContext<string | null>(null);

/* -------------------------------------------------------------------------------------------------
 * Command (root)
 * -----------------------------------------------------------------------------------------------*/

export interface CommandProps extends Omit<React.ComponentProps<"div">, "onSelect"> {
  /** Controlled query. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /** "fuzzy" (default) ranks like a command palette; "contains" is stricter. */
  filterMode?: FilterMode;
  /** Keep the authored group order instead of ranking groups by their best item. */
  staticGroups?: boolean;
  /** Async sources are loading somewhere in the tree. */
  loading?: boolean;
  /** Called when Escape is pressed at the root page (the palette closes). */
  onEscape?: () => void;
  /** Controlled page stack. */
  pages?: readonly CommandPage[];
  defaultPages?: readonly CommandPage[];
  onPagesChange?: (pages: readonly CommandPage[]) => void;
  /** Virtualize the list above this many rows. Default 300. */
  virtualizeAbove?: number;
  rowHeight?: number;
  /** Keep the palette open after an item resolves. Default false. */
  keepOpenOnSelect?: boolean;
  classNames?: SlotClassNames<CommandSlot>;
}

const DEFAULT_VIRTUALIZE_ABOVE = 300;

/**
 * A filterable command list, usable inline or inside a dialog.
 *
 * Focus model: the input keeps DOM focus and the highlighted item is pointed at with
 * `aria-activedescendant` — the same model as Combobox, never the menu engine's real focus.
 */
export function Command({
  children,
  className,
  classNames,
  value,
  defaultValue,
  onValueChange,
  filterMode = "fuzzy",
  staticGroups = false,
  loading = false,
  onEscape,
  pages: pagesProp,
  defaultPages,
  onPagesChange,
  virtualizeAbove = DEFAULT_VIRTUALIZE_ABOVE,
  rowHeight = 40,
  keepOpenOnSelect = false,
  ref,
  ...rest
}: CommandProps) {
  const baseId = React.useId();
  const listId = `${baseId}-list`;
  const [store] = React.useState(createStore);
  const registered = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);

  const [query, setQueryState] = useControllableState<string>({
    value,
    defaultValue: defaultValue ?? "",
    onChange: onValueChange,
  });

  const [pages, setPages] = useControllableState<readonly CommandPage[]>({
    value: pagesProp,
    defaultValue: defaultPages ?? [],
    onChange: onPagesChange,
  });
  const currentPage = pages.length > 0 ? (pages[pages.length - 1]?.id ?? null) : null;

  // Typing must stay responsive with thousands of items: filtering runs against a deferred
  // copy of the query, so React can interrupt the expensive re-render.
  const deferredQuery = React.useDeferredValue(query);

  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const emptyRendered = React.useRef(false);

  /* ---- filtering + grouping ---- */
  const rows = React.useMemo<RenderRow[]>(() => {
    const trimmed = deferredQuery.trim();
    const visible = registered.items.filter((item) => item.page === currentPage);
    const groupsById = new Map(registered.groups.map((group) => [group.id, group]));

    interface Scored {
      entry: CommandEntry;
      score: number;
      ranges: readonly MatchRange[] | undefined;
    }
    const scored: Scored[] = [];
    for (const entry of visible) {
      if (trimmed === "" || entry.forceMount) {
        scored.push({ entry, score: 0, ranges: undefined });
        continue;
      }
      const match = matchItem({ label: entry.label, keywords: entry.keywords }, trimmed, filterMode);
      if (match) scored.push({ entry, score: match.score, ranges: match.ranges });
    }

    // Bucket by group, preserving each group's authored order.
    const buckets = new Map<string | null, Scored[]>();
    for (const item of scored) {
      const list = buckets.get(item.entry.groupId);
      if (list) list.push(item);
      else buckets.set(item.entry.groupId, [item]);
    }

    const ordered = [...buckets.entries()].sort(([a], [b]) => {
      const groupA = a === null ? undefined : groupsById.get(a);
      const groupB = b === null ? undefined : groupsById.get(b);
      // Ungrouped items first, then authored order.
      return (groupA?.order ?? -1) - (groupB?.order ?? -1);
    });

    if (trimmed !== "" && !staticGroups) {
      // Rank groups by their best item, and items within a group by score.
      for (const [, list] of ordered) list.sort((a, b) => b.score - a.score);
      ordered.sort(([aId, aList], [bId, bList]) => {
        if (aId === null) return -1;
        if (bId === null) return 1;
        return (bList[0]?.score ?? 0) - (aList[0]?.score ?? 0);
      });
    }

    const out: RenderRow[] = [];
    for (const [groupId, list] of ordered) {
      if (list.length === 0) continue; // groups with no matches are hidden
      const group = groupId === null ? undefined : groupsById.get(groupId);
      if (group?.heading) {
        out.push({
          type: "heading",
          key: `heading:${groupId}`,
          groupId,
          heading: group.heading,
        });
      }
      for (const item of list) {
        out.push({
          type: "item",
          key: item.entry.value,
          groupId,
          entry: item.entry,
          ranges: item.ranges,
          score: item.score,
        });
      }
    }
    return out;
  }, [registered, deferredQuery, filterMode, staticGroups, currentPage]);

  const itemRows = React.useMemo(
    () => rows.filter((row): row is RenderRow & { entry: CommandEntry } => row.type === "item"),
    [rows],
  );

  const navItems = React.useMemo(
    () => itemRows.map((row) => ({ key: row.entry.value, disabled: row.entry.disabled })),
    [itemRows],
  );
  const nav = useListNavigation({ items: navItems, loop: true, fallback: "first" });
  const pointerProps = usePointerMoveHighlight(nav.highlightFromPointer);
  const boundPointerProps = React.useCallback(
    (key: string) => pointerProps(key) as unknown as Record<string, unknown>,
    [pointerProps],
  );

  const activeEntry = itemRows.find((row) => row.entry.value === nav.activeKey)?.entry;
  const activeId = activeEntry?.id;

  /* ---- selection (async aware) ---- */
  const [pendingValue, setPendingValue] = React.useState<string | null>(null);
  const [errorValue, setErrorValue] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const selectRun = React.useRef(0);
  React.useEffect(() => () => void selectRun.current++, []);

  const closeRef = React.useRef<(() => void) | undefined>(undefined);

  const select = (entry: CommandEntry) => {
    if (entry.disabled || pendingValue !== null) return;
    setErrorValue(null);
    setErrorMessage(null);

    let prevented = false;
    const event: CommandSelectEvent = {
      value: entry.value,
      get defaultPrevented() {
        return prevented;
      },
      preventDefault() {
        prevented = true;
      },
    };

    let result: void | Promise<void>;
    try {
      result = entry.onSelect?.(event);
    } catch (cause) {
      setErrorValue(entry.value);
      setErrorMessage(cause instanceof Error ? cause.message : "Something went wrong.");
      return;
    }

    const finish = () => {
      if (!prevented && !keepOpenOnSelect) closeRef.current?.();
    };

    if (result instanceof Promise) {
      const id = ++selectRun.current;
      setPendingValue(entry.value);
      void result
        .then(() => {
          if (id !== selectRun.current) return;
          setPendingValue(null);
          finish();
        })
        .catch((cause: unknown) => {
          if (id !== selectRun.current) return;
          setPendingValue(null);
          setErrorValue(entry.value);
          setErrorMessage(cause instanceof Error ? cause.message : "Something went wrong.");
        });
      return;
    }
    finish();
  };

  /* ---- pages ---- */
  const pushPage = (page: CommandPage) => {
    setPages([...pages, page]);
    setQueryState("");
    nav.clear();
  };
  const popPage = () => {
    if (pages.length === 0) return;
    setPages(pages.slice(0, -1));
    setQueryState("");
    nav.clear();
  };

  /* ---- keyboard ---- */
  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.defaultPrevented) return;
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;

    if (nav.onKeyDown(event)) {
      event.preventDefault();
      return;
    }
    switch (event.key) {
      case "Home":
        if (event.currentTarget.value === "") {
          event.preventDefault();
          nav.moveTo("first");
        }
        return;
      case "End":
        if (event.currentTarget.value === "") {
          event.preventDefault();
          nav.moveTo("last");
        }
        return;
      case "Enter":
        if (activeEntry) {
          event.preventDefault();
          select(activeEntry);
        }
        return;
      case "Backspace":
        // An empty query goes back one page rather than deleting nothing.
        if (event.currentTarget.value === "" && pages.length > 0) {
          event.preventDefault();
          popPage();
        }
        return;
      case "Escape":
        event.preventDefault();
        if (pages.length > 0) {
          // Escape inside a page goes back one level, it does not close the palette.
          popPage();
        } else {
          onEscape?.();
        }
        return;
      default:
        break;
    }
  };

  const announcement = useResultAnnouncement({
    count: itemRows.length,
    enabled: !loading,
  });

  const virtualized = itemRows.length > virtualizeAbove;

  const context: CommandContextValue = {
    classNames,
    baseId,
    listId,
    store,
    query,
    setQuery: (next) => {
      setQueryState(next);
      nav.clear();
    },
    deferredQuery,
    rows,
    activeValue: nav.activeKey,
    activeId,
    pointerProps: boundPointerProps,
    select,
    pendingValue,
    errorValue,
    errorMessage,
    pages,
    pushPage,
    popPage,
    currentPage,
    loading,
    filterMode,
    inputRef,
    onInputKeyDown,
    announcement,
    liveMessage: errorMessage ?? "",
    virtualized,
    rowHeight,
    emptyRendered,
    onEscape,
  };

  return (
    <CommandContext value={context}>
      <CommandCloseContext value={closeRef}>
        <PageContext value={currentPage}>
          <div
            {...rest}
            ref={ref}
            data-slot="command"
            data-loading={dataAttr(loading)}
            className={cn(
              "[--command-item-height:2.5rem]",
              "flex w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground",
              className,
            )}
          >
            {children}
          </div>
        </PageContext>
      </CommandCloseContext>
    </CommandContext>
  );
}

/** The palette wrapper injects its close function here. */
const CommandCloseContext = React.createContext<React.RefObject<(() => void) | undefined> | null>(
  null,
);

/** Lets a wrapper (CommandPalette) register how to close the surface after a selection. */
export function useCommandClose(close: (() => void) | undefined) {
  const ref = React.useContext(CommandCloseContext);
  React.useEffect(() => {
    if (!ref) return;
    ref.current = close;
    return () => {
      ref.current = undefined;
    };
  }, [ref, close]);
}

/* -------------------------------------------------------------------------------------------------
 * CommandInput
 * -----------------------------------------------------------------------------------------------*/

export type CommandInputProps = Omit<
  React.ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type"
> & {
  /** Hide the magnifier. */
  hideIcon?: boolean;
  classNames?: SlotClassNames<"icon" | "breadcrumb">;
};

/** The search box. Owns `role="combobox"` and points at the highlighted item. */
export function CommandInput({
  className,
  classNames,
  hideIcon = false,
  placeholder = "Type a command or search…",
  ref,
  onKeyDown,
  ...rest
}: CommandInputProps) {
  const ctx = useCommand();
  const mergedRef = useMergedRefs<HTMLInputElement>(ref, ctx.inputRef);

  return (
    <div
      data-slot="command-input-wrapper"
      className="flex items-center gap-2 border-b border-border px-3"
    >
      {hideIcon ? null : (
        <Search
          aria-hidden="true"
          data-slot="command-input-icon"
          className={cn("size-4 shrink-0 text-muted-foreground", classNames?.icon)}
        />
      )}
      {ctx.pages.map((page) => (
        <span
          key={page.id}
          data-slot="command-breadcrumb"
          className={cn(
            "shrink-0 rounded-sm bg-secondary px-1.5 py-0.5 text-xs font-medium text-secondary-foreground",
            classNames?.breadcrumb,
          )}
        >
          {page.label}
        </span>
      ))}
      <input
        {...rest}
        ref={mergedRef}
        type="text"
        role="combobox"
        data-slot="command-input"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        value={ctx.query}
        placeholder={placeholder}
        aria-expanded
        aria-controls={ctx.listId}
        aria-autocomplete="list"
        aria-activedescendant={ctx.activeId}
        aria-label={typeof placeholder === "string" ? placeholder : "Search commands"}
        onChange={(event) => ctx.setQuery(event.target.value)}
        onKeyDown={composeEventHandlers(onKeyDown, (event) => {
          ctx.onInputKeyDown(event as React.KeyboardEvent<HTMLInputElement>);
        })}
        className={cn(
          "h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm",
          ctx.classNames?.input,
          className,
        )}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * CommandList
 * -----------------------------------------------------------------------------------------------*/

export type CommandListProps = React.ComponentProps<"div">;

/**
 * The scrolling `role="listbox"`. Items register from `children`, so groups and items can be
 * written declaratively while filtering stays centralised here.
 */
export function CommandList({ children, className, ref, ...rest }: CommandListProps) {
  const ctx = useCommand();
  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  const itemRows = ctx.rows.filter(
    (row): row is RenderRow & { entry: CommandEntry } => row.type === "item",
  );
  const activeIndex = itemRows.findIndex((row) => row.entry.value === ctx.activeValue);

  const virtual = useVirtualList({
    count: ctx.rows.length,
    rowHeight: ctx.rowHeight,
    overscan: 8,
    enabled: ctx.virtualized,
  });
  const { scrollToIndex } = virtual;

  // Keep the highlighted row visible (keyboard only; hover must never scroll).
  React.useLayoutEffect(() => {
    if (activeIndex < 0) return;
    if (ctx.virtualized) {
      const rowIndex = ctx.rows.findIndex(
        (row) => row.type === "item" && row.entry?.value === ctx.activeValue,
      );
      if (rowIndex >= 0) scrollToIndex(rowIndex, "nearest");
      return;
    }
    const container = scrollRef.current;
    if (!container || !ctx.activeId) return;
    container.querySelector(`[id="${CSS.escape(ctx.activeId)}"]`)?.scrollIntoView({
      block: "nearest",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, ctx.virtualized, ctx.activeId]);

  const mergedRef = useMergedRefs<HTMLDivElement>(
    ref,
    scrollRef,
    virtual.ref as React.Ref<HTMLDivElement>,
  );

  return (
    <>
      {/* Registration pass: items/groups register themselves without rendering. */}
      <div hidden>{children}</div>

      <div
        {...rest}
        ref={mergedRef}
        onScroll={virtual.onScroll}
        id={ctx.listId}
        role="listbox"
        data-slot="command-list"
        aria-label="Commands"
        aria-busy={ctx.loading || undefined}
        className={cn(
          "[--command-max-height:22rem]",
          "max-h-(--command-max-height) flex-1 overflow-y-auto overscroll-contain p-1 outline-none",
          ctx.classNames?.list,
          className,
        )}
      >
        <CommandRows />
      </div>

      <div role="status" aria-live="polite" className="sr-only">
        {ctx.announcement}
      </div>
      <div role="status" aria-live="assertive" className="sr-only">
        {ctx.liveMessage}
      </div>
    </>
  );
}

/** Renders the filtered rows (virtualized above the threshold). */
function CommandRows() {
  const ctx = useCommand();

  if (ctx.rows.length === 0) return null;

  if (!ctx.virtualized) {
    return (
      <>
        {ctx.rows.map((row) =>
          row.type === "heading" ? (
            <div
              key={row.key}
              data-slot="command-group-heading"
              className={cn(
                "px-2 py-1.5 text-xs font-medium text-muted-foreground",
                ctx.classNames?.["group-heading"],
              )}
            >
              {row.heading}
            </div>
          ) : row.entry ? (
            <CommandRow key={row.key} entry={row.entry} ranges={row.ranges} />
          ) : null,
        )}
      </>
    );
  }

  return <VirtualRows />;
}

function VirtualRows() {
  const ctx = useCommand();
  const virtual = useVirtualList({
    count: ctx.rows.length,
    rowHeight: ctx.rowHeight,
    overscan: 8,
    enabled: true,
  });
  const { start, end, totalHeight } = virtual.range;
  const activeIndex = ctx.rows.findIndex(
    (row) => row.type === "item" && row.entry?.value === ctx.activeValue,
  );

  const rendered: React.ReactNode[] = [];
  const push = (index: number) => {
    const row = ctx.rows[index];
    if (!row) return;
    const style: React.CSSProperties = {
      position: "absolute",
      insetInline: 0,
      top: index * ctx.rowHeight,
      height: ctx.rowHeight,
    };
    rendered.push(
      row.type === "heading" ? (
        <div
          key={row.key}
          style={style}
          data-slot="command-group-heading"
          className={cn(
            "flex items-center px-2 text-xs font-medium text-muted-foreground",
            ctx.classNames?.["group-heading"],
          )}
        >
          {row.heading}
        </div>
      ) : row.entry ? (
        <CommandRow key={row.key} entry={row.entry} ranges={row.ranges} style={style} />
      ) : null,
    );
  };
  for (let i = start; i < end; i++) push(i);
  // The highlighted row must stay mounted for aria-activedescendant.
  if (activeIndex >= 0 && (activeIndex < start || activeIndex >= end)) push(activeIndex);

  return (
    <div style={{ height: totalHeight, position: "relative" }} data-slot="command-virtual-spacer">
      {rendered}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Items
 * -----------------------------------------------------------------------------------------------*/

interface CommandRowProps {
  entry: CommandEntry;
  ranges?: readonly MatchRange[] | undefined;
  style?: React.CSSProperties;
}

/** One rendered row. The visual content comes from the item's render callback. */
function CommandRow({ entry, ranges, style }: CommandRowProps) {
  const ctx = useCommand();
  const active = ctx.activeValue === entry.value;
  const pending = ctx.pendingValue === entry.value;
  const failed = ctx.errorValue === entry.value;
  const pointer = ctx.pointerProps(entry.value);
  const render = entry.render;

  return (
    <div
      {...pointer}
      id={entry.id}
      role="option"
      data-slot="command-item"
      data-active={dataAttr(active)}
      data-disabled={dataAttr(entry.disabled)}
      data-pending={dataAttr(pending)}
      data-error={dataAttr(failed)}
      aria-selected={active}
      aria-disabled={entry.disabled || undefined}
      aria-busy={pending || undefined}
      style={style}
      onClick={() => ctx.select(entry)}
      className={cn(
        "relative flex min-h-(--command-item-height) cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none",
        "data-active:bg-accent data-active:text-accent-foreground",
        "data-disabled:pointer-events-none data-disabled:opacity-50",
        ctx.classNames?.item,
        entry.className,
      )}
    >
      {render ? render({ ranges: ranges ?? [], pending, failed, active }) : entry.label}
    </div>
  );
}

export interface CommandItemProps {
  /** Stable identity. Default: the item's text. */
  value?: string;
  /** Extra terms that match but are never highlighted. */
  keywords?: readonly string[];
  disabled?: boolean;
  /** Runs on Enter / click. May be async: the row shows a spinner and the palette waits. */
  onSelect?: (event: CommandSelectEvent) => void | Promise<void>;
  /** Shortcut hint. Register it globally with `useCommandShortcuts` to work while closed. */
  shortcut?: string;
  icon?: React.ReactNode;
  /** Secondary line. */
  description?: React.ReactNode;
  /** Always keep the item in the list, even when it doesn't match. */
  forceMount?: boolean;
  children?: React.ReactNode;
  className?: string;
}

/** One command. Registers itself; the list decides whether and where it renders. */
export function CommandItem({
  value,
  keywords,
  disabled = false,
  onSelect,
  shortcut,
  icon,
  description,
  forceMount = false,
  children,
  className,
}: CommandItemProps) {
  const ctx = useCommand();
  const groupId = React.useContext(GroupIdContext);
  const page = React.useContext(PageContext);
  const reactId = React.useId();
  const id = `${ctx.baseId}-item-${reactId}`;

  const label = React.useMemo(() => {
    if (typeof children === "string") return children;
    return value ?? textOf(children);
  }, [children, value]);
  const resolvedValue = value ?? label;

  const latest = React.useRef({ onSelect });
  React.useEffect(() => {
    latest.current = { onSelect };
  });

  const entryRef = React.useRef<CommandEntry | null>(null);
  const { store } = ctx;

  React.useLayoutEffect(() => {
    const entry: CommandEntry = {
      id,
      value: resolvedValue,
      label,
      keywords,
      disabled,
      groupId,
      page,
      forceMount,
      onSelect: (event) => latest.current.onSelect?.(event),
      className,
      render: undefined,
    };
    entryRef.current = entry;
    return store.registerItem(entry);
    // Register once per mount; the effect below publishes updates without reordering.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, id, groupId, page]);

  React.useLayoutEffect(() => {
    const entry = entryRef.current;
    if (!entry) return;
    const keywordKey = (keywords ?? []).join("\u0000");
    if (
      entry.value === resolvedValue &&
      entry.label === label &&
      entry.disabled === disabled &&
      entry.forceMount === forceMount &&
      (entry.keywords ?? []).join("\u0000") === keywordKey
    ) {
      return;
    }
    Object.assign(entry, { value: resolvedValue, label, disabled, forceMount, keywords });
    store.notify();
  });

  // Publish how this row draws itself onto the entry (per instance, never a module map).
  React.useLayoutEffect(() => {
    const entry = entryRef.current;
    if (!entry) return;
    entry.className = className;
    entry.render = ({ ranges, pending, failed }) => (
      <>
        {icon ? (
          <span aria-hidden="true" className="flex size-4 shrink-0 items-center justify-center">
            {icon}
          </span>
        ) : null}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate">
            {typeof children === "string" ? (
              <Highlight text={children} ranges={ranges} />
            ) : (
              (children ?? <Highlight text={label} ranges={ranges} />)
            )}
          </span>
          {description ? (
            <span className="truncate text-xs text-muted-foreground">{description}</span>
          ) : null}
          {failed ? (
            <span className="truncate text-xs text-destructive">
              {ctx.errorMessage ?? "Something went wrong."}
            </span>
          ) : null}
        </span>
        {pending ? (
          <span
            aria-hidden="true"
            data-slot="command-item-spinner"
            className="size-3.5 shrink-0 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
          />
        ) : shortcut ? (
          <CommandShortcut keys={shortcut} />
        ) : null}
      </>
    );
  });

  return null;
}

/** Plain text of a node (for the item's searchable label). */
function textOf(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/* -------------------------------------------------------------------------------------------------
 * Groups, separators, states
 * -----------------------------------------------------------------------------------------------*/

export interface CommandGroupProps {
  heading?: string;
  children?: React.ReactNode;
}

/** Groups items under a heading. Hidden automatically when nothing in it matches. */
export function CommandGroup({ heading, children }: CommandGroupProps) {
  const ctx = useCommand();
  const page = React.useContext(PageContext);
  const id = React.useId();
  const { store } = ctx;

  React.useLayoutEffect(() => {
    return store.registerGroup({ id, heading, page });
  }, [store, id, heading, page]);

  return <GroupIdContext value={id}>{children}</GroupIdContext>;
}

export type CommandSeparatorProps = React.ComponentProps<"div">;

/** A divider. Decorative: a listbox may only own options and groups. */
export function CommandSeparator({ className, ...rest }: CommandSeparatorProps) {
  const ctx = useCommand();
  return (
    <div
      {...rest}
      aria-hidden="true"
      data-slot="command-separator"
      className={cn("-mx-1 my-1 h-px bg-border", ctx.classNames?.separator, className)}
    />
  );
}

export type CommandEmptyProps = React.ComponentProps<"div">;

/** Shown when nothing matches. */
export function CommandEmpty({ children = "No results found.", className, ...rest }: CommandEmptyProps) {
  const ctx = useCommand();
  const hasItems = ctx.rows.some((row) => row.type === "item");
  if (hasItems || ctx.loading) return null;
  return (
    <div
      {...rest}
      role="presentation"
      data-slot="command-empty"
      className={cn(
        "py-6 text-center text-sm text-muted-foreground",
        ctx.classNames?.empty,
        className,
      )}
    >
      {children}
    </div>
  );
}

export type CommandLoadingProps = React.ComponentProps<"div"> & { rows?: number };

/** Skeleton rows while async sources load. */
export function CommandLoading({ className, rows = 3, children, ...rest }: CommandLoadingProps) {
  const ctx = useCommand();
  return (
    <div
      {...rest}
      role="status"
      data-slot="command-loading"
      className={cn("grid gap-1.5 p-2", ctx.classNames?.loading, className)}
    >
      <span className="sr-only">Loading…</span>
      {children ??
        Array.from({ length: Math.max(1, rows) }, (_, index) => (
          <div
            key={index}
            aria-hidden="true"
            className="h-8 rounded-sm bg-muted motion-safe:animate-pulse"
            style={{ width: `${100 - ((index * 19) % 40)}%` }}
          />
        ))}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Shortcut + footer
 * -----------------------------------------------------------------------------------------------*/

export type CommandShortcutProps = React.ComponentProps<"span"> & {
  /** A combo like "Mod+K"; formatted for the platform. */
  keys: string;
};

/**
 * A shortcut hint. The symbols are `aria-hidden` and a spoken label is provided separately,
 * so screen readers never read "⌘" as punctuation.
 */
export function CommandShortcut({ keys, className, ...rest }: CommandShortcutProps) {
  const formatted = useFormattedHotkey(keys);
  // Optional: a shortcut hint is also useful outside a Command (e.g. in a footer legend).
  const ctx = React.useContext(CommandContext);
  return (
    <span
      {...rest}
      data-slot="command-shortcut"
      className={cn(
        "ms-auto shrink-0 text-xs tracking-widest text-muted-foreground",
        ctx?.classNames?.shortcut,
        className,
      )}
    >
      <span aria-hidden="true">{formatted.text}</span>
      <span className="sr-only">{formatted.label}</span>
    </span>
  );
}

/**
 * Formats a combo for the current platform. The platform is detected after hydration, so
 * SSR markup and the first client render agree.
 */
function useFormattedHotkey(combo: string) {
  const platform = useHotkeyPlatform();
  return React.useMemo(() => formatHotkey(combo, platform), [combo, platform]);
}

export type CommandFooterProps = React.ComponentProps<"div">;

/** The hint bar: "↑↓ navigate · ↵ select · esc close". */
export function CommandFooter({ children, className, ...rest }: CommandFooterProps) {
  const ctx = React.useContext(CommandContext);
  return (
    <div
      {...rest}
      data-slot="command-footer"
      className={cn(
        "flex shrink-0 items-center gap-3 border-t border-border px-3 py-2 text-xs text-muted-foreground",
        ctx?.classNames?.footer,
        className,
      )}
    >
      {children ?? (
        <>
          <span>
            <kbd className="font-sans">↑↓</kbd> navigate
          </span>
          <span>
            <kbd className="font-sans">↵</kbd> select
          </span>
          <span>
            <kbd className="font-sans">esc</kbd> close
          </span>
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Global shortcuts
 * -----------------------------------------------------------------------------------------------*/

export interface CommandShortcutEntry {
  shortcut: string;
  onSelect: () => void;
  description?: string;
}

/**
 * Registers item shortcuts globally so they work while the palette is CLOSED (items are
 * unmounted then, so their own `shortcut` prop is only a hint). Each combo binds once.
 */
export function useCommandShortcuts(entries: readonly CommandShortcutEntry[], enabled = true) {
  const combos = entries.map((entry) => entry.shortcut);
  const latest = React.useRef(entries);
  React.useEffect(() => {
    latest.current = entries;
  });

  const handler = React.useCallback<HotkeyHandler>((_event, combo) => {
    latest.current.find((entry) => entry.shortcut === combo)?.onSelect();
  }, []);

  useHotkeys(combos, handler, {
    enabled: enabled && combos.length > 0,
    allowInInputs: false,
    description: "command shortcut",
  });
}
