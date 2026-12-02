import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, ChevronDown } from "lucide-react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useIsTouch } from "@/lib/use-media-query";
import { FloatingPanel, type FloatingAlign, type FloatingSide } from "@/lib/floating";
import { useVirtualList } from "@/lib/use-virtual-list";
import { useFieldContext, useFieldControl, warnIfUnlabelled } from "@/lib/use-field";

export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/** Trigger box styles (same field box as Input). 16px text below `md` so iOS doesn't zoom. */
export const selectTriggerVariants = cva(
  [
    "group/select-trigger [--select-font-size:0.875rem]",
    "flex w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background text-start text-base text-foreground shadow-xs md:text-(length:--select-font-size)",
    "transition-[border-color,box-shadow,background-color] duration-motion-fast ease-motion-out",
    "outline-none hover:border-ring/60 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-input",
    "aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
    "aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive",
    "data-[state=open]:border-ring",
  ],
  {
    variants: {
      size: {
        sm: "h-8 px-2.5 [--select-font-size:0.8125rem]",
        md: "h-10 px-3",
        lg: "h-12 px-4 [--select-font-size:1rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type SelectSize = NonNullable<VariantProps<typeof selectTriggerVariants>["size"]>;
export type SelectSlot =
  | "trigger"
  | "value"
  | "content"
  | "listbox"
  | "item"
  | "group"
  | "label"
  | "separator"
  | "status"
  | "chip";

/* -------------------------------------------------------------------------------------------------
 * Options model
 * -----------------------------------------------------------------------------------------------*/

interface GroupInfo {
  labelId: string;
  /** Plain-text label (used by the native fallback's <optgroup>). */
  label?: string;
}

/** A normalised option, whatever API produced it (children or `items`). */
export interface SelectOption {
  /** Stable string key of the value (maps non-string values). */
  key: string;
  value: unknown;
  /** Plain text: typeahead, native fallback, chips. */
  label: string;
  /** Rendered in the list (children API). Undefined in the `items` API (see `item`). */
  content?: React.ReactNode;
  /** Rendered in the trigger instead of `content`. */
  valueContent?: React.ReactNode;
  /** The source item (`items` API). */
  item?: unknown;
  disabled: boolean;
  /** Element id: the real DOM id once the option is rendered. */
  id: string;
  /** False while only the hidden registry knows the option (list closed). */
  rendered: boolean;
  group?: { label?: string } | undefined;
}

interface RegistryEntry {
  mode: "collect" | "render";
  id: string;
  key: string;
  value: unknown;
  label: string;
  content: React.ReactNode;
  valueContent: React.ReactNode;
  disabled: boolean;
  group: GroupInfo | null;
}

/** Registry of compound `SelectItem`s (registration order = tree order). */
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
    /** An entry was mutated in place: publish a new snapshot. */
    notify() {
      snapshot = [...entries];
      emit();
    },
  };
}
type Registry = ReturnType<typeof createRegistry>;

/** Collector entries define the order; rendered entries (when the list is open) add real ids. */
function optionsFromRegistry(snapshot: readonly RegistryEntry[]): SelectOption[] {
  const rendered = new Map<string, RegistryEntry>();
  for (const entry of snapshot) if (entry.mode === "render") rendered.set(entry.key, entry);
  const seen = new Set<string>();
  const out: SelectOption[] = [];
  for (const entry of snapshot) {
    if (entry.mode !== "collect" || seen.has(entry.key)) continue;
    seen.add(entry.key);
    const live = rendered.get(entry.key);
    out.push({
      key: entry.key,
      value: entry.value,
      label: entry.label,
      content: entry.content,
      valueContent: entry.valueContent,
      disabled: entry.disabled,
      id: live?.id ?? entry.id,
      rendered: live !== undefined,
      group: entry.group ?? undefined,
    });
  }
  return out;
}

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

/* -------------------------------------------------------------------------------------------------
 * Keys, typeahead (pure helpers)
 * -----------------------------------------------------------------------------------------------*/

/**
 * Index of the option a typeahead buffer should move to, or -1. A single character (or the same
 * character repeated) cycles through the options starting with it, beginning after the active
 * one; a longer buffer searches from the active option (so it stays put while it still matches).
 */
export function findTypeaheadIndex(
  options: readonly { label: string; disabled?: boolean }[],
  activeIndex: number,
  buffer: string,
): number {
  const text = buffer.toLowerCase();
  if (text === "" || options.length === 0) return -1;
  const first = text.charAt(0);
  const repeated = [...text].every((char) => char === first);
  const prefix = repeated ? first : text;
  const from = repeated ? activeIndex + 1 : Math.max(activeIndex, 0);
  for (let i = 0; i < options.length; i++) {
    const index = (((from + i) % options.length) + options.length) % options.length;
    const option = options[index];
    if (option && !option.disabled && option.label.toLowerCase().startsWith(prefix)) return index;
  }
  return -1;
}

function isPrintable(event: React.KeyboardEvent) {
  return event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
}

const TYPEAHEAD_RESET_MS = 500;
const PAGE_STEP = 10;

/** Maps any value to a stable string key. Objects without `getKey` get a per-select id. */
function useKeyOf(getKey: ((value: never) => string) | undefined) {
  const [objectIds] = React.useState(() => ({ map: new WeakMap<object, string>(), next: 0 }));
  return React.useCallback(
    (value: unknown): string => {
      if (getKey) return getKey(value as never);
      if (typeof value === "string") return value;
      if (value === null || value === undefined) return "";
      if (typeof value === "object" || typeof value === "function") {
        let id = objectIds.map.get(value);
        if (id === undefined) {
          id = `__obj${++objectIds.next}`;
          objectIds.map.set(value, id);
        }
        return id;
      }
      return String(value);
    },
    [getKey, objectIds],
  );
}

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

type SelectStatus = "ready" | "loading" | "error" | "empty";
type ValueDisplay = "chips" | "count";

interface SelectContextValue {
  listboxId: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  multiple: boolean;
  options: readonly SelectOption[];
  optionByKey: ReadonlyMap<string, SelectOption>;
  selected: readonly SelectOption[];
  selectedKeys: ReadonlySet<string>;
  firstSelectedKey: string | undefined;
  activeKey: string | null;
  activeDescendantId: string | undefined;
  activeSource: React.RefObject<"keyboard" | "pointer">;
  setActiveFromPointer: (key: string) => void;
  isOptionDisabled: (option: SelectOption) => boolean;
  choose: (option: SelectOption) => void;
  commitKeys: (keys: string[]) => void;
  keyOf: (value: unknown) => string;
  registry: Registry;
  triggerEl: HTMLElement | null;
  setTriggerEl: (node: HTMLElement | null) => void;
  boundRef: ((node: HTMLElement | null) => void) | undefined;
  onTriggerKeyDown: (event: React.KeyboardEvent<HTMLElement>) => void;
  toggleOpen: () => void;
  status: SelectStatus;
  hasItems: boolean;
  virtualized: boolean;
  rowHeight: number;
  getContent: (option: SelectOption) => React.ReactNode;
  getValueContent: (option: SelectOption) => React.ReactNode;
  name: string | undefined;
  form: string | undefined;
  disabled: boolean;
  disabledProp: boolean | undefined;
  required: boolean;
  invalid: boolean;
  native: boolean;
  placeholder: React.ReactNode;
  emptyMessage: React.ReactNode;
  loadingMessage: React.ReactNode;
  errorMessage: React.ReactNode;
  onRetry: (() => void) | undefined;
  loadingRows: number;
  valueDisplay: ValueDisplay;
  maxChips: number;
  countLabel: (count: number) => string;
  dir: "ltr" | "rtl" | undefined;
  size: SelectSize | null | undefined;
}

const SelectContext = React.createContext<SelectContextValue | null>(null);

function useSelect() {
  const ctx = React.useContext(SelectContext);
  if (!ctx) throw new Error("Select parts must be rendered inside <Select>.");
  return ctx;
}

/** "collect": items only register (list closed / native); "render": they draw the option. */
const ItemModeContext = React.createContext<"collect" | "render">("render");
const GroupContext = React.createContext<GroupInfo | null>(null);
const ContentContext = React.createContext<{ stagger: boolean }>({ stagger: false });

/* -------------------------------------------------------------------------------------------------
 * Select (root)
 * -----------------------------------------------------------------------------------------------*/

export interface SelectCommonProps<T, I> {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Submitted with a plain form. Multiple: one hidden input per value. */
  name?: string;
  form?: string;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  /** Data API: render options from an array. */
  items?: readonly I[];
  /** Text of an item (typeahead, chips, native fallback). Default `String(value)`. */
  getLabel?: (item: I) => string;
  /** The value an item stands for. Default: the item itself. */
  getValue?: (item: I) => T;
  /**
   * Stable string key for a value (hidden input, comparison). Default: strings as is, numbers /
   * booleans stringified, objects get a per-select id: pass `getKey` for objects.
   */
  getKey?: (value: T) => string;
  getDisabled?: (item: I) => boolean;
  /** Group label per item; consecutive items with the same label are grouped. */
  getGroup?: (item: I) => string | undefined;
  /** Custom option content (icons, descriptions…). */
  renderItem?: (item: I, state: { selected: boolean }) => React.ReactNode;
  /** Content shown in the trigger for a selected item (default: `renderItem`). */
  renderValue?: (item: I) => React.ReactNode;
  /** Async options: show skeleton rows. */
  loading?: boolean;
  /** Async options failed: show `errorMessage` with a Retry button. */
  error?: unknown;
  onRetry?: () => void;
  emptyMessage?: React.ReactNode;
  loadingMessage?: React.ReactNode;
  errorMessage?: React.ReactNode;
  /** Skeleton rows while loading. Default 4. */
  loadingRows?: number;
  /** Virtualize the `items` list: `true` (above 200 options), `false`, or a threshold. Default true. */
  virtualize?: boolean | number;
  /** Row height (px) of the virtualized list. Default 36. */
  rowHeight?: number;
  /** Render a native `<select>` instead of the custom list. */
  native?: boolean;
  /** Use the native `<select>` on touch-first devices (OS pickers are better on phones). */
  nativeOnCoarsePointer?: boolean;
  /** Multiple: how selected values show in the trigger. Default "chips". */
  valueDisplay?: ValueDisplay;
  /** Multiple, chips: how many before "+N". Default 3. */
  maxChips?: number;
  /** Multiple, count mode label (i18n). Default "N selected". */
  countLabel?: (count: number) => string;
  /** Text direction for positioning. Default: read from the trigger. */
  dir?: "ltr" | "rtl";
  size?: SelectSize | null;
  /** Placeholder for the default trigger and `<SelectValue>`. */
  placeholder?: React.ReactNode;
  /** `items` API without children: props for the generated trigger / content. */
  triggerProps?: SelectTriggerProps;
  contentProps?: SelectContentProps;
  children?: React.ReactNode;
}

export interface SelectSingleProps<T> {
  multiple?: false;
  /** Controlled value. `undefined` = uncontrolled, `null` = controlled, nothing selected. */
  value?: T | null;
  defaultValue?: T | null;
  onValueChange?: (value: T | null) => void;
}
export interface SelectMultipleProps<T> {
  multiple: true;
  value?: T[];
  defaultValue?: T[];
  onValueChange?: (value: T[]) => void;
  /** Stop accepting selections at this many (others become disabled). */
  maxSelected?: number;
}
export type SelectModeProps<T> = SelectSingleProps<T> | SelectMultipleProps<T>;
export type SelectProps<T = string, I = T> = SelectCommonProps<T, I> & SelectModeProps<T>;

const DEFAULT_VIRTUALIZE_THRESHOLD = 200;

/**
 * Select-only combobox (APG): the trigger keeps DOM focus and points at the active option with
 * `aria-activedescendant`. Two APIs: compound children (`SelectItem`…) or `items` +
 * `getLabel` / `getValue` for dynamic data (virtualized above ~200 options). Values can be any
 * type; a string key maps them for the DOM and FormData.
 *
 * Renders no element of its own, only hidden inputs for FormData (one per value when multiple).
 */
export function Select<T = string, I = T>(props: SelectProps<T, I>) {
  const {
    children,
    items,
    getLabel,
    getValue,
    getKey,
    getDisabled,
    getGroup,
    renderItem,
    renderValue,
    loading = false,
    error,
    onRetry,
    emptyMessage = "No options",
    loadingMessage = "Loading…",
    errorMessage = "Couldn't load options.",
    loadingRows = 4,
    virtualize = true,
    rowHeight = 36,
    native: nativeProp = false,
    nativeOnCoarsePointer = false,
    valueDisplay = "chips",
    maxChips = 3,
    countLabel = (count: number) => `${count} selected`,
    dir,
    size,
    placeholder,
    triggerProps,
    contentProps,
    form,
  } = props;
  const multiple = props.multiple === true;
  const maxSelected = props.multiple === true ? props.maxSelected : undefined;

  const field = useFieldContext();
  const baseId = React.useId();
  const listboxId = `${baseId}-listbox`;
  const keyOf = useKeyOf(getKey as ((value: never) => string) | undefined);
  const [registry] = React.useState(createRegistry);
  const registered = React.useSyncExternalStore(
    registry.subscribe,
    registry.getSnapshot,
    registry.getSnapshot,
  );
  const isTouch = useIsTouch();
  const native = nativeProp || (nativeOnCoarsePointer && isTouch);

  const disabledProp = props.disabled;
  const disabled = props.disabled ?? field?.disabled ?? false;
  const required = props.required ?? field?.required ?? false;
  const invalid = props.invalid ?? field?.invalid ?? false;
  const name = props.name ?? field?.control?.name;

  // Form-state binding (FormField): only when the consumer controls nothing themselves.
  const bound =
    field?.control &&
    props.value === undefined &&
    props.defaultValue === undefined &&
    !props.onValueChange
      ? field.control
      : null;

  /* ---- selection ---- */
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
  const derived = React.useMemo<SelectOption[] | undefined>(() => {
    if (!items) return undefined;
    const groups = new Map<string, { label?: string }>();
    return items.map((item, index) => {
      const value = getValue ? getValue(item) : (item as unknown as T);
      const groupLabel = getGroup?.(item);
      let group: { label?: string } | undefined;
      if (groupLabel !== undefined) {
        group = groups.get(groupLabel) ?? { label: groupLabel };
        groups.set(groupLabel, group);
      }
      return {
        key: keyOf(value),
        value,
        label: getLabel ? getLabel(item) : String(value),
        item,
        disabled: getDisabled?.(item) ?? false,
        id: `${baseId}-option-${index}`,
        rendered: true,
        group,
      };
    });
  }, [items, getValue, getLabel, getGroup, getDisabled, keyOf, baseId]);
  const options = React.useMemo(
    () => derived ?? optionsFromRegistry(registered),
    [derived, registered],
  );
  const optionByKey = React.useMemo(() => {
    const map = new Map<string, SelectOption>();
    for (const option of options) if (!map.has(option.key)) map.set(option.key, option);
    return map;
  }, [options]);

  // Remember options seen before, so a selected value keeps its label while async options reload.
  const [known] = React.useState(() => new Map<string, SelectOption>());
  React.useLayoutEffect(() => {
    for (const option of options) known.set(option.key, option);
  }, [options, known]);

  const selected: SelectOption[] = [];
  for (const [index, key] of selectedKeyList.entries()) {
    const option = optionByKey.get(key) ?? known.get(key);
    if (option) selected.push(option);
    else if (key !== "") {
      selected.push({
        key,
        value: values[index],
        label: key,
        disabled: false,
        id: `${baseId}-selected-${index}`,
        rendered: false,
      });
    }
  }

  const maxReached = maxSelected !== undefined && selectedKeys.size >= maxSelected;
  const isOptionDisabled = (option: SelectOption) =>
    option.disabled || (multiple && maxReached && !selectedKeys.has(option.key));
  const navigable = options.filter((option) => !isOptionDisabled(option));

  const status: SelectStatus = error
    ? "error"
    : loading
      ? "loading"
      : options.length === 0
        ? "empty"
        : "ready";
  const threshold =
    typeof virtualize === "number"
      ? virtualize
      : virtualize
        ? DEFAULT_VIRTUALIZE_THRESHOLD
        : Number.POSITIVE_INFINITY;
  const virtualized = hasItems && options.length > threshold;

  /* ---- open / active ---- */
  const [open, setOpenState] = useControllableState<boolean>({
    value: props.open,
    defaultValue: props.defaultOpen ?? false,
    onChange: props.onOpenChange,
  });
  const [activeKeyState, setActiveKey] = React.useState<string | null>(null);
  const activeSource = React.useRef<"keyboard" | "pointer">("keyboard");

  const firstSelected = navigable.find((option) => selectedKeys.has(option.key));
  const initialActive = firstSelected ?? navigable[0];
  const activeOption = !open
    ? undefined
    : ((activeKeyState !== null ? optionByKey.get(activeKeyState) : undefined) ?? initialActive);
  const activeKey = activeOption?.key ?? null;
  const firstSelectedKey = options.find((option) => selectedKeys.has(option.key))?.key;

  const setOpen = (next: boolean) => {
    if (next && disabled) return;
    if (!next) setActiveKey(null);
    setOpenState(next);
  };
  const toggleOpen = () => {
    if (open) setOpen(false);
    else openList("selected");
  };
  function openList(target: "selected" | "first" | "last") {
    if (disabled) return;
    const pick =
      target === "first"
        ? navigable[0]
        : target === "last"
          ? navigable[navigable.length - 1]
          : navigable.find((option) => selectedKeys.has(option.key));
    activeSource.current = "keyboard";
    setActiveKey(pick?.key ?? null);
    setOpenState(true);
  }

  const choose = (option: SelectOption) => {
    if (isOptionDisabled(option)) return;
    if (multiple) {
      const next = selectedKeys.has(option.key)
        ? values.filter((value) => keyOf(value) !== option.key)
        : [...values, option.value];
      commitValues(next);
    } else {
      commitValues([option.value]);
      setOpen(false);
    }
  };
  const commitKeys = (keys: string[]) => {
    commitValues(
      keys.flatMap((key) => {
        const option = optionByKey.get(key) ?? known.get(key);
        return option ? [option.value] : [];
      }),
    );
  };

  /* ---- keyboard ---- */
  const typeahead = React.useRef({ buffer: "", timer: 0 });
  React.useEffect(() => {
    const state = typeahead.current;
    return () => window.clearTimeout(state.timer);
  }, []);

  const typeaheadMatch = (char: string) => {
    const state = typeahead.current;
    window.clearTimeout(state.timer);
    state.buffer += char;
    state.timer = window.setTimeout(() => {
      state.buffer = "";
    }, TYPEAHEAD_RESET_MS);
    const current = options.findIndex((option) => option.key === activeKey);
    const index = findTypeaheadIndex(
      options.map((option) => ({ label: option.label, disabled: isOptionDisabled(option) })),
      current,
      state.buffer,
    );
    return index === -1 ? undefined : options[index];
  };

  const moveActive = (to: number | "first" | "last") => {
    if (navigable.length === 0) return;
    const current = navigable.findIndex((option) => option.key === activeKey);
    let next: number;
    if (to === "first") next = 0;
    else if (to === "last") next = navigable.length - 1;
    else if (current === -1) next = to > 0 ? 0 : navigable.length - 1;
    else next = Math.min(navigable.length - 1, Math.max(0, current + to));
    activeSource.current = "keyboard";
    setActiveKey(navigable[next]?.key ?? null);
  };

  const onTriggerKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented) return;
    const { key } = event;
    if (!open) {
      if (key === "ArrowDown" || key === "Enter" || key === " ") {
        event.preventDefault();
        openList("selected");
      } else if (key === "ArrowUp") {
        event.preventDefault();
        openList(selectedKeys.size > 0 ? "selected" : "last");
      } else if (key === "Home") {
        event.preventDefault();
        openList("first");
      } else if (key === "End") {
        event.preventDefault();
        openList("last");
      } else if (isPrintable(event)) {
        // Closed typeahead (APG): open the list on the matching option.
        const match = typeaheadMatch(key);
        if (match) {
          event.preventDefault();
          activeSource.current = "keyboard";
          setActiveKey(match.key);
          setOpenState(true);
        }
      }
      return;
    }
    switch (key) {
      case "ArrowDown":
        event.preventDefault();
        moveActive(1);
        return;
      case "ArrowUp":
        event.preventDefault();
        if (event.altKey && activeOption) {
          choose(activeOption);
          setOpen(false);
        } else moveActive(-1);
        return;
      case "Home":
        event.preventDefault();
        moveActive("first");
        return;
      case "End":
        event.preventDefault();
        moveActive("last");
        return;
      case "PageDown":
        event.preventDefault();
        moveActive(PAGE_STEP);
        return;
      case "PageUp":
        event.preventDefault();
        moveActive(-PAGE_STEP);
        return;
      case "Enter":
        event.preventDefault();
        if (status === "error") onRetry?.();
        else if (activeOption) choose(activeOption);
        return;
      case " ":
        if (typeahead.current.buffer === "") {
          event.preventDefault();
          if (status === "error") onRetry?.();
          else if (activeOption) choose(activeOption);
          return;
        }
        break;
      case "Tab":
        // APG: Tab selects the active option and moves on (never traps focus).
        if (!multiple && activeOption) choose(activeOption);
        setOpen(false);
        return;
      default:
        break;
    }
    if (isPrintable(event)) {
      const match = typeaheadMatch(key);
      if (match) {
        event.preventDefault();
        activeSource.current = "keyboard";
        setActiveKey(match.key);
      }
    }
  };

  /* ---- trigger element ---- */
  const [triggerEl, setTriggerEl] = React.useState<HTMLElement | null>(null);

  const getContent = (option: SelectOption): React.ReactNode =>
    option.item !== undefined && renderItem
      ? renderItem(option.item as I, { selected: selectedKeys.has(option.key) })
      : (option.content ?? option.label);
  const getValueContent = (option: SelectOption): React.ReactNode =>
    option.item !== undefined && renderValue
      ? renderValue(option.item as I)
      : (option.valueContent ?? option.content ?? option.label);

  const context: SelectContextValue = {
    listboxId,
    open,
    setOpen,
    multiple,
    options,
    optionByKey,
    selected,
    selectedKeys,
    firstSelectedKey,
    activeKey,
    activeDescendantId: activeOption?.rendered ? activeOption.id : undefined,
    activeSource,
    setActiveFromPointer: (key) => {
      activeSource.current = "pointer";
      setActiveKey(key);
    },
    isOptionDisabled,
    choose,
    commitKeys,
    keyOf,
    registry,
    triggerEl,
    setTriggerEl,
    boundRef: bound?.ref,
    onTriggerKeyDown,
    toggleOpen,
    status,
    hasItems,
    virtualized,
    rowHeight,
    getContent,
    getValueContent,
    name,
    form,
    disabled,
    disabledProp,
    required,
    invalid,
    native,
    placeholder,
    emptyMessage,
    loadingMessage,
    errorMessage,
    onRetry,
    loadingRows,
    valueDisplay,
    maxChips,
    countLabel,
    dir,
    size,
  };

  const auto = children === undefined && hasItems;
  return (
    <SelectContext value={context}>
      {auto ? (
        <>
          <SelectTrigger {...triggerProps}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent {...contentProps} />
        </>
      ) : (
        children
      )}
      {!native && name !== undefined ? (
        multiple ? (
          selectedKeyList.map((key) => (
            <input
              key={key}
              type="hidden"
              name={name}
              value={key}
              form={form}
              disabled={disabled}
              data-slot="select-input"
            />
          ))
        ) : (
          <input
            type="hidden"
            name={name}
            value={selectedKeyList[0] ?? ""}
            form={form}
            disabled={disabled}
            data-slot="select-input"
          />
        )
      ) : null}
    </SelectContext>
  );
}

