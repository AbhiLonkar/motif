import { cn } from "@/lib/utils";
import {
  Combobox,
  ComboboxClear,
  ComboboxContent,
  ComboboxField,
  ComboboxInput,
  ComboboxTrigger,
  type ComboboxSize,
} from "./combobox";

export interface InlineComboboxOption {
  value: string;
  label: string;
  keywords?: readonly string[];
  disabled?: boolean;
}

export type InlineComboboxProps = {
  options: readonly InlineComboboxOption[];
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  size?: ComboboxSize | null;
  className?: string;
};

/**
 * Inline completion (`aria-autocomplete="both"`).
 *
 * As you type, the rest of the best match is filled in and left selected, so typing
 * continues over it and Delete / Backspace discards it. Completion only happens while
 * ADDING characters at the end — deleting never re-completes, which would otherwise make
 * the field impossible to clear.
 */
export function InlineCombobox({
  options,
  value,
  defaultValue,
  onValueChange,
  name,
  placeholder = "Start typing…",
  disabled,
  required,
  size,
  className,
}: InlineComboboxProps) {
  return (
    <Combobox<string, InlineComboboxOption>
      items={options}
      getValue={(option) => option.value}
      getKey={(item) => item}
      getLabel={(option) => option.label}
      getKeywords={(option) => option.keywords}
      getDisabled={(option) => option.disabled ?? false}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      autoComplete="both"
      name={name}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      size={size}
    >
      <ComboboxField className={cn(className)} size={size}>
        <ComboboxInput />
        <ComboboxClear />
        <ComboboxTrigger />
      </ComboboxField>
      <ComboboxContent />
    </Combobox>
  );
}
