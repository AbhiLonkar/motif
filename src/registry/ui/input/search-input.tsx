import * as React from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, type SlotClassNames } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useFieldContext } from "@/lib/use-field";
import {
  Input,
  InputAction,
  InputAddon,
  InputGroup,
  InputSpinner,
  useComposition,
  type InputProps,
} from "./input";

export type SearchShortcut = "/" | "mod+k";

type SearchSlot = "input" | "icon" | "clear" | "spinner" | "shortcut";

export type SearchInputProps = Omit<InputProps, "type" | "classNames"> & {
  /** Called with the value after typing pauses (`debounceMs`), on Enter and on clear. */
  onSearch?: (value: string) => void;
  /** Default 300. `0` calls `onSearch` on every change. */
  debounceMs?: number;
  /** Results are loading: spinner + `aria-busy`. */
  loading?: boolean;
  /** Global shortcut that focuses the input (ignored while typing in another field). */
  shortcut?: SearchShortcut;
  /** Default "Clear search". */
  clearLabel?: string;
  /** `className` targets the field box (InputGroup); these target the other parts. */
  classNames?: SlotClassNames<SearchSlot>;
};

const DEFAULT_DEBOUNCE_MS = 300;
const MAX_DEBOUNCE_MS = 10_000;

/** Set an input's value the way the browser does, so React / form libraries see the change. */
function setNativeValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  if (setter) setter.call(input, value);
  else input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

function isEditable(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  return (
    target.closest(
      'input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]',
    ) !== null
  );
}

const noopSubscribe = () => () => {};
function useIsApple() {
  return React.useSyncExternalStore(
    noopSubscribe,
    () => /Mac|iPhone|iPad|iPod/.test(navigator.userAgent),
    () => false,
  );
}

function useTrackedValue({
  value,
  defaultValue,
  onChange,
}: Pick<InputProps, "value" | "defaultValue" | "onChange">) {
  const field = useFieldContext();
  const control = field?.control;
  const bound =
    control && value === undefined && onChange === undefined && defaultValue === undefined
      ? control
      : null;
  const [typed, setTyped] = React.useState(() =>
    defaultValue === undefined ? "" : String(defaultValue),
  );
  const syncRef = React.useCallback((node: HTMLInputElement | null) => {
    if (!node) return;
    setTyped(node.value);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onReset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setTyped(node.value), 0);
    };
    const form = node.form;
    form?.addEventListener("reset", onReset);
    return () => {
      clearTimeout(timer);
      form?.removeEventListener("reset", onReset);
    };
  }, []);
  const current =
    value !== undefined
      ? String(value)
      : bound
        ? typeof bound.value === "string"
          ? bound.value
          : ""
        : typed;
  return { current, setTyped, syncRef, field } as const;
}

/**
 * Search field (`type="search"`, role searchbox): leading icon, a clear button while it has a
 * value, Escape clears (a second Escape blurs), debounced `onSearch` that waits for IME
 * composition to finish, a `loading` spinner with `aria-busy`, and an opt-in global
 * shortcut (`/` or ⌘K / Ctrl+K) with a `<kbd>` hint and `aria-keyshortcuts`.
 *
 * Clearing writes through the native value setter and dispatches `input`, so controlled
 * `onChange`, React Hook Form and FormData all see the empty value.
 */
