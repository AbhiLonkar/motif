import * as React from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { dataAttr } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { FloatingPanel } from "@/lib/floating";
import { useFieldContext, useFieldControl } from "@/lib/use-field";
import { rankItems, type FilterMode } from "@/lib/filter";
import { Highlight } from "@/lib/highlight";
import {
  useListNavigation,
  usePointerMoveHighlight,
  useResultAnnouncement,
} from "@/lib/use-list-navigation";

export interface SearchableSelectOption<T> {
  value: T;
  label: string;
  keywords?: readonly string[];
  disabled?: boolean;
  group?: string;
}

export type SearchableSelectProps<T> = {
  options: readonly SearchableSelectOption<T>[];
  value?: T | null;
  defaultValue?: T | null;
  onValueChange?: (value: T | null) => void;
  getKey?: (value: T) => string;
  placeholder?: React.ReactNode;
  searchPlaceholder?: string;
  emptyMessage?: React.ReactNode;
  filterMode?: FilterMode;
  name?: string;
  disabled?: boolean;
  required?: boolean;
  invalid?: boolean;
  className?: string;
  contentClassName?: string;
  dir?: "ltr" | "rtl";
  /** Accessible name when there is no surrounding Field / label. */
  "aria-label"?: string;
};

/**
 * A select whose search box lives INSIDE the popover, with a button trigger (shadcn's
 * "combobox" pattern).
 *
 * ARIA note — this is why it isn't just `<Combobox>`: the trigger is a plain
 * `aria-haspopup="dialog"` button, and the `role="combobox"` lives on the search input
 * inside the panel. Putting `role="combobox"` on the trigger as well would claim the
 * trigger owns the listbox while focus is actually in the search field, which breaks
 * activedescendant. Focus moves into the search input on open and returns to the trigger
 * on close.
 */
