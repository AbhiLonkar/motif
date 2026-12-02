import * as React from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { composeEventHandlers } from "@/lib/compose";
import { FieldBindingContext, type FieldBinding } from "@/lib/use-field";
import {
  useFormFieldState,
  useFormStatusOf,
  type FieldRules,
  type FormStatus,
  type FormStore,
  type UseFormOptions,
} from "./use-form";
import type { FormValues } from "./validators";

export { composeEventHandlers, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

const FormContext = React.createContext<FormStore | null>(null);

/** The form store from the nearest `<Form>`. */
export function useFormContext<V extends FormValues = FormValues>() {
  const form = React.useContext(FormContext);
  if (!form) throw new Error("useFormContext must be used inside <Form>.");
  return form as unknown as FormStore<V>;
}

/** Form-level status (isSubmitting, isValidating, isDirty, submitCount, formError, summary). */
export function useFormStatus(form?: FormStore): FormStatus {
  const ctx = React.useContext(FormContext);
  const store = form ?? ctx;
  if (!store) throw new Error("useFormStatus needs a form (argument or <Form>).");
  return useFormStatusOf(store);
}

/** Watch one value (re-renders only when it changes). */
export function useFormValue<T = unknown>(name: string, form?: FormStore): T {
  const ctx = React.useContext(FormContext);
  const store = form ?? ctx;
  if (!store) throw new Error("useFormValue needs a form (argument or <Form>).");
  return useFormFieldState(store, name).value as T;
}

/* -------------------------------------------------------------------------------------------------
 * Form
 * -----------------------------------------------------------------------------------------------*/

export type FormProps<V extends FormValues> = Omit<React.ComponentProps<"form">, "onSubmit"> & {
  form: FormStore<V>;
  /**
   * Overrides the `onSubmit` given to useForm. May be async; return / throw
   * `{ fieldErrors, formError }` to show server errors.
   */
  onSubmit?: UseFormOptions<V>["onSubmit"];
  /** Use the browser's built-in validation instead of ours (no `noValidate`). Default false. */
  nativeValidation?: boolean;
};

/**
 * A real `<form>` connected to a `useForm` store. `noValidate` so our messages replace the
 * browser's bubbles. Submitting validates every field (async checks run immediately), blocks
 * double submits, focuses the first invalid field and fills the error summary; a valid form
 * calls onSubmit with the values and FormData. Without JavaScript (before hydration) the form
 * still posts natively to `action`.
 */
export function Form<V extends FormValues>({
  form,
  onSubmit,
  nativeValidation = false,
  className,
  children,
  ...props
}: FormProps<V>) {
  const onSubmitRef = React.useRef(onSubmit);
  React.useEffect(() => {
    onSubmitRef.current = onSubmit;
  });

  return (
    <FormContext value={form as unknown as FormStore}>
      <form
        data-slot="form"
        noValidate={!nativeValidation}
        className={cn("grid gap-5", className)}
        {...props}
        onSubmit={(event) => {
          event.preventDefault();
          void form.submit(new FormData(event.currentTarget), onSubmitRef.current);
        }}
      >
        {children}
      </form>
    </FormContext>
  );
}

/* -------------------------------------------------------------------------------------------------
 * FormField
 * -----------------------------------------------------------------------------------------------*/

export type FormFieldProps = FieldRules & {
  name: string;
  /**
   * A `<Field>` (with label, input, error…) or a render function receiving the binding for a
   * custom control.
   */
  children: React.ReactNode | ((binding: FieldBinding) => React.ReactNode);
};

/**
 * Connects one named field to the form: registers its rules and provides its state to the
 * `<Field>` inside (errors, validating, touched, dirty) and to the input (value, onChange,
 * onBlur, ref). Subscribes to this field only, so typing elsewhere never re-renders it.
 *
 * ```tsx
 * <FormField name="email" validate={[required(), email()]} validateAsync={isEmailFree}>
 *   <Field><FieldLabel>Email</FieldLabel><Input type="email" /><FieldError /></Field>
 * </FormField>
 * ```
 */
export function FormField({
  name,
  children,
  validate,
  validateAsync,
  schema,
  mode,
  asyncDebounceMs,
  asyncTimeoutMs,
  asyncErrorBlocks,
  deps,
  showValid,
}: FormFieldProps) {
  const form = React.useContext(FormContext);
  if (!form) throw new Error("<FormField> must be used inside <Form>.");
  const state = useFormFieldState(form, name);

  // Rules can be inline (new identity each render): keep the latest in a ref-registered object.
  const rulesRef = React.useRef<FieldRules>({});
  React.useEffect(() => {
    Object.assign(rulesRef.current, {
      validate,
      validateAsync,
      schema,
      mode,
      asyncDebounceMs,
      asyncTimeoutMs,
      asyncErrorBlocks,
      deps,
      showValid,
    });
  });
  React.useEffect(() => form.registerRules(name, rulesRef.current), [form, name]);

  // A new control object whenever the value changes, so the value flows through context
  // (inputs that only read a live value would otherwise skip the re-render).
  const base = form.getControl(name);
  const value = state.value;
  const control = React.useMemo(
    () => ({ name, value, setValue: base.setValue, onBlur: base.onBlur, ref: base.ref }),
    [name, value, base],
  );
  const binding = React.useMemo<FieldBinding>(
    () => ({
      control,
      errors: state.errors,
      notice: state.notice,
      validating: state.validating,
      valid: state.valid,
      touched: state.touched,
      dirty: state.dirty,
    }),
    [control, state],
  );

  return (
    <FieldBindingContext value={binding}>
      {typeof children === "function" ? children(binding) : children}
    </FieldBindingContext>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Summary, message, submit
 * -----------------------------------------------------------------------------------------------*/

export type FormErrorSummaryProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Heading. Default "There is a problem" / "There are 3 problems". */
  title?: (count: number) => React.ReactNode;
};

/**
 * After a failed submit: `role="alert"` box listing every invalid field as a link that
 * focuses it. Opt-in (place it at the top of the form). Renders nothing otherwise.
 */
export function FormErrorSummary({
  title = (n) => (n === 1 ? "There is a problem" : `There are ${n} problems`),
  className,
  ...props
}: FormErrorSummaryProps) {
  const status = useFormStatus();
  const items = status.summary;
  if (items.length === 0) return null;
  return (
    <div
      role="alert"
      data-slot="form-error-summary"
      className={cn(
        "rounded-md border border-destructive/60 bg-destructive/10 p-4 text-sm text-foreground",
        className,
      )}
      {...props}
    >
      <p className="mb-2 flex items-center gap-2 font-semibold">
        <AlertCircle aria-hidden className="size-4 text-destructive" />
        {title(items.length)}
      </p>
      <ul className="grid gap-1 ps-6">
        {items.map((item) => (
          <li key={item.name}>
            <a
              href={item.id ? `#${item.id}` : undefined}
              data-slot="form-error-summary-link"
              onClick={(event) => {
                if (!item.id) return;
                event.preventDefault();
                document.getElementById(item.id)?.focus();
              }}
              className="text-destructive underline underline-offset-4 outline-none hover:no-underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {item.label}: {item.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type FormMessageProps = Omit<React.ComponentProps<"p">, "children">;

/** The form-level error (server `formError`, thrown errors, form schema issues). */
export function FormMessage({ className, ...props }: FormMessageProps) {
  const { formError } = useFormStatus();
  if (!formError) return null;
  return (
    <p
      role="alert"
      data-slot="form-message"
      className={cn(
        "flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive",
        className,
      )}
      {...props}
    >
      <AlertCircle aria-hidden className="size-4 shrink-0" />
      {formError}
    </p>
  );
}

export interface FormSubmitProps {
  /**
   * Render your submit button from the status, e.g.
   * `{({ isSubmitting }) => <Button type="submit" loading={isSubmitting}>Save</Button>}`.
   */
  children: (status: FormStatus) => React.ReactNode;
}

/** Render-prop access to the submit status (reuse the Buttons family's `loading`). */
export function FormSubmit({ children }: FormSubmitProps) {
  return <>{children(useFormStatus())}</>;
}

/** Plain submit button with loading state, for forms that don't use the Buttons family. */
export function FormSubmitButton({
  className,
  children,
  onClick,
  ...props
}: React.ComponentProps<"button">) {
  const { isSubmitting } = useFormStatus();
  return (
    <button
      type="submit"
      data-slot="form-submit"
      aria-disabled={isSubmitting || undefined}
      aria-busy={isSubmitting || undefined}
      data-loading={isSubmitting || undefined}
      onClick={composeEventHandlers(onClick, (event) => {
        if (isSubmitting) event.preventDefault();
      })}
      className={cn(
        "inline-flex h-10 cursor-pointer items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "data-loading:cursor-wait data-loading:opacity-80",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