/* -------------------------------------------------------------------------------------------------
 * SelectTrigger
 * -----------------------------------------------------------------------------------------------*/

export type SelectTriggerProps = Omit<React.ComponentProps<"button">, "type" | "role" | "name"> & {
  size?: SelectSize | null;
  invalid?: boolean;
};

/**
 * The combobox: a real `<button role="combobox">` that keeps focus while the list is open
 * (`aria-activedescendant`). With the Select's `native` mode it renders a styled `<select>`.
 */
export function SelectTrigger(props: SelectTriggerProps) {
  const ctx = useSelect();
  return ctx.native ? <NativeTrigger {...props} /> : <ComboboxTrigger {...props} />;
}

function ComboboxTrigger({
  size,
  invalid: invalidProp,
  className,
  children,
  ref,
  onClick,
  onKeyDown,
  onKeyUp,
  ...rest
}: SelectTriggerProps) {
  const ctx = useSelect();
  const reduceMotion = useReducedMotionConfig();
  const { field, props } = useFieldControl({
    ...rest,
    disabled: rest.disabled ?? ctx.disabledProp,
    required: ctx.required || undefined,
  } as typeof rest & { required?: boolean; readOnly?: boolean; name?: string });
  const {
    disabled,
    readOnly,
    required,
    name: _name,
    "aria-disabled": ariaDisabled,
    ...buttonProps
  } = props as typeof props & { readOnly?: boolean; required?: boolean; name?: string };
  void _name;

  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, ctx.setTriggerEl, ctx.boundRef);
  const soft = ariaDisabled === true || ariaDisabled === "true";
  const inert = Boolean(disabled) || Boolean(readOnly) || soft;
  const invalid = Boolean(invalidProp ?? buttonProps["aria-invalid"] ?? ctx.invalid);
  const labelId = field?.labelId;
  const triggerEl = ctx.triggerEl;

  React.useEffect(() => {
    warnIfUnlabelled(triggerEl, "Select");
  }, [triggerEl]);

  // A label click focuses the trigger. (A native label→button activation would open the list.)
  React.useEffect(() => {
    if (!labelId || !triggerEl) return;
    const label = document.getElementById(labelId);
    if (!label) return;
    const onLabelClick = (event: MouseEvent) => {
      event.preventDefault();
      triggerEl.focus();
    };
    label.addEventListener("click", onLabelClick);
    return () => label.removeEventListener("click", onLabelClick);
  }, [labelId, triggerEl]);

  // Enter / Space are handled on keydown; stop the keyup click Firefox derives from Space.
  const handleKeyUp = composeEventHandlers(onKeyUp, (event: React.KeyboardEvent) => {
    if (event.key === " ") event.preventDefault();
  });

  return (
    <button
      {...buttonProps}
      ref={mergedRef}
      type="button"
      role="combobox"
      data-slot="select-trigger"
      data-state={ctx.open ? "open" : "closed"}
      data-placeholder={dataAttr(ctx.selected.length === 0)}
      data-disabled={dataAttr(Boolean(disabled) || soft)}
      data-invalid={dataAttr(invalid)}
      disabled={disabled}
      aria-disabled={soft ? true : undefined}
      aria-haspopup="listbox"
      aria-expanded={ctx.open}
      aria-controls={ctx.open ? ctx.listboxId : undefined}
      aria-activedescendant={ctx.open ? ctx.activeDescendantId : undefined}
      aria-required={required || undefined}
      aria-readonly={readOnly || undefined}
      aria-invalid={invalid || undefined}
      onClick={composeEventHandlers(onClick, () => {
        if (!inert) ctx.toggleOpen();
      })}
      onKeyDown={composeEventHandlers(onKeyDown, (event) => {
        if (!inert) ctx.onTriggerKeyDown(event);
      })}
      onKeyUp={handleKeyUp}
      className={cn(selectTriggerVariants({ size: size ?? ctx.size }), className)}
    >
      {children ?? <SelectValue />}
      <ChevronDown
        aria-hidden="true"
        className={cn(
          "size-4 shrink-0 text-muted-foreground transition-transform duration-motion-fast ease-motion-out group-data-[state=open]/select-trigger:rotate-180",
          reduceMotion && "transition-none",
        )}
      />
    </button>
  );
}

