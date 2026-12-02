import * as React from "react";
import {
  isStandardSchema,
  runValidators,
  toMessages,
  validateFormWithSchema,
  type AsyncValidator,
  type FormValues,
  type StandardSchemaV1,
  type ValidationResult,
  type Validator,
} from "./validators";

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

/**
 * When errors are computed and shown:
 * - `"onBlurThenChange"` (default): validate on blur; once a field shows an error, re-validate
 *   on every change so the error clears as soon as it's fixed. Nothing is shown while a field
 *   is typed in for the first time.
 * - `"onBlur"`: on blur (and submit) only. `"onChange"`: on every change.
 * - `"onSubmit"`: on submit; afterwards fields showing errors re-validate on change.
 */
export type ValidationMode = "onSubmit" | "onBlur" | "onChange" | "onBlurThenChange";

export interface FieldRules<V extends FormValues = FormValues> {
  validate?: Validator<never, V> | readonly Validator<never, V>[];
  /** Runs after the sync rules pass; debounced on change; receives an AbortSignal. */
  validateAsync?: AsyncValidator<never, V>;
  /** Any Standard Schema (Zod, Valibot, ArkType…) for this field's value. */
  schema?: StandardSchemaV1;
  mode?: ValidationMode;
  /** Debounce for async validation on change (ms). Default 400. */
  asyncDebounceMs?: number;
  /** Abort async validation after this many ms and show a notice. Default 8000. */
  asyncTimeoutMs?: number;
  /** Treat async failures (network, timeout) as errors instead of a notice. Default false. */
  asyncErrorBlocks?: boolean;
  /** Re-validate this field when these fields change (e.g. confirm ← password). */
  deps?: readonly string[];
  /** Show the valid / success state after the field validates. Default false. */
  showValid?: boolean;
}

/** What onSubmit may return or throw to show server-side errors. */
export interface SubmitErrors {
  fieldErrors?: Record<string, string | readonly string[]>;
  formError?: string;
}

export interface SubmitHelpers<V extends FormValues> {
  setError: (name: keyof V & string, message: string | readonly string[]) => void;
  setErrors: (errors: SubmitErrors) => void;
  reset: (values?: Partial<V>) => void;
  /** The native form's FormData (when submitted from <Form>). */
  formData?: FormData;
}

export interface UseFormOptions<V extends FormValues> {
  defaultValues: V;
  /** Default validation timing for every field. Default "onBlurThenChange". */
  mode?: ValidationMode;
  /** Whole-form Standard Schema; issues are mapped to fields by their first path key. */
  schema?: StandardSchemaV1;
  /**
   * May be async. Return (or throw) `{ fieldErrors, formError }` to show server errors.
   * Throwing anything else shows its message as the form error.
   */
  onSubmit?: (
    values: V,
    helpers: SubmitHelpers<V>,
  ) => void | SubmitErrors | Promise<void | SubmitErrors>;
  /** Called after a submit attempt fails validation. */
  onInvalid?: (errors: Record<string, string[]>) => void;
  /** Focus the first invalid field after a failed submit. Default true. */
  focusFirstInvalid?: boolean;
  /** Warn before leaving the page while the form is dirty (beforeunload). Default false. */
  warnOnUnsavedChanges?: boolean;
}

export interface FieldSnapshot {
  value: unknown;
  /** Errors to display now (gated by the mode). */
  errors: readonly string[];
  notice?: string;
  touched: boolean;
  dirty: boolean;
  validating: boolean;
  /** Validated, passed and opted in with `showValid`. */
  valid: boolean;
}

export interface SummaryItem {
  name: string;
  id: string | undefined;
  label: string;
  message: string;
}

export interface FormStatus {
  isSubmitting: boolean;
  isValidating: boolean;
  isDirty: boolean;
  /** No field currently has errors (computed or shown). */
  isValid: boolean;
  submitCount: number;
  formError?: string;
  /** Items for the error summary after a failed submit (empty otherwise). */
  summary: readonly SummaryItem[];
}

const DEFAULT_DEBOUNCE = 400;
const DEFAULT_TIMEOUT = 8000;
export const ASYNC_FAILED_MESSAGE = "Couldn't check this right now.";
export const ASYNC_TIMEOUT_MESSAGE = "Checking took too long. You can still continue.";

