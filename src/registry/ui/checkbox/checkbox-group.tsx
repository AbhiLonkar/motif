import * as React from "react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { joinIds, useFieldContext } from "@/lib/use-field";
import {
  Checkbox,
  CheckboxGroupContext,
  type CheckboxGroupContextValue,
  type CheckboxGroupItem,
  type CheckboxSize,
} from "./checkbox";

/* -------------------------------------------------------------------------------------------------
 * Registered items (external store: items register from effects, the group reads them)
 * -----------------------------------------------------------------------------------------------*/

const NO_ITEMS: readonly CheckboxGroupItem[] = [];

function createItemStore() {
  let items: readonly CheckboxGroupItem[] = NO_ITEMS;
  const listeners = new Set<() => void>();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getItems: () => items,
    register(item: CheckboxGroupItem) {
      items = [...items, item];
      emit();
      return () => {
        items = items.filter((i) => i !== item);
        emit();
      };
    },
  };
}

/* -------------------------------------------------------------------------------------------------
 * Validation helpers
 * -----------------------------------------------------------------------------------------------*/

export type GroupMessage = string | ((limit: number) => string);

function resolveMessage(message: GroupMessage | undefined, limit: number, fallback: string) {
  if (typeof message === "function") return message(limit);
  return message ?? fallback;
}

const defaultMin = (n: number) =>
  n === 1 ? "Select at least 1 option." : `Select at least ${n} options.`;
const defaultMax = (n: number) =>
  n === 1 ? "You can select 1 option." : `You can select up to ${n} options.`;

/** Normalise `min` / `max`: non-finite or negative → undefined (no limit). */
export function normalizeLimit(value: number | undefined) {
  if (value === undefined || !Number.isFinite(value) || value < 0) return undefined;
  return Math.floor(value);
}

/** The select-all box state for a selection over the enabled values. */
export function getSelectAllState(
  selected: readonly string[],
  enabledValues: readonly string[],
): boolean | "indeterminate" {
  if (enabledValues.length === 0) return false;
  const count = enabledValues.filter((v) => selected.includes(v)).length;
  if (count === 0) return false;
  return count === enabledValues.length ? true : "indeterminate";
}

/* -------------------------------------------------------------------------------------------------
 * CheckboxGroup
 * -----------------------------------------------------------------------------------------------*/

export type CheckboxGroupSlot = "legend" | "items" | "selectAll" | "error";

export type CheckboxGroupProps = Omit<
  React.ComponentProps<"fieldset">,
  "defaultValue" | "value" | "onChange" | "name"
> & {
  /** Selected item values (controlled). */
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  /** Name of every checkbox (FormData has one entry per checked value). */
  name?: string;
  /** Minimum selected. Shown as an error after the user has interacted. */
  min?: number;
  /** Maximum selected. Further boxes can't be checked; a message explains why. */
  max?: number;
  minMessage?: GroupMessage;
  maxMessage?: GroupMessage;
  /** Adds a "Select all" box (label) that reflects and sets the enabled items. */
  selectAll?: React.ReactNode;
  legend?: React.ReactNode;
  orientation?: "vertical" | "horizontal";
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  invalid?: boolean;
  size?: CheckboxSize;
  classNames?: SlotClassNames<CheckboxGroupSlot>;
};

/**
 * A `<fieldset>` of checkboxes sharing one string[] value (controlled or uncontrolled), with
 * group-level `min` / `max` validation, an optional "Select all" with a correct indeterminate
 * state, orientation and disabled items. Every item is a native checkbox with the group's
 * `name`, so FormData gets one entry per checked value. Inside a Field it uses the Field's
 * label, description and errors; bound to a FormField it reads / writes the array value.
 */
