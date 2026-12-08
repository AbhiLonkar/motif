import * as React from "react";
import { createPortal } from "react-dom";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, ChevronDown, Plus, X } from "lucide-react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useMediaQuery } from "@/lib/use-media-query";
import { FloatingPanel, type FloatingAlign, type FloatingSide } from "@/lib/floating";
import { OverlayDepthProvider, useOverlay, useVisualViewportVars } from "@/lib/overlay";
import { useVirtualList } from "@/lib/use-virtual-list";
import { useFieldContext, useFieldControl, warnIfUnlabelled } from "@/lib/use-field";
import { rankItems, textEquals, type FilterMode, type MatchRange } from "@/lib/filter";
import { Highlight } from "@/lib/highlight";
import {
  useListNavigation,
  usePointerMoveHighlight,
  useResultAnnouncement,
} from "@/lib/use-list-navigation";

export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/** The field box. Matches Input / SelectTrigger; 16px text below `md` so iOS doesn't zoom. */
export const comboboxFieldVariants = cva(
  [
    "group/combobox-field [--combobox-font-size:0.875rem]",
    "relative flex w-full min-w-0 items-center gap-1.5 rounded-md border border-input bg-background text-start text-base text-foreground shadow-xs md:text-(length:--combobox-font-size)",
    "transition-[border-color,box-shadow,background-color] duration-motion-fast ease-motion-out",
    "focus-within:border-ring focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background",
    "hover:border-ring/60 focus-within:hover:border-ring",
    "has-disabled:cursor-not-allowed has-disabled:opacity-50 has-disabled:hover:border-input",
    "data-invalid:border-destructive data-invalid:focus-within:ring-destructive",
    "data-[state=open]:border-ring",
  ],
  {
    variants: {
      size: {
        sm: "min-h-8 px-2 [--combobox-font-size:0.8125rem]",
        md: "min-h-10 px-2.5",
        lg: "min-h-12 px-3 [--combobox-font-size:1rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type ComboboxSize = NonNullable<VariantProps<typeof comboboxFieldVariants>["size"]>;

export type ComboboxSlot =
  | "field"
  | "input"
  | "trigger"
  | "clear"
  | "content"
  | "list"
  | "item"
  | "group"
  | "group-label"
  | "empty"
  | "loading"
  | "create"
  | "chip"
  | "status";

/* -------------------------------------------------------------------------------------------------
 * Option model
 * -----------------------------------------------------------------------------------------------*/

/** A normalised option, whatever API produced it (compound children or the `items` array). */
export interface ComboboxOption {
  /** Stable string key (DOM ids, FormData, comparison). */
  key: string;
  value: unknown;
  /** Plain text: filtering, chips, inline completion, the strict-mode revert. */
  label: string;
  /** Extra text that matches but is never highlighted. */
  keywords?: readonly string[] | undefined;
  /** Rendered in the list (compound API). */
  content?: React.ReactNode;
  /** The source item (`items` API). */
  item?: unknown;
  disabled: boolean;
  /** Element id for aria-activedescendant. */
  id: string;
  group?: string | undefined;
  /** Character ranges of the current query inside `label`. */
  ranges?: readonly MatchRange[] | undefined;
}

interface RegistryEntry {
  mode: "collect" | "render";
  id: string;
  key: string;
  value: unknown;
  label: string;
  keywords: readonly string[] | undefined;
  content: React.ReactNode;
  disabled: boolean;
  group: string | undefined;
}

/** Registry of compound `ComboboxItem`s (registration order = tree order). */
function createRegistry() {
  let entries: RegistryEntry[] = [];
  let snapshot: readonly RegistryEntry[] = entries;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    register(entry: RegistryEntry) {
      entries = [...entries, entry];
      snapshot = entries;
      emit();
      return () => {
        entries = entries.filter((e) => e !== entry);
        snapshot = entries;
        emit();
      };
    },
    notify() {
      snapshot = [...entries];
      emit();
    },
  };
}
type Registry = ReturnType<typeof createRegistry>;

/** Plain text of a React node (strings, numbers, nested elements). */
export function nodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return nodeText(node.props.children);
  }
  return "";
}

/** Maps any value to a stable string key. Objects without `getKey` get a per-combobox id. */
function useKeyOf(getKey: ((value: never) => string) | undefined) {
  // A ref, not state: this is per-instance scratch storage that is only ever written from
  // inside the callback (never during render), and changing it must not re-render.
  const objectIds = React.useRef<{ map: WeakMap<object, string>; next: number } | null>(null);
  objectIds.current ??= { map: new WeakMap<object, string>(), next: 0 };

  return React.useCallback(
    (value: unknown): string => {
      if (value === null || value === undefined) return "";
      if (getKey) return getKey(value as never);
      if (typeof value === "string") return value;
      if (typeof value === "object" || typeof value === "function") {
        const store = (objectIds.current ??= { map: new WeakMap<object, string>(), next: 0 });
        let id = store.map.get(value);
        if (id === undefined) {
          store.next += 1;
          id = `__obj${store.next}`;
          store.map.set(value, id);
        }
        return id;
      }
      return String(value);
    },
    [getKey],
  );
}

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

export type ComboboxStatus = "ready" | "loading" | "error" | "empty" | "too-short";
type AutoComplete = "list" | "both" | "none";

interface ComboboxContextValue {
  /** Per-part classes from the root, merged last on each part. */
  classNames: SlotClassNames<ComboboxSlot> | undefined;
  baseId: string;
  listId: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  /** Open and highlight: "first" / "last" / "none" (Alt+ArrowDown). */
  openList: (target: "first" | "last" | "none") => void;
  multiple: boolean;
  options: readonly ComboboxOption[];
  /** All options before filtering (chips, strict revert, dedupe). */
  allOptions: readonly ComboboxOption[];
  selected: readonly ComboboxOption[];
  selectedKeys: ReadonlySet<string>;
  activeKey: string | null;
  activeId: string | undefined;
  highlightFromPointer: (key: string) => void;
  pointerProps: (key: string) => Record<string, unknown>;
  choose: (option: ComboboxOption) => void;
  removeByKey: (key: string) => void;
  inputValue: string;
  setInputValue: (value: string) => void;
  registry: Registry;
  fieldEl: HTMLElement | null;
  setFieldEl: (node: HTMLElement | null) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onInputKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  status: ComboboxStatus;
  hasItems: boolean;
  virtualized: boolean;
  rowHeight: number;
  renderOption: (option: ComboboxOption) => React.ReactNode;
  disabled: boolean;
  readOnly: boolean;
  required: boolean;
  invalid: boolean;
  size: ComboboxSize | null | undefined;
  placeholder: string | undefined;
  emptyMessage: React.ReactNode;
  loadingMessage: React.ReactNode;
  errorMessage: React.ReactNode;
  tooShortMessage: React.ReactNode;
  onRetry: (() => void) | undefined;
  loadingRows: number;
  /** creatable: the text that would be created, or null. */
  creatableQuery: string | null;
  create: () => void;
  creating: boolean;
  createError: string | null;
  createLabel: (query: string) => React.ReactNode;
  showSelectedInList: boolean;
  maxSelected: number | undefined;
  maxMessage: React.ReactNode | null;
  announcement: string;
  liveMessage: string;
  autoComplete: AutoComplete;
  dir: "ltr" | "rtl" | undefined;
  asSheet: boolean;
  closeSheet: () => void;
  hasMore: boolean;
  onLoadMore: (() => void) | undefined;
  /** Chips: which chip is highlighted for deletion (Backspace / arrows). */
  activeChipKey: string | null;
  setActiveChipKey: (key: string | null) => void;
}

const ComboboxContext = React.createContext<ComboboxContextValue | null>(null);

function useCombobox() {
  const ctx = React.useContext(ComboboxContext);
  if (!ctx) throw new Error("Combobox parts must be rendered inside <Combobox>.");
  return ctx;
}

/** Public hook so consumers can build custom parts. */
export function useComboboxContext() {
  return useCombobox();
}

const ItemModeContext = React.createContext<"collect" | "render">("render");
const GroupContext = React.createContext<string | undefined>(undefined);

/* -------------------------------------------------------------------------------------------------
 * Root
 * -----------------------------------------------------------------------------------------------*/

export interface ComboboxCommonProps<T, I> {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** The text in the input. Controlled separately from the selection. */
  inputValue?: string;
  defaultInputValue?: string;
  onInputChange?: (value: string) => void;
  name?: string;
  form?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  invalid?: boolean;
  /** Data API. */
  items?: readonly I[];
  getLabel?: (item: I) => string;
  getValue?: (item: I) => T;
  getKey?: (value: T) => string;
  getDisabled?: (item: I) => boolean;
  /** Group heading for an item. */
  groupBy?: (item: I) => string | undefined;
  /** Extra searchable text (aliases, codes) that is matched but never highlighted. */
  getKeywords?: (item: I) => readonly string[] | undefined;
  renderItem?: (
    item: I,
    state: { selected: boolean; active: boolean; ranges: readonly MatchRange[] },
  ) => React.ReactNode;
  /** "contains" (default) or "fuzzy". */
  filterMode?: FilterMode;
  /**
   * Custom matcher, or `null` to disable local filtering entirely (server-side search).
   * Return a number to rank, or a boolean to keep / drop.
   */
  filter?: ((item: ComboboxOption, query: string) => number | boolean) | null;
  /** Keep the server's order instead of sorting by score. Default false. */
  preserveOrder?: boolean;
  loading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  /** More pages exist: the list calls `onLoadMore` when scrolled near the end. */
  hasMore?: boolean;
  onLoadMore?: () => void;
  emptyMessage?: React.ReactNode;
  loadingMessage?: React.ReactNode;
  errorMessage?: React.ReactNode;
  /** Shown while the query is shorter than the async `minLength`. */
  tooShortMessage?: React.ReactNode;
  loadingRows?: number;
  /** Virtualize: `true` (above 200), `false`, or a threshold. Default true. */
  virtualize?: boolean | number;
  rowHeight?: number;
  /**
   * strict (default): only listed options are valid; on blur the input reverts to the
   * selection's label. freeSolo: arbitrary text is a valid value.
   */
  freeSolo?: boolean;
  /** Offer "Create <query>" when nothing matches exactly. */
  creatable?: boolean;
  /** Return the created value, or nothing (`undefined`) to use the typed text as the value. */
  onCreate?: (label: string) => T | undefined | Promise<T | undefined>;
  createLabel?: (query: string) => React.ReactNode;
  /** Open the list as soon as the input is focused. Default false. */
  openOnFocus?: boolean;
  /** Esc clears the input after closing the list. Default true. */
  clearOnEscape?: boolean;
  /** Tab selects the highlighted option. Default false (Tab just moves on). */
  selectOnTab?: boolean;
  /** Home / End move the caret in the input (APG). Set false to move the list. Default true. */
  caretHomeEnd?: boolean;
  /** `aria-autocomplete`. "both" enables inline completion. Default "list". */
  autoComplete?: AutoComplete;
  /** Below this width open a full-screen sheet instead of a popover. Default 640 (`sm`). */
  mobileSheetBelow?: number | false;
  size?: ComboboxSize | null;
  placeholder?: string;
  dir?: "ltr" | "rtl";
  children?: React.ReactNode;
  triggerProps?: ComboboxInputProps;
  contentProps?: ComboboxContentProps;
  /**
   * Merged last onto the field (the bordered box), which is this component's visible root:
   * `Combobox` itself renders only providers.
   */
  className?: string;
  /** Per-part classes. Each is merged last on that part. */
  classNames?: SlotClassNames<ComboboxSlot>;
}

export interface ComboboxSingleProps<T> {
  multiple?: false;
  value?: T | null;
  defaultValue?: T | null;
  onValueChange?: (value: T | null) => void;
}

export interface ComboboxMultipleProps<T> {
  multiple: true;
  value?: T[];
  defaultValue?: T[];
  onValueChange?: (value: T[]) => void;
  maxSelected?: number;
  maxMessage?: React.ReactNode;
  /** Keep the list open after each selection. Default true. */
  closeOnSelect?: boolean;
  /** Show selected options in the list with a check, or hide them. Default "check". */
  selectedBehavior?: "check" | "hide";
}

export type ComboboxProps<T = string, I = T> = ComboboxCommonProps<T, I> &
  (ComboboxSingleProps<T> | ComboboxMultipleProps<T>);

const DEFAULT_VIRTUALIZE_THRESHOLD = 200;
const MOBILE_SHEET_BELOW = 640;

/**
 * APG editable combobox: a real `<input role="combobox">` that keeps DOM focus at all times
 * while a virtual highlight moves through the listbox via `aria-activedescendant`.
 *
 * Two APIs, as in Select: compound children (`<ComboboxItem>`) or `items` + `getLabel` /
 * `getValue` (virtualized above ~200 options). Supports single / multiple / freeSolo /
 * creatable, local or server-side filtering, and a full-screen sheet on small screens.
 */
export function Combobox<T = string, I = T>(props: ComboboxProps<T, I>) {
  const {
    children,
    items,
    getLabel,
    getValue,
    getKey,
    getDisabled,
    groupBy,
    getKeywords,
    renderItem,
    filterMode = "contains",
    filter,
    preserveOrder = false,
    loading = false,
    error,
    onRetry,
    hasMore = false,
    onLoadMore,
    emptyMessage = "No results",
    loadingMessage = "Loading…",
    errorMessage = "Couldn't load options.",
    tooShortMessage,
    loadingRows = 4,
    virtualize = true,
    rowHeight = 36,
    freeSolo = false,
    creatable = false,
    onCreate,
    createLabel = (query: string) => (
      <>
        Create <span className="font-medium">“{query}”</span>
      </>
    ),
    openOnFocus = false,
    clearOnEscape = true,
    selectOnTab = false,
    caretHomeEnd = true,
    autoComplete = "list",
    mobileSheetBelow = MOBILE_SHEET_BELOW,
    size,
    placeholder,
    dir,
    name: nameProp,
    form,
    triggerProps,
    contentProps,
    className,
    classNames,
  } = props;

  const multiple = props.multiple === true;
  const maxSelected = props.multiple === true ? props.maxSelected : undefined;
  const maxMessage =
    props.multiple === true
      ? (props.maxMessage ?? (maxSelected ? `You can select up to ${maxSelected}.` : null))
      : null;
  const closeOnSelect = props.multiple === true ? (props.closeOnSelect ?? false) : true;
  const selectedBehavior = props.multiple === true ? (props.selectedBehavior ?? "check") : "check";

  const field = useFieldContext();
  const baseId = React.useId();
  const listId = `${baseId}-list`;
  const keyOf = useKeyOf(getKey as ((value: never) => string) | undefined);
  const [registry] = React.useState(createRegistry);
  const registered = React.useSyncExternalStore(
    registry.subscribe,
    registry.getSnapshot,
    registry.getSnapshot,
  );

  const disabled = props.disabled ?? field?.disabled ?? false;
  const readOnly = props.readOnly ?? field?.readOnly ?? false;
  const required = props.required ?? field?.required ?? false;
  const invalid = props.invalid ?? field?.invalid ?? false;
  const name = nameProp ?? field?.control?.name;

  const bound =
    field?.control &&
    props.value === undefined &&
    props.defaultValue === undefined &&
    !props.onValueChange
      ? field.control
      : null;

  /* ---- selection (values are kept as an array in both modes) ---- */
  const rawControlled: unknown = bound ? (bound.value ?? (multiple ? [] : null)) : props.value;
  const controlledValues: unknown[] | undefined = multiple
    ? Array.isArray(rawControlled)
      ? (rawControlled as unknown[])
      : rawControlled === undefined
        ? undefined
        : []
    : rawControlled === undefined
      ? undefined
      : rawControlled === null
        ? []
        : [rawControlled];
  const initialValues: unknown[] = multiple
    ? Array.isArray(props.defaultValue)
      ? (props.defaultValue as unknown[])
      : []
    : props.defaultValue === undefined || props.defaultValue === null
      ? []
      : [props.defaultValue];
  const [innerValues, setInnerValues] = React.useState<unknown[]>(initialValues);
  const values = controlledValues ?? innerValues;
  const selectedKeyList = values.map(keyOf);
  /**
   * A stable dependency for the selection: `selectedKeyList` is a new array every render, so
   * memos keyed on it would never hit. NUL can't appear in a key, so joining is unambiguous.
   */
  const selectedKeysSignature = selectedKeyList.join("\u0000");
  const selectedKeys = new Set(selectedKeyList);

  const commitValues = (next: unknown[]) => {
    const nextKeys = next.map(keyOf);
    if (
      nextKeys.length === selectedKeyList.length &&
      nextKeys.every((key, i) => key === selectedKeyList[i])
    ) {
      return;
    }
    if (controlledValues === undefined) setInnerValues(next);
    const out = multiple ? next : (next[0] ?? null);
    if (bound) bound.setValue(out);
    else (props.onValueChange as ((value: unknown) => void) | undefined)?.(out);
  };

  /* ---- options ---- */
  const hasItems = items !== undefined;
  const derived = React.useMemo<ComboboxOption[] | undefined>(() => {
    if (!items) return undefined;
    return items.map((item, index) => {
      const value = getValue ? getValue(item) : (item as unknown as T);
      return {
        key: keyOf(value),
        value,
        label: getLabel ? getLabel(item) : String(value),
        keywords: getKeywords?.(item),
        item,
        disabled: getDisabled?.(item) ?? false,
        id: `${baseId}-option-${index}`,
        group: groupBy?.(item),
      };
    });
  }, [items, getValue, getLabel, getKeywords, getDisabled, groupBy, keyOf, baseId]);

  const fromRegistry = React.useMemo<ComboboxOption[]>(() => {
    const rendered = new Map<string, RegistryEntry>();
    for (const entry of registered) if (entry.mode === "render") rendered.set(entry.key, entry);
    const seen = new Set<string>();
    const out: ComboboxOption[] = [];
    for (const entry of registered) {
      if (entry.mode !== "collect" || seen.has(entry.key)) continue;
      seen.add(entry.key);
      const live = rendered.get(entry.key);
      out.push({
        key: entry.key,
        value: entry.value,
        label: entry.label,
        keywords: entry.keywords,
        content: entry.content,
        disabled: entry.disabled,
        id: live?.id ?? entry.id,
        group: entry.group,
      });
    }
    return out;
  }, [registered]);

  const allOptions = derived ?? fromRegistry;

  /* ---- input text ---- */
  const [rawInputValue, setInputValueState] = useControllableState<string>({
    value: props.inputValue,
    defaultValue: props.defaultInputValue ?? "",
    onChange: props.onInputChange,
  });

  /* ---- open ---- */
  const [open, setOpenState] = useControllableState<boolean>({
    value: props.open,
    defaultValue: props.defaultOpen ?? false,
    onChange: props.onOpenChange,
  });

  /* ---- filtering ---- */
  // The query only filters once the user has typed: after picking an option the input holds
  // that option's label, and filtering by it would hide every sibling.
  const [dirty, setDirty] = React.useState(false);
  const query = dirty ? rawInputValue : "";

  const filtered = React.useMemo<ComboboxOption[]>(() => {
    const base =
      multiple && selectedBehavior === "hide"
        ? allOptions.filter((option) => !selectedKeys.has(option.key))
        : allOptions;
    if (filter === null) {
      return base.map((option) => ({ ...option, ranges: undefined }));
    }
    const ranked = rankItems(
      base,
      query,
      (option) => ({ label: option.label, keywords: option.keywords }),
      {
        mode: filterMode,
        filter: filter ?? null,
        preserveOrder: preserveOrder || query.trim() === "",
      },
    );
    return ranked.map((entry) => ({ ...entry.item, ranges: entry.ranges }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    allOptions,
    query,
    filterMode,
    filter,
    preserveOrder,
    multiple,
    selectedBehavior,
    selectedKeysSignature,
  ]);

  const maxReached = maxSelected !== undefined && selectedKeys.size >= maxSelected;
  const isOptionDisabled = React.useCallback(
    (option: ComboboxOption) =>
      option.disabled || (multiple && maxReached && !selectedKeys.has(option.key)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [multiple, maxReached, selectedKeysSignature],
  );

  const options = React.useMemo(
    () => filtered.map((option) => ({ ...option, disabled: isOptionDisabled(option) })),
    [filtered, isOptionDisabled],
  );

  /* ---- selected options (labels survive async reloads) ---- */
  const [known] = React.useState(() => new Map<string, ComboboxOption>());
  React.useLayoutEffect(() => {
    for (const option of allOptions) known.set(option.key, option);
  }, [allOptions, known]);

  const optionByKey = React.useMemo(() => {
    const map = new Map<string, ComboboxOption>();
    for (const option of allOptions) if (!map.has(option.key)) map.set(option.key, option);
    return map;
  }, [allOptions]);

  const selected: ComboboxOption[] = [];
  for (const [index, key] of selectedKeyList.entries()) {
    if (key === "") continue;
    const option = optionByKey.get(key) ?? known.get(key);
    if (option) selected.push(option);
    else {
      // freeSolo values and values whose option hasn't loaded yet still need a chip / label.
      const value = values[index];
      selected.push({
        key,
        value,
        label: typeof value === "string" ? value : key,
        disabled: false,
        id: `${baseId}-selected-${index}`,
      });
    }
  }

  /**
   * What the input shows. While the user hasn't typed (and isn't controlling the text), it
   * DERIVES from the selection, so `defaultValue` / a changed controlled `value` appear
   * immediately instead of waiting for a blur-time revert. Typing sets `dirty` and the raw
   * state takes over.
   */
  const inputValue =
    dirty || props.inputValue !== undefined
      ? rawInputValue
      : multiple
        ? // Multiple keeps the box empty: the values live in the chips.
          rawInputValue
        : (selected[0]?.label ?? "");

  /* ---- creatable ---- */
  const trimmedQuery = inputValue.trim();
  const exactExists = React.useMemo(
    () => allOptions.some((option) => textEquals(option.label, trimmedQuery)),
    [allOptions, trimmedQuery],
  );
  const alreadySelected = React.useMemo(
    () => selected.some((option) => textEquals(option.label, trimmedQuery)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedKeysSignature, trimmedQuery, allOptions],
  );
  const creatableQuery =
    creatable && trimmedQuery !== "" && !exactExists && !alreadySelected && !maxReached
      ? trimmedQuery
      : null;
  const [creating, setCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);

  /* ---- status ---- */
  const status: ComboboxStatus = error
    ? "error"
    : loading
      ? "loading"
      : options.length === 0 && creatableQuery === null
        ? "empty"
        : "ready";

  const threshold =
    typeof virtualize === "number"
      ? virtualize
      : virtualize
        ? DEFAULT_VIRTUALIZE_THRESHOLD
        : Number.POSITIVE_INFINITY;
  const virtualized = options.length > threshold;

  /* ---- navigation (virtual highlight) ---- */
  const navItems = React.useMemo(() => {
    const rows = options.map((option) => ({ key: option.key, disabled: option.disabled }));
    if (creatableQuery !== null) rows.push({ key: CREATE_KEY, disabled: creating });
    return rows;
  }, [options, creatableQuery, creating]);

  const nav = useListNavigation({
    items: navItems,
    loop: true,
    // An editable combobox must be able to show NO highlight: APG's Alt+ArrowDown opens the
    // list without moving the highlight, and Enter then must not pick anything. `startEmpty`
    // makes "nothing highlighted" a real state; openList("first") sets one explicitly.
    fallback: "first",
    startEmpty: true,
  });
  const { setActiveKey, clear: clearHighlight } = nav;

  // Typing re-aims the highlight at the best remaining match, so Enter picks what the user
  // is looking at. This runs AFTER filtering (navItems is already the new list), and only
  // when the query actually changed — never when the list merely re-rendered, which would
  // yank the highlight away from an option the user arrowed to.
  const lastQuery = React.useRef<string | null>(null);
  React.useLayoutEffect(() => {
    if (lastQuery.current === query) return;
    const changed = lastQuery.current !== null;
    lastQuery.current = query;
    if (!changed || query === "") return;
    const first = navItems.find((item) => !item.disabled);
    setActiveKey(first ? first.key : null, "keyboard");
  }, [query, navItems, setActiveKey]);

  const activeOption =
    nav.activeKey === CREATE_KEY
      ? undefined
      : options.find((option) => option.key === nav.activeKey);
  const activeId =
    nav.activeKey === null
      ? undefined
      : nav.activeKey === CREATE_KEY
        ? `${baseId}-create`
        : activeOption?.id;

  const pointerProps = usePointerMoveHighlight(nav.highlightFromPointer);
  const boundPointerProps = React.useCallback(
    (key: string) => pointerProps(key) as unknown as Record<string, unknown>,
    [pointerProps],
  );

  /* ---- refs ---- */
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [fieldEl, setFieldEl] = React.useState<HTMLElement | null>(null);
  const [activeChipKey, setActiveChipKey] = React.useState<string | null>(null);

  /* ---- mobile sheet ---- */
  const sheetQuery =
    mobileSheetBelow === false ? "" : `(max-width: ${Math.max(1, mobileSheetBelow) - 1}px)`;
  const isSmall = useMediaQuery(sheetQuery);
  const asSheet = mobileSheetBelow !== false && isSmall;

  /* ---- open / close ---- */
  const setOpen = (next: boolean) => {
    if (next && (disabled || readOnly)) return;
    if (!next) {
      clearHighlight();
      setActiveChipKey(null);
      setCreateError(null);
    }
    setOpenState(next);
  };

  const openList = (target: "first" | "last" | "none") => {
    if (disabled || readOnly) return;
    if (target === "none") {
      clearHighlight();
    } else if (target === "last") {
      const last = [...navItems].reverse().find((item) => !item.disabled);
      if (last) setActiveKey(last.key, "keyboard");
    } else {
      const first = navItems.find((item) => !item.disabled);
      if (first) setActiveKey(first.key, "keyboard");
    }
    setOpenState(true);
  };

  const setInputValue = (next: string) => {
    setDirty(true);
    setInputValueState(next);
  };

  /* ---- selection commands ---- */
  /**
   * strict mode, on blur: drop whatever was typed. Clearing `dirty` makes the displayed
   * value derive from the selection again (the selected label, or empty when nothing is
   * selected), so this is the whole revert.
   */
  const revertInput = React.useCallback(() => {
    setDirty(false);
    setInputValueState("");
  }, [setInputValueState]);

  const choose = (option: ComboboxOption) => {
    if (option.disabled) return;
    if (multiple) {
      const next = selectedKeys.has(option.key)
        ? values.filter((value) => keyOf(value) !== option.key)
        : [...values, option.value];
      commitValues(next);
      setDirty(false);
      setInputValueState("");
      if (closeOnSelect) setOpen(false);
      else clearHighlight();
    } else {
      commitValues([option.value]);
      setDirty(false);
      setInputValueState(option.label);
      setOpen(false);
    }
    inputRef.current?.focus();
  };

  const removeByKey = (key: string) => {
    commitValues(values.filter((value) => keyOf(value) !== key));
  };

  /** freeSolo: commit the typed text as the value. */
  const commitFreeText = (text: string) => {
    const trimmed = text.trim();
    if (trimmed === "") {
      if (!multiple) commitValues([]);
      return;
    }
    const match = allOptions.find((option) => textEquals(option.label, trimmed));
    if (match) {
      choose(match);
      return;
    }
    if (multiple) {
      if (maxReached) return;
      if (selected.some((option) => textEquals(option.label, trimmed))) {
        setInputValueState("");
        return;
      }
      commitValues([...values, trimmed as unknown]);
      setDirty(false);
      setInputValueState("");
    } else {
      commitValues([trimmed as unknown]);
      setDirty(false);
      setInputValueState(trimmed);
      setOpen(false);
    }
  };

  const createRun = React.useRef(0);
  const create = () => {
    const label = creatableQuery;
    if (label === null || creating) return;
    setCreateError(null);
    if (!onCreate) {
      commitFreeText(label);
      return;
    }
    let result: T | undefined | Promise<T | undefined>;
    try {
      result = onCreate(label);
    } catch (cause) {
      setCreateError(cause instanceof Error ? cause.message : "Couldn't create this item.");
      return;
    }
    if (!(result instanceof Promise)) {
      applyCreated(result, label);
      return;
    }
    const id = ++createRun.current;
    setCreating(true);
    void result
      .then((value) => {
        if (id !== createRun.current) return;
        setCreating(false);
        applyCreated(value, label);
      })
      .catch((cause: unknown) => {
        if (id !== createRun.current) return;
        setCreating(false);
        setCreateError(cause instanceof Error ? cause.message : "Couldn't create this item.");
      });
  };

  function applyCreated(value: T | undefined, label: string) {
    const resolved = (value === undefined ? label : value) as unknown;
    if (multiple) {
      if (maxSelected !== undefined && selectedKeys.size >= maxSelected) return;
      commitValues([...values, resolved]);
      setDirty(false);
      setInputValueState("");
      if (closeOnSelect) setOpen(false);
    } else {
      commitValues([resolved]);
      setDirty(false);
      setInputValueState(label);
      setOpen(false);
    }
    inputRef.current?.focus();
  }

  React.useEffect(() => {
    return () => {
      // Bumping the counter on unmount is the point: a creation still in flight is stale and
      // its result must be ignored. This is a number, not a DOM node, so "copy the ref into
      // the effect" would defeat the purpose.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      createRun.current++;
    };
  }, []);

  /* ---- inline completion (aria-autocomplete="both") ---- */
  /**
   * The prefix the user actually typed in the last completion, kept so the next keystroke can
   * tell "typed over the selected remainder" (an addition) from a real deletion. Without it,
   * `"r"` → `"React"` then typing `"e"` looks like the value SHRANK to `"Re"`.
   */
  const typedPrefixRef = React.useRef("");
  /** The full label the last completion put in the box, or "" when nothing was completed. */
  const lastCompletionRef = React.useRef("");
  /**
   * Writes the completed text into the input and selects the part the user did not type, so the
   * next keystroke replaces it.
   *
   * This touches the DOM directly instead of relying on a layout effect, because the completed
   * value is often the value React already holds: typing the character the completion predicted
   * ("r" → "React", then "e") sets state to the same "React", React bails out of the re-render,
   * and no effect runs — yet the DOM says "Re", since the browser already applied the keystroke.
   * React re-renders here would also fight the selection.
   */
  const applyCompletionToInput = (value: string, from: number) => {
    const input = inputRef.current;
    if (!input) return;
    if (input.value !== value) input.value = value;
    input.setSelectionRange(from, value.length);
  };

  /**
   * True when `typed` extends what the user had actually typed. The previous input VALUE is the
   * wrong baseline under inline completion: after `"r"` completes to `"React"`, typing `"e"`
   * replaces the selected `"eact"`, so the value shrinks to `"Re"` even though the user added a
   * character. Compare against the typed prefix instead, but only while the box still holds the
   * completion we produced (otherwise the user edited it by hand and this is a plain edit).
   */
  const isTypedAddition = (typed: string, previous: string) => {
    if (typed.length > previous.length && typed.startsWith(previous)) return true;
    const prefix = typedPrefixRef.current;
    return (
      lastCompletionRef.current !== "" &&
      previous === lastCompletionRef.current &&
      typed.length > prefix.length &&
      // Case- and accent-insensitive: the completion replaced "r" with "React", so the text
      // the user typed over does not match their own keystrokes byte for byte.
      textEquals(typed.slice(0, prefix.length), prefix)
    );
  };

  /** Forgets the pending completion (deletion, IME, or a hand edit) and returns the text as is. */
  const clearInlineCompletion = (typed: string): string => {
    typedPrefixRef.current = typed;
    lastCompletionRef.current = "";
    return typed;
  };

  /**
   * Returns the value the input should end up with: the completed label, or the typed text
   * when nothing completes. The caller sets the value ONCE from this, because two setState
   * calls to the same controllable state in one event would race.
   */
  const applyInlineCompletion = (typed: string): string => {
    typedPrefixRef.current = typed;
    lastCompletionRef.current = "";
    if (autoComplete !== "both" || typed === "") return typed;
    const base =
      multiple && selectedBehavior === "hide"
        ? allOptions.filter((option) => !selectedKeys.has(option.key))
        : allOptions;
    const match = base.find(
      (option) =>
        !option.disabled &&
        option.label.length >= typed.length &&
        textEquals(option.label.slice(0, typed.length), typed),
    );
    if (!match || textEquals(match.label, typed)) return typed;
    lastCompletionRef.current = match.label;
    // The remainder is left selected, so the next keystroke replaces it.
    applyCompletionToInput(match.label, typed.length);
    setActiveKey(match.key, "keyboard");
    return match.label;
  };

  /* ---- keyboard (APG editable combobox) ---- */
  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.defaultPrevented || disabled || readOnly) return;
    // Never act on a key that is part of an IME composition: Enter is committing the
    // candidate, not choosing an option.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;

    const { key, altKey } = event;
    const input = event.currentTarget;
    const caretAtStart = input.selectionStart === 0 && input.selectionEnd === 0;

    /* --- chip navigation (multiple) --- */
    if (multiple && selected.length > 0) {
      const chipIndex = activeChipKey === null ? -1 : selected.findIndex((o) => o.key === activeChipKey);
      const atStart = inputValue === "" || caretAtStart;
      const backwards = isBackwardKey(key, dir, fieldEl);
      const forwards = isForwardKey(key, dir, fieldEl);

      if (key === "Backspace" && inputValue === "") {
        event.preventDefault();
        if (chipIndex >= 0) {
          const target = selected[chipIndex];
          const next = selected[chipIndex + 1] ?? selected[chipIndex - 1];
          if (target) removeByKey(target.key);
          setActiveChipKey(next && next.key !== target?.key ? next.key : null);
        } else {
          // First Backspace highlights the last chip, the second removes it.
          const last = selected[selected.length - 1];
          if (last) setActiveChipKey(last.key);
        }
        return;
      }
      if (key === "Delete" && chipIndex >= 0) {
        event.preventDefault();
        const target = selected[chipIndex];
        const next = selected[chipIndex + 1] ?? selected[chipIndex - 1];
        if (target) removeByKey(target.key);
        setActiveChipKey(next && next.key !== target?.key ? next.key : null);
        return;
      }
      if (backwards && atStart) {
        event.preventDefault();
        const index = chipIndex === -1 ? selected.length - 1 : Math.max(0, chipIndex - 1);
        setActiveChipKey(selected[index]?.key ?? null);
        return;
      }
      if (forwards && chipIndex >= 0) {
        event.preventDefault();
        if (chipIndex >= selected.length - 1) {
          setActiveChipKey(null);
          input.setSelectionRange(0, 0);
        } else {
          setActiveChipKey(selected[chipIndex + 1]?.key ?? null);
        }
        return;
      }
      if (chipIndex >= 0 && key.length === 1) {
        // Typing while a chip is highlighted returns to the input.
        setActiveChipKey(null);
      }
    }

    switch (key) {
      case "ArrowDown":
        event.preventDefault();
        if (!open) openList(altKey ? "none" : "first");
        else if (!altKey) nav.move(1);
        return;
      case "ArrowUp":
        event.preventDefault();
        if (altKey) {
          // Alt+ArrowUp closes the list (APG), keeping the current value.
          if (open) setOpen(false);
          return;
        }
        if (!open) openList("last");
        else nav.move(-1);
        return;
      case "PageDown":
        if (!open) return;
        event.preventDefault();
        nav.movePage(1);
        return;
      case "PageUp":
        if (!open) return;
        event.preventDefault();
        nav.movePage(-1);
        return;
      case "Home":
        // APG: Home / End move the caret in the text box, not the list.
        if (caretHomeEnd) return;
        if (!open) return;
        event.preventDefault();
        nav.moveTo("first");
        return;
      case "End":
        if (caretHomeEnd) return;
        if (!open) return;
        event.preventDefault();
        nav.moveTo("last");
        return;
      case "Enter": {
        if (!open) {
          if (freeSolo) {
            event.preventDefault();
            commitFreeText(inputValue);
          }
          return;
        }
        if (nav.activeKey === CREATE_KEY) {
          event.preventDefault();
          create();
          return;
        }
        if (activeOption) {
          event.preventDefault();
          choose(activeOption);
          return;
        }
        if (freeSolo) {
          event.preventDefault();
          commitFreeText(inputValue);
          return;
        }
        // Nothing highlighted and not freeSolo: let the form submit.
        return;
      }
      case "Escape":
        event.preventDefault();
        if (open) {
          setOpen(false);
        } else if (clearOnEscape && inputValue !== "") {
          // Second Escape clears the box (configurable).
          setDirty(true);
          setInputValueState("");
          if (!multiple && !freeSolo) commitValues([]);
        }
        return;
      case "Tab":
        if (open && selectOnTab && activeOption) choose(activeOption);
        if (open) setOpen(false);
        return;
      default:
        break;
    }
  };

  /* ---- announcements ---- */
  const announcement = useResultAnnouncement({
    count: options.length,
    enabled: open && status === "ready",
  });
  const liveMessage = createError
    ? createError
    : maxReached && maxMessage
      ? String(maxMessage)
      : "";

  /* ---- rendering options ---- */
  const renderOption = (option: ComboboxOption): React.ReactNode => {
    if (option.item !== undefined && renderItem) {
      return renderItem(option.item as I, {
        selected: selectedKeys.has(option.key),
        active: nav.activeKey === option.key,
        ranges: option.ranges ?? [],
      });
    }
    if (option.content !== undefined) return option.content;
    return <Highlight text={option.label} ranges={option.ranges} />;
  };

  const context: ComboboxContextValue = {
    baseId,
    listId,
    open,
    setOpen,
    openList,
    multiple,
    options,
    allOptions,
    selected,
    selectedKeys,
    activeKey: nav.activeKey,
    activeId,
    highlightFromPointer: nav.highlightFromPointer,
    pointerProps: boundPointerProps,
    choose,
    removeByKey,
    inputValue,
    setInputValue,
    registry,
    fieldEl,
    setFieldEl,
    inputRef,
    classNames,
    onInputKeyDown,
    status,
    hasItems,
    virtualized,
    rowHeight,
    renderOption,
    disabled,
    readOnly,
    required,
    invalid,
    size,
    placeholder,
    emptyMessage,
    loadingMessage,
    errorMessage,
    tooShortMessage,
    onRetry,
    loadingRows,
    creatableQuery,
    create,
    creating,
    createError,
    createLabel,
    showSelectedInList: selectedBehavior === "check",
    maxSelected,
    maxMessage,
    announcement,
    liveMessage,
    autoComplete,
    dir,
    asSheet,
    closeSheet: () => setOpen(false),
    hasMore,
    onLoadMore,
    activeChipKey,
    setActiveChipKey,
  };

  // Internal helpers the parts need but that aren't part of the public context shape.
  const internals: ComboboxInternals = {
    applyInlineCompletion,
    clearInlineCompletion,
    isTypedAddition,
    revertInput,
    commitFreeText,
    freeSolo,
    openOnFocus,
    setDirty,
    boundRef: bound?.ref,
    name,
    form,
    keyOf,
  };

  const auto = children === undefined && hasItems;
  return (
    <ComboboxContext value={context}>
      <ComboboxInternalsContext value={internals}>
        {auto ? (
          <>
            {/* The field slot is applied inside ComboboxField, so only `className` goes here. */}
            <ComboboxField className={className}>
              {multiple ? <ComboboxChips /> : null}
              <ComboboxInput {...triggerProps} />
              <ComboboxClear />
              <ComboboxTrigger />
            </ComboboxField>
            <ComboboxContent {...contentProps} />
          </>
        ) : (
          children
        )}
        {name !== undefined
          ? selectedKeyList
              .filter((key) => key !== "")
              .map((key, index) => (
                <input
                  key={`${key}-${index}`}
                  type="hidden"
                  name={name}
                  value={key}
                  form={form}
                  disabled={disabled}
                  data-slot="combobox-input-hidden"
                />
              ))
          : null}
        {name !== undefined && selectedKeyList.filter((key) => key !== "").length === 0 ? (
          <input
            type="hidden"
            name={name}
            value=""
            form={form}
            disabled={disabled}
            data-slot="combobox-input-hidden"
          />
        ) : null}
      </ComboboxInternalsContext>
    </ComboboxContext>
  );
}

const CREATE_KEY = "__create__";

interface ComboboxInternals {
  /** Returns the value the input should take (completed label, or the typed text). */
  applyInlineCompletion: (typed: string) => string;
  clearInlineCompletion: (typed: string) => string;
  isTypedAddition: (typed: string, previous: string) => boolean;
  revertInput: () => void;
  commitFreeText: (text: string) => void;
  freeSolo: boolean;
  openOnFocus: boolean;
  setDirty: (dirty: boolean) => void;
  boundRef: ((node: HTMLElement | null) => void) | undefined;
  name: string | undefined;
  form: string | undefined;
  keyOf: (value: unknown) => string;
}

const ComboboxInternalsContext = React.createContext<ComboboxInternals | null>(null);

function useInternals() {
  const ctx = React.useContext(ComboboxInternalsContext);
  if (!ctx) throw new Error("Combobox parts must be rendered inside <Combobox>.");
  return ctx;
}

/** Arrow key that moves towards the start of the line, honouring RTL. */
function isBackwardKey(key: string, dir: "ltr" | "rtl" | undefined, element: HTMLElement | null) {
  const rtl = (dir ?? (element && getComputedStyle(element).direction)) === "rtl";
  return key === (rtl ? "ArrowRight" : "ArrowLeft");
}
function isForwardKey(key: string, dir: "ltr" | "rtl" | undefined, element: HTMLElement | null) {
  const rtl = (dir ?? (element && getComputedStyle(element).direction)) === "rtl";
  return key === (rtl ? "ArrowLeft" : "ArrowRight");
}

/* -------------------------------------------------------------------------------------------------
 * ComboboxField (the box that holds chips + input + buttons)
 * -----------------------------------------------------------------------------------------------*/

export type ComboboxFieldProps = React.ComponentProps<"div"> & {
  size?: ComboboxSize | null;
};

/** The bordered box. Clicking anywhere in it focuses the input. */
export function ComboboxField({ className, children, size, ref, onPointerDown, ...rest }: ComboboxFieldProps) {
  const ctx = useCombobox();
  const mergedRef = useMergedRefs<HTMLDivElement>(ref, ctx.setFieldEl);
  return (
    <div
      {...rest}
      ref={mergedRef}
      data-slot="combobox-field"
      data-state={ctx.open ? "open" : "closed"}
      data-disabled={dataAttr(ctx.disabled)}
      data-invalid={dataAttr(ctx.invalid)}
      data-multiple={dataAttr(ctx.multiple)}
      onPointerDown={composeEventHandlers(onPointerDown, (event) => {
        // Clicking the padding focuses the input without stealing a click from a button.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        ctx.inputRef.current?.focus();
      })}
      className={cn(
        comboboxFieldVariants({ size: size ?? ctx.size }),
        ctx.multiple && "flex-wrap py-1",
        ctx.classNames?.field,
        className,
      )}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * ComboboxInput
 * -----------------------------------------------------------------------------------------------*/

export type ComboboxInputProps = Omit<
  React.ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type" | "role"
> & {
  /** Called with the text after every edit (the root's `onInputChange` also fires). */
  onValueChange?: (value: string) => void;
};

/**
 * The real `<input role="combobox">`. DOM focus never leaves it: options are pointed at with
 * `aria-activedescendant`, which is what makes this an APG *editable* combobox.
 */
export function ComboboxInput({
  className,
  ref,
  onKeyDown,
  onFocus,
  onBlur,
  onValueChange,
  placeholder,
  ...rest
}: ComboboxInputProps) {
  const ctx = useCombobox();
  const internals = useInternals();
  const localRef = React.useRef<HTMLInputElement | null>(null);

  const { props } = useFieldControl({
    ...rest,
    disabled: rest.disabled ?? ctx.disabled,
    readOnly: rest.readOnly ?? ctx.readOnly,
    required: rest.required ?? (ctx.required || undefined),
  } as typeof rest & { required?: boolean; readOnly?: boolean });

  const mergedRef = useMergedRefs<HTMLInputElement>(
    ref,
    localRef,
    ctx.inputRef,
    internals.boundRef as React.Ref<HTMLInputElement> | undefined,
  );

  React.useEffect(() => {
    warnIfUnlabelled(localRef.current, "Combobox");
  }, []);

  const composing = React.useRef(false);

  return (
    <input
      {...(props as React.ComponentProps<"input">)}
      ref={mergedRef}
      type="text"
      role="combobox"
      data-slot="combobox-input"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      value={ctx.inputValue}
      placeholder={placeholder ?? ctx.placeholder}
      aria-expanded={ctx.open}
      aria-controls={ctx.open ? ctx.listId : undefined}
      aria-autocomplete={ctx.autoComplete}
      aria-activedescendant={ctx.open ? ctx.activeId : undefined}
      aria-haspopup="listbox"
      aria-invalid={ctx.invalid || undefined}
      data-state={ctx.open ? "open" : "closed"}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={(event) => {
        composing.current = false;
        // Filtering may update during composition, but selection never does.
        const next = internals.clearInlineCompletion(event.currentTarget.value);
        ctx.setInputValue(next);
        onValueChange?.(next);
        if (!ctx.open) ctx.openList("first");
      }}
      onChange={(event) => {
        const previous = ctx.inputValue;
        const typed = event.target.value;
        // Inline completion only while ADDING at the end: completing during a deletion
        // would re-insert the characters the user is trying to remove.
        const adding = internals.isTypedAddition(typed, previous);
        const next = composing.current || !adding
          ? internals.clearInlineCompletion(typed)
          : internals.applyInlineCompletion(typed);
        // Set the value once: two writes to the same controllable state in one event race.
        ctx.setInputValue(next);
        onValueChange?.(next);
        ctx.setActiveChipKey(null);
        if (!ctx.open) ctx.openList("first");
      }}
      onKeyDown={composeEventHandlers(onKeyDown, (event) => {
        ctx.onInputKeyDown(event as React.KeyboardEvent<HTMLInputElement>);
      })}
      onFocus={composeEventHandlers(
        onFocus as ((event: React.FocusEvent<HTMLInputElement>) => void) | undefined,
        () => {
          if (internals.openOnFocus) ctx.openList("none");
        },
      )}
      onBlur={composeEventHandlers(
        onBlur as ((event: React.FocusEvent<HTMLInputElement>) => void) | undefined,
        (event) => {
          // Focus moving into the panel (clicking an option) is not a blur of the widget.
          const next = event.relatedTarget as Node | null;
          if (next && ctx.fieldEl?.contains(next)) return;
          ctx.setActiveChipKey(null);
          if (internals.freeSolo) {
            if (ctx.inputValue.trim() !== "") internals.commitFreeText(ctx.inputValue);
          } else {
            // strict: the box must always show a real value.
            internals.revertInput();
          }
        },
      )}
      className={cn(
        "min-w-0 flex-1 bg-transparent py-1.5 text-base outline-none placeholder:text-muted-foreground md:text-(length:--combobox-font-size)",
        "disabled:cursor-not-allowed",
        ctx.classNames?.input,
        className,
      )}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * ComboboxTrigger / ComboboxClear
 * -----------------------------------------------------------------------------------------------*/

export type ComboboxTriggerProps = Omit<React.ComponentProps<"button">, "type"> & {
  label?: string;
};

/** The chevron button: toggles the list and always returns focus to the input. */
export function ComboboxTrigger({
  className,
  label = "Show suggestions",
  onClick,
  ...rest
}: ComboboxTriggerProps) {
  const ctx = useCombobox();
  const reduceMotion = useReducedMotionConfig();
  return (
    <button
      {...rest}
      type="button"
      data-slot="combobox-trigger"
      // The input owns the combobox role and aria-expanded; the button must not duplicate
      // them, so it is a plain labelled button that is skipped in the tab order (the input
      // already opens the list with ArrowDown).
      tabIndex={-1}
      aria-label={label}
      aria-hidden="true"
      disabled={ctx.disabled || ctx.readOnly}
      onClick={composeEventHandlers(onClick, () => {
        if (ctx.open) ctx.setOpen(false);
        else ctx.openList("none");
        ctx.inputRef.current?.focus();
      })}
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none",
        "hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        "disabled:pointer-events-none disabled:opacity-50",
        ctx.classNames?.trigger,
        className,
      )}
    >
      <ChevronDown
        aria-hidden="true"
        className={cn(
          "size-4 transition-transform duration-motion-fast ease-motion-out",
          ctx.open && "rotate-180",
          reduceMotion && "transition-none",
        )}
      />
    </button>
  );
}

export type ComboboxClearProps = Omit<React.ComponentProps<"button">, "type"> & {
  label?: string;
};

/** Clears the selection and the text. Hidden when there is nothing to clear. */
export function ComboboxClear({
  className,
  label = "Clear",
  onClick,
  ...rest
}: ComboboxClearProps) {
  const ctx = useCombobox();
  const internals = useInternals();
  const empty = ctx.selected.length === 0 && ctx.inputValue === "";
  if (empty || ctx.disabled || ctx.readOnly) return null;
  return (
    <button
      {...rest}
      type="button"
      data-slot="combobox-clear"
      tabIndex={-1}
      aria-label={label}
      onClick={composeEventHandlers(onClick, () => {
        for (const option of [...ctx.selected]) ctx.removeByKey(option.key);
        internals.setDirty(true);
        ctx.setInputValue("");
        ctx.inputRef.current?.focus();
      })}
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none",
        "hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        ctx.classNames?.clear,
        className,
      )}
    >
      <X aria-hidden="true" className="size-3.5" />
    </button>
  );
}

/* -------------------------------------------------------------------------------------------------
 * ComboboxChips (multiple)
 * -----------------------------------------------------------------------------------------------*/

export type ComboboxChipsProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Collapse to "+N" beyond this many chips. Default: show all. */
  max?: number;
  renderChip?: (option: ComboboxOption) => React.ReactNode;
};

/**
 * The selected values as removable chips inside the field.
 *
 * Keyboard model (documented decision): the chips are NOT a roving tabindex group — that
 * would add tab stops inside a text field and fight the combobox's activedescendant model.
 * Instead the input keeps focus and a chip is "highlighted" (`data-active`) with
 * Backspace / ArrowLeft / ArrowRight; Backspace or Delete removes the highlighted chip.
 * Each chip's × is still clickable but is skipped by Tab.
 */
export function ComboboxChips({ className, max, renderChip, ...rest }: ComboboxChipsProps) {
  const ctx = useCombobox();
  if (!ctx.multiple || ctx.selected.length === 0) return null;
  const shown = max === undefined ? ctx.selected : ctx.selected.slice(0, max);
  const hidden = ctx.selected.length - shown.length;

  return (
    <div
      {...rest}
      data-slot="combobox-chips"
      className={cn("flex min-w-0 flex-wrap items-center gap-1", className)}
    >
      {shown.map((option) => {
        if (renderChip) return <React.Fragment key={option.key}>{renderChip(option)}</React.Fragment>;
        const active = ctx.activeChipKey === option.key;
        return (
          <span
            key={option.key}
            data-slot="combobox-chip"
            data-active={dataAttr(active)}
            className={cn(
              "inline-flex max-w-40 items-center gap-1 rounded-sm bg-secondary py-0.5 ps-2 pe-1 text-xs font-medium text-secondary-foreground",
              "data-active:bg-primary data-active:text-primary-foreground",
              ctx.classNames?.chip,
            )}
          >
            <span className="truncate">{option.label}</span>
            <button
              type="button"
              tabIndex={-1}
              data-slot="combobox-chip-remove"
              aria-label={`Remove ${option.label}`}
              disabled={ctx.disabled || ctx.readOnly}
              onClick={(event) => {
                event.preventDefault();
                ctx.removeByKey(option.key);
                ctx.inputRef.current?.focus();
              }}
              className="flex size-4 shrink-0 items-center justify-center rounded-xs opacity-70 outline-none hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X aria-hidden="true" className="size-3" />
            </button>
          </span>
        );
      })}
      {hidden > 0 ? (
        <span
          data-slot="combobox-chip"
          className={cn(
            "rounded-sm bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground",
            ctx.classNames?.chip,
          )}
        >
          +{hidden}
        </span>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * ComboboxContent
 * -----------------------------------------------------------------------------------------------*/

export type ComboboxContentProps = Omit<React.ComponentProps<"div">, "children"> & {
  children?: React.ReactNode;
  side?: FloatingSide;
  align?: FloatingAlign;
  sideOffset?: number;
  collisionPadding?: number;
  container?: HTMLElement | null;
  classNames?: SlotClassNames<"list" | "status">;
};

/**
 * The suggestion panel. A popover anchored to the field on desktop; below `mobileSheetBelow`
 * it becomes a full-screen sheet with the input at the top, which is far easier to use with
 * an on-screen keyboard.
 */
export function ComboboxContent({
  children,
  side = "bottom",
  align = "start",
  sideOffset = 6,
  collisionPadding = 8,
  container,
  className,
  classNames,
  ref,
  ...rest
}: ComboboxContentProps) {
  const ctx = useCombobox();

  const panel = (
    <div
      {...rest}
      ref={ref}
      data-slot="combobox-content"
      className={cn(
        "[--combobox-max-height:18rem]",
        "overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-md",
        ctx.classNames?.content,
        className,
      )}
    >
      <ComboboxListInner classNames={classNames}>{children}</ComboboxListInner>
    </div>
  );

  return (
    <>
      {/* Hidden collector: compound items register while the list is closed. */}
      {!ctx.hasItems && children !== undefined ? (
        <ItemModeContext value="collect">{children}</ItemModeContext>
      ) : null}

      {ctx.asSheet ? (
        <ComboboxSheet classNames={classNames} container={container}>
          {children}
        </ComboboxSheet>
      ) : (
        <FloatingPanel
          open={ctx.open}
          anchor={ctx.fieldEl}
          side={side}
          align={align}
          offset={sideOffset}
          collisionPadding={collisionPadding}
          matchTriggerWidth
          dir={ctx.dir}
          container={container}
          focusOutDismiss
          returnFocus={false}
          onOpenChange={(next) => ctx.setOpen(next)}
          // Keep DOM focus on the input when pressing inside the list.
          onMouseDown={(event) => event.preventDefault()}
        >
          {panel}
        </FloatingPanel>
      )}
    </>
  );
}

/** Full-screen sheet presentation for small screens. */
function ComboboxSheet({
  children,
  classNames,
  container,
}: {
  children?: React.ReactNode;
  classNames?: SlotClassNames<"list" | "status"> | undefined;
  container?: HTMLElement | null;
}) {
  const ctx = useCombobox();
  const [content, setContent] = React.useState<HTMLElement | null>(null);
  useVisualViewportVars(ctx.open, content);
  useOverlay({
    open: ctx.open,
    onClose: () => ctx.setOpen(false),
    element: content,
    modal: true,
    // Focus belongs to the sheet's own input, which the consumer renders at the top.
    initialFocus: false,
  });

  if (!ctx.open) return null;

  return (
    <ComboboxPortal container={container}>
      <div
        data-slot="combobox-sheet-backdrop"
        className="fixed inset-0 z-(--z-modal) bg-foreground/20"
        onPointerDown={() => ctx.setOpen(false)}
      />
      <div
        ref={setContent}
        data-slot="combobox-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Suggestions"
        className="fixed inset-0 z-(--z-modal) flex flex-col bg-popover text-popover-foreground"
        style={{ maxHeight: "var(--visual-viewport-height, 100dvh)" }}
      >
        <OverlayDepthProvider>
          <div className="flex items-center gap-2 border-b border-border p-2">
            <div className="min-w-0 flex-1">
              <ComboboxField className="border-0 shadow-none focus-within:ring-0">
                {ctx.multiple ? <ComboboxChips /> : null}
                <ComboboxInput />
                <ComboboxClear />
              </ComboboxField>
            </div>
            <button
              type="button"
              data-slot="combobox-sheet-close"
              onClick={() => ctx.setOpen(false)}
              className="shrink-0 rounded-sm px-2 py-1.5 text-sm font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
            >
              Done
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <ComboboxListInner classNames={classNames} fill>
              {children}
            </ComboboxListInner>
          </div>
        </OverlayDepthProvider>
      </div>
    </ComboboxPortal>
  );
}

/** The "mounted" store never changes after hydration, so it needs no real subscription. */
const subscribeNever = () => () => {};

/** SSR-safe portal: renders nothing until mounted on the client. `null` renders in place. */
function ComboboxPortal({
  children,
  container,
}: {
  children: React.ReactNode;
  container?: HTMLElement | null;
}) {
  // false during SSR and the hydration pass, true on the client: no effect, so no extra render.
  const mounted = React.useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
  if (!mounted) return null;
  if (container === null) return <>{children}</>;
  const target = container ?? (typeof document === "undefined" ? null : document.body);
  if (!target) return null;
  return <>{createPortal(children, target)}</>;
}

/* -------------------------------------------------------------------------------------------------
 * The list
 * -----------------------------------------------------------------------------------------------*/

const LABEL_CLASSES = "px-2 py-1.5 text-xs font-medium text-muted-foreground";

function ComboboxListInner({
  children,
  classNames,
  fill = false,
}: {
  children?: React.ReactNode;
  classNames?: SlotClassNames<"list" | "status"> | undefined;
  fill?: boolean;
}) {
  const ctx = useCombobox();
  const virtual = useVirtualList({
    count: ctx.options.length,
    rowHeight: ctx.rowHeight,
    overscan: 8,
    enabled: ctx.virtualized,
  });
  const { scrollToIndex } = virtual;

  const activeIndex = ctx.options.findIndex((option) => option.key === ctx.activeKey);

  // Keyboard navigation keeps the highlighted row in view; pointer hover must not scroll.
  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  React.useLayoutEffect(() => {
    if (activeIndex < 0) return;
    if (ctx.virtualized) {
      scrollToIndex(activeIndex, "nearest");
      return;
    }
    const container = scrollRef.current;
    const option = ctx.options[activeIndex];
    if (!container || !option) return;
    const element = container.querySelector(`[id="${CSS.escape(option.id)}"]`);
    element?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, ctx.virtualized]);

  // Infinite scroll: load the next page when the end comes into view.
  const onScroll = (event: React.UIEvent<HTMLDivElement>) => {
    virtual.onScroll();
    if (!ctx.hasMore || !ctx.onLoadMore) return;
    const el = event.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < ctx.rowHeight * 3) ctx.onLoadMore();
  };

  const showList = ctx.status === "ready" || ctx.status === "empty";

  let body: React.ReactNode;
  if (!ctx.hasItems) {
    body = children;
  } else if (ctx.virtualized) {
    const { start, end, totalHeight } = virtual.range;
    const rows: React.ReactNode[] = [];
    const push = (index: number) => {
      const option = ctx.options[index];
      if (!option) return;
      rows.push(
        <OptionRow
          key={option.key}
          option={option}
          index={index}
          style={{
            position: "absolute",
            insetInline: 0,
            top: index * ctx.rowHeight,
            height: ctx.rowHeight,
          }}
        />,
      );
    };
    for (let i = start; i < end; i++) push(i);
    // The highlighted option must stay mounted: aria-activedescendant points at its id.
    if (activeIndex >= 0 && (activeIndex < start || activeIndex >= end)) push(activeIndex);
    body = (
      <div style={{ height: totalHeight, position: "relative" }} data-slot="combobox-virtual-spacer">
        {rows}
      </div>
    );
  } else {
    const segments: { label: string | undefined; id: string; indexes: number[] }[] = [];
    ctx.options.forEach((option, index) => {
      const label = option.group;
      const last = segments[segments.length - 1];
      if (last && last.label === label) last.indexes.push(index);
      else segments.push({ label, id: `${ctx.listId}-group-${segments.length}`, indexes: [index] });
    });
    body = segments.map((segment) => {
      const rows = segment.indexes.map((index) => {
        const option = ctx.options[index];
        return option ? <OptionRow key={option.key} option={option} index={index} /> : null;
      });
      return segment.label === undefined ? (
        <React.Fragment key={segment.id}>{rows}</React.Fragment>
      ) : (
        <div
          key={segment.id}
          role="group"
          aria-labelledby={segment.id}
          data-slot="combobox-group"
          className={ctx.classNames?.group}
        >
          <div
            id={segment.id}
            data-slot="combobox-group-label"
            className={cn(LABEL_CLASSES, ctx.classNames?.["group-label"])}
          >
            {segment.label}
          </div>
          {rows}
        </div>
      );
    });
  }

  return (
    <>
      <div
        ref={useMergedRefs<HTMLDivElement>(virtual.ref as React.Ref<HTMLDivElement>, scrollRef)}
        onScroll={onScroll}
        id={ctx.listId}
        role="listbox"
        data-slot="combobox-list"
        aria-multiselectable={ctx.multiple || undefined}
        aria-label={ctx.placeholder ?? "Suggestions"}
        aria-busy={ctx.status === "loading" || undefined}
        className={cn(
          "[--combobox-item-height:2.25rem]",
          fill
            ? "h-full overflow-y-auto overscroll-contain p-1"
            : "max-h-[min(var(--combobox-max-height),var(--floating-available-height,var(--combobox-max-height)))] overflow-y-auto overscroll-contain p-1",
          "outline-none",
          ctx.classNames?.list,
          classNames?.list,
        )}
      >
        {showList ? body : null}
        {ctx.creatableQuery !== null ? <CreateRow /> : null}
        {showList && ctx.options.length === 0 && ctx.creatableQuery === null ? (
          <ComboboxEmpty className={classNames?.status} />
        ) : null}
      </div>
      {ctx.status === "loading" ? <ComboboxLoading className={classNames?.status} /> : null}
      {ctx.status === "error" ? <ComboboxError className={classNames?.status} /> : null}
      {ctx.hasMore && ctx.status !== "loading" ? (
        <div
          data-slot="combobox-status"
          className={cn(
            "border-t border-border px-3 py-1.5 text-xs text-muted-foreground",
            ctx.classNames?.status,
          )}
        >
          Scroll for more…
        </div>
      ) : null}

      {/* Live regions: present from the first render so later messages are announced. */}
      <div role="status" aria-live="polite" className="sr-only">
        {ctx.announcement}
      </div>
      <div role="status" aria-live="polite" className="sr-only">
        {ctx.liveMessage}
      </div>
    </>
  );
}

export type ComboboxListProps = React.ComponentProps<"div">;

/** Optional explicit wrapper (the content renders one automatically). */
export function ComboboxList({ children, className, ...rest }: ComboboxListProps) {
  return (
    <div {...rest} className={className}>
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Option rows
 * -----------------------------------------------------------------------------------------------*/

function OptionRow({
  option,
  index,
  style,
  className,
  elementProps,
  ref,
}: {
  option: ComboboxOption;
  index: number;
  style?: React.CSSProperties;
  className?: string | undefined;
  elementProps?: Omit<React.ComponentProps<"div">, "children" | "className" | "style" | "ref">;
  ref?: React.Ref<HTMLDivElement> | undefined;
}) {
  const ctx = useCombobox();
  const selected = ctx.selectedKeys.has(option.key);
  const active = ctx.activeKey === option.key;
  const pointer = ctx.pointerProps(option.key);

  return (
    <div
      {...elementProps}
      {...pointer}
      ref={ref}
      id={option.id}
      role="option"
      data-slot="combobox-item"
      data-state={selected ? "selected" : "unselected"}
      data-active={dataAttr(active)}
      data-disabled={dataAttr(option.disabled)}
      aria-selected={selected}
      aria-disabled={option.disabled || undefined}
      aria-posinset={index + 1}
      aria-setsize={ctx.options.length}
      style={style}
      onClick={(event: React.MouseEvent<HTMLDivElement>) => {
        elementProps?.onClick?.(event);
        if (!event.defaultPrevented) ctx.choose(option);
      }}
      className={cn(
        "relative flex min-h-(--combobox-item-height) w-full cursor-default items-center gap-2 rounded-sm py-1.5 pe-2 text-sm outline-none select-none",
        ctx.showSelectedInList ? "ps-8" : "ps-2",
        "data-active:bg-accent data-active:text-accent-foreground",
        "data-disabled:pointer-events-none data-disabled:opacity-50",
        "data-[state=selected]:font-medium",
        ctx.classNames?.item,
        className,
      )}
    >
      {ctx.showSelectedInList ? (
        <span
          aria-hidden="true"
          data-slot="combobox-item-indicator"
          className="absolute start-2 flex size-4 items-center justify-center"
        >
          {selected ? <Check className="size-4" /> : null}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate">{ctx.renderOption(option)}</span>
    </div>
  );
}

export type ComboboxItemProps<T = string> = Omit<
  React.ComponentProps<"div">,
  "children" | "value"
> & {
  value: T;
  disabled?: boolean;
  /** Plain text for filtering and the input. Default: the text of `children`. */
  textValue?: string;
  /** Extra searchable terms that never show. */
  keywords?: readonly string[];
  children?: React.ReactNode;
};

/** One option (compound API). Registers itself so filtering works while the list is closed. */
export function ComboboxItem<T = string>({
  value,
  disabled = false,
  textValue,
  keywords,
  children,
  className,
  style,
  ref,
  ...rest
}: ComboboxItemProps<T>) {
  const ctx = useCombobox();
  const internals = useInternals();
  const mode = React.useContext(ItemModeContext);
  const group = React.useContext(GroupContext);
  const id = React.useId();
  const key = internals.keyOf(value);
  const label = textValue ?? nodeText(children);
  const entryRef = React.useRef<RegistryEntry | null>(null);
  const { registry } = ctx;
  const keywordsKey = (keywords ?? []).join("\u0000");

  React.useLayoutEffect(() => {
    const entry: RegistryEntry = {
      mode,
      id,
      key,
      value,
      label,
      keywords,
      content: children,
      disabled,
      group,
    };
    entryRef.current = entry;
    return registry.register(entry);
    // Register once per mount; the effect below publishes later changes without reordering.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [registry, mode, id]);

  React.useLayoutEffect(() => {
    const entry = entryRef.current;
    if (!entry) return;
    if (
      entry.key === key &&
      entry.value === value &&
      entry.label === label &&
      entry.content === children &&
      entry.disabled === disabled &&
      entry.group === group &&
      (entry.keywords ?? []).join("\u0000") === keywordsKey
    ) {
      return;
    }
    Object.assign(entry, { key, value, label, content: children, disabled, group, keywords });
    registry.notify();
  });

  if (mode === "collect") return null;

  // Rendered only when it survived filtering, in the filtered order.
  const index = ctx.options.findIndex((option) => option.key === key);
  if (index === -1) return null;
  const option = ctx.options[index];
  if (!option) return null;

  return (
    <OptionRow
      option={option}
      index={index}
      className={className}
      style={style}
      ref={ref}
      elementProps={rest}
    />
  );
}

export type ComboboxGroupProps = React.ComponentProps<"div"> & { label?: string };

/** Groups options under a label. Hidden automatically when every option is filtered out. */
export function ComboboxGroup({ children, className, label, ref, ...rest }: ComboboxGroupProps) {
  const mode = React.useContext(ItemModeContext);
  const labelId = React.useId();
  const ctx = useCombobox();
  if (mode === "collect") return <GroupContext value={label}>{children}</GroupContext>;
  return (
    <GroupContext value={label}>
      <div
        {...rest}
        ref={ref}
        role="group"
        aria-labelledby={label ? labelId : undefined}
        data-slot="combobox-group"
        className={cn(ctx.classNames?.group, className)}
      >
        {label ? (
          <div
            id={labelId}
            data-slot="combobox-group-label"
            className={cn(LABEL_CLASSES, ctx.classNames?.["group-label"])}
          >
            {label}
          </div>
        ) : null}
        {children}
      </div>
    </GroupContext>
  );
}

export type ComboboxGroupLabelProps = React.ComponentProps<"div">;

/** Explicit group label (alternative to `<ComboboxGroup label>`). */
export function ComboboxGroupLabel({ children, className, ...rest }: ComboboxGroupLabelProps) {
  const mode = React.useContext(ItemModeContext);
  const ctx = useCombobox();
  if (mode === "collect") return null;
  return (
    <div
      {...rest}
      data-slot="combobox-group-label"
      className={cn(LABEL_CLASSES, ctx.classNames?.["group-label"], className)}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Status rows
 * -----------------------------------------------------------------------------------------------*/

const STATUS_CLASSES = "flex min-h-10 items-center gap-2 px-3 py-2 text-sm text-muted-foreground";

export type ComboboxEmptyProps = React.ComponentProps<"div">;

/** Shown when nothing matches. A real row so the list is never announced as empty. */
export function ComboboxEmpty({ children, className, ...rest }: ComboboxEmptyProps) {
  const ctx = useCombobox();
  const mode = React.useContext(ItemModeContext);
  if (mode === "collect") return null;
  return (
    <div
      {...rest}
      role="presentation"
      data-slot="combobox-empty"
      className={cn(STATUS_CLASSES, ctx.classNames?.empty, className)}
    >
      {children ?? (ctx.status === "too-short" ? ctx.tooShortMessage : ctx.emptyMessage)}
    </div>
  );
}

export type ComboboxLoadingProps = React.ComponentProps<"div">;

/** Skeleton rows while options load. */
export function ComboboxLoading({ className, children, ...rest }: ComboboxLoadingProps) {
  const ctx = useCombobox();
  const mode = React.useContext(ItemModeContext);
  if (mode === "collect") return null;
  return (
    <div
      {...rest}
      role="status"
      data-slot="combobox-loading"
      data-state="loading"
      className={cn("grid gap-1.5 p-2", ctx.classNames?.loading, className)}
    >
      <span className="sr-only">{ctx.loadingMessage}</span>
      {children ??
        Array.from({ length: Math.max(1, ctx.loadingRows) }, (_, index) => (
          <div
            key={index}
            aria-hidden="true"
            className="h-8 rounded-sm bg-muted motion-safe:animate-pulse"
            style={{ width: `${100 - ((index * 17) % 35)}%` }}
          />
        ))}
    </div>
  );
}

function ComboboxError({ className }: { className?: string | undefined }) {
  const ctx = useCombobox();
  return (
    <div
      role="alert"
      data-slot="combobox-status"
      data-state="error"
      className={cn(STATUS_CLASSES, ctx.classNames?.status, className)}
    >
      <span className="min-w-0 flex-1 text-foreground">{ctx.errorMessage}</span>
      {ctx.onRetry ? (
        <button
          type="button"
          data-slot="combobox-retry"
          onMouseDown={(event) => event.preventDefault()}
          onClick={ctx.onRetry}
          className="shrink-0 rounded-sm px-2 py-1 text-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          Retry
        </button>
      ) : null}
    </div>
  );
}

/** The "Create …" row. */
function CreateRow() {
  const ctx = useCombobox();
  const query = ctx.creatableQuery;
  if (query === null) return null;
  const active = ctx.activeKey === CREATE_KEY;
  const pointer = ctx.pointerProps(CREATE_KEY);
  return (
    <div
      {...pointer}
      id={`${ctx.baseId}-create`}
      role="option"
      data-slot="combobox-create"
      data-active={dataAttr(active)}
      data-loading={dataAttr(ctx.creating)}
      aria-selected={false}
      aria-busy={ctx.creating || undefined}
      aria-disabled={ctx.creating || undefined}
      onClick={() => ctx.create()}
      className={cn(
        "relative flex min-h-(--combobox-item-height) w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none select-none",
        "data-active:bg-accent data-active:text-accent-foreground",
        ctx.creating && "opacity-70",
        ctx.classNames?.create,
      )}
    >
      <Plus aria-hidden="true" className="size-4 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{ctx.createLabel(query)}</span>
      {ctx.creating ? (
        <span
          aria-hidden="true"
          data-slot="combobox-create-spinner"
          className="size-3.5 shrink-0 rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin"
        />
      ) : null}
    </div>
  );
}

/** Explicit create row (the list renders one automatically when `creatable` is set). */
export function ComboboxCreate() {
  const mode = React.useContext(ItemModeContext);
  if (mode === "collect") return null;
  return <CreateRow />;
}