interface FieldMeta {
  errors: string[];
  shown: boolean;
  touched: boolean;
  validating: boolean;
  notice?: string;
  validated: boolean;
  run: number;
  timer: ReturnType<typeof setTimeout> | undefined;
  controller: AbortController | null;
  pending: Promise<void> | null;
}

const newMeta = (): FieldMeta => ({
  errors: [],
  shown: false,
  touched: false,
  validating: false,
  validated: false,
  run: 0,
  timer: undefined,
  controller: null,
  pending: null,
});

function sameValue(a: unknown, b: unknown) {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  }
  return false;
}

function sameList(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** The visible text of an element's label (without aria-hidden parts like the asterisk). */
function labelText(element: HTMLElement | null) {
  if (!element) return "";
  const aria = element.getAttribute("aria-label");
  if (aria) return aria;
  const label = (element as HTMLInputElement).labels?.[0];
  if (!label) return element.getAttribute("name") ?? "";
  const clone = label.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("[aria-hidden]").forEach((n) => n.remove());
  return (clone.textContent ?? "").trim();
}

function isAbortLike(error: unknown) {
  return (
    error instanceof DOMException && (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

function isSubmitErrors(value: unknown): value is SubmitErrors {
  return (
    typeof value === "object" && value !== null && ("fieldErrors" in value || "formError" in value)
  );
}

/* -------------------------------------------------------------------------------------------------
 * Store
 * -----------------------------------------------------------------------------------------------*/

/**
 * Framework-free form store with field-level subscriptions: a change to one field notifies
 * only that field's subscribers (plus form-level ones), so typing in one field never
 * re-renders the others.
 */
export function createFormStore<V extends FormValues>(initial: UseFormOptions<V>) {
  let options = initial;
  let defaults: V = { ...initial.defaultValues };
  let values: V = { ...initial.defaultValues };
  const metas = new Map<string, FieldMeta>();
  const rules = new Map<string, FieldRules<V>>();
  const elements = new Map<string, HTMLElement>();
  const listeners = new Map<string, Set<() => void>>();
  const snapshots = new Map<string, FieldSnapshot>();
  const controls = new Map<string, ReturnType<typeof makeControl>>();
  let status: FormStatus = {
    isSubmitting: false,
    isValidating: false,
    isDirty: false,
    isValid: true,
    submitCount: 0,
    summary: [],
  };
  let formError: string | undefined;
  let summary: SummaryItem[] = [];
  let submitting = false;
  let submitCount = 0;

  const meta = (name: string) => {
    let m = metas.get(name);
    if (!m) {
      m = newMeta();
      metas.set(name, m);
    }
    return m;
  };

  const notify = (key: string) => {
    for (const listener of listeners.get(key) ?? []) listener();
  };

  const computeStatus = (): FormStatus => {
    let isValidating = false;
    let isValid = true;
    for (const m of metas.values()) {
      if (m.validating) isValidating = true;
      if (m.errors.length > 0) isValid = false;
    }
    const isDirty = Object.keys({ ...defaults, ...values }).some(
      (k) => !sameValue(values[k], defaults[k]),
    );
    const next: FormStatus = {
      isSubmitting: submitting,
      isValidating,
      isDirty,
      isValid: isValid && !formError,
      submitCount,
      formError,
      summary,
    };
    const prev = status;
    const same =
      prev.isSubmitting === next.isSubmitting &&
      prev.isValidating === next.isValidating &&
      prev.isDirty === next.isDirty &&
      prev.isValid === next.isValid &&
      prev.submitCount === next.submitCount &&
      prev.formError === next.formError &&
      prev.summary === next.summary;
    return same ? prev : next;
  };

  const emit = (name?: string) => {
    if (name !== undefined) {
      snapshots.delete(name);
      notify(name);
    }
    const next = computeStatus();
    if (next !== status) {
      status = next;
      notify("");
    }
  };

  const getFieldSnapshot = (name: string): FieldSnapshot => {
    const cached = snapshots.get(name);
    if (cached) return cached;
    const m = meta(name);
    const r = rules.get(name);
    const snapshot: FieldSnapshot = {
      value: values[name],
      errors: m.shown ? m.errors : [],
      notice: m.notice,
      touched: m.touched,
      dirty: !sameValue(values[name], defaults[name]),
      validating: m.validating,
      valid: Boolean(r?.showValid) && m.validated && m.errors.length === 0 && !m.validating,
    };
    snapshots.set(name, snapshot);
    return snapshot;
  };

  /* ---- validation ---- */

  const cancelAsync = (m: FieldMeta) => {
    if (m.timer !== undefined) clearTimeout(m.timer);
    m.timer = undefined;
    m.controller?.abort();
    m.controller = null;
    m.run += 1;
  };

  const schemaErrors = async (name: string, value: unknown): Promise<string[]> => {
    const out: string[] = [];
    const r = rules.get(name);
    if (r?.schema && isStandardSchema(r.schema)) {
      const result = await r.schema["~standard"].validate(value);
      if (result.issues) out.push(...result.issues.map((i) => i.message));
    }
    if (options.schema && isStandardSchema(options.schema)) {
      const all = await validateFormWithSchema(options.schema, values);
      out.push(...(all[name] ?? []));
    }
    return out;
  };

  const startAsync = (name: string, immediate: boolean) => {
    const r = rules.get(name);
    const m = meta(name);
    cancelAsync(m);
    if (!r?.validateAsync) return Promise.resolve();
    const run = m.run;
    const validateAsync = r.validateAsync as AsyncValidator<unknown, V>;
    m.validating = true;
    m.notice = undefined;
    emit(name);
    const execute = () =>
      new Promise<void>((resolve) => {
        if (run !== m.run) return resolve();
        const controller = new AbortController();
        m.controller = controller;
        let done = false;
        const settle = (apply: () => void) => {
          if (done) return;
          done = true;
          clearTimeout(timeout);
          // A newer run started (value changed): ignore this stale result.
          if (run !== m.run) return resolve();
          apply();
          m.validating = false;
          m.controller = null;
          m.validated = true;
          emit(name);
          resolve();
        };
        const failed = (message: string) => () => {
          if (r.asyncErrorBlocks) m.errors = [message];
          else m.notice = message;
        };
        // Settle on timeout even if the validator ignores the AbortSignal.
        const timeout = setTimeout(() => {
          controller.abort();
          settle(failed(ASYNC_TIMEOUT_MESSAGE));
        }, r.asyncTimeoutMs ?? DEFAULT_TIMEOUT);
        let promise: Promise<ValidationResult>;
        try {
          promise = validateAsync(values[name], { signal: controller.signal, values });
        } catch (error) {
          promise = Promise.reject(error);
        }
        promise.then(
          (result) =>
            settle(() => {
              m.errors = toMessages(result);
              m.notice = undefined;
            }),
          (error: unknown) => {
            // Aborted because a newer run started: that run owns the field.
            if (isAbortLike(error) && run !== m.run) return resolve();
            settle(failed(ASYNC_FAILED_MESSAGE));
          },
        );
      });
    let pending: Promise<void>;
    if (immediate) pending = execute();
    else {
      pending = new Promise<void>((resolve) => {
        m.timer = setTimeout(() => {
          m.timer = undefined;
          void execute().then(resolve);
        }, r.asyncDebounceMs ?? DEFAULT_DEBOUNCE);
      });
    }
    m.pending = pending;
    return pending;
  };

  type Reason = "change" | "blur" | "submit" | "deps";

  const shouldRun = (name: string, reason: Reason) => {
    const m = meta(name);
    const mode = rules.get(name)?.mode ?? options.mode ?? "onBlurThenChange";
    const showing = m.shown && m.errors.length > 0;
    switch (reason) {
      case "submit":
        return true;
      case "deps":
        return m.shown;
      case "blur":
        return mode === "onSubmit" ? submitCount > 0 && m.shown : true;
      case "change":
        if (mode === "onChange") return true;
        if (mode === "onBlur") return false;
        // onBlurThenChange / onSubmit: only re-validate a field that is showing an error.
        return showing;
    }
  };

  const validateField = async (name: string, reason: Reason) => {
    if (!shouldRun(name, reason)) return;
    const m = meta(name);
    const r = rules.get(name);
    const value = values[name];
    const sync = runValidators(r?.validate as Validator<unknown, V>[] | undefined, value, values);
    const fromSchema = await schemaErrors(name, value);
    // The value changed while the schema ran: a newer validation owns the field.
    if (!sameValue(values[name], value)) return;
    const errors = [...sync, ...fromSchema];
    const changed = !sameList(errors, m.errors) || !m.shown;
    m.errors = errors;
    m.shown = true;
    if (errors.length > 0 || !r?.validateAsync) {
      cancelAsync(m);
      m.validating = false;
      m.validated = errors.length === 0;
      if (changed || reason === "submit") emit(name);
      return;
    }
    m.validated = false;
    emit(name);
    await startAsync(name, reason !== "change");
  };

  const validateDependents = (changed: string) => {
    for (const [name, r] of rules) {
      if (r.deps?.includes(changed)) void validateField(name, "deps");
    }
  };

  /* ---- public API ---- */

  const setValue = (name: string, value: unknown, { validate = true } = {}) => {
    if (sameValue(values[name], value)) return;
    values = { ...values, [name]: value };
    formError = undefined;
    const m = meta(name);
    // The value changed: any running async check is stale.
    if (m.validating || m.timer !== undefined) {
      cancelAsync(m);
      m.validating = false;
    }
    m.validated = false;
    emit(name);
    if (validate) {
      void validateField(name, "change");
      validateDependents(name);
    }
  };

  const blur = (name: string) => {
    const m = meta(name);
    const wasTouched = m.touched;
    m.touched = true;
    if (!wasTouched) emit(name);
    void validateField(name, "blur");
  };

  function makeControl(name: string) {
    return {
      name,
      get value() {
        return values[name];
      },
      setValue: (value: unknown) => setValue(name, value),
      onBlur: () => blur(name),
      ref: (node: HTMLElement | null) => {
        if (node) elements.set(name, node);
        else elements.delete(name);
      },
    };
  }

  const getControl = (name: string) => {
    let control = controls.get(name);
    if (!control) {
      control = makeControl(name);
      controls.set(name, control);
    }
    return control;
  };

  const setError = (name: string, message: string | readonly string[]) => {
    const m = meta(name);
    m.errors = toMessages(message);
    m.shown = true;
    m.validated = false;
    emit(name);
  };

  const setErrors = ({ fieldErrors, formError: message }: SubmitErrors) => {
    for (const [name, errors] of Object.entries(fieldErrors ?? {})) setError(name, errors);
    formError = message;
    emit();
  };

  const clearErrors = (name?: string) => {
    const names = name ? [name] : [...metas.keys()];
    for (const n of names) {
      const m = meta(n);
      m.errors = [];
      m.notice = undefined;
      emit(n);
    }
    if (!name) {
      formError = undefined;
      summary = [];
      emit();
    }
  };

  const reset = (next?: Partial<V>) => {
    defaults = { ...defaults, ...next };
    values = { ...defaults };
    for (const [name, m] of metas) {
      cancelAsync(m);
      metas.set(name, newMeta());
    }
    formError = undefined;
    summary = [];
    submitCount = 0;
    snapshots.clear();
    for (const key of listeners.keys()) if (key !== "") notify(key);
    emit();
  };

  /** Registered fields in DOM order (fields without an element go last). */
  const orderedNames = () =>
    [...new Set([...rules.keys(), ...elements.keys()])].sort((a, b) => {
      const ea = elements.get(a);
      const eb = elements.get(b);
      if (!ea || !eb) return ea ? -1 : eb ? 1 : 0;
      return ea.compareDocumentPosition(eb) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
    });

  const submit = async (formData?: FormData, onSubmitOverride?: UseFormOptions<V>["onSubmit"]) => {
    if (submitting) return;
    submitting = true;
    submitCount += 1;
    formError = undefined;
    summary = [];
    emit();
    try {
      const names = orderedNames();
      for (const name of names) meta(name).touched = true;
      await Promise.all(names.map((name) => validateField(name, "submit")));
      await Promise.all(names.map((name) => meta(name).pending ?? Promise.resolve()));
      // Form-level schema issues without a field ("" path) become the form error.
      if (options.schema && isStandardSchema(options.schema)) {
        const all = await validateFormWithSchema(options.schema, values);
        if (all[""]?.length) formError = all[""].join(" ");
      }
      const errors: Record<string, string[]> = {};
      for (const name of names) {
        const m = meta(name);
        if (m.errors.length > 0) errors[name] = m.errors;
      }
      const invalid = Object.keys(errors);
      if (invalid.length > 0 || formError) {
        summary = invalid.map((name) => {
          const element = elements.get(name) ?? null;
          return {
            name,
            id: element?.id || undefined,
            label: labelText(element) || name,
            message: errors[name]?.[0] ?? "",
          };
        });
        options.onInvalid?.(errors);
        const first = invalid[0];
        if (first && options.focusFirstInvalid !== false) elements.get(first)?.focus();
        return;
      }
      const helpers: SubmitHelpers<V> = {
        setError: (name, message) => setError(name, message),
        setErrors,
        reset,
        formData,
      };
      try {
        const handler = onSubmitOverride ?? options.onSubmit;
        const result = await handler?.(values, helpers);
        if (isSubmitErrors(result)) setErrors(result);
      } catch (error) {
        if (isSubmitErrors(error)) setErrors(error);
        else
          formError =
            error instanceof Error && error.message ? error.message : "Something went wrong.";
      }
    } finally {
      submitting = false;
      emit();
    }
  };

  return {
    subscribe(name: string, listener: () => void) {
      let set = listeners.get(name);
      if (!set) {
        set = new Set();
        listeners.set(name, set);
      }
      set.add(listener);
      return () => {
        set.delete(listener);
      };
    },
    getFieldSnapshot,
    getStatus: () => status,
    getValues: () => values,
    getValue: (name: keyof V & string) => values[name],
    getControl,
    registerRules(name: string, fieldRules: FieldRules<V>) {
      rules.set(name, fieldRules);
      return () => {
        if (rules.get(name) === fieldRules) rules.delete(name);
        cancelAsync(meta(name));
      };
    },
    setOptions(next: UseFormOptions<V>) {
      options = next;
    },
    setValue: (name: keyof V & string, value: V[keyof V & string], opts?: { validate?: boolean }) =>
      setValue(name, value, opts),
    setError: (name: keyof V & string, message: string | readonly string[]) =>
      setError(name, message),
    setErrors,
    clearErrors,
    reset,
    submit,
    validate: async (name?: keyof V & string) => {
      const names = name ? [name] : orderedNames();
      await Promise.all(names.map((n) => validateField(n, "submit")));
      return names.every((n) => meta(n).errors.length === 0);
    },
    /** Abort timers and requests (called on unmount). */
    dispose() {
      for (const m of metas.values()) cancelAsync(m);
    },
  };
}

export type FormStore<V extends FormValues = FormValues> = ReturnType<typeof createFormStore<V>>;

/* -------------------------------------------------------------------------------------------------
 * Hooks
 * -----------------------------------------------------------------------------------------------*/

/**
 * A small form state manager: values, errors, touched, dirty, validating, submit state,
 * server errors and reset. Pass the result to `<Form form={form}>`.
 *
 * Not a full form library: flat field names only, no field arrays. For field arrays, nested
 * objects or very large forms, use React Hook Form or TanStack Form: every Motif input works
 * with them directly.
 */
export function useForm<V extends FormValues>(options: UseFormOptions<V>): FormStore<V> {
  const [store] = React.useState(() => createFormStore(options));
  React.useEffect(() => {
    store.setOptions(options);
  });
  React.useEffect(() => () => store.dispose(), [store]);

  const warn = options.warnOnUnsavedChanges ?? false;
  React.useEffect(() => {
    if (!warn) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!store.getStatus().isDirty) return;
      event.preventDefault();
      // Legacy browsers need returnValue set.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [warn, store]);

  return store;
}

/** One field's state; re-renders only when that field changes. */
export function useFormFieldState(form: FormStore, name: string) {
  return React.useSyncExternalStore(
    React.useCallback((listener) => form.subscribe(name, listener), [form, name]),
    () => form.getFieldSnapshot(name),
    () => form.getFieldSnapshot(name),
  );
}

/** Form-level status (submitting, validating, dirty, summary…). */
export function useFormStatusOf(form: FormStore) {
  return React.useSyncExternalStore(
    React.useCallback((listener) => form.subscribe("", listener), [form]),
    form.getStatus,
    form.getStatus,
  );
}