export function SearchableSelect<T = string>({
  options,
  value,
  defaultValue,
  onValueChange,
  getKey,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyMessage = "No results",
  filterMode = "contains",
  name,
  disabled: disabledProp,
  required: requiredProp,
  invalid: invalidProp,
  className,
  contentClassName,
  dir,
  "aria-label": ariaLabel,
}: SearchableSelectProps<T>) {
  const field = useFieldContext();
  const baseId = React.useId();
  const listId = `${baseId}-list`;
  const reduceMotion = useReducedMotionConfig();

  const disabled = disabledProp ?? field?.disabled ?? false;
  const required = requiredProp ?? field?.required ?? false;
  const invalid = invalidProp ?? field?.invalid ?? false;

  const keyOf = React.useCallback(
    (item: T | null): string => {
      if (item === null || item === undefined) return "";
      if (getKey) return getKey(item);
      return typeof item === "string" ? item : String(item);
    },
    [getKey],
  );

  const [selected, setSelected] = useControllableState<T | null>({
    value,
    defaultValue: defaultValue ?? null,
    onChange: onValueChange,
  });

  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [triggerEl, setTriggerEl] = React.useState<HTMLButtonElement | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  const selectedKey = keyOf(selected);
  const selectedOption = options.find((option) => keyOf(option.value) === selectedKey);

  const ranked = React.useMemo(
    () =>
      rankItems(options, query, (option) => ({ label: option.label, keywords: option.keywords }), {
        mode: filterMode,
        preserveOrder: query.trim() === "",
      }),
    [options, query, filterMode],
  );

  const rows = React.useMemo(
    () =>
      ranked.map((entry, index) => ({
        key: keyOf(entry.item.value),
        id: `${baseId}-option-${index}`,
        option: entry.item,
        ranges: entry.ranges,
        disabled: entry.item.disabled ?? false,
      })),
    [ranked, keyOf, baseId],
  );

  const nav = useListNavigation({ items: rows, loop: true, fallback: "first" });
  const pointerProps = usePointerMoveHighlight(nav.highlightFromPointer);
  const activeRow = rows.find((row) => row.key === nav.activeKey);
  const announcement = useResultAnnouncement({ count: rows.length, enabled: open });

  const { props: fieldProps } = useFieldControl({
    disabled,
    required: required || undefined,
  } as { disabled?: boolean; required?: boolean });

  const choose = (option: SearchableSelectOption<T>) => {
    if (option.disabled) return;
    setSelected(option.value);
    setOpen(false);
    setQuery("");
    triggerEl?.focus();
  };

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (nav.onKeyDown(event)) {
      event.preventDefault();
      return;
    }
    switch (event.key) {
      case "Enter":
        if (activeRow) {
          event.preventDefault();
          choose(activeRow.option);
        }
        return;
      case "Escape":
        event.preventDefault();
        setOpen(false);
        setQuery("");
        triggerEl?.focus();
        return;
      case "Tab":
        setOpen(false);
        setQuery("");
        return;
      default:
        break;
    }
  };

  // Group consecutive rows under their heading.
  const segments: { label: string | undefined; id: string; rows: typeof rows }[] = [];
  for (const row of rows) {
    const label = row.option.group;
    const last = segments[segments.length - 1];
    if (last && last.label === label) last.rows.push(row);
    else segments.push({ label, id: `${listId}-group-${segments.length}`, rows: [row] });
  }

  return (
    <>
      <button
        {...(fieldProps as React.ComponentProps<"button">)}
        ref={setTriggerEl}
        type="button"
        data-slot="searchable-select-trigger"
        data-state={open ? "open" : "closed"}
        data-placeholder={dataAttr(!selectedOption)}
        data-invalid={dataAttr(invalid)}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${baseId}-panel` : undefined}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        onClick={() => setOpen((previous) => !previous)}
        className={cn(
          "flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 text-start text-base shadow-xs md:text-sm",
          "transition-[border-color,box-shadow] duration-motion-fast ease-motion-out",
          "outline-none hover:border-ring/60 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "disabled:cursor-not-allowed disabled:opacity-50",
          "data-invalid:border-destructive",
          className,
        )}
      >
        <span
          data-slot="searchable-select-value"
          className={cn("min-w-0 flex-1 truncate", !selectedOption && "text-muted-foreground")}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform duration-motion-fast ease-motion-out",
            open && "rotate-180",
            reduceMotion && "transition-none",
          )}
        />
      </button>

      {name !== undefined ? (
        <input
          type="hidden"
          name={name}
          value={selectedKey}
          disabled={disabled}
          data-slot="searchable-select-input"
        />
      ) : null}

      <FloatingPanel
        open={open}
        anchor={triggerEl}
        side="bottom"
        align="start"
        matchTriggerWidth
        dir={dir}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery("");
        }}
      >
        <div
          id={`${baseId}-panel`}
          role="dialog"
          aria-label={ariaLabel ?? "Search options"}
          data-slot="searchable-select-content"
          className={cn(
            "[--searchable-select-max-height:18rem]",
            "flex min-w-(--floating-trigger-width) flex-col overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-md",
            contentClassName,
          )}
        >
          <div className="flex items-center gap-2 border-b border-border px-2.5">
            <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <input
              ref={(node) => {
                inputRef.current = node;
                // Focus the search box as soon as the panel is positioned.
                node?.focus();
              }}
              type="text"
              role="combobox"
              data-slot="searchable-select-search"
              autoComplete="off"
              spellCheck={false}
              value={query}
              placeholder={searchPlaceholder}
              aria-expanded
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={activeRow?.id}
              aria-label={searchPlaceholder}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onInputKeyDown}
              className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground md:text-sm"
            />
          </div>

          <div
            id={listId}
            role="listbox"
            data-slot="searchable-select-list"
            aria-label={ariaLabel ?? "Options"}
            className="max-h-[min(var(--searchable-select-max-height),var(--floating-available-height,var(--searchable-select-max-height)))] overflow-y-auto overscroll-contain p-1"
          >
            {rows.length === 0 ? (
              <div
                role="presentation"
                data-slot="searchable-select-empty"
                className="flex min-h-10 items-center px-3 py-2 text-sm text-muted-foreground"
              >
                {emptyMessage}
              </div>
            ) : (
              segments.map((segment) => {
                const items = segment.rows.map((row) => {
                  const isSelected = row.key === selectedKey;
                  const isActive = row.key === nav.activeKey;
                  return (
                    <div
                      key={row.key}
                      {...pointerProps(row.key)}
                      id={row.id}
                      role="option"
                      data-slot="searchable-select-item"
                      data-state={isSelected ? "selected" : "unselected"}
                      data-active={dataAttr(isActive)}
                      data-disabled={dataAttr(row.disabled)}
                      aria-selected={isSelected}
                      aria-disabled={row.disabled || undefined}
                      onClick={() => choose(row.option)}
                      className={cn(
                        "relative flex min-h-9 cursor-default items-center gap-2 rounded-sm py-1.5 ps-8 pe-2 text-sm outline-none select-none",
                        "data-active:bg-accent data-active:text-accent-foreground",
                        "data-disabled:pointer-events-none data-disabled:opacity-50",
                        "data-[state=selected]:font-medium",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute start-2 flex size-4 items-center justify-center"
                      >
                        {isSelected ? <Check className="size-4" /> : null}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        <Highlight text={row.option.label} ranges={row.ranges} />
                      </span>
                    </div>
                  );
                });
                return segment.label === undefined ? (
                  <React.Fragment key={segment.id}>{items}</React.Fragment>
                ) : (
                  <div
                    key={segment.id}
                    role="group"
                    aria-labelledby={segment.id}
                    data-slot="searchable-select-group"
                  >
                    <div
                      id={segment.id}
                      className="px-2 py-1.5 text-xs font-medium text-muted-foreground"
                    >
                      {segment.label}
                    </div>
                    {items}
                  </div>
                );
              })
            )}
          </div>

          <div role="status" aria-live="polite" className="sr-only">
            {announcement}
          </div>
        </div>
      </FloatingPanel>
    </>
  );
}
