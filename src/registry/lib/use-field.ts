import * as React from "react";

/**
 * Form-state binding a `<FormField>` (or any form library adapter) puts on the field context.
 * Inputs use it when they receive no `value` / `onChange` of their own.
 */
export interface FieldControlBinding<T = unknown> {
  name: string;
  value: T;
  setValue: (value: T) => void;
  /** Mark touched / run onBlur validation. */
  onBlur: () => void;
  /** Register the focusable element (used to focus the first invalid field). */
  ref: (node: HTMLElement | null) => void;
}

export type FieldPart = "description" | "error" | "notice" | "counter";

export interface FieldContextValue {
  controlId: string;
  labelId: string;
  descriptionId: string;
  errorId: string;
  noticeId: string;
  counterId: string;
  /** Ids of the description / error / counter that are currently rendered, in that order. */
  describedBy: string | undefined;
  hasError: boolean;
  invalid: boolean;
  valid: boolean;
  disabled: boolean;
  readOnly: boolean;
  required: boolean;
  validating: boolean;
  /** Error messages from the Field's `error` prop or form state. */
  errors: readonly string[];
  /** Non-blocking notice (e.g. async check couldn't run); shown by FieldError when valid. */
  notice?: string;
  /** Form-state binding (null outside a form). */
  control: FieldControlBinding | null;
  /** Parts call this from an effect while rendered. Returns the unregister function. */
  registerPart: (part: FieldPart) => () => void;
  setFocused: (focused: boolean) => void;
  markTouched: () => void;
}

export const FieldContext = React.createContext<FieldContextValue | null>(null);

/**
 * Form state for one field, provided by `<FormField>` (or an adapter) around a `<Field>`.
 * Field uses it for any prop it isn't given, so form libraries never need to import Field.
 */
export interface FieldBinding {
  control: FieldControlBinding;
  /** Errors to show now (already gated by the validation mode). */
  errors: readonly string[];
  /** Non-blocking notice (e.g. "Couldn't check availability"). */
  notice?: string;
  validating: boolean;
  /** Validated and passed (shown as success when the field opts in). */
  valid: boolean;
  touched: boolean;
  dirty: boolean;
}

export const FieldBindingContext = React.createContext<FieldBinding | null>(null);

/** The surrounding Field's context, or null when the input is used on its own. */
export function useFieldContext() {
  return React.useContext(FieldContext);
}

/** Join space-separated id lists, dropping empties and duplicates. */
export function joinIds(...ids: (string | undefined | null | false)[]) {
  const out = [...new Set(ids.filter(Boolean).flatMap((v) => String(v).split(/\s+/)))].filter(
    Boolean,
  );
  return out.length > 0 ? out.join(" ") : undefined;
}

/** Normalise an error prop (string, list, node) into messages. */
export function toErrorList(error: unknown): string[] {
  if (error === undefined || error === null || error === false || error === "") return [];
  if (Array.isArray(error)) return error.flatMap(toErrorList);
  return [String(error)];
}

export interface FieldControlProps {
  id?: string;
  name?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  "aria-describedby"?: string;
  "aria-invalid"?: React.AriaAttributes["aria-invalid"];
  "aria-errormessage"?: string;
  "aria-labelledby"?: string;
  onFocus?: React.FocusEventHandler<HTMLElement>;
  onBlur?: React.FocusEventHandler<HTMLElement>;
}

/**
 * Wire an input to the surrounding Field: `id` (so FieldLabel's htmlFor works),
 * `aria-describedby` (only parts that exist, after the consumer's own ids), `aria-invalid`,
 * `aria-errormessage`, `disabled` / `readOnly` / `required` propagation, `name` from form
 * state, and focus / touched tracking. Props passed directly always win, so inputs work
 * without a Field too (the props are returned unchanged apart from composed handlers).
 *
 * Use it on the real `<input>` / `<textarea>` (the element the ref points at).
 */
export function useFieldControl<P extends FieldControlProps>(props: P) {
  const ctx = useFieldContext();
  if (!ctx) return { field: null, props } as const;
  const invalid = props["aria-invalid"] ?? (ctx.invalid ? true : undefined);
  const merged: P = {
    ...props,
    id: props.id ?? ctx.controlId,
    name: props.name ?? ctx.control?.name,
    disabled: props.disabled ?? (ctx.disabled || undefined),
    readOnly: props.readOnly ?? (ctx.readOnly || undefined),
    required: props.required ?? (ctx.required || undefined),
    "aria-describedby": joinIds(props["aria-describedby"], ctx.describedBy),
    "aria-invalid": invalid,
    "aria-errormessage":
      props["aria-errormessage"] ?? (invalid && ctx.hasError ? ctx.errorId : undefined),
    onFocus: (event: React.FocusEvent<HTMLElement>) => {
      props.onFocus?.(event);
      ctx.setFocused(true);
    },
    onBlur: (event: React.FocusEvent<HTMLElement>) => {
      props.onBlur?.(event);
      ctx.setFocused(false);
      ctx.markTouched();
      ctx.control?.onBlur();
    },
  };
  return { field: ctx, props: merged } as const;
}

/**
 * Dev warning when a text control has no accessible name (a placeholder is not a label).
 * Call with the rendered element after mount.
 */
export function warnIfUnlabelled(element: HTMLElement | null, component: string) {
  if (!element || typeof window === "undefined") return;
  const labelled =
    element.hasAttribute("aria-label") ||
    element.hasAttribute("aria-labelledby") ||
    ((element as HTMLInputElement).labels?.length ?? 0) > 0 ||
    element.closest("label") !== null ||
    element.hasAttribute("title");
  if (!labelled) {
    console.warn(
      `[${component}] has no accessible name. Add a <FieldLabel>, <label>, aria-label or aria-labelledby (a placeholder is not a label).`,
    );
  }
}