export function CheckboxGroup({
  value: valueProp,
  defaultValue,
  onValueChange,
  name: nameProp,
  min: minProp,
  max: maxProp,
  minMessage,
  maxMessage,
  selectAll,
  legend,
  orientation = "vertical",
  disabled: disabledProp,
  readOnly = false,
  required: requiredProp,
  invalid: invalidProp,
  size,
  classNames,
  className,
  children,
  onBlur,
  ref,
  ...rest
}: CheckboxGroupProps) {
  const field = useFieldContext();
  const baseId = React.useId();
  const errorId = `${baseId}-error`;
  const control = field?.control ?? null;
  const bound =
    control && valueProp === undefined && defaultValue === undefined && onValueChange === undefined
      ? control
      : null;

  const [value, setValue] = useControllableState<string[]>({
    value: bound
      ? Array.isArray(bound.value)
        ? bound.value.filter((v): v is string => typeof v === "string")
        : []
      : valueProp,
    defaultValue: defaultValue ?? [],
    onChange: bound ? (next) => bound.setValue(next) : onValueChange,
  });

  const min = normalizeLimit(minProp);
  const max = normalizeLimit(maxProp);
  const disabled = disabledProp ?? field?.disabled ?? false;
  const required = requiredProp ?? field?.required ?? false;
  const name = nameProp ?? control?.name;

  const [store] = React.useState(createItemStore);
  const items = React.useSyncExternalStore(store.subscribe, store.getItems, store.getItems);
  const enabledValues = items.filter((i) => !i.disabled).map((i) => i.value);

  const [touched, setTouched] = React.useState(false);
  const [refused, setRefused] = React.useState(false);

  const atMax = max !== undefined && value.length >= max;
  const minError =
    min !== undefined && touched && value.length < min
      ? resolveMessage(minMessage, min, defaultMin(min))
      : null;
  const maxError =
    refused && max !== undefined ? resolveMessage(maxMessage, max, defaultMax(max)) : null;
  const ownError = maxError ?? minError;
  const invalid = invalidProp ?? (Boolean(ownError) || (field?.invalid ?? false));

  const toggle = React.useCallback(
    (itemValue: string, checked: boolean) => {
      setTouched(true);
      setRefused(false);
      setValue((previous) => {
        const without = previous.filter((v) => v !== itemValue);
        return checked ? [...without, itemValue] : without;
      });
    },
    [setValue],
  );
  const refuse = React.useCallback(() => setRefused(true), []);

  const rootRef = React.useRef<HTMLFieldSetElement | null>(null);
  const setRoot = React.useCallback(
    (node: HTMLFieldSetElement | null) => {
      rootRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
      // FormField focuses the first invalid field: hand it something whose focus() lands on the
      // first enabled checkbox.
      bound?.ref(
        node
          ? ({
              focus: (options?: FocusOptions) =>
                node.querySelector<HTMLInputElement>("input:not(:disabled)")?.focus(options),
            } as unknown as HTMLElement)
          : null,
      );
    },
    [ref, bound],
  );

  // Native form submission: block it (and show the browser bubble) while below `min`.
  React.useEffect(() => {
    const first = rootRef.current?.querySelector<HTMLInputElement>("input[type=checkbox]");
    first?.setCustomValidity(
      min !== undefined && value.length < min
        ? resolveMessage(minMessage, min, defaultMin(min))
        : "",
    );
  }, [min, minMessage, value.length, items.length]);

  const context = React.useMemo<CheckboxGroupContextValue>(
    () => ({
      name,
      value,
      toggle,
      disabled,
      readOnly,
      required,
      invalid,
      size,
      register: store.register,
      refuse,
      atMax,
    }),
    [
      name,
      value,
      toggle,
      disabled,
      readOnly,
      required,
      invalid,
      size,
      store.register,
      refuse,
      atMax,
    ],
  );

  const selectAllState = getSelectAllState(value, enabledValues);
  const onSelectAll = (checked: boolean) => {
    setTouched(true);
    setRefused(false);
    setValue((previous) => {
      const disabledSelected = previous.filter((v) => !enabledValues.includes(v));
      if (!checked) return disabledSelected;
      const next = [...disabledSelected, ...enabledValues];
      return max !== undefined ? next.slice(0, max) : next;
    });
  };

  const hasLegend = legend !== undefined && legend !== null && legend !== false;

  return (
    <CheckboxGroupContext.Provider value={context}>
      <fieldset
        {...rest}
        ref={setRoot}
        id={rest.id ?? (field ? field.controlId : undefined)}
        data-slot="checkbox-group"
        data-orientation={orientation}
        data-disabled={dataAttr(disabled)}
        data-invalid={dataAttr(invalid)}
        aria-labelledby={
          rest["aria-labelledby"] ?? (!hasLegend && field ? field.labelId : undefined)
        }
        aria-describedby={joinIds(
          rest["aria-describedby"],
          field?.describedBy,
          ownError && errorId,
        )}
        aria-required={required || undefined}
        disabled={disabled || undefined}
        onBlur={(event) => {
          onBlur?.(event);
          const next = event.relatedTarget;
          if (next instanceof Node && event.currentTarget.contains(next)) return;
          setTouched(true);
          bound?.onBlur();
          field?.markTouched();
        }}
        className={cn("grid min-w-0 gap-2 border-0 p-0 disabled:opacity-60", className)}
      >
        {hasLegend && (
          <legend
            data-slot="checkbox-group-legend"
            className={cn("mb-1 text-sm font-medium text-foreground", classNames?.legend)}
          >
            {legend}
          </legend>
        )}
        {selectAll !== undefined && selectAll !== null && selectAll !== false && (
          <div
            data-slot="checkbox-group-select-all"
            className={cn("font-medium", classNames?.selectAll)}
          >
            <Checkbox
              unbound
              label={selectAll}
              checked={selectAllState}
              size={size}
              disabled={disabled || enabledValues.length === 0}
              onCheckedChange={onSelectAll}
            />
          </div>
        )}
        <div
          data-slot="checkbox-group-items"
          data-orientation={orientation}
          className={cn(
            "flex gap-x-6 gap-y-2.5",
            orientation === "vertical" ? "flex-col" : "flex-row flex-wrap",
            selectAll ? "ps-7" : "",
            classNames?.items,
          )}
        >
          {children}
        </div>
        <div
          data-slot="checkbox-group-error"
          id={errorId}
          aria-live="polite"
          className={cn("text-sm text-destructive empty:hidden", classNames?.error)}
        >
          {ownError}
        </div>
      </fieldset>
    </CheckboxGroupContext.Provider>
  );
}
