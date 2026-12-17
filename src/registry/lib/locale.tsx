import * as React from "react";

/**
 * One place to say what locale, direction, time zone and week start the UI is using.
 *
 * Why a provider at all? Before this, every date component took `locale`, `dir`, `timeZone` and
 * `weekStartsOn` props, and an app with a locale switcher had to thread four props through every
 * calendar, field and picker it rendered. The provider sets them once; components read what they
 * are not given.
 *
 * **Explicit props always win.** A component inside a `fr-FR` provider that is passed
 * `locale="ja-JP"` is Japanese. The provider supplies *defaults*, never overrides, so retro-fitting
 * it onto an existing component cannot change the behaviour of code that passes the prop — which is
 * what let Calendar adopt it without an API change.
 *
 * Every field is optional, and an omitted field falls through to the host environment: the
 * browser's locale (`Intl.DateTimeFormat().resolvedOptions()`), the document's `dir`, and the
 * host's time zone. That is also what you get with no provider at all, so `useLocale()` is safe to
 * call anywhere.
 */

/** Which clock a time field uses. Unused until Day 14's TimeField; defined here so the
 * provider's shape does not change when it lands. */
export type HourCycle = "h11" | "h12" | "h23" | "h24";

export type Direction = "ltr" | "rtl";

/** 0 = Sunday … 6 = Saturday, matching `@/lib/date`'s `WeekDay`. */
export type LocaleWeekDay = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface LocaleConfig {
  /** BCP-47 tag ("en-GB", "ar-EG"). Undefined = the host locale. */
  locale?: string;
  /** Writing direction. Undefined = derived from the locale, else the document. */
  dir?: Direction;
  /** IANA zone ("Asia/Tokyo") deciding which day is "today". Undefined = the host zone. */
  timeZone?: string;
  /** Overrides the locale's week start. */
  weekStartsOn?: LocaleWeekDay;
  /** For Day 14's time fields. */
  hourCycle?: HourCycle;
  /** Overrides the locale's digits ("arab" for ٠-٩, "latn" for 0-9). */
  numberingSystem?: string;
}

const LocaleContext = React.createContext<LocaleConfig | null>(null);

export interface LocaleProviderProps extends LocaleConfig {
  children?: React.ReactNode;
}

/**
 * Supplies locale defaults to every date and time component below it.
 *
 * Nested providers merge: an inner provider that only sets `timeZone` keeps the outer `locale`.
 * That makes a "times shown in Tokyo" subtree a one-line wrapper rather than a full restatement.
 *
 * It renders no DOM. Direction is a visual concern that belongs on an element you control, so set
 * `dir` on your own wrapper (or use `useLocaleDir()` to read it) rather than having this inject a
 * `<div>` into your layout.
 */
export function LocaleProvider({ children, ...config }: LocaleProviderProps) {
  const parent = React.useContext(LocaleContext);

  const value = React.useMemo<LocaleConfig>(() => {
    // Only defined keys override the parent, so `<LocaleProvider timeZone="…">` inside a
    // `fr-FR` provider stays French.
    const merged: LocaleConfig = { ...parent };
    if (config.locale !== undefined) merged.locale = config.locale;
    if (config.dir !== undefined) merged.dir = config.dir;
    if (config.timeZone !== undefined) merged.timeZone = config.timeZone;
    if (config.weekStartsOn !== undefined) merged.weekStartsOn = config.weekStartsOn;
    if (config.hourCycle !== undefined) merged.hourCycle = config.hourCycle;
    if (config.numberingSystem !== undefined) merged.numberingSystem = config.numberingSystem;
    return merged;
  }, [
    parent,
    config.locale,
    config.dir,
    config.timeZone,
    config.weekStartsOn,
    config.hourCycle,
    config.numberingSystem,
  ]);

  return <LocaleContext value={value}>{children}</LocaleContext>;
}

/**
 * The surrounding locale configuration, or an empty object with no provider.
 *
 * Every field may be undefined. A component reads its own prop first and falls back to this:
 * `const locale = localeProp ?? useLocale().locale;`
 */
