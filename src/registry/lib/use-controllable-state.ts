import * as React from "react";

export interface UseControllableStateOptions<T> {
  /** Controlled value. `undefined` means uncontrolled (use `null` for "no value"). */
  value?: T;
  /** Initial value when uncontrolled. */
  defaultValue: T;
  /** Called whenever the value should change, in both modes. Not called if unchanged. */
  onChange?: (value: T) => void;
}

/**
 * State that can be controlled (`value` + `onChange`) or uncontrolled (`defaultValue`).
 * Naming convention for component props: `value` / `defaultValue` / `onValueChange`,
 * `open` / `defaultOpen` / `onOpenChange`, `selected` / `defaultSelected` /
 * `onSelectedChange`.
 *
 * @example
 * const [open, setOpen] = useControllableState({
 *   value: props.open, defaultValue: props.defaultOpen ?? false, onChange: props.onOpenChange,
 * });
 */
export function useControllableState<T>({
  value,
  defaultValue,
  onChange,
}: UseControllableStateOptions<T>) {
  const [internal, setInternal] = React.useState<T>(defaultValue);
  const controlled = value !== undefined;
  const current = controlled ? value : internal;

  const setValue = React.useCallback(
    (next: T | ((previous: T) => T)) => {
      const resolved = typeof next === "function" ? (next as (previous: T) => T)(current) : next;
      if (Object.is(resolved, current)) return;
      if (!controlled) setInternal(resolved);
      onChange?.(resolved);
    },
    [controlled, current, onChange],
  );

  return [current, setValue] as const;
}
