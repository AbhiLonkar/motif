import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useFieldControl, warnIfUnlabelled } from "@/lib/use-field";

export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
export { useFieldControl, useFieldContext } from "@/lib/use-field";

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/**
 * Field box styles shared by every text input (Input, Textarea, InputGroup…).
 * Font size is 16px below `md` (iOS doesn't zoom on focus) and `--input-font-size` above.
 */
export const inputVariants = cva(
  [
    "[--input-font-size:0.875rem]",
    "flex w-full min-w-0 rounded-md border border-input bg-background text-base text-foreground shadow-xs md:text-(length:--input-font-size)",
    "selection:bg-primary/25 placeholder:text-muted-foreground",
    "transition-[border-color,box-shadow,background-color] duration-motion-fast ease-motion-out",
    "outline-none hover:border-ring/60 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-input",
    "read-only:bg-muted/50 read-only:focus-visible:ring-offset-0",
    "aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive",
    "data-valid:border-success",
    // Autofill: keep our tokens (no yellow / blue boxes, readable in dark mode).
    "autofill:[caret-color:var(--color-foreground)] autofill:shadow-[inset_0_0_0_1000px_var(--color-background)] autofill:[-webkit-text-fill-color:var(--color-foreground)]",
    "file:border-0 file:bg-transparent file:text-sm file:font-medium",
  ],
  {
    variants: {
      size: {
        sm: "h-8 px-2.5 [--input-font-size:0.8125rem]",
        md: "h-10 px-3",
        lg: "h-12 px-4 [--input-font-size:1rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

type InputCva = VariantProps<typeof inputVariants>;
export type InputSize = NonNullable<InputCva["size"]>;

/* -------------------------------------------------------------------------------------------------
 * Defaults per type
 * -----------------------------------------------------------------------------------------------*/

type InputDefaults = Pick<
  React.ComponentProps<"input">,
  "autoComplete" | "inputMode" | "enterKeyHint" | "spellCheck" | "autoCapitalize" | "autoCorrect"
>;

/** Sensible keyboard / autofill defaults per input type. Every value can be overridden. */
export function getInputDefaults(type: string | undefined): InputDefaults {
  switch (type) {
    case "email":
      return {
        autoComplete: "email",
        inputMode: "email",
        spellCheck: false,
        autoCapitalize: "none",
        autoCorrect: "off",
      };
    case "tel":
      return { autoComplete: "tel", inputMode: "tel" };
    case "url":
      return {
        autoComplete: "url",
        inputMode: "url",
        spellCheck: false,
        autoCapitalize: "none",
        autoCorrect: "off",
      };
    case "search":
      return { inputMode: "search", enterKeyHint: "search", autoComplete: "off" };
    case "password":
      return {
        autoComplete: "current-password",
        spellCheck: false,
        autoCapitalize: "none",
        autoCorrect: "off",
      };
    default:
      return {};
  }
}

/* -------------------------------------------------------------------------------------------------
 * IME composition
 * -----------------------------------------------------------------------------------------------*/

/**
 * Tracks IME composition (Chinese / Japanese / Korean input). Masks, number parsing, OTP and
 * debounced logic must skip work while `isComposing()` is true and run on `compositionend`.
 */
export function useComposition({
  onCompositionStart,
  onCompositionEnd,
}: {
  onCompositionStart?: React.CompositionEventHandler<HTMLElement>;
  onCompositionEnd?: React.CompositionEventHandler<HTMLElement>;
} = {}) {
  const composingRef = React.useRef(false);
  return {
    isComposing: (event?: { nativeEvent?: unknown }) =>
      composingRef.current ||
      Boolean((event?.nativeEvent as { isComposing?: boolean } | undefined)?.isComposing),
    handlers: {
      onCompositionStart: (event: React.CompositionEvent<HTMLElement>) => {
        composingRef.current = true;
        onCompositionStart?.(event);
      },
      onCompositionEnd: (event: React.CompositionEvent<HTMLElement>) => {
        composingRef.current = false;
        onCompositionEnd?.(event);
      },
    },
  } as const;
}

/* -------------------------------------------------------------------------------------------------
 * Input
 * -----------------------------------------------------------------------------------------------*/

export type InputProps = Omit<React.ComponentProps<"input">, "size"> & {
  /** Default "md". (The native `size` attribute is replaced by this.) */
  size?: InputSize | null;
  /** Invalid state (also from the surrounding Field). */
  invalid?: boolean;
  /** Success state (also from the surrounding Field). */
  valid?: boolean;
  /** Async validation running: inline spinner + `aria-busy` (also from the Field). */
  validating?: boolean;
  /** Class names for `root` (the wrapper) and `spinner`. `className` goes on the `<input>`. */
  classNames?: SlotClassNames<"root" | "spinner">;
};

/**
 * Text input. A real `<input>` (the `ref` points at it), so it works uncontrolled in a
 * `<form>` (FormData), controlled (`value` + `onChange`), and with React Hook Form
 * (`{...register("email")}` passes name / onChange / onBlur / ref straight through).
 *
 * - Inside a `<Field>` it is wired automatically (id, describedby, invalid, required…); every
 *   prop can also be passed directly.
 * - Inside a `<FormField>` (no own `value` / `onChange`) it binds to form state.
 * - Defaults for autocomplete / inputMode / spellCheck per `type` (`getInputDefaults`).
 * - 16px text on small screens (no iOS zoom); `--input-font-size` from `md`.
 * - Dev warning when it has no accessible name (placeholders are not labels).
 *
 * The `<input>` is always wrapped in `data-slot="input-root"` (so the validating spinner can
 * appear without remounting the input). `className` targets the input; `classNames.root` the
 * wrapper.
 */
export function Input({
  size,
  invalid,
  valid,
  validating,
  type = "text",
  className,
  classNames,
  ref,
  value,
  onChange,
  ...rest
}: InputProps) {
  const { field, props } = useFieldControl({
    ...getInputDefaults(type),
    ...rest,
    "aria-invalid": rest["aria-invalid"] ?? (invalid ? true : undefined),
  });
  // Bind to form state only when the consumer doesn't control the input itself.
  const control = field?.control;
  const bound =
    control && value === undefined && onChange === undefined && rest.defaultValue === undefined
      ? control
      : null;
  const isValidating = validating ?? field?.validating ?? false;
  const isValid = valid ?? field?.valid ?? false;
  const localRef = React.useRef<HTMLInputElement>(null);
  const mergedRef = useMergedRefs<HTMLInputElement>(localRef, ref, bound?.ref);

  React.useEffect(() => {
    warnIfUnlabelled(localRef.current, "Input");
  }, []);

  return (
    <span
      data-slot="input-root"
      className={cn("relative flex w-full min-w-0 items-center", classNames?.root)}
    >
      <input
        ref={mergedRef}
        type={type}
        data-slot="input"
        data-valid={dataAttr(isValid)}
        data-validating={dataAttr(isValidating)}
        aria-busy={isValidating || undefined}
        className={cn(inputVariants({ size }), isValidating && "pe-9", className)}
        {...props}
        {...(bound
          ? {
              value: (bound.value as string | undefined) ?? "",
              onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
                bound.setValue(event.target.value),
            }
          : { value, onChange })}
      />
      {isValidating && <InputSpinner className={classNames?.spinner} />}
    </span>
  );
}

/** Inline "validating" spinner (decorative; the input carries aria-busy). */
export function InputSpinner({ className }: { className?: string }) {
  const reduceMotion = useReducedMotionConfig();
  return (
    <Loader2
      aria-hidden
      data-slot="input-spinner"
      className={cn(
        "pointer-events-none absolute end-3 size-4 text-muted-foreground",
        reduceMotion ? "opacity-70" : "animate-spin",
        className,
      )}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * InputGroup
 * -----------------------------------------------------------------------------------------------*/

export type InputGroupProps = React.ComponentProps<"div"> & {
  size?: InputSize | null;
};

/**
 * A field box holding an Input plus addons (text / icons) and actions (buttons). The focus
 * ring wraps the whole group (`:focus-within`), and clicking an addon focuses the input.
 * Invalid / disabled styling follows the inner input.
 */
export function InputGroup({ size, className, onPointerDown, ...props }: InputGroupProps) {
  return (
    <div
      data-slot="input-group"
      className={cn(
        inputVariants({ size }),
        "h-auto min-h-(--input-group-height) items-center gap-2 px-0 [--input-group-height:2.5rem]",
        size === "sm" && "[--input-group-height:2rem]",
        size === "lg" && "[--input-group-height:3rem]",
        "focus-within:border-ring focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background",
        "has-[input[aria-invalid=true]]:border-destructive has-[input[aria-invalid=true]]:focus-within:ring-destructive",
        "has-[input:disabled]:cursor-not-allowed has-[input:disabled]:opacity-50",
        "has-[input[data-valid]]:border-success",
        // The inner input drops its own box.
        "*:data-[slot=input-root]:flex-1 [&_[data-slot=input]]:h-(--input-group-height) [&_[data-slot=input]]:border-0 [&_[data-slot=input]]:bg-transparent [&_[data-slot=input]]:shadow-none [&_[data-slot=input]]:ring-0 [&_[data-slot=input]]:ring-offset-0 [&_[data-slot=input]]:focus-visible:ring-0",
        "[&>[data-slot=input-addon]:first-child]:ps-3 [&>[data-slot=input-addon]:last-child]:pe-3",
        "[&>:first-child[data-slot=input-root]_input]:ps-3 [&>:last-child[data-slot=input-root]_input]:pe-3",
        "[&>[data-slot=input-action]:first-child]:ms-1 [&>[data-slot=input-action]:last-child]:me-1",
        className,
      )}
      onPointerDown={composeEventHandlers(onPointerDown, (event) => {
        // Clicking padding or an addon focuses the input (buttons and the input handle themselves).
        const target = event.target as HTMLElement;
        if (target.closest("input, textarea, button, a, [data-slot=input-action]")) return;
        const input = event.currentTarget.querySelector<HTMLInputElement>("input, textarea");
        if (input && !input.disabled) {
          event.preventDefault();
          input.focus();
        }
      })}
      {...props}
    />
  );
}

export type InputAddonProps = React.ComponentProps<"span">;

/** Static text or icon inside an InputGroup (decorative icons should be aria-hidden). */
export function InputAddon({ className, ...props }: InputAddonProps) {
  return (
    <span
      data-slot="input-addon"
      className={cn(
        "flex shrink-0 cursor-text items-center gap-1 text-sm text-muted-foreground select-none [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

type IconLabelProps =
  | { "aria-label": string; "aria-labelledby"?: string }
  | { "aria-label"?: string; "aria-labelledby": string };

export type InputActionProps = Omit<
  React.ComponentProps<"button">,
  "aria-label" | "aria-labelledby"
> &
  IconLabelProps;

/**
 * A button inside an InputGroup (clear, copy, toggle…). `type="button"` so it never submits;
 * an accessible name is required at the type level.
 */
export function InputAction({ className, type = "button", ...props }: InputActionProps) {
  return (
    <button
      type={type}
      data-slot="input-action"
      className={cn(
        "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground",
        "transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring",
        "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}
