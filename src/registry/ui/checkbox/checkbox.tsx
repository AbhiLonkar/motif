import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, Minus } from "lucide-react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useFieldControl, warnIfUnlabelled } from "@/lib/use-field";

export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/** Size + shared defaults for the visual box. Variables: --checkbox-size / -radius / -color. */
export const checkboxVariants = cva(
  [
    "[--checkbox-color:var(--color-primary)]",
    "[--checkbox-radius:calc(var(--radius)-4px)]",
    "relative inline-flex size-(--checkbox-size) shrink-0",
  ],
  {
    variants: {
      size: {
        sm: "[--checkbox-size:1rem]",
        md: "[--checkbox-size:1.25rem]",
        lg: "[--checkbox-size:1.5rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type CheckboxSize = NonNullable<VariantProps<typeof checkboxVariants>["size"]>;
export type CheckedState = boolean | "indeterminate";
export type CheckboxState = "checked" | "unchecked" | "indeterminate";

/* -------------------------------------------------------------------------------------------------
 * Group context (created here so Checkbox can read it; the group lives in checkbox-group.tsx)
 * -----------------------------------------------------------------------------------------------*/

export interface CheckboxGroupItem {
  value: string;
  disabled: boolean;
}

export interface CheckboxGroupContextValue {
  name: string | undefined;
  value: readonly string[];
  toggle: (value: string, checked: boolean) => void;
  disabled: boolean;
  readOnly: boolean;
  required: boolean;
  invalid: boolean;
  size: CheckboxSize | undefined;
  register: (item: CheckboxGroupItem) => () => void;
  /** Called when a box was refused because `max` is reached. */
  refuse: () => void;
  atMax: boolean;
}

export const CheckboxGroupContext = React.createContext<CheckboxGroupContextValue | null>(null);

/* -------------------------------------------------------------------------------------------------
 * Checkbox
 * -----------------------------------------------------------------------------------------------*/

export type CheckboxSlot = "box" | "input" | "indicator" | "label" | "description";

export type CheckboxProps = Omit<
  React.ComponentProps<"input">,
  "type" | "size" | "checked" | "defaultChecked" | "value" | "className" | "style" | "children"
> & {
  /** Controlled state. `"indeterminate"` sets the DOM property and `aria-checked="mixed"`. */
  checked?: CheckedState;
  defaultChecked?: boolean;
  /** Fires with the new boolean state, in both modes, only on a real change. */
  onCheckedChange?: (checked: boolean) => void;
  /**
   * Submitted value (FormData). Inside a CheckboxGroup it is the item's value and the group
   * owns the checked state.
   */
  value?: string;
  /** Extra indeterminate flag for uncontrolled use (same as `checked="indeterminate"`). */
  indeterminate?: boolean;
  size?: CheckboxSize | null;
  invalid?: boolean;
  label?: React.ReactNode;
  description?: React.ReactNode;
  /** Replace the box content. Receives the current state. */
  icon?: (state: CheckboxState) => React.ReactNode;
  /** Skip Field / FormField wiring (used by "select all", which must not submit a value). */
  unbound?: boolean;
  className?: string;
  style?: React.CSSProperties;
  classNames?: SlotClassNames<CheckboxSlot>;
};

/**
 * A real `<input type="checkbox">` (native semantics, FormData, label click, React Hook Form
 * `register`) laid over a styled box. Works uncontrolled (`defaultChecked`), controlled
 * (`checked` + `onCheckedChange`), inside a Field, bound to a FormField, or inside a
 * CheckboxGroup (`value` + group state).
 */
export function Checkbox({
  checked: checkedProp,
  defaultChecked,
  onCheckedChange,
  value,
  indeterminate: indeterminateProp = false,
  size,
  invalid,
  label,
  description,
  icon,
  unbound = false,
  className,
  style,
  classNames,
  ref,
  onChange,
  onClick,
  ...rest
}: CheckboxProps) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const group = React.useContext(CheckboxGroupContext);
  const grouped = group !== null && value !== undefined && !unbound;
  const { field, props: fieldProps } = useFieldControl({
    ...rest,
    "aria-invalid": rest["aria-invalid"] ?? (invalid ? true : undefined),
  });
  // Inside a group the group (fieldset) carries the Field wiring: items keep their own ids.
  const standalone = grouped || unbound;
  const wired = standalone ? rest : fieldProps;
  const control = standalone ? null : (field?.control ?? null);
  const bound =
    control &&
    checkedProp === undefined &&
    defaultChecked === undefined &&
    onCheckedChange === undefined &&
    onChange === undefined
      ? control
      : null;

  const inputRef = React.useRef<HTMLInputElement>(null);
  const mergedRef = useMergedRefs<HTMLInputElement>(inputRef, ref, bound?.ref);

  const groupSettings = grouped ? group : null;
  const disabled = Boolean(wired.disabled) || (groupSettings?.disabled ?? false);
  const readOnly = Boolean(wired.readOnly) || (groupSettings?.readOnly ?? false);
  const required = groupSettings ? groupSettings.required : Boolean(wired.required);
  const isInvalid =
    wired["aria-invalid"] === true ||
    wired["aria-invalid"] === "true" ||
    (groupSettings?.invalid ?? false);
  const softDisabled = wired["aria-disabled"] === true || wired["aria-disabled"] === "true";

  const [internal, setInternal] = React.useState(defaultChecked ?? false);
  const controlledValue: CheckedState | undefined =
    groupSettings && value !== undefined
      ? groupSettings.value.includes(value)
      : bound
        ? Boolean(bound.value)
        : checkedProp;
  const isControlled = controlledValue !== undefined;
  const checkedBool = isControlled ? controlledValue === true : internal;
  const indeterminate = controlledValue === "indeterminate" || indeterminateProp;
  const state: CheckboxState = indeterminate
    ? "indeterminate"
    : checkedBool
      ? "checked"
      : "unchecked";

  // The indeterminate DOM property has no attribute: set it after every render so a native
  // click (which clears it) never leaves the box out of sync with the props.
  React.useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = indeterminate;
  });

  const register = groupSettings?.register;
  React.useEffect(() => {
    if (!register || value === undefined) return;
    return register({ value, disabled });
  }, [register, value, disabled]);

  React.useEffect(() => {
    warnIfUnlabelled(inputRef.current, "Checkbox");
  }, []);

  const handleClick = (event: React.MouseEvent<HTMLInputElement>) => {
    const atMaxRefusal = Boolean(groupSettings && groupSettings.atMax && !checkedBool);
    if (!softDisabled && !readOnly && !atMaxRefusal) return;
    event.preventDefault();
    // Some DOMs (and React's controlled restore) disagree about who restores a cancelled
    // click: put the DOM back to the rendered state once the event has finished.
    const input = event.currentTarget;
    queueMicrotask(() => {
      input.checked = checkedBool;
    });
    if (atMaxRefusal && !softDisabled && !readOnly) groupSettings?.refuse();
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const next = event.target.checked;
    // React fires onChange from the same click, before our onClick can cancel it.
    if (softDisabled || readOnly) return;
    if (groupSettings && groupSettings.atMax && next && !checkedBool) return;
    if (groupSettings && value !== undefined) {
      groupSettings.toggle(value, next);
    } else if (bound) {
      bound.setValue(next);
    } else if (!isControlled) {
      setInternal(next);
    }
    onCheckedChange?.(next);
  };

  const { name: ownName, id, onFocus, onBlur, ...inputRest } = wired;
  const name = groupSettings?.name ?? ownName;
  const resolvedSize = size ?? groupSettings?.size ?? undefined;
  const hasText = label !== undefined && label !== null && label !== false;
  const hasDescription = description !== undefined && description !== null && description !== false;
  const Root = hasText || hasDescription ? "label" : "span";

  const rendered = icon ? (
    icon(state)
  ) : (
    <>
      <Check
        aria-hidden
        strokeWidth={3}
        className={cn(
          "absolute size-[70%] transition-[opacity,scale] duration-motion-fast ease-motion-out",
          state === "checked" ? "scale-100 opacity-100" : "scale-50 opacity-0",
          reduceMotion && "transition-none",
        )}
      />
      <Minus
        aria-hidden
        strokeWidth={3}
        className={cn(
          "absolute size-[70%] transition-[opacity,scale] duration-motion-fast ease-motion-out",
          state === "indeterminate" ? "scale-100 opacity-100" : "scale-50 opacity-0",
          reduceMotion && "transition-none",
        )}
      />
    </>
  );

  return (
    <Root
      data-slot="checkbox"
      data-state={state}
      data-disabled={dataAttr(disabled)}
      data-invalid={dataAttr(isInvalid)}
      data-readonly={dataAttr(readOnly)}
      data-checked={dataAttr(state === "checked")}
      className={cn(
        "inline-flex max-w-full items-start gap-2.5 text-sm",
        (hasText || hasDescription) && "cursor-pointer",
        "data-disabled:cursor-not-allowed data-disabled:opacity-60",
        className,
      )}
      style={style}
    >
      <span
        data-slot="checkbox-box"
        className={cn(
          checkboxVariants({ size: resolvedSize }),
          hasText && "mt-px",
          classNames?.box,
        )}
      >
        <input
          {...inputRest}
          ref={mergedRef}
          id={id}
          name={name}
          type="checkbox"
          data-slot="checkbox-input"
          value={value}
          readOnly={undefined}
          required={required || undefined}
          disabled={disabled || undefined}
          aria-checked={indeterminate ? "mixed" : undefined}
          aria-readonly={readOnly || undefined}
          aria-invalid={isInvalid ? true : undefined}
          checked={isControlled ? checkedBool : undefined}
          defaultChecked={isControlled ? undefined : defaultChecked}
          onFocus={onFocus}
          onBlur={onBlur}
          onClick={composeEventHandlers(onClick, handleClick)}
          onChange={composeEventHandlers(onChange, handleChange)}
          className={cn(
            "peer absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none rounded-(--checkbox-radius) opacity-0 disabled:cursor-not-allowed",
            classNames?.input,
          )}
        />
        <span
          data-slot="checkbox-indicator"
          aria-hidden
          className={cn(
            "pointer-events-none relative flex size-full items-center justify-center rounded-(--checkbox-radius) border border-input bg-background text-primary-foreground shadow-xs",
            "transition-[border-color,background-color,box-shadow] duration-motion-fast ease-motion-out",
            "peer-hover:border-ring/60 peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background",
            "peer-checked:border-(--checkbox-color) peer-checked:bg-(--checkbox-color)",
            "peer-indeterminate:border-(--checkbox-color) peer-indeterminate:bg-(--checkbox-color)",
            "peer-aria-invalid:border-destructive peer-aria-invalid:peer-checked:bg-destructive peer-aria-invalid:peer-focus-visible:ring-destructive",
            "peer-disabled:hover:border-input",
            reduceMotion && "transition-none",
            classNames?.indicator,
          )}
        >
          {rendered}
        </span>
      </span>
      {(hasText || hasDescription) && (
        <span className="grid min-w-0 gap-0.5">
          {hasText && (
            <span
              data-slot="checkbox-label"
              className={cn("leading-snug font-medium text-foreground", classNames?.label)}
            >
              {label}
            </span>
          )}
          {hasDescription && (
            <span
              data-slot="checkbox-description"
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
