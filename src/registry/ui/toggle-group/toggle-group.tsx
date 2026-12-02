import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { RovingFocusProvider, useRovingFocus, useRovingFocusItem } from "@/lib/use-roving-focus";
import { useFieldControl } from "@/lib/use-field";

export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

export const toggleGroupVariants = cva(
  [
    "[--toggle-group-gap:0.25rem]",
    "inline-flex max-w-full gap-(--toggle-group-gap) data-[orientation=vertical]:flex-col",
  ],
  {
    variants: {
      variant: {
        /** A muted tray; the selected item is raised. */
        default:
          "rounded-lg bg-muted p-1 [--toggle-group-selected-bg:var(--color-background)] [--toggle-group-selected-fg:var(--color-foreground)]",
        /** Separate bordered items; the selected one is filled with the primary colour. */
        outline:
          "[--toggle-group-selected-bg:var(--color-primary)] [--toggle-group-selected-fg:var(--color-primary-foreground)]",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export const toggleGroupItemVariants = cva(
  [
    "relative isolate inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap text-muted-foreground select-none",
    "transition-[color,background-color,box-shadow] duration-motion-fast ease-motion-out",
    "outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:pointer-events-none disabled:opacity-50 aria-disabled:opacity-50",
    "data-selected:bg-(--toggle-group-selected-bg) data-selected:text-(--toggle-group-selected-fg)",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        default: "data-selected:shadow-sm",
        outline: "border border-input data-selected:border-transparent",
      },
      size: {
        sm: "h-7 min-w-7 px-2 text-xs",
        md: "h-9 min-w-9 px-3 text-sm",
        lg: "h-11 min-w-11 px-4 text-base",
      },
    },
    defaultVariants: { variant: "default", size: "md" },
  },
);

type GroupCva = VariantProps<typeof toggleGroupVariants>;
export type ToggleGroupVariant = NonNullable<GroupCva["variant"]>;
export type ToggleGroupSize = NonNullable<VariantProps<typeof toggleGroupItemVariants>["size"]>;
export type ToggleGroupSlot = "item";

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

interface ToggleGroupContextValue {
  type: "single" | "multiple";
  selected: readonly string[];
  select: (value: string) => void;
  disabled: boolean;
  variant: ToggleGroupVariant;
  size: ToggleGroupSize;
  classNames: SlotClassNames<ToggleGroupSlot> | undefined;
  indicator: React.ReactNode;
}

const ToggleGroupContext = React.createContext<ToggleGroupContextValue | null>(null);

function useToggleGroupContext() {
  const ctx = React.useContext(ToggleGroupContext);
  if (!ctx) throw new Error("ToggleGroupItem must be rendered inside <ToggleGroup>.");
  return ctx;
}

/* -------------------------------------------------------------------------------------------------
 * ToggleGroup
 * -----------------------------------------------------------------------------------------------*/

type ToggleGroupBaseProps = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "dir" | "onChange" | "role"
> & {
  /** Group-wide disabled (also from the surrounding Field). */
  disabled?: boolean;
  /** Layout and arrow keys. Default "horizontal". */
  orientation?: "horizontal" | "vertical";
  /** Text direction for ←/→. Default: read from the DOM. */
  dir?: "ltr" | "rtl";
  /** Wrap focus from last to first. Default true. */
  loop?: boolean;
  variant?: ToggleGroupVariant;
  size?: ToggleGroupSize;
  /** Submitted with the form: one hidden input per selected value. */
  name?: string;
  /** Rendered inside the selected item(s), e.g. a sliding highlight. */
  indicator?: React.ReactNode;
  classNames?: SlotClassNames<ToggleGroupSlot>;
};

export type SingleToggleGroupProps = ToggleGroupBaseProps & {
  /** Radio semantics: one value at most. Default. */
  type?: "single";
  /** `null` = controlled, nothing selected. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  /** Allow clicking the selected item to clear it (breaks strict radio behaviour). Default false. */
  deselectable?: boolean;
};

export type MultipleToggleGroupProps = ToggleGroupBaseProps & {
  /** Toggle buttons (`aria-pressed`): any number selected. */
  type: "multiple";
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
};

export type ToggleGroupProps = SingleToggleGroupProps | MultipleToggleGroupProps;

interface LooseProps extends ToggleGroupBaseProps {
  type?: "single" | "multiple";
  value?: string | string[] | null;
  defaultValue?: string | string[] | null;
  onValueChange?: (value: never) => void;
  deselectable?: boolean;
}

function toArray(value: string | string[] | null | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return [];
  return Array.isArray(value) ? value : [value];
}

/**
 * A set of toggle buttons.
 *
 * - `type="single"` (default): radio semantics (`role="radiogroup"` / `role="radio"`,
 *   `aria-checked`). Arrow keys move focus **and** select (APG radio group).
 * - `type="multiple"`: `role="group"` of buttons with `aria-pressed`. Arrow keys only move
 *   focus (toolbar-style); Space / Enter toggle.
 *
 * Roving tabindex (one tab stop), RTL-aware arrows, Home / End, disabled items skipped.
 * Selected values are submitted through hidden inputs (same `name`, one per value).
 */
export function ToggleGroup(props: ToggleGroupProps) {
  const {
    type = "single",
    value: valueProp,
    defaultValue,
    onValueChange,
    deselectable = false,
    disabled: disabledProp,
    orientation = "horizontal",
    dir,
    loop = true,
    variant = "default",
    size = "md",
    name,
    indicator,
    classNames,
    className,
    ref,
    onKeyDown,
    children,
    ...rest
  } = props as LooseProps;
  const multiple = type === "multiple";

  const { field, props: fieldProps } = useFieldControl({
    id: rest.id,
    name,
    disabled: disabledProp,
    "aria-describedby": rest["aria-describedby"],
    "aria-invalid": rest["aria-invalid"],
    "aria-errormessage": rest["aria-errormessage"],
    onFocus: rest.onFocus,
    onBlur: rest.onBlur,
  });
  // The group is not a labelable element: the Field label names it through aria-labelledby.
  const labelledBy =
    rest["aria-labelledby"] ?? (field && !rest["aria-label"] ? field.labelId : undefined);
  const disabled = Boolean(fieldProps.disabled);

  // Form-state binding (FormField) when nothing is controlled by the consumer.
  const bound =
    field?.control &&
    valueProp === undefined &&
    defaultValue === undefined &&
    onValueChange === undefined
      ? field.control
      : null;
  const mergedRef = useMergedRefs<HTMLDivElement>(ref, bound?.ref);

  const [selected, setSelected] = useControllableState<string[]>({
    value: bound
      ? (toArray(bound.value as string | string[] | null | undefined) ?? [])
      : toArray(valueProp),
    defaultValue: toArray(defaultValue) ?? [],
  });

  const emit = (next: string[]) => {
    if (bound) bound.setValue(multiple ? next : (next[0] ?? ""));
    setSelected(next);
    (onValueChange as ((v: string | string[] | null) => void) | undefined)?.(
      multiple ? next : (next[0] ?? null),
    );
  };

  const select = (itemValue: string) => {
    if (disabled) return;
    const has = selected.includes(itemValue);
    if (multiple) {
      emit(has ? selected.filter((v) => v !== itemValue) : [...selected, itemValue]);
    } else if (!has) {
      emit([itemValue]);
    } else if (deselectable) {
      emit([]);
    }
  };

  const roving = useRovingFocus({
    orientation,
    loop,
    dir,
    activeValue: selected[0] ?? null,
    // Radio group: selection follows focus.
    onNavigate: multiple ? undefined : select,
  });

  const ctx: ToggleGroupContextValue = {
    type: multiple ? "multiple" : "single",
    selected,
    select,
    disabled,
    variant,
    size,
    classNames,
    indicator,
  };

  const inputName = fieldProps.name;
  return (
    <div
      {...rest}
      id={fieldProps.id}
      aria-describedby={fieldProps["aria-describedby"]}
      aria-invalid={fieldProps["aria-invalid"]}
      aria-errormessage={fieldProps["aria-errormessage"]}
      onFocus={fieldProps.onFocus}
      ref={mergedRef}
      dir={dir}
      role={multiple ? "group" : "radiogroup"}
      aria-labelledby={labelledBy}
      aria-disabled={disabled || undefined}
      data-slot="toggle-group"
      data-orientation={orientation}
      data-type={multiple ? "multiple" : "single"}
      data-disabled={dataAttr(disabled)}
      data-invalid={dataAttr(Boolean(fieldProps["aria-invalid"]))}
      onKeyDown={composeEventHandlers(onKeyDown, roving.onKeyDown)}
      onBlur={composeEventHandlers(fieldProps.onBlur, roving.onBlur)}
      className={cn(toggleGroupVariants({ variant }), className)}
    >
      <RovingFocusProvider value={roving}>
        <ToggleGroupContext.Provider value={ctx}>{children}</ToggleGroupContext.Provider>
      </RovingFocusProvider>
      {inputName
        ? selected.map((v) => (
            <input key={v} type="hidden" name={inputName} value={v} disabled={disabled} />
          ))
        : null}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * ToggleGroupItem
 * -----------------------------------------------------------------------------------------------*/

type ToggleGroupItemBaseProps = Omit<
  React.ComponentProps<"button">,
  "value" | "type" | "role" | "aria-pressed" | "aria-checked"
> & {
  value: string;
};

export type ToggleGroupItemProps = ToggleGroupItemBaseProps &
  (
    | { iconOnly?: false }
    | {
        /** Icon-only items need an accessible name at the type level. */
        iconOnly: true;
        "aria-label": string;
      }
  );

/** One toggle button. `iconOnly` items must have an `aria-label`. */
export function ToggleGroupItem({
  value,
  disabled: disabledProp,
  iconOnly,
  className,
  ref,
  onClick,
  onFocus,
  children,
  ...props
}: ToggleGroupItemProps) {
  const group = useToggleGroupContext();
  const disabled = group.disabled || Boolean(disabledProp);
  const roving = useRovingFocusItem({ value, disabled });
  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, roving.ref);
  const selected = group.selected.includes(value);
  const single = group.type === "single";

  return (
    <button
      {...props}
      ref={mergedRef}
      type="button"
      role={single ? "radio" : undefined}
      aria-checked={single ? selected : undefined}
      aria-pressed={single ? undefined : selected}
      disabled={disabled}
      tabIndex={roving.tabIndex}
      data-slot="toggle-group-item"
      data-value={value}
      data-icon-only={dataAttr(iconOnly)}
      data-state={selected ? "selected" : "unselected"}
      data-selected={dataAttr(selected)}
      data-disabled={dataAttr(disabled)}
      onFocus={composeEventHandlers(onFocus, () => roving.onFocus?.())}
      onClick={composeEventHandlers(onClick, () => group.select(value))}
      className={cn(
        toggleGroupItemVariants({ variant: group.variant, size: group.size }),
        className,
        group.classNames?.item,
      )}
    >
      {selected ? group.indicator : null}
      {children}
    </button>
  );
}
