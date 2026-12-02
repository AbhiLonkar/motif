import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { joinIds, useFieldContext } from "@/lib/use-field";

export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/** Size + defaults for the round control. Variables: --radio-size / --radio-color. */
export const radioVariants = cva(
  ["[--radio-color:var(--color-primary)]", "relative inline-flex size-(--radio-size) shrink-0"],
  {
    variants: {
      size: {
        sm: "[--radio-size:1rem]",
        md: "[--radio-size:1.25rem]",
        lg: "[--radio-size:1.5rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type RadioSize = NonNullable<VariantProps<typeof radioVariants>["size"]>;
export type RadioOrientation = "vertical" | "horizontal";

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

export interface RadioGroupContextValue {
  name: string;
  /** Current value (controlled value, or the mirror of the native state when uncontrolled). */
  value: string | null;
  controlled: boolean;
  defaultValue: string | null;
  select: (value: string) => void;
  disabled: boolean;
  readOnly: boolean;
  required: boolean;
  invalid: boolean;
  size: RadioSize | undefined;
}

export const RadioGroupContext = React.createContext<RadioGroupContextValue | null>(null);

/** The surrounding RadioGroup state, or null for a standalone item. */
export function useRadioGroupContext() {
  return React.useContext(RadioGroupContext);
}

/* -------------------------------------------------------------------------------------------------
 * Keyboard helper
 * -----------------------------------------------------------------------------------------------*/

/**
 * Which radio an arrow key moves to, among the enabled radios in DOM order. ↓ / → move forward,
 * ↑ / ← backward; ←/→ are swapped in RTL. Wraps around. Returns -1 for other keys.
 */
export function getRadioTargetIndex(
  key: string,
  current: number,
  count: number,
  dir: "ltr" | "rtl",
): number {
  if (count === 0 || current < 0) return -1;
  let step = 0;
  if (key === "ArrowDown") step = 1;
  else if (key === "ArrowUp") step = -1;
  else if (key === "ArrowRight") step = dir === "rtl" ? -1 : 1;
  else if (key === "ArrowLeft") step = dir === "rtl" ? 1 : -1;
  if (step === 0) return -1;
  return (current + step + count) % count;
}

/* -------------------------------------------------------------------------------------------------
 * RadioGroup
 * -----------------------------------------------------------------------------------------------*/

export type RadioGroupSlot = "item" | "label" | "description";

export type RadioGroupProps = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "value" | "onChange" | "dir"
> & {
  /** Selected item value (controlled). `null` means "controlled, nothing selected". */
  value?: string | null;
  defaultValue?: string | null;
  /** Fires with the new value in both modes, only on a real change. */
  onValueChange?: (value: string) => void;
  /** Shared `name` of the native radios (generated when omitted, so groups never merge). */
  name?: string;
  orientation?: RadioOrientation;
  /** Text direction for ←/→. Default: read from the DOM. */
  dir?: "ltr" | "rtl";
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  invalid?: boolean;
  size?: RadioSize;
};

/**
 * APG "Radio Group" with **native** `<input type="radio">` items sharing one `name`. Native
 * inputs give FormData, the browser's `required` validation, one tab stop (the checked radio),
 * label clicks and React Hook Form `register()` for free; we only add a keydown handler that
 * makes arrow keys identical everywhere (vertical and horizontal arrows both work, ←/→ flip
 * in RTL, disabled items are skipped, focus wraps) and keeps a mirrored value for styling.
 */
export function RadioGroup({
  value: valueProp,
  defaultValue = null,
  onValueChange,
  name: nameProp,
  orientation = "vertical",
  dir,
  disabled: disabledProp,
  readOnly = false,
  required: requiredProp,
  invalid: invalidProp,
  size,
  className,
  children,
  onKeyDown,
  ref,
  ...rest
}: RadioGroupProps) {
  const field = useFieldContext();
  const generatedName = React.useId();
  const control = field?.control ?? null;
  const bound =
    control && valueProp === undefined && defaultValue === null && onValueChange === undefined
      ? control
      : null;
  const name = nameProp ?? control?.name ?? generatedName;

  const boundValue = bound ? (typeof bound.value === "string" ? bound.value : null) : undefined;
  const [value, setValue] = useControllableState<string | null>({
    value: bound ? boundValue : valueProp,
    defaultValue,
    onChange: (next) => {
      if (next === null) return;
      if (bound) bound.setValue(next);
      onValueChange?.(next);
    },
  });

  const disabled = disabledProp ?? field?.disabled ?? false;
  const required = requiredProp ?? field?.required ?? false;
  const invalid = invalidProp ?? field?.invalid ?? false;
  const controlled = valueProp !== undefined || bound !== null;

  const rootRef = React.useRef<HTMLDivElement>(null);
  const mergedRef = useMergedRefs<HTMLDivElement>(rootRef, ref);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const root = event.currentTarget;
    const target = event.target;
    if (!(target instanceof HTMLInputElement) || target.type !== "radio") return;
    const radios = [...root.querySelectorAll<HTMLInputElement>("input[type=radio]")].filter(
      (r) => !r.disabled,
    );
    const direction = dir ?? (getComputedStyle(root).direction === "rtl" ? "rtl" : "ltr");
    const next = getRadioTargetIndex(event.key, radios.indexOf(target), radios.length, direction);
    if (next === -1) return;
    // We do the move ourselves: native arrow behaviour differs per browser / direction.
    event.preventDefault();
    const radio = radios[next];
    if (!radio || radio === target) return;
    radio.focus();
    if (!readOnly && radio.getAttribute("aria-disabled") !== "true") radio.click();
  };

  const context = React.useMemo<RadioGroupContextValue>(
    () => ({
      name,
      value,
      controlled,
      defaultValue,
      select: (next) => setValue(next),
      disabled,
      readOnly,
      required,
      invalid,
      size,
    }),
    // setValue changes identity with state; the context must follow the value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [name, value, controlled, defaultValue, setValue, disabled, readOnly, required, invalid, size],
  );

  return (
    <RadioGroupContext.Provider value={context}>
      <div
        {...rest}
        ref={mergedRef}
        id={rest.id ?? field?.controlId}
        role="radiogroup"
        data-slot="radio-group"
        data-orientation={orientation}
        data-disabled={dataAttr(disabled)}
        data-invalid={dataAttr(invalid)}
        aria-labelledby={rest["aria-labelledby"] ?? field?.labelId}
        aria-describedby={joinIds(rest["aria-describedby"], field?.describedBy)}
        aria-errormessage={
          invalid && field?.hasError ? (rest["aria-errormessage"] ?? field.errorId) : undefined
        }
        aria-invalid={invalid || undefined}
        aria-required={required || undefined}
        aria-readonly={readOnly || undefined}
        aria-disabled={disabled || undefined}
        onKeyDown={composeEventHandlers(onKeyDown, handleKeyDown)}
        onBlur={composeEventHandlers(rest.onBlur, (event) => {
          const next = event.relatedTarget;
          if (next instanceof Node && event.currentTarget.contains(next)) return;
          field?.markTouched();
          bound?.onBlur();
        })}
        className={cn(
          "flex gap-x-6 gap-y-2.5",
          orientation === "vertical" ? "flex-col" : "flex-row flex-wrap",
          className,
        )}
      >
        {children}
      </div>
    </RadioGroupContext.Provider>
  );
}

/* -------------------------------------------------------------------------------------------------
 * RadioGroupItem
 * -----------------------------------------------------------------------------------------------*/

export type RadioGroupItemProps = Omit<
  React.ComponentProps<"input">,
  "type" | "size" | "checked" | "defaultChecked" | "value" | "className" | "style" | "children"
> & {
  /** Submitted value, and the group's value when selected. */
  value: string;
  /** Used outside a RadioGroup only. */
  checked?: boolean;
  defaultChecked?: boolean;
  size?: RadioSize | null;
  label?: React.ReactNode;
  description?: React.ReactNode;
  /** Replace the dot. Receives whether this item is selected. */
  icon?: (state: { checked: boolean }) => React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  classNames?: SlotClassNames<"box" | "input" | "indicator" | RadioGroupSlot>;
};

/**
 * One native radio in a RadioGroup (or on its own with `checked` / `name`). The `ref`, `name`,
 * `onChange` and `onBlur` of React Hook Form's `register()` can be spread on it.
 */
export function RadioGroupItem({
  value,
  checked: checkedProp,
  defaultChecked,
  size,
  label,
  description,
  icon,
  className,
  style,
  classNames,
  onChange,
  onClick,
  ...rest
}: RadioGroupItemProps) {
  const group = useRadioGroupContext();
  const disabled = Boolean(rest.disabled) || (group?.disabled ?? false);
  const softDisabled = rest["aria-disabled"] === true || rest["aria-disabled"] === "true";
  const readOnly = group?.readOnly ?? false;
  const invalid =
    rest["aria-invalid"] === true || rest["aria-invalid"] === "true" || (group?.invalid ?? false);
  const required = group ? group.required : Boolean(rest.required);

  const checked = group ? group.value === value : (checkedProp ?? defaultChecked ?? false);
  const controlledDom = group ? group.controlled : checkedProp !== undefined;

  const handleClick = (event: React.MouseEvent<HTMLInputElement>) => {
    if (!softDisabled && !readOnly) return;
    event.preventDefault();
    const input = event.currentTarget;
    // Restore the whole native group (the click also unchecked the previous radio).
    queueMicrotask(() => {
      const scope = input.closest("[role=radiogroup]") ?? input.form ?? document;
      for (const radio of scope.querySelectorAll<HTMLInputElement>("input[type=radio]")) {
        if (radio.name !== input.name) continue;
        radio.checked = group ? group.value === radio.value : radio === input && checked;
      }
    });
  };

  const handleChange = () => {
    if (softDisabled || readOnly) return;
    group?.select(value);
  };

  const resolvedSize = size ?? group?.size ?? undefined;
  const hasText = label !== undefined && label !== null && label !== false;
  const hasDescription = description !== undefined && description !== null && description !== false;
  const Root = hasText || hasDescription ? "label" : "span";

  return (
    <Root
      data-slot="radio-group-item"
      data-state={checked ? "checked" : "unchecked"}
      data-disabled={dataAttr(disabled)}
      data-invalid={dataAttr(invalid)}
      className={cn(
        "inline-flex max-w-full items-start gap-2.5 text-sm",
        (hasText || hasDescription) && "cursor-pointer",
        "data-disabled:cursor-not-allowed data-disabled:opacity-60",
        className,
        classNames?.item,
      )}
      style={style}
    >
      <span
        data-slot="radio-group-box"
        className={cn(radioVariants({ size: resolvedSize }), hasText && "mt-px", classNames?.box)}
      >
        <input
          {...rest}
          type="radio"
          data-slot="radio-group-input"
          name={rest.name ?? group?.name}
          value={value}
          required={required || undefined}
          disabled={disabled || undefined}
          aria-invalid={invalid ? true : undefined}
          checked={controlledDom ? checked : undefined}
          defaultChecked={
            controlledDom ? undefined : group ? group.defaultValue === value : defaultChecked
          }
          onClick={composeEventHandlers(onClick, handleClick)}
          onChange={composeEventHandlers(onChange, handleChange)}
          className={cn(
            "peer absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none rounded-full opacity-0 disabled:cursor-not-allowed",
            classNames?.input,
          )}
        />
        <span
          data-slot="radio-group-indicator"
          aria-hidden
          className={cn(
            "pointer-events-none flex size-full items-center justify-center rounded-full border border-input bg-background shadow-xs",
            "transition-[border-color,box-shadow] duration-motion-fast ease-motion-out",
            "peer-hover:border-ring/60 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background",
            "peer-checked:border-(--radio-color) peer-checked:*:scale-100",
            "peer-aria-invalid:border-destructive peer-aria-invalid:peer-focus-visible:ring-destructive",
            "peer-disabled:hover:border-input motion-reduce:transition-none",
            classNames?.indicator,
          )}
        >
          {icon ? (
            icon({ checked })
          ) : (
            // CSS-driven (peer-checked), so it stays right even when the DOM is changed
            // from outside (form reset, RHF setValue).
            <span
              data-slot="radio-group-dot"
              className="size-[50%] scale-0 rounded-full bg-(--radio-color) transition-transform duration-motion-fast ease-motion-out motion-reduce:transition-none"
            />
          )}
        </span>
      </span>
      {(hasText || hasDescription) && (
        <span className="grid min-w-0 gap-0.5">
          {hasText && (
            <span
              data-slot="radio-group-label"
              className={cn("leading-snug font-medium text-foreground", classNames?.label)}
            >
              {label}
            </span>
          )}
          {hasDescription && (
            <span
              data-slot="radio-group-description"
              className={cn("text-muted-foreground", classNames?.description)}
            >
              {description}
            </span>
          )}
        </span>
      )}
    </Root>
  );
}
