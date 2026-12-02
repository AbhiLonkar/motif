/**
 * Validators and Standard Schema support for Motif forms. No dependencies: the Standard
 * Schema interface (https://standardschema.dev) is typed locally, so Zod (3.24+), Valibot,
 * ArkType… schemas work without Motif depending on them.
 */

/* -------------------------------------------------------------------------------------------------
 * Validator types
 * -----------------------------------------------------------------------------------------------*/

/** A message, several messages, or nothing (valid). */
export type ValidationResult = string | readonly string[] | undefined | null | void;

export type FormValues = Record<string, unknown>;

/** Sync validator: `(value, allValues) => message | messages | undefined`. */
export type Validator<T = unknown, V extends FormValues = FormValues> = (
  value: T,
  values: V,
) => ValidationResult;

export interface AsyncValidatorContext<V extends FormValues = FormValues> {
  /** Aborted when the value changes again, on timeout, or on unmount. Pass it to fetch(). */
  signal: AbortSignal;
  values: V;
}

/** Async validator: receives an AbortSignal; resolve with a message to fail. */
export type AsyncValidator<T = unknown, V extends FormValues = FormValues> = (
  value: T,
  context: AsyncValidatorContext<V>,
) => Promise<ValidationResult>;

/** Messages as a list (empty = valid). */
export function toMessages(result: ValidationResult): string[] {
  if (result === undefined || result === null || result === "") return [];
  if (typeof result === "string") return [result];
  return result.filter((m) => typeof m === "string" && m.length > 0);
}

/** Run sync validators in order and collect every message. */
export function runValidators<T, V extends FormValues>(
  validators: Validator<T, V> | readonly Validator<T, V>[] | undefined,
  value: T,
  values: V,
): string[] {
  if (!validators) return [];
  const list = typeof validators === "function" ? [validators] : validators;
  return list.flatMap((validate) => toMessages(validate(value, values)));
}

/* -------------------------------------------------------------------------------------------------
 * Built-in validators
 * -----------------------------------------------------------------------------------------------*/

/** True for undefined, null, "", whitespace-only strings and empty arrays. */
export function isEmpty(value: unknown) {
  if (value === undefined || value === null) return true;
  if (typeof value === "string") return value.trim() === "";
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

const lengthOf = (value: unknown) =>
  typeof value === "string" || Array.isArray(value) ? value.length : 0;

export const required =
  (message = "This field is required."): Validator =>
  (value) =>
    isEmpty(value) ? message : undefined;

export const minLength =
  (min: number, message?: string): Validator =>
  (value) =>
    !isEmpty(value) && lengthOf(value) < min
      ? (message ?? `Use at least ${min} characters.`)
      : undefined;

export const maxLength =
  (max: number, message?: string): Validator =>
  (value) =>
    lengthOf(value) > max ? (message ?? `Use at most ${max} characters.`) : undefined;

export const pattern =
  (regex: RegExp, message = "The format is not valid."): Validator =>
  (value) => {
    if (isEmpty(value)) return undefined;
    // Reset lastIndex so global / sticky regexes behave the same on every call.
    regex.lastIndex = 0;
    return regex.test(String(value)) ? undefined : message;
  };

// Pragmatic email check (what browsers' type=email accepts, roughly).
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const email = (message = "Enter a valid email address."): Validator =>
  pattern(EMAIL, message);

const toNumber = (value: unknown) =>
  typeof value === "number"
    ? value
    : typeof value === "string" && value.trim() !== ""
      ? Number(value)
      : NaN;

export const min =
  (minimum: number, message?: string): Validator =>
  (value) => {
    if (isEmpty(value)) return undefined;
    const n = toNumber(value);
    return Number.isFinite(n) && n < minimum
      ? (message ?? `Must be at least ${minimum}.`)
      : undefined;
  };

export const max =
  (maximum: number, message?: string): Validator =>
  (value) => {
    if (isEmpty(value)) return undefined;
    const n = toNumber(value);
    return Number.isFinite(n) && n > maximum
      ? (message ?? `Must be at most ${maximum}.`)
      : undefined;
  };

/** Equal to another field (e.g. confirm password). Pair with `deps={[field]}` on FormField. */
export const matchesField =
  (field: string, message = "The values don't match."): Validator =>
  (value, values) =>
    isEmpty(value) || value === values[field] ? undefined : message;

/* -------------------------------------------------------------------------------------------------
 * Standard Schema (typed locally; https://standardschema.dev, v1)
 * -----------------------------------------------------------------------------------------------*/

export interface StandardSchemaV1<Input = unknown, Output = Input> {
  readonly "~standard": StandardSchemaV1.Props<Input, Output>;
}

// eslint-disable-next-line @typescript-eslint/no-namespace
export declare namespace StandardSchemaV1 {
  interface Props<Input = unknown, Output = Input> {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => Result<Output> | Promise<Result<Output>>;
    readonly types?: Types<Input, Output> | undefined;
  }
  type Result<Output> = SuccessResult<Output> | FailureResult;
  interface SuccessResult<Output> {
    readonly value: Output;
    readonly issues?: undefined;
  }
  interface FailureResult {
    readonly issues: readonly Issue[];
  }
  interface Issue {
    readonly message: string;
    readonly path?: readonly (PropertyKey | PathSegment)[] | undefined;
  }
  interface PathSegment {
    readonly key: PropertyKey;
  }
  interface Types<Input = unknown, Output = Input> {
    readonly input: Input;
    readonly output: Output;
  }
}

export function isStandardSchema(value: unknown): value is StandardSchemaV1 {
  return (
    typeof value === "object" &&
    value !== null &&
    "~standard" in value &&
    typeof (value as StandardSchemaV1)["~standard"]?.validate === "function"
  );
}

/** First path key of an issue as a field name ("" for form-level issues). */
export function issuePath(issue: StandardSchemaV1.Issue) {
  const first = issue.path?.[0];
  if (first === undefined) return "";
  const key = typeof first === "object" && first !== null ? first.key : first;
  return String(key);
}

/** Validate one value against a schema → messages. */
export async function validateWithSchema(schema: StandardSchemaV1, value: unknown) {
  const result = await schema["~standard"].validate(value);
  return result.issues ? result.issues.map((issue) => issue.message) : [];
}

/**
 * Validate a whole values object against a schema → errors per field name ("" holds
 * form-level issues).
 */
export async function validateFormWithSchema(
  schema: StandardSchemaV1,
  values: FormValues,
): Promise<Record<string, string[]>> {
  const result = await schema["~standard"].validate(values);
  const errors: Record<string, string[]> = {};
  for (const issue of result.issues ?? []) {
    const key = issuePath(issue);
    (errors[key] ??= []).push(issue.message);
  }
  return errors;
}
