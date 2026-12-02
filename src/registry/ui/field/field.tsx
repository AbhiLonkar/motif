import * as React from "react";
import { cn } from "@/lib/utils";
import { dataAttr } from "@/lib/compose";
import {
  FieldBindingContext,
  FieldContext,
  joinIds,
  toErrorList,
  useFieldContext,
  type FieldContextValue,
  type FieldControlBinding,
  type FieldPart,
} from "@/lib/use-field";

export { dataAttr, type SlotClassNames } from "@/lib/compose";
export { useFieldContext, useFieldControl, type FieldControlBinding } from "@/lib/use-field";

/* -------------------------------------------------------------------------------------------------
 * Field
 * -----------------------------------------------------------------------------------------------*/

export type FieldOrientation = "vertical" | "horizontal";

export type FieldProps = Omit<React.ComponentProps<"div">, "onFocus" | "onBlur"> & {
  /** Error message(s). Non-empty marks the field invalid (unless `invalid` says otherwise). */
  error?: React.ReactNode | string[];
  /** Force the invalid state (default: true when `error` is non-empty). */
  invalid?: boolean;
  /** Success state (e.g. after async validation passed). */
  valid?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  /** Async validation in progress: inputs show a spinner and `aria-busy`. */
  validating?: boolean;
  /** From form state; Field tracks `touched` itself (first blur) when omitted. */
  dirty?: boolean;
  touched?: boolean;
  /** Default "vertical". "horizontal": label beside the control from `md`, stacked below. */
  orientation?: FieldOrientation;
  /**
   * How FieldLabel marks requirement: `"asterisk"` (default, on required fields) or
   * `"optional"` ("(optional)" on fields that are NOT required).
   */
  requiredIndicator?: "asterisk" | "optional";
  /** Control id override (default: generated). */
  id?: string;
  /** Form-state binding (set by FormField / adapters). */
  control?: FieldControlBinding | null;
};

interface FieldUiContextValue {
  orientation: FieldOrientation;
  requiredIndicator: "asterisk" | "optional";
}

const FieldUiContext = React.createContext<FieldUiContextValue>({
  orientation: "vertical",
  requiredIndicator: "asterisk",
});

const PART_ORDER: FieldPart[] = ["description", "error", "notice", "counter"];

/**
 * Groups a label, a control, a description, an error and a counter, and wires them up
 * accessibly. Inputs inside automatically get `id`, `aria-describedby` (only the parts that
 * exist), `aria-invalid`, `aria-errormessage`, and `disabled` / `readOnly` / `required`.
 *
 * State attributes on the root for CSS: `data-invalid`, `data-valid`, `data-disabled`,
 * `data-readonly`, `data-required`, `data-validating`, `data-dirty`, `data-touched`,
 * `data-focused`, `data-orientation`.
 *
 * CSS variables: `--field-gap` (0.375rem: space between parts), `--field-label-width`
 * (10rem: label column in horizontal layout).
 */
