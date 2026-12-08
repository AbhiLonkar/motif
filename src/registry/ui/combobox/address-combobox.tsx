import * as React from "react";
import { MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAsyncOptions, type LoadOptions } from "@/lib/use-async-options";
import {
  Combobox,
  ComboboxClear,
  ComboboxContent,
  ComboboxField,
  ComboboxInput,
  type ComboboxSize,
} from "./combobox";

/** A geocoder result. `description` is the single line shown in the list. */
export interface AddressSuggestion {
  id: string;
  description: string;
  /** The structured parts a form wants to fill. */
  address: StructuredAddress;
}

export interface StructuredAddress {
  line1: string;
  line2?: string;
  city: string;
  region?: string;
  postalCode?: string;
  country: string;
}

export type AddressComboboxProps = {
  /** Query a geocoding service. Abort with `signal`; stale responses are dropped. */
  loadSuggestions: LoadOptions<AddressSuggestion>;
  /** Called with the structured address when one is picked. */
  onSelectAddress?: (address: StructuredAddress, suggestion: AddressSuggestion) => void;
  defaultInputValue?: string;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  size?: ComboboxSize | null;
  className?: string;
  debounceMs?: number;
  /** Don't search until the query is this long. Default 3. */
  minLength?: number;
};

/**
 * Address autocomplete over an async geocoder.
 *
 * It is `freeSolo`: a typed address the geocoder doesn't know is still a valid value, so the
 * field never erases what someone typed. Picking a suggestion hands the caller the structured
 * parts to fill city / postcode / country.
 */
export function AddressCombobox({
  loadSuggestions,
  onSelectAddress,
  defaultInputValue = "",
  name,
  placeholder = "Start typing an address…",
  disabled,
  required,
  size,
  className,
  debounceMs = 350,
  minLength = 3,
}: AddressComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState(defaultInputValue);

  const async = useAsyncOptions(loadSuggestions, query, {
    enabled: open,
    debounceMs,
    minLength,
  });

  const tooShort = async.status === "too-short";

  return (
    <Combobox<AddressSuggestion | string, AddressSuggestion>
      items={async.items}
      getKey={(value) => (typeof value === "string" ? value : value.id)}
      getLabel={(suggestion) => suggestion.description}
      filter={null}
      freeSolo
      open={open}
      onOpenChange={setOpen}
      inputValue={query}
      onInputChange={setQuery}
      onValueChange={(value) => {
        if (value && typeof value !== "string") onSelectAddress?.(value.address, value);
      }}
      loading={async.loading}
      error={async.error}
      onRetry={async.retry}
      hasMore={async.hasMore}
      onLoadMore={async.loadMore}
      emptyMessage={tooShort ? `Type ${minLength}+ characters` : "No matching addresses"}
      name={name}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      size={size}
      renderItem={(suggestion) => (
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <MapPin aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{suggestion.description}</span>
        </span>
      )}
    >
      <ComboboxField className={cn(className)} size={size}>
        <ComboboxInput />
        <ComboboxClear />
      </ComboboxField>
      <ComboboxContent />
    </Combobox>
  );
}