/** Native fallback trigger: a styled `<select>` built from the registered options. */
function NativeTrigger({
  size,
  invalid: invalidProp,
  className,
  ref,
  onChange: _onChange,
  children: _children,
  ...rest
}: SelectTriggerProps) {
  void _onChange;
  void _children;
  const ctx = useSelect();
  const selectRef = React.useRef<HTMLSelectElement>(null);
  const mergedRef = useMergedRefs<HTMLSelectElement>(
    ref as React.Ref<HTMLSelectElement> | undefined,
    selectRef,
    ctx.boundRef,
  );
  const { props } = useFieldControl({
    ...(rest as Record<string, unknown>),
    disabled: rest.disabled ?? ctx.disabledProp,
    required: ctx.required || undefined,
    name: ctx.name,
  } as { id?: string; disabled?: boolean; required?: boolean; name?: string });
  const invalid = Boolean(
    invalidProp ?? (props as { "aria-invalid"?: unknown })["aria-invalid"] ?? ctx.invalid,
  );

  React.useEffect(() => {
    warnIfUnlabelled(selectRef.current, "Select");
  }, []);

  const selectedKeys = ctx.selected.map((option) => option.key);
  const groups: { label: string | undefined; options: SelectOption[] }[] = [];
  for (const option of ctx.options) {
    const label = option.group?.label;
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.options.push(option);
    else groups.push({ label, options: [option] });
  }
  const renderOption = (option: SelectOption) => (
    <option key={option.key} value={option.key} disabled={ctx.isOptionDisabled(option)}>
      {option.label}
    </option>
  );

  return (
    <div data-slot="select-native-wrapper" className="relative w-full min-w-0">
      <select
        {...(props as React.ComponentProps<"select">)}
        {...(ctx.multiple ? { multiple: true } : null)}
        ref={mergedRef}
        data-slot="select-trigger"
        data-native=""
        data-invalid={dataAttr(invalid)}
        aria-invalid={invalid || undefined}
        value={ctx.multiple ? selectedKeys : (selectedKeys[0] ?? "")}
        onChange={(event) => {
          ctx.commitKeys(
            ctx.multiple
              ? Array.from(event.currentTarget.selectedOptions, (option) => option.value)
              : [event.currentTarget.value],
          );
        }}
        className={cn(
          selectTriggerVariants({ size: size ?? ctx.size }),
          "block appearance-none pe-9",
          ctx.multiple && "h-auto min-h-20 py-1.5",
          className,
        )}
      >
        {ctx.multiple ? null : (
          <option value="" disabled={ctx.required} hidden={ctx.required}>
            {typeof ctx.placeholder === "string" ? ctx.placeholder : ""}
          </option>
        )}
        {groups.map((group, index) =>
          group.label === undefined ? (
            group.options.map(renderOption)
          ) : (
            <optgroup key={`${group.label}-${index}`} label={group.label}>
              {group.options.map(renderOption)}
            </optgroup>
          ),
        )}
      </select>
      {ctx.multiple ? null : (
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 end-3 my-auto size-4 text-muted-foreground"
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * SelectValue
 * -----------------------------------------------------------------------------------------------*/

export type SelectValueProps = Omit<React.ComponentProps<"span">, "children"> & {
  /** Shown while nothing is selected. Default: the Select's `placeholder`. */
  placeholder?: React.ReactNode;
  /** Custom rendering of the selection. */
  children?: React.ReactNode | ((selected: readonly SelectOption[]) => React.ReactNode);
};

/** The trigger's text: placeholder, the selected option, or chips / "N selected" when multiple. */
export function SelectValue({ placeholder, children, className, ...rest }: SelectValueProps) {
  const ctx = useSelect();
  const selected = ctx.selected;
  const empty = selected.length === 0;
  let content: React.ReactNode;
  if (typeof children === "function") content = children(selected);
  else if (children !== undefined && !empty) content = children;
  else if (empty) {
    content = (
      <span data-slot="select-placeholder" className="text-muted-foreground">
        {placeholder ?? ctx.placeholder ?? " "}
      </span>
    );
  } else if (!ctx.multiple) {
    const only = selected[0];
    content = only ? ctx.getValueContent(only) : null;
  } else if (ctx.valueDisplay === "count" && selected.length > 1) {
    content = ctx.countLabel(selected.length);
  } else {
    const shown = selected.slice(0, ctx.maxChips);
    const more = selected.length - shown.length;
    content = (
      <>
        {shown.map((option) => (
          <span
            key={option.key}
            data-slot="select-chip"
            className="max-w-32 shrink-0 truncate rounded-sm bg-secondary px-1.5 py-0.5 text-xs font-medium text-secondary-foreground"
          >
            {option.label}
          </span>
        ))}
        {more > 0 ? (
          <span
            data-slot="select-chip"
            className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-xs font-medium text-muted-foreground"
          >
            +{more}
          </span>
        ) : null}
      </>
    );
  }
  return (
    <span
      {...rest}
      data-slot="select-value"
      className={cn(
        "flex min-w-0 flex-1 items-center gap-1 overflow-hidden",
        !ctx.multiple || ctx.valueDisplay === "count" ? "truncate" : "",
        className,
      )}
    >
      {content}
    </span>
  );
}

/* -------------------------------------------------------------------------------------------------
 * SelectContent (list panel)
 * -----------------------------------------------------------------------------------------------*/

export type SelectContentProps = Omit<React.ComponentProps<"div">, "children"> & {
  children?: React.ReactNode;
  side?: FloatingSide;
  align?: FloatingAlign;
  /** Distance from the trigger in px. Default 6. */
  sideOffset?: number;
  collisionPadding?: number;
  /** Stagger the options in when the list opens (off with reduced motion and when virtualized). */
  stagger?: boolean;
  /** Portal target. Default document.body. */
  container?: HTMLElement | null;
  classNames?: SlotClassNames<"listbox" | "status">;
};

/**
 * The list. Positioned with the shared floating layer (flips above when there is no room, max
 * height fits the viewport, at least as wide as the trigger). With the `items` API and no
 * children it renders the options itself, virtualized above ~200.
 */
export function SelectContent({
  children,
  side = "bottom",
  align = "start",
  sideOffset = 6,
  collisionPadding = 8,
  stagger = false,
  container,
  className,
  classNames,
  ref,
  ...rest
}: SelectContentProps) {
  const ctx = useSelect();
  return (
    <>
      {/* Hidden collector: compound items register while the list is closed (labels, typeahead). */}
      {!ctx.hasItems && children !== undefined ? (
        <ItemModeContext value="collect">{children}</ItemModeContext>
      ) : null}
      {ctx.native ? null : (
        <FloatingPanel
          open={ctx.open}
          anchor={ctx.triggerEl}
          side={side}
          align={align}
          offset={sideOffset}
          collisionPadding={collisionPadding}
          matchTriggerWidth
          dir={ctx.dir}
          container={container}
          focusOutDismiss
          onOpenChange={(next) => ctx.setOpen(next)}
          // Keep DOM focus on the trigger while pressing inside the list.
          onMouseDown={(event) => event.preventDefault()}
        >
          <ContentContext value={{ stagger }}>
            <div
              {...rest}
              ref={ref}
              data-slot="select-content"
              className={cn(
                "[--select-max-height:18rem]",
                "min-w-(--floating-trigger-width) overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-md",
                className,
              )}
            >
              <SelectListbox classNames={classNames}>{children}</SelectListbox>
            </div>
          </ContentContext>
        </FloatingPanel>
      )}
    </>
  );
}

function SelectListbox({
  children,
  classNames,
}: {
  children?: React.ReactNode;
  classNames?: SlotClassNames<"listbox" | "status"> | undefined;
}) {
  const ctx = useSelect();
  const virtual = useVirtualList({
    count: ctx.options.length,
    rowHeight: ctx.rowHeight,
    overscan: 8,
    enabled: ctx.virtualized,
  });
  const { scrollToIndex } = virtual;

  // Open on the selected option (virtualized lists scroll to it; plain lists scroll in OptionView).
  const firstSelectedIndex = ctx.options.findIndex((option) => option.key === ctx.firstSelectedKey);
  React.useLayoutEffect(() => {
    if (ctx.virtualized && firstSelectedIndex >= 0) scrollToIndex(firstSelectedIndex, "center");
    // Only on mount: opening the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard navigation keeps the active row in view even when it isn't mounted.
  const activeIndex = ctx.options.findIndex((option) => option.key === ctx.activeKey);
  React.useLayoutEffect(() => {
    if (ctx.virtualized && activeIndex >= 0 && ctx.activeSource.current === "keyboard") {
      scrollToIndex(activeIndex, "nearest");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex, ctx.virtualized]);

  // The listbox needs an accessible name: reuse the trigger's.
  const trigger = ctx.triggerEl;
  const ariaLabel = trigger?.getAttribute("aria-label") ?? undefined;
  const labelId = (trigger as HTMLButtonElement | null)?.labels?.[0]?.id;
  const ariaLabelledBy =
    trigger?.getAttribute("aria-labelledby") ??
    (ariaLabel ? undefined : labelId || trigger?.id || undefined);

  const showList = ctx.status === "ready";

  let body: React.ReactNode;
  if (!showList) body = null;
  else if (!ctx.hasItems) body = children;
  else if (ctx.virtualized) {
    const { start, end, totalHeight } = virtual.range;
    const rows: React.ReactNode[] = [];
    const push = (index: number) => {
      const option = ctx.options[index];
      if (!option) return;
      rows.push(
        <OptionView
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
    // The active option must stay in the DOM (aria-activedescendant) even when scrolled away.
    if (activeIndex >= 0 && (activeIndex < start || activeIndex >= end)) push(activeIndex);
    body = (
      <div style={{ height: totalHeight, position: "relative" }} data-slot="select-virtual-spacer">
        {rows}
      </div>
    );
  } else {
    const segments: { label: string | undefined; id: string; indexes: number[] }[] = [];
    ctx.options.forEach((option, index) => {
      const label = option.group?.label;
      const last = segments[segments.length - 1];
      if (last && last.label === label) last.indexes.push(index);
      else
        segments.push({ label, id: `${ctx.listboxId}-group-${segments.length}`, indexes: [index] });
    });
    body = segments.map((segment) => {
      const rows = segment.indexes.map((index) => {
        const option = ctx.options[index];
        return option ? <OptionView key={option.key} option={option} index={index} /> : null;
      });
      return segment.label === undefined ? (
        <React.Fragment key={segment.id}>{rows}</React.Fragment>
      ) : (
        <div key={segment.id} role="group" aria-labelledby={segment.id} data-slot="select-group">
          <div id={segment.id} data-slot="select-label" className={LABEL_CLASSES}>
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
        ref={virtual.ref}
        onScroll={virtual.onScroll}
        id={ctx.listboxId}
        role="listbox"
        data-slot="select-listbox"
        aria-multiselectable={ctx.multiple || undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-busy={ctx.status === "loading" || undefined}
        hidden={!showList}
        style={
          {
            "--select-item-height": ctx.virtualized ? `${ctx.rowHeight}px` : undefined,
          } as React.CSSProperties
        }
        className={cn(
          "[--select-item-height:2.25rem]",
          "max-h-[min(var(--select-max-height),var(--floating-available-height,var(--select-max-height)))] overflow-y-auto overscroll-contain p-1 outline-none",
          classNames?.listbox,
        )}
      >
        {body}
      </div>
      {showList ? null : <SelectStatus className={classNames?.status} />}
    </>
  );
}

function SelectStatus({ className }: { className?: string | undefined }) {
  const ctx = useSelect();
  const base = "flex min-h-10 items-center gap-2 px-3 py-2 text-sm text-muted-foreground";
  if (ctx.status === "loading") {
    return (
      <div
        role="status"
        data-slot="select-status"
        data-state="loading"
        className={cn("grid gap-1.5 p-2", className)}
      >
        <span className="sr-only">{ctx.loadingMessage}</span>
        {Array.from({ length: Math.max(1, ctx.loadingRows) }, (_, index) => (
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
  if (ctx.status === "error") {
    return (
      <div
        role="alert"
        data-slot="select-status"
        data-state="error"
        className={cn(base, className)}
      >
        <span className="min-w-0 flex-1 text-foreground">{ctx.errorMessage}</span>
        {ctx.onRetry ? (
          <button
            type="button"
            data-slot="select-retry"
            className="shrink-0 rounded-sm px-2 py-1 text-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            onClick={ctx.onRetry}
          >
            Retry
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <div role="status" data-slot="select-status" data-state="empty" className={cn(base, className)}>
      {ctx.emptyMessage}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Options
 * -----------------------------------------------------------------------------------------------*/

const LABEL_CLASSES = "px-2 py-1.5 text-xs font-medium text-muted-foreground";

const STAGGER_STEP = duration.fast / 6;
const STAGGER_MAX = 10;

function OptionView({
  option,
  index,
  style,
  className,
  elementProps,
  ref,
}: {
  option: SelectOption;
  index: number;
  style?: React.CSSProperties;
  className?: string | undefined;
  elementProps?: Omit<React.ComponentProps<"div">, "children" | "className" | "style" | "ref">;
  ref?: React.Ref<HTMLDivElement> | undefined;
}) {
  const ctx = useSelect();
  const { stagger } = React.useContext(ContentContext);
  const reduceMotion = useReducedMotionConfig();
  const nodeRef = React.useRef<HTMLDivElement | null>(null);
  const mergedRef = useMergedRefs<HTMLDivElement>(nodeRef, ref);
  const selected = ctx.selectedKeys.has(option.key);
  const active = ctx.activeKey === option.key;
  const disabled = ctx.isOptionDisabled(option);

  // Plain lists open scrolled to the selected option.
  React.useLayoutEffect(() => {
    if (!ctx.virtualized && option.key === ctx.firstSelectedKey) {
      nodeRef.current?.scrollIntoView({ block: "nearest" });
    }
    // Only on mount: opening the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Keyboard navigation scrolls the active option into view (hover does not).
  React.useLayoutEffect(() => {
    if (active && !ctx.virtualized && ctx.activeSource.current === "keyboard") {
      nodeRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [active, ctx.virtualized, ctx.activeSource]);

  const animate = stagger && !reduceMotion && !ctx.virtualized;
  const Component: React.ElementType = animate ? motion.div : "div";
  const motionProps = animate
    ? {
        initial: { opacity: 0, y: -4 },
        animate: { opacity: 1, y: 0 },
        transition: {
          duration: duration.fast,
          delay: Math.min(index, STAGGER_MAX) * STAGGER_STEP,
          ease: ease.out,
        },
      }
    : null;

  return (
    <Component
      {...elementProps}
      {...motionProps}
      ref={mergedRef}
      id={option.id}
      role="option"
      data-slot="select-item"
      data-state={selected ? "selected" : "unselected"}
      data-active={dataAttr(active)}
      data-disabled={dataAttr(disabled)}
      aria-selected={selected}
      aria-disabled={disabled || undefined}
      aria-posinset={index + 1}
      aria-setsize={ctx.options.length}
      style={style}
      onClick={(event: React.MouseEvent<HTMLDivElement>) => {
        elementProps?.onClick?.(event);
        if (!event.defaultPrevented) ctx.choose(option);
      }}
      onPointerMove={(event: React.PointerEvent<HTMLDivElement>) => {
        elementProps?.onPointerMove?.(event);
        if (!active && !disabled) ctx.setActiveFromPointer(option.key);
      }}
      className={cn(
        "relative flex min-h-(--select-item-height) w-full cursor-default items-center gap-2 rounded-sm py-1.5 ps-8 pe-2 text-sm outline-none select-none",
        "data-active:bg-accent data-active:text-accent-foreground data-disabled:pointer-events-none data-disabled:opacity-50 data-[state=selected]:font-medium",
        className,
      )}
    >
      <span
        aria-hidden="true"
        data-slot="select-item-indicator"
        className="absolute start-2 flex size-4 items-center justify-center"
      >
        {selected ? <Check className="size-4" /> : null}
      </span>
      <span className="min-w-0 flex-1 truncate">
        {option.content !== undefined ? option.content : ctx.getContent(option)}
      </span>
    </Component>
  );
}

export type SelectItemProps<T = string> = Omit<
  React.ComponentProps<"div">,
  "children" | "value"
> & {
  /** The value this option stands for (any type). */
  value: T;
  disabled?: boolean;
  /** Plain text for typeahead and chips. Default: the text of `children`. */
  textValue?: string;
  /** Content shown in the trigger when selected (default: `children`). */
  valueContent?: React.ReactNode;
  children?: React.ReactNode;
};

/** One option (compound API). Registers itself so labels / typeahead work while the list is closed. */
export function SelectItem<T = string>({
  value,
  disabled = false,
  textValue,
  valueContent,
  children,
  className,
  style,
  ref,
  ...rest
}: SelectItemProps<T>) {
  const ctx = useSelect();
  const mode = React.useContext(ItemModeContext);
  const group = React.useContext(GroupContext);
  const id = React.useId();
  const key = ctx.keyOf(value);
  const label = textValue ?? nodeText(children);
  const entryRef = React.useRef<RegistryEntry | null>(null);
  const { registry } = ctx;

  React.useLayoutEffect(() => {
    const entry: RegistryEntry = {
      mode,
      id,
      key,
      value,
      label,
      content: children,
      valueContent,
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
      entry.valueContent === valueContent &&
      entry.disabled === disabled &&
      entry.group === group
    ) {
      return;
    }
    Object.assign(entry, { key, value, label, content: children, valueContent, disabled, group });
    registry.notify();
  });

  if (mode === "collect") return null;
  const option: SelectOption = {
    key,
    value,
    label,
    content: children,
    valueContent,
    disabled,
    id,
    rendered: true,
  };
  const index = Math.max(
    0,
    ctx.options.findIndex((o) => o.key === key),
  );
  return (
    <OptionView
      option={option}
      index={index}
      className={className}
      style={style}
      ref={ref}
      elementProps={rest}
    />
  );
}

export type SelectGroupProps = React.ComponentProps<"div">;

/** Groups options under a `<SelectLabel>` (`role="group"`, labelled by it). */
export function SelectGroup({ children, className, ref, ...rest }: SelectGroupProps) {
  const mode = React.useContext(ItemModeContext);
  const labelId = React.useId();
  const [info] = React.useState<GroupInfo>(() => ({ labelId }));
  if (mode === "collect") return <GroupContext value={info}>{children}</GroupContext>;
  return (
    <GroupContext value={info}>
      <div
        {...rest}
        ref={ref}
        role="group"
        aria-labelledby={labelId}
        data-slot="select-group"
        className={className}
      >
        {children}
      </div>
    </GroupContext>
  );
}

export type SelectLabelProps = React.ComponentProps<"div">;

/** The label of a `<SelectGroup>`. */
export function SelectLabel({ children, className, ref, ...rest }: SelectLabelProps) {
  const mode = React.useContext(ItemModeContext);
  const group = React.useContext(GroupContext);
  const text = nodeText(children);
  React.useLayoutEffect(() => {
    if (group) group.label = text;
  }, [group, text]);
  if (mode === "collect") return null;
  return (
    <div
      {...rest}
      ref={ref}
      id={group?.labelId}
      data-slot="select-label"
      className={cn(LABEL_CLASSES, className)}
    >
      {children}
    </div>
  );
}

export type SelectSeparatorProps = React.ComponentProps<"div">;

/**
 * A divider between groups of options. Decorative (`aria-hidden`): a listbox may only own
 * options and groups, so a `separator` role would be invalid there.
 */
export function SelectSeparator({ className, ref, ...rest }: SelectSeparatorProps) {
  const mode = React.useContext(ItemModeContext);
  if (mode === "collect") return null;
  return (
    <div
      {...rest}
      ref={ref}
      aria-hidden="true"
      data-slot="select-separator"
      className={cn("-mx-1 my-1 h-px bg-border", className)}
    />
  );
}
