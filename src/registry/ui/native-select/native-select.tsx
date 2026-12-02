import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useFieldControl, warnIfUnlabelled } from "@/lib/use-field";

export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/**
 * Box styles of the `<select>` (same field box as Input). Font size is 16px below `md` so iOS
 * doesn't zoom on focus. `appearance-none` + `pe-9` leave room for the custom chevron.
 */
export const nativeSelectVariants = cva(
  [
    "[--native-select-font-size:0.875rem]",
    "block w-full min-w-0 appearance-none rounded-md border border-input bg-background pe-9 text-base text-foreground shadow-xs md:text-(length:--native-select-font-size)",
    "transition-[border-color,box-shadow,background-color] duration-motion-fast ease-motion-out",
    "outline-none hover:border-ring/60 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-input",
    "aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive",
    // The placeholder option is the selected one: show it in the muted colour.
    "[&:has(option[data-placeholder]:checked)]:text-muted-foreground",
    "[&_option]:bg-popover [&_option]:text-popover-foreground",
  ],
  {
    variants: {
      size: {
        sm: "h-8 ps-2.5 [--native-select-font-size:0.8125rem]",
        md: "h-10 ps-3",
        lg: "h-12 ps-4 [--native-select-font-size:1rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type NativeSelectSize = NonNullable<VariantProps<typeof nativeSelectVariants>["size"]>;
export type NativeSelectSlot = "wrapper" | "select" | "icon";

/* -------------------------------------------------------------------------------------------------
 * NativeSelect
 * -----------------------------------------------------------------------------------------------*/

export type NativeSelectProps = Omit<React.ComponentProps<"select">, "size"> & {
  /** Default "md". (The native `size` attribute is replaced by this.) */
  size?: NativeSelectSize | null;
  /** Invalid state (also from the surrounding Field). */
  invalid?: boolean;
  /**
   * Text of the empty first option (`value=""`). When the select is `required` it is
   * `disabled` + `hidden`, so it shows while nothing is chosen but can't be picked again;
   * otherwise it stays selectable and acts as "clear". Ignored with `multiple`.
   */
  placeholder?: string;
  /** Replace the chevron. */
  icon?: React.ReactNode;
  /** Classes for the wrapper and the icon. `className` styles the `<select>` itself. */
  classNames?: SlotClassNames<"wrapper" | "icon">;
};

/**
 * A styled native `<select>`: the recommended default on mobile (OS pickers beat any custom
 * list) and for simple cases. `className` goes on the `<select>` (the visible box), the
 * wrapper only positions the chevron. `<option>` / `<optgroup>` children work as usual; the
 * ref points at the `<select>`, so FormData, `register()` from React Hook Form and label
 * clicks all work natively.
 */
export function NativeSelect({
  size,
  invalid: invalidProp,
  placeholder,
  icon,
  className,
  classNames,
  children,
  ref,
  onChange,
  value,
  defaultValue,
  ...rest
}: NativeSelectProps) {
  const selectRef = React.useRef<HTMLSelectElement>(null);
  const { field, props } = useFieldControl(rest);

  // Form-state binding (FormField): only when the consumer controls nothing themselves.
  const bound =
    field?.control && value === undefined && defaultValue === undefined && !onChange
      ? field.control
      : null;
  const mergedRef = useMergedRefs<HTMLSelectElement>(ref, selectRef, bound?.ref);

  React.useEffect(() => {
    warnIfUnlabelled(selectRef.current, "NativeSelect");
  }, []);

  const multiple = Boolean(props.multiple);
  const required = Boolean(props.required);
  const hasPlaceholder = placeholder !== undefined && !multiple;
  const invalid = Boolean(invalidProp ?? props["aria-invalid"]);

  // Show the placeholder option while nothing is chosen.
  const valueProps: Pick<React.ComponentProps<"select">, "value" | "defaultValue"> = bound
    ? {
        value: multiple
          ? toStringArray(bound.value)
          : bound.value == null
            ? ""
            : String(bound.value),
      }
    : value !== undefined
      ? { value }
      : defaultValue !== undefined
        ? { defaultValue }
        : hasPlaceholder
          ? { defaultValue: "" }
          : {};

  const handleChange = composeEventHandlers(
    onChange,
    (event: React.ChangeEvent<HTMLSelectElement>) => {
      if (!bound) return;
      bound.setValue(
        multiple
          ? Array.from(event.currentTarget.selectedOptions, (option) => option.value)
          : event.currentTarget.value,
      );
    },
  );

  return (
    <div
      data-slot="native-select-wrapper"
      className={cn("relative w-full min-w-0", classNames?.wrapper)}
    >
      <select
        {...props}
        {...valueProps}
        ref={mergedRef}
        data-slot="native-select"
        data-invalid={dataAttr(invalid)}
        data-disabled={dataAttr(Boolean(props.disabled))}
        aria-invalid={invalid || undefined}
        onChange={handleChange}
        className={cn(
          nativeSelectVariants({ size }),
          multiple && "h-auto min-h-20 py-1.5",
          className,
        )}
      >
        {hasPlaceholder ? (
          <option value="" data-placeholder="" disabled={required} hidden={required}>
            {placeholder}
          </option>
        ) : null}
        {children}
      </select>
      {multiple ? null : (
        <span
          data-slot="native-select-icon"
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0 end-3 flex items-center text-muted-foreground",
            classNames?.icon,
          )}
        >
          {icon ?? <ChevronDown className="size-4" />}
        </span>
      )}
    </div>
  );
}

function toStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}