export function SearchInput({
  onSearch,
  debounceMs = DEFAULT_DEBOUNCE_MS,
  loading = false,
  shortcut,
  clearLabel = "Clear search",
  size,
  className,
  classNames,
  ref,
  onKeyDown,
  onInput,
  onCompositionStart,
  onCompositionEnd,
  ...rest
}: SearchInputProps) {
  const { current, setTyped, syncRef, field } = useTrackedValue(rest);
  const localRef = React.useRef<HTMLInputElement>(null);
  const mergedRef = useMergedRefs<HTMLInputElement>(localRef, ref, syncRef);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastSearched = React.useRef<string | null>(null);
  const onSearchRef = React.useRef(onSearch);
  const isApple = useIsApple();
  const wait =
    Number.isFinite(debounceMs) && debounceMs > 0 ? Math.min(debounceMs, MAX_DEBOUNCE_MS) : 0;
  const disabled = rest.disabled ?? field?.disabled ?? false;
  const readOnly = rest.readOnly ?? field?.readOnly ?? false;

  React.useEffect(() => {
    onSearchRef.current = onSearch;
  });
  React.useEffect(() => () => clearTimeout(timer.current), []);

  const fire = (next: string) => {
    clearTimeout(timer.current);
    lastSearched.current = next;
    onSearchRef.current?.(next);
  };
  const schedule = (next: string) => {
    clearTimeout(timer.current);
    if (wait === 0) {
      if (next !== lastSearched.current) fire(next);
      return;
    }
    timer.current = setTimeout(() => {
      if (next !== lastSearched.current) fire(next);
    }, wait);
  };

  const composition = useComposition({
    onCompositionStart,
    onCompositionEnd: (event) => {
      onCompositionEnd?.(event as React.CompositionEvent<HTMLInputElement>);
      schedule((event.currentTarget as HTMLInputElement).value);
    },
  });

  const clear = () => {
    const input = localRef.current;
    if (!input) return;
    setNativeValue(input, "");
    // The input event above may already have searched for "" (debounceMs 0).
    clearTimeout(timer.current);
    if (lastSearched.current !== "") fire("");
  };

  React.useEffect(() => {
    if (!shortcut) return;
    const onDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.altKey) return;
      const matches =
        shortcut === "/"
          ? event.key === "/" && !event.ctrlKey && !event.metaKey
          : (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
      if (!matches || isEditable(event.target)) return;
      const input = localRef.current;
      if (!input || input.disabled) return;
      event.preventDefault();
      input.focus();
      input.select();
    };
    document.addEventListener("keydown", onDocumentKeyDown);
    return () => document.removeEventListener("keydown", onDocumentKeyDown);
  }, [shortcut]);

  const hasValue = current.length > 0;
  const showClear = hasValue && !disabled && !readOnly;
  const shortcutHint = shortcut === "/" ? "/" : isApple ? "⌘K" : "Ctrl K";

  return (
    <InputGroup
      size={size}
      data-slot="search-input"
      data-loading={loading ? "" : undefined}
      className={className}
    >
      <InputAddon aria-hidden data-slot="search-input-icon" className={classNames?.icon}>
        <Search />
      </InputAddon>
      <Input
        ref={mergedRef}
        size={size}
        aria-keyshortcuts={
          shortcut === undefined ? undefined : shortcut === "/" ? "/" : "Control+K Meta+K"
        }
        {...(loading ? { "aria-busy": true } : {})}
        {...rest}
        type="search"
        className={cn(
          "[&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none",
          classNames?.input,
        )}
        {...composition.handlers}
        onKeyDown={composeEventHandlers(onKeyDown, (event) => {
          if (composition.isComposing(event)) return;
          if (event.key === "Escape") {
            // Don't let the native search input (or a parent dialog) handle it too.
            event.preventDefault();
            if (event.currentTarget.value !== "" && !readOnly) clear();
            else event.currentTarget.blur();
          } else if (event.key === "Enter") {
            fire(event.currentTarget.value);
          }
        })}
        onInput={composeEventHandlers(onInput, (event) => {
          const next = event.currentTarget.value;
          setTyped(next);
          if (!composition.isComposing(event)) schedule(next);
        })}
      />
      {loading && (
        <InputAddon aria-hidden>
          <InputSpinner className={cn("static", classNames?.spinner)} />
        </InputAddon>
      )}
      {showClear && (
        <InputAction
          aria-label={clearLabel}
          data-slot="search-input-clear"
          className={classNames?.clear}
          onClick={() => {
            clear();
            localRef.current?.focus();
          }}
        >
          <X aria-hidden />
        </InputAction>
      )}
      {shortcut && !hasValue && (
        <InputAddon aria-hidden className="pointer-coarse:hidden">
          <kbd
            data-slot="search-input-shortcut"
            className={cn(
              "rounded-sm border border-border bg-muted px-1.5 font-sans text-[0.6875rem] leading-5 text-muted-foreground",
              classNames?.shortcut,
            )}
          >
            {shortcutHint}
          </kbd>
        </InputAddon>
      )}
    </InputGroup>
  );
}