export function Field({
  error,
  invalid: invalidProp,
  valid = false,
  disabled = false,
  readOnly = false,
  required = false,
  validating = false,
  dirty,
  touched: touchedProp,
  orientation = "vertical",
  requiredIndicator = "asterisk",
  id,
  control: controlProp,
  className,
  children,
  ...props
}: FieldProps) {
  // Form state from a surrounding <FormField>; explicit props always win.
  const binding = React.useContext(FieldBindingContext);
  const control = controlProp ?? binding?.control ?? null;
  const baseId = React.useId();
  const controlId = id ?? `${baseId}-control`;
  const [parts, setParts] = React.useState<Record<FieldPart, number>>({
    description: 0,
    error: 0,
    notice: 0,
    counter: 0,
  });
  const [focused, setFocused] = React.useState(false);
  const [touchedSelf, setTouchedSelf] = React.useState(false);
  const touched = touchedProp ?? binding?.touched ?? touchedSelf;
  const isDirty = dirty ?? binding?.dirty;
  const isValidating = validating || (binding?.validating ?? false);
  const isValid = valid || (binding?.valid ?? false);

  const errorSource = error !== undefined ? error : binding?.errors;
  const errors = React.useMemo(
    () => (React.isValidElement(errorSource) ? [] : toErrorList(errorSource)),
    [errorSource],
  );
  const hasErrorContent = errors.length > 0 || React.isValidElement(errorSource);
  const invalid = invalidProp ?? hasErrorContent;

  const registerPart = React.useCallback((part: FieldPart) => {
    setParts((p) => ({ ...p, [part]: p[part] + 1 }));
    return () => setParts((p) => ({ ...p, [part]: p[part] - 1 }));
  }, []);
  const markTouched = React.useCallback(() => setTouchedSelf(true), []);

  const ids = {
    description: `${baseId}-description`,
    error: `${baseId}-error`,
    notice: `${baseId}-notice`,
    counter: `${baseId}-counter`,
  };
  const describedBy = joinIds(...PART_ORDER.map((p) => parts[p] > 0 && ids[p]));

  const ctx = React.useMemo<FieldContextValue>(
    () => ({
      controlId,
      labelId: `${baseId}-label`,
      descriptionId: ids.description,
      errorId: ids.error,
      noticeId: ids.notice,
      counterId: ids.counter,
      describedBy,
      hasError: parts.error > 0,
      invalid,
      valid: isValid && !invalid,
      disabled,
      readOnly,
      required,
      validating: isValidating,
      errors,
      notice: binding?.notice,
      control,
      registerPart,
      setFocused,
      markTouched,
    }),
    // ids derive from baseId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      controlId,
      baseId,
      describedBy,
      parts.error,
      invalid,
      isValid,
      disabled,
      readOnly,
      required,
      isValidating,
      errors,
      binding?.notice,
      control,
      registerPart,
      markTouched,
    ],
  );
  const ui = React.useMemo(
    () => ({ orientation, requiredIndicator }),
    [orientation, requiredIndicator],
  );

  return (
    <FieldContext value={ctx}>
      <FieldUiContext value={ui}>
        <div
          data-slot="field"
          data-orientation={orientation}
          data-invalid={dataAttr(invalid)}
          data-valid={dataAttr(isValid && !invalid)}
          data-disabled={dataAttr(disabled)}
          data-readonly={dataAttr(readOnly)}
          data-required={dataAttr(required)}
          data-validating={dataAttr(isValidating)}
          data-dirty={dataAttr(isDirty)}
          data-touched={dataAttr(touched)}
          data-focused={dataAttr(focused)}
          className={cn(
            "[--field-gap:0.375rem] [--field-label-width:10rem]",
            "group/field grid min-w-0 gap-(--field-gap)",
            orientation === "horizontal" &&
              "md:grid-cols-[var(--field-label-width)_minmax(0,1fr)] md:items-start md:gap-x-4 md:*:col-start-2 md:*:data-[slot=field-label]:col-start-1 md:*:data-[slot=field-label]:row-span-4 md:*:data-[slot=field-label]:pt-2",
            className,
          )}
          {...props}
        >
          {children}
        </div>
      </FieldUiContext>
    </FieldContext>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Parts
 * -----------------------------------------------------------------------------------------------*/

function usePart(part: FieldPart) {
  const ctx = useFieldContext();
  const register = ctx?.registerPart;
  React.useEffect(() => register?.(part), [register, part]);
  return ctx;
}

export type FieldLabelProps = React.ComponentProps<"label"> & {
  /** Override the required / optional marker. Default from the Field. */
  indicator?: "asterisk" | "optional" | "none";
};

/**
 * The label (`htmlFor` = the control's id). Required fields show an `aria-hidden` asterisk:
 * the input's `required` attribute already announces "required", so it is never read twice.
 * With `requiredIndicator="optional"`, non-required fields show "(optional)" instead.
 */
export function FieldLabel({ indicator, className, children, ...props }: FieldLabelProps) {
  const ctx = useFieldContext();
  const ui = React.useContext(FieldUiContext);
  const mode = indicator ?? ui.requiredIndicator;
  const required = ctx?.required ?? false;
  return (
    <label
      data-slot="field-label"
      id={ctx?.labelId}
      htmlFor={ctx?.controlId}
      className={cn(
        "inline-flex items-baseline gap-1 text-sm leading-tight font-medium text-foreground",
        "group-data-disabled/field:cursor-not-allowed group-data-disabled/field:opacity-60",
        className,
      )}
      {...props}
    >
      {children}
      {mode === "asterisk" && required && (
        <span aria-hidden data-slot="field-required" className="text-destructive">
          *
        </span>
      )}
      {mode === "optional" && !required && (
        <span data-slot="field-optional" className="text-xs font-normal text-muted-foreground">
          {" (optional)"}
        </span>
      )}
    </label>
  );
}

export type FieldDescriptionProps = React.ComponentProps<"p">;

/** Help text, referenced by the control's `aria-describedby`. */
export function FieldDescription({ className, ...props }: FieldDescriptionProps) {
  const ctx = usePart("description");
  return (
    <p
      data-slot="field-description"
      id={ctx?.descriptionId}
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export type FieldErrorProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Message(s). Default: the Field's `error` (props or form state). */
  children?: React.ReactNode;
  errors?: string | readonly string[];
};

/**
 * Error message(s). Renders nothing visible without an error. The wrapper is a polite live
 * region that exists from the first render, so an error that appears after interaction is
 * announced once, while an error present on the initial render is not. Several messages
 * render as a list. Referenced by `aria-describedby` and `aria-errormessage` while shown.
 */
export function FieldError({ errors, children, className, ...props }: FieldErrorProps) {
  const ctx = useFieldContext();
  const list = errors !== undefined ? toErrorList(errors) : (ctx?.errors ?? []);
  const hasChildren = children !== undefined && children !== null && children !== false;
  const show = hasChildren || list.length > 0;
  const notice = !show ? ctx?.notice : undefined;
  return (
    // Always rendered (live regions must exist before their content changes); when empty it
    // cancels the grid gap so it takes no space.
    <div
      data-slot="field-error-region"
      aria-live="polite"
      aria-atomic
      className="empty:-mt-(--field-gap)"
    >
      {show && (
        <FieldErrorContent id={ctx?.errorId} className={className} {...props}>
          {hasChildren ? (
            children
          ) : list.length === 1 ? (
            list[0]
          ) : (
            <ul className="list-inside list-disc">
              {list.map((message) => (
                <li key={message}>{message}</li>
              ))}
            </ul>
          )}
        </FieldErrorContent>
      )}
      {notice && <FieldNotice id={ctx?.noticeId}>{notice}</FieldNotice>}
    </div>
  );
}

/** Non-blocking notice (doesn't mark the field invalid). */
function FieldNotice(props: React.ComponentProps<"p">) {
  usePart("notice");
  return <p data-slot="field-notice" className="text-sm text-muted-foreground" {...props} />;
}

function FieldErrorContent({ className, ...props }: React.ComponentProps<"div">) {
  usePart("error");
  return (
    <div
      data-slot="field-error"
      className={cn("text-sm font-medium text-destructive", className)}
      {...props}
    />
  );
}

export type FieldCounterProps = Omit<React.ComponentProps<"p">, "children"> & {
  /** Current length (e.g. characters). */
  value: number;
  max?: number;
  /** Hidden text for screen readers. Default "12 of 100 characters". */
  getLabel?: (value: number, max?: number) => string;
};

/** "12/100". Over the limit it turns destructive (`data-over`). */
export function FieldCounter({
  value,
  max,
  getLabel = (v, m) => (m !== undefined ? `${v} of ${m} characters` : `${v} characters`),
  className,
  ...props
}: FieldCounterProps) {
  const ctx = usePart("counter");
  const over = max !== undefined && value > max;
  return (
    <p
      data-slot="field-counter"
      id={ctx?.counterId}
      data-over={dataAttr(over)}
      className={cn(
        "justify-self-end text-xs text-muted-foreground tabular-nums data-over:text-destructive",
        className,
      )}
      {...props}
    >
      <span aria-hidden>{max !== undefined ? `${value}/${max}` : value}</span>
      <span className="sr-only">{getLabel(value, max)}</span>
    </p>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Groups
 * -----------------------------------------------------------------------------------------------*/

export type FieldsetProps = React.ComponentProps<"fieldset">;

/** A real `<fieldset>` (native `disabled` disables every control inside). Use with FieldLegend. */
export function Fieldset({ className, ...props }: FieldsetProps) {
  return (
    <fieldset
      data-slot="fieldset"
      className={cn("grid min-w-0 gap-4 disabled:opacity-60", className)}
      {...props}
    />
  );
}

export type FieldLegendProps = React.ComponentProps<"legend">;

export function FieldLegend({ className, ...props }: FieldLegendProps) {
  return (
    <legend
      data-slot="field-legend"
      className={cn("mb-1 text-base font-semibold text-foreground", className)}
      {...props}
    />
  );
}

export type FieldGroupProps = React.ComponentProps<"div">;

/** Vertical stack of Fields with consistent spacing (layout only, no semantics). */
export function FieldGroup({ className, ...props }: FieldGroupProps) {
  return <div data-slot="field-group" className={cn("grid gap-5", className)} {...props} />;
}
