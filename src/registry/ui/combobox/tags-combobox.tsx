import { cn } from "@/lib/utils";
import {
  Combobox,
  ComboboxChips,
  ComboboxClear,
  ComboboxContent,
  ComboboxField,
  ComboboxInput,
  ComboboxTrigger,
  type ComboboxSize,
} from "./combobox";

export interface TagOption {
  value: string;
  label: string;
}

export type TagsComboboxProps = {
  /** The tags offered in the list. */
  options?: readonly TagOption[];
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (tags: string[]) => void;
  /**
   * Create a tag that isn't in the list. May be async (the row shows a spinner and the menu
   * stays open until it resolves); throwing or rejecting shows the message inline.
   * Return the created value, or nothing to use the typed text.
   */
  onCreate?: (label: string) => string | undefined | Promise<string | undefined>;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  size?: ComboboxSize | null;
  className?: string;
  maxSelected?: number;
  /** Allow creating new tags. Default true. */
  creatable?: boolean;
};

/**
 * Multi-select tag picker with creation.
 *
 * Duplicates are prevented case- and diacritic-insensitively, so with "Café" already chosen
 * neither "cafe" nor "CAFE" offers a "Create" row.
 */
export function TagsCombobox({
  options = [],
  value,
  defaultValue,
  onValueChange,
  onCreate,
  name,
  placeholder = "Add tags…",
  disabled,
  required,
  size,
  className,
  maxSelected,
  creatable = true,
}: TagsComboboxProps) {
  return (
    <Combobox<string, TagOption>
      multiple
      items={options}
      getValue={(option) => option.value}
      getKey={(tag) => tag}
      getLabel={(option) => option.label}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      maxSelected={maxSelected}
      creatable={creatable}
      onCreate={onCreate}
      name={name}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      size={size}
      emptyMessage="No matching tags"
    >
      <ComboboxField className={cn(className)} size={size}>
        <ComboboxChips />
        <ComboboxInput />
        <ComboboxClear />
        <ComboboxTrigger />
      </ComboboxField>
      <ComboboxContent />
    </Combobox>
  );
}
