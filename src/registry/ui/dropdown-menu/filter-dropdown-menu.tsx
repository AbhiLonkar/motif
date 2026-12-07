import * as React from "react";
import { ChevronDown, ListFilter } from "lucide-react";
import { cn } from "@/lib/utils";
import { useControllableState } from "@/lib/use-controllable-state";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuEmpty,
  DropdownMenuItem,
  DropdownMenuSearch,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  type DropdownMenuContentProps,
  type DropdownMenuProps,
} from "./dropdown-menu";

export interface FilterOption {
  value: string;
  label: string;
  /** Number of matching records, shown on the end side. */
  count?: number;
  disabled?: boolean;
}

export type FilterDropdownMenuProps = DropdownMenuProps & {
  /** Trigger text, e.g. "Status". */
  label: string;
  options: readonly FilterOption[];
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  /** Show the filter box. Default: when there are more than 7 options. */
  searchable?: boolean;
  searchPlaceholder?: string;
  clearLabel?: string;
  triggerClassName?: string;
  /** Props for the portalled menu surface (e.g. a theme `className` from an outer scope). */
  contentProps?: Pick<DropdownMenuContentProps, "className" | "container">;
};

/**
 * Multi-select filter: checkbox items that keep the menu open, an optional filter box (↓ moves
 * into the list, typing on an item continues in the box, Esc clears it first), a count on the
 * trigger and a Clear item.
 */
export function FilterDropdownMenu({
  label,
  options,
  value: valueProp,
  defaultValue = [],
  onValueChange,
  searchable,
  searchPlaceholder = "Filter…",
  clearLabel = "Clear filters",
  triggerClassName,
  contentProps,
  ...props
}: FilterDropdownMenuProps) {
  const [value, setValue] = useControllableState<string[]>({
    value: valueProp,
    defaultValue,
    onChange: onValueChange,
  });
  const selected = new Set(value);
  const showSearch = searchable ?? options.length > 7;
  const toggle = (option: string, checked: boolean) => {
    const next = options
      .map((o) => o.value)
      .filter((v) => (v === option ? checked : selected.has(v)));
    setValue(next);
  };

  return (
    <DropdownMenu {...props}>
      <DropdownMenuTrigger
        className={cn("data-active:border-primary", triggerClassName)}
        data-active={value.length > 0 ? "" : undefined}
      >
        <ListFilter aria-hidden="true" />
        {label}
        {value.length > 0 ? (
          <span
            data-slot="filter-dropdown-menu-count"
            className="rounded-full bg-primary px-1.5 text-xs leading-5 text-primary-foreground tabular-nums"
          >
            <span aria-hidden="true">{value.length}</span>
            <span className="sr-only">{`, ${value.length} selected`}</span>
          </span>
        ) : null}
        <ChevronDown aria-hidden="true" className="text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        className={cn("[--menu-min-width:14rem]", contentProps?.className)}
        container={contentProps?.container}
        sheetTitle={label}
        header={
          showSearch ? (
            <DropdownMenuSearch
              data-slot="filter-dropdown-menu-search"
              placeholder={searchPlaceholder}
              aria-label={`Filter ${label.toLowerCase()} options`}
            />
          ) : undefined
        }
      >
        {options.map((option) => (
          <DropdownMenuCheckboxItem
            key={option.value}
            data-slot="filter-dropdown-menu-option"
            checked={selected.has(option.value)}
            onCheckedChange={(checked) => toggle(option.value, checked)}
            disabled={option.disabled}
            closeOnSelect={false}
            textValue={option.label}
            trailing={
              option.count !== undefined ? (
                <span className="ms-auto ps-3 text-xs text-muted-foreground tabular-nums">
                  {option.count}
                </span>
              ) : undefined
            }
          >
            {option.label}
          </DropdownMenuCheckboxItem>
        ))}
        {showSearch ? <DropdownMenuEmpty /> : null}
        {value.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              data-slot="filter-dropdown-menu-clear"
              closeOnSelect={false}
              onSelect={() => setValue([])}
              className="justify-center text-muted-foreground"
            >
              {clearLabel}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