export function useLocale(): LocaleConfig {
  return React.useContext(LocaleContext) ?? EMPTY;
}

/** Stable identity, so `useLocale()` with no provider never invalidates a memo. */
const EMPTY: LocaleConfig = {};

/**
 * Resolves the `locale` prop against the provider.
 *
 * The one-liner every retro-fitted component uses. Kept as a hook rather than inlined so the
 * precedence rule (prop wins) is stated in exactly one place.
 */
export function useResolvedLocale(localeProp?: string): string | undefined {
  // Read the context unconditionally (rules of hooks), then let the prop win.
  const config = useLocale();
  return localeProp ?? config.locale;
}

/** Resolves the `timeZone` prop against the provider. */
export function useResolvedTimeZone(timeZoneProp?: string): string | undefined {
  const config = useLocale();
  return timeZoneProp ?? config.timeZone;
}

/**
 * The effective writing direction: an explicit prop, then the provider, then the locale's own
 * direction, then "ltr".
 *
 * Note this is a *declared* direction, not the computed one. Components that must know how the
 * browser is actually laying an element out (arrow keys in a grid) still read
 * `getComputedStyle(el).direction`, because a parent `dir="rtl"` with no provider is real.
 */
export function useLocaleDir(dirProp?: Direction): Direction {
  const config = useLocale();
  if (dirProp) return dirProp;
  if (config.dir) return config.dir;
  return config.locale && isRTL(config.locale) ? "rtl" : "ltr";
}

const RTL_LANGUAGES = new Set(["ar", "he", "fa", "ur", "ps", "sd", "ug", "yi", "dv", "ku"]);

/**
 * Whether a BCP-47 tag is right-to-left.
 *
 * Duplicated from `@/lib/date-locale`'s `isRTLLocale` on purpose: this item must stay installable
 * on its own (a user copying `locale.tsx` for a non-date component should not be told to install
 * the whole date model), and the list is six lines of stable data.
 */
export function isRTL(locale: string): boolean {
  try {
    const resolved = new Intl.Locale(locale);
    const candidate = resolved as Intl.Locale & {
      getTextInfo?: () => { direction?: string };
      textInfo?: { direction?: string };
    };
    const info = candidate.getTextInfo?.() ?? candidate.textInfo;
    if (info?.direction) return info.direction === "rtl";
    return RTL_LANGUAGES.has(resolved.language);
  } catch {
    return RTL_LANGUAGES.has((locale.split(/[-_]/)[0] ?? "").toLowerCase());
  }
}

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

/**
 * Merges a partial `messages` override onto a component's English defaults.
 *
 * The convention every component with built-in strings follows: ship a `DEFAULT_*_MESSAGES`
 * object next to the component, accept `messages?: Partial<typeof DEFAULT>`, and resolve with
 * this. Values may be strings or functions (for interpolation), so a translator can reorder
 * the parts of a sentence instead of being handed a template with fixed slots.
 *
 * The result is memoized on the override's identity. Passing an object literal inline
 * (`messages={{ clear: "Effacer" }}`) therefore rebuilds it every render — cheap for a dozen
 * keys, but hoist the object if a component renders very often.
 */
export function useMessages<T extends object>(defaults: T, overrides?: Partial<T>): T {
  return React.useMemo(
    () => (overrides ? { ...defaults, ...definedOnly(overrides) } : defaults),
    // `defaults` is a module-level constant in every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [overrides],
  );
}

/**
 * Drops `undefined` values, so `{...defaults, ...overrides}` can't blank out a default.
 *
 * This matters because the usual way to pass an optional override is
 * `messages={{ clear: props.clearLabel }}`, which is `{ clear: undefined }` when the prop is
 * absent — and that would otherwise delete the default string.
 */
function definedOnly<T extends object>(value: Partial<T>): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(value) as (keyof T)[]) {
    if (value[key] !== undefined) out[key] = value[key];
  }
  return out;
}
