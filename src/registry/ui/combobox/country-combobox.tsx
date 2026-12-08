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

/** One country. `flag` is an emoji so no image request is needed. */
export interface Country {
  /** ISO 3166-1 alpha-2, e.g. "CI". */
  code: string;
  name: string;
  /** International dialling prefix, e.g. "+225". */
  dial: string;
  flag: string;
}

/**
 * A short default list. Pass your own `countries` for the full set — this one only has to
 * demonstrate the search behaviour (diacritics, codes, dial codes).
 */
export const DEFAULT_COUNTRIES: readonly Country[] = [
  { code: "AU", name: "Australia", dial: "+61", flag: "🇦🇺" },
  { code: "BR", name: "Brazil", dial: "+55", flag: "🇧🇷" },
  { code: "CA", name: "Canada", dial: "+1", flag: "🇨🇦" },
  { code: "CI", name: "Côte d’Ivoire", dial: "+225", flag: "🇨🇮" },
  { code: "CZ", name: "Czechia", dial: "+420", flag: "🇨🇿" },
  { code: "DK", name: "Denmark", dial: "+45", flag: "🇩🇰" },
  { code: "EG", name: "Egypt", dial: "+20", flag: "🇪🇬" },
  { code: "FR", name: "France", dial: "+33", flag: "🇫🇷" },
  { code: "DE", name: "Germany", dial: "+49", flag: "🇩🇪" },
  { code: "IN", name: "India", dial: "+91", flag: "🇮🇳" },
  { code: "IE", name: "Ireland", dial: "+353", flag: "🇮🇪" },
  { code: "JP", name: "Japan", dial: "+81", flag: "🇯🇵" },
  { code: "KE", name: "Kenya", dial: "+254", flag: "🇰🇪" },
  { code: "MX", name: "México", dial: "+52", flag: "🇲🇽" },
  { code: "NL", name: "Netherlands", dial: "+31", flag: "🇳🇱" },
  { code: "NG", name: "Nigeria", dial: "+234", flag: "🇳🇬" },
  { code: "NO", name: "Norway", dial: "+47", flag: "🇳🇴" },
  { code: "PL", name: "Poland", dial: "+48", flag: "🇵🇱" },
  { code: "PT", name: "Portugal", dial: "+351", flag: "🇵🇹" },
  { code: "SG", name: "Singapore", dial: "+65", flag: "🇸🇬" },
  { code: "ZA", name: "South Africa", dial: "+27", flag: "🇿🇦" },
  { code: "KR", name: "South Korea", dial: "+82", flag: "🇰🇷" },
  { code: "ES", name: "España", dial: "+34", flag: "🇪🇸" },
  { code: "SE", name: "Sweden", dial: "+46", flag: "🇸🇪" },
  { code: "CH", name: "Switzerland", dial: "+41", flag: "🇨🇭" },
  { code: "TR", name: "Türkiye", dial: "+90", flag: "🇹🇷" },
  { code: "AE", name: "United Arab Emirates", dial: "+971", flag: "🇦🇪" },
  { code: "GB", name: "United Kingdom", dial: "+44", flag: "🇬🇧" },
  { code: "US", name: "United States", dial: "+1", flag: "🇺🇸" },
  { code: "VN", name: "Việt Nam", dial: "+84", flag: "🇻🇳" },
];

export type CountryComboboxProps = {
  countries?: readonly Country[];
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (code: string | null) => void;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  size?: ComboboxSize | null;
  className?: string;
  /** Show the dial code in the list. Default true. */
  showDialCode?: boolean;
};

/**
 * Country picker: searches the name, the ISO code and the dial code, and is
 * diacritic-insensitive, so "cote" finds "Côte d’Ivoire" and "viet" finds "Việt Nam".
 *
 * The value is the ISO code, which is what a form should submit.
 */
export function CountryCombobox({
  countries = DEFAULT_COUNTRIES,
  value,
  defaultValue,
  onValueChange,
  name,
  placeholder = "Select a country",
  disabled,
  required,
  size,
  className,
  showDialCode = true,
}: CountryComboboxProps) {
  return (
    <Combobox<string, Country>
      items={countries}
      getValue={(country) => country.code}
      getKey={(code) => code}
      getLabel={(country) => country.name}
      // The code and dial code match but are never highlighted, so the name stays readable.
      getKeywords={(country) => [country.code, country.dial, country.dial.replace("+", "")]}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      name={name}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      size={size}
      renderItem={(country) => (
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span aria-hidden="true" className="shrink-0 text-base leading-none">
            {country.flag}
          </span>
          <span className="min-w-0 flex-1 truncate">{country.name}</span>
          {showDialCode ? (
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {country.dial}
            </span>
          ) : null}
        </span>
      )}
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

export type MultiCountryComboboxProps = Omit<
  CountryComboboxProps,
  "value" | "defaultValue" | "onValueChange"
> & {
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (codes: string[]) => void;
  maxSelected?: number;
};

/** The same picker, multi-select with chips in the field. */
export function MultiCountryCombobox({
  countries = DEFAULT_COUNTRIES,
  value,
  defaultValue,
  onValueChange,
  name,
  placeholder = "Add countries",
  disabled,
  required,
  size,
  className,
  maxSelected,
}: MultiCountryComboboxProps) {
  return (
    <Combobox<string, Country>
      multiple
      items={countries}
      getValue={(country) => country.code}
      getKey={(code) => code}
      getLabel={(country) => country.name}
      getKeywords={(country) => [country.code, country.dial]}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      maxSelected={maxSelected}
      name={name}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      size={size}
      renderItem={(country) => (
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span aria-hidden="true" className="shrink-0 text-base leading-none">
            {country.flag}
          </span>
          <span className="min-w-0 flex-1 truncate">{country.name}</span>
        </span>
      )}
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
