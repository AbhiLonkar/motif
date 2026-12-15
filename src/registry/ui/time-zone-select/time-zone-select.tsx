import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, ChevronDown, X } from "lucide-react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { FloatingPanel } from "@/lib/floating";
import { useVirtualList } from "@/lib/use-virtual-list";
import { useFieldContext, useFieldControl, warnIfUnlabelled } from "@/lib/use-field";
import { useLocale, useMessages } from "@/lib/locale";
import { rankItems, type FilterMode, type MatchRange } from "@/lib/filter";
import { Highlight } from "@/lib/highlight";
import {
  useListNavigation,
  usePointerMoveHighlight,
  useResultAnnouncement,
} from "@/lib/use-list-navigation";
import { TICK_MINUTE, useTicker } from "@/lib/use-ticker";
import {
  canonicalizeTimeZone,
  formatOffset,
  getLocalTimeZone,
  getOffset,
  getTimeZoneName,
  isValidTimeZone,
} from "@/lib/timezone";

/**
 * A searchable, virtualized picker for an IANA time zone.
 *
 * **Why this is not a `<select>` and not the Combobox family.** There are ~420 zones; a native
 * select is unusable at that size, and search has to cover more than the identifier — a user
 * looking for their zone types "Mumbai", or "IST", or "+5:30", none of which appears in
 * "Asia/Kolkata". And a registry component may not import another family (`check:registry`), so the
 * small amount of combobox machinery it needs is built here on the shared primitives
 * (`@/lib/filter`, `@/lib/use-list-navigation`, `@/lib/use-virtual-list`, `@/lib/floating`) rather
 * than copied from `ui/combobox`.
 *
 * **Focus model: virtual (`aria-activedescendant`).** DOM focus never leaves the text input, so the
 * user can keep typing while the highlight moves. Options are plain `role="option"` elements that
 * are never focused, highlighted with `data-active:` rather than `focus:` styling. This is the
 * Combobox / Command side of the focus model in CLAUDE.md, not the menu side.
 *
 * **The option list is derived, not bundled.** `Intl.supportedValuesOf("timeZone")` gives the
 * host's own, always-current list; a bundled copy would rot the first time a country changed its
 * rules. Entries are canonicalized (so "Asia/Calcutta" and "Asia/Kolkata" are one option, not two)
 * and deduped, UTC is always present, and a `FALLBACK_ZONES` list covers engines without the API.
 *
 * **Offsets move.** Every label shows the offset *at `referenceDate`*, because "(UTC-05:00) Eastern
 * Time" is right in January and wrong in July. The default reference is now, re-read on the shared
 * minute ticker when live times are shown.
 */

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

export interface TimeZoneSelectMessages {
  placeholder: string;
  /** The chevron button's accessible name. */
  showList: string;
  clear: string;
  empty: string;
  /** The group heading above the browser's own zone. */
  detected: string;
  recent: string;
  /** Polite announcement of how many zones matched. */
  results: (count: number) => string;
}

export const DEFAULT_TIME_ZONE_SELECT_MESSAGES: TimeZoneSelectMessages = {
  placeholder: "Search time zones…",
  showList: "Show time zones",
  clear: "Clear",
  empty: "No matching time zone",
  detected: "Detected",
  recent: "Recent",
  results: (count) => (count === 1 ? "1 time zone" : `${count} time zones`),
};

/* -------------------------------------------------------------------------------------------------
 * The zone list
 * -----------------------------------------------------------------------------------------------*/

/**
 * A minimal spread of zones for engines without `Intl.supportedValuesOf`.
 *
 * Deliberately short: it is a fallback, not a database. One zone per major offset and region, so a
 * user on such an engine can still pick something sensible, and `zones` lets an app supply its own
 * list when it needs full coverage there.
 */
export const FALLBACK_ZONES: readonly string[] = [
  "UTC",
  "Pacific/Midway",
  "Pacific/Honolulu",
  "America/Anchorage",
  "America/Los_Angeles",
  "America/Denver",
  "America/Chicago",
  "America/New_York",
  "America/Halifax",
  "America/St_Johns",
  "America/Sao_Paulo",
  "Atlantic/Azores",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "Europe/Athens",
  "Europe/Moscow",
  "Africa/Lagos",
  "Africa/Cairo",
  "Africa/Johannesburg",
  "Africa/Nairobi",
  "Asia/Jerusalem",
  "Asia/Dubai",
  "Asia/Karachi",
  "Asia/Kolkata",
  "Asia/Kathmandu",
  "Asia/Dhaka",
  "Asia/Bangkok",
  "Asia/Shanghai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Seoul",
  "Australia/Perth",
  "Australia/Adelaide",
  "Australia/Sydney",
  "Australia/Lord_Howe",
  "Pacific/Auckland",
  "Pacific/Chatham",
  "Pacific/Kiritimati",
];

/**
 * Every zone the host knows, canonicalized, deduped and sorted, with UTC always present.
 *
 * Canonicalizing first is what makes the dedupe real: engines disagree about whether they
 * canonicalize their own output, so "US/Eastern" and "America/New_York" can both appear in the raw
 * list and are the same zone. An unknown identifier is dropped rather than shown, because a zone
 * `Intl` cannot format has no offset and no name to display.
 */
export function listTimeZones(extra?: readonly string[]): string[] {
  let raw: readonly string[] = FALLBACK_ZONES;
  try {
    const supported = (
      Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
    ).supportedValuesOf?.("timeZone");
    if (supported && supported.length > 0) raw = supported;
  } catch {
    raw = FALLBACK_ZONES;
  }

  const seen = new Set<string>();
  const out: string[] = [];
  for (const zone of [...raw, ...(extra ?? []), "UTC"]) {
    if (typeof zone !== "string" || zone === "") continue;
    if (!isValidTimeZone(zone)) continue;
    const canonical = canonicalizeTimeZone(zone);
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    out.push(canonical);
  }
  out.sort((a, b) => a.localeCompare(b, "en"));
  return out;
}

/* -------------------------------------------------------------------------------------------------
 * Option model
 * -----------------------------------------------------------------------------------------------*/

export interface TimeZoneOption {
  /** The canonical IANA id. Also the FormData value and the DOM key. */
  id: string;
  /** "(UTC+05:30) India Standard Time · Kolkata" */
  label: string;
  /** The region segment of the id ("Asia"), used by `groupBy="region"`. */
  region: string;
  /** The city segment, underscores replaced ("Kolkata", "New York"). */
  city: string;
  /** The long generic name ("India Standard Time"), stable across DST. */
  name: string;
  /** The short name at the reference instant ("IST", "GMT+5:30"). */
  abbreviation: string;
  offsetMinutes: number;
  /** Everything else that matches but is never highlighted: aliases, offsets, the raw id. */
  keywords: string[];
  /** Element id for aria-activedescendant. */
  elementId: string;
  /** Which pinned group it belongs to, if any. */
  pinned?: "detected" | "recent" | undefined;
}

/** "Asia/Kolkata" → "Kolkata"; "America/Argentina/Buenos_Aires" → "Buenos Aires". */
export function cityOf(id: string): string {
  const parts = id.split("/");
  return (parts[parts.length - 1] ?? id).replace(/_/g, " ");
}

/** "Asia/Kolkata" → "Asia"; "UTC" → "UTC". */
export function regionOf(id: string): string {
  const parts = id.split("/");
  return parts.length > 1 ? (parts[0] ?? id) : id;
}

/**
 * Builds the searchable label and keywords for one zone at an instant.
 *
 * The keyword list is where the "type anything" promise is kept. A user searching for their own
 * zone types one of: the city, the region, the long name, the abbreviation, or the offset — in any
 * of several written forms ("+5:30", "+05:30", "UTC+5:30", "GMT+5:30"). All of those go in
 * `keywords`, which `@/lib/filter` matches but never highlights, so the visible label stays clean
 * while the search covers everything.
 */
export function buildTimeZoneOption(
  id: string,
  referenceMs: number,
  locale: string | undefined,
  elementId: string,
): TimeZoneOption {
  const offsetMinutes = getOffset(referenceMs, id);
  const offsetText = formatOffset(offsetMinutes);
  const city = cityOf(id);
  const region = regionOf(id);

  // "longGeneric" names the ZONE ("Eastern Time"), not the current offset ("Eastern Standard
  // Time"), which is the right choice for a picker: a list that says "Standard" in July is wrong.
  let name = getTimeZoneName(referenceMs, id, { locale, style: "longGeneric" });
  // Thin CLDR data falls back to the offset; a plain "long" name beats repeating the offset.
  if (name === formatOffset(offsetMinutes, { utcPrefix: true })) {
    name = getTimeZoneName(referenceMs, id, { locale, style: "long" });
  }
  const abbreviation = getTimeZoneName(referenceMs, id, { locale, style: "short" });

  const label =
    name && name !== city
      ? `(UTC${offsetText}) ${name} · ${city}`
      : `(UTC${offsetText}) ${city}`;

  const hours = Math.trunc(Math.abs(offsetMinutes) / 60);
  const minutes = Math.abs(offsetMinutes) % 60;
  const sign = offsetMinutes < 0 ? "-" : "+";
  // Unpadded ("+5:30") as well as padded ("+05:30"): people type both, and a search that only
  // accepts one of them fails silently for half its users.
  const unpadded = `${sign}${hours}:${String(minutes).padStart(2, "0")}`;

  return {
    id,
    label,
    region,
    city,
    name,
    abbreviation,
    offsetMinutes,
    keywords: [
      id,
      id.replace(/_/g, " "),
      city,
      region,
      name,
      abbreviation,
      offsetText,
      unpadded,
      `UTC${offsetText}`,
      `UTC${unpadded}`,
      `GMT${offsetText}`,
      `GMT${unpadded}`,
    ].filter((entry, index, all) => entry !== "" && all.indexOf(entry) === index),
    elementId,
  };
}

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/** Mirrors the Combobox / Input field box (no cross-family import), so they line up in a form. */
export const timeZoneSelectVariants = cva(
  [
    "[--time-zone-select-font-size:0.875rem]",
    "relative flex w-full min-w-0 items-center gap-1.5 rounded-md border border-input bg-background text-start text-base text-foreground shadow-xs md:text-(length:--time-zone-select-font-size)",
    "transition-[border-color,box-shadow,background-color] duration-motion-fast ease-motion-out",
    "focus-within:border-ring focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background",
    "hover:border-ring/60 focus-within:hover:border-ring",
    "has-disabled:cursor-not-allowed has-disabled:opacity-50 has-disabled:hover:border-input",
    "data-invalid:border-destructive data-invalid:focus-within:ring-destructive",
    "data-[state=open]:border-ring",
  ],
  {
    variants: {
      size: {
        sm: "min-h-8 px-2 [--time-zone-select-font-size:0.8125rem]",
        md: "min-h-10 px-2.5",
        lg: "min-h-12 px-3 [--time-zone-select-font-size:1rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type TimeZoneSelectSize = NonNullable<
  VariantProps<typeof timeZoneSelectVariants>["size"]
>;

export type TimeZoneSelectSlot =
  | "field"
  | "input"
  | "trigger"
  | "clear"
  | "content"
  | "list"
  | "item"
  | "group-label"
  | "empty"
  | "time";

/* -------------------------------------------------------------------------------------------------
 * Props
 * -----------------------------------------------------------------------------------------------*/

/** How the list is divided. "region" is the IANA area; "offset" sorts by UTC offset. */
export type TimeZoneGroupBy = "region" | "offset" | "none";

export type TimeZoneSelectProps = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "children"
> & {
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;

  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;

  /** Override the zone list entirely (a product that supports only a few regions). */
  zones?: readonly string[];
  /** Extra identifiers to include beyond the host's list. */
  additionalZones?: readonly string[];
  /**
   * The instant the offsets and names are computed at. Default: now.
   *
   * It matters: a booking form for next July should show July's offsets, not today's.
   */
  referenceDate?: number;

  groupBy?: TimeZoneGroupBy;
  /** Put the browser's own zone at the top under a "Detected" heading. Default true. */
  showDetected?: boolean;
  /** Recently used ids, pinned above the list in the given order. */
  recentZones?: readonly string[];
  /**
   * Show each option's current local time, updated on the ONE shared minute ticker at the list
   * level. Default false, because it is only worth the row width when the user is comparing zones.
   */
  showCurrentTime?: boolean;

  /** "contains" (default) or "fuzzy". */
  filterMode?: FilterMode;
  /** Virtualize above this many options, or false. Default 60. */
  virtualize?: boolean | number;
  rowHeight?: number;

  locale?: string;
  size?: TimeZoneSelectSize | null;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  invalid?: boolean;
  /** Submits the IANA id in a hidden input, so plain `<form>` + FormData works. */
  name?: string;
  form?: string;
  placeholder?: string;
  dir?: "ltr" | "rtl";
  messages?: Partial<TimeZoneSelectMessages>;
  classNames?: SlotClassNames<TimeZoneSelectSlot>;
  /** Spread on the real `<input role="combobox">`. */
  inputProps?: Omit<React.ComponentProps<"input">, "value" | "onChange" | "type" | "role">;
};

const DEFAULT_VIRTUALIZE_THRESHOLD = 60;
const DEFAULT_ROW_HEIGHT = 40;

/* -------------------------------------------------------------------------------------------------
 * TimeZoneSelect
 * -----------------------------------------------------------------------------------------------*/

export function TimeZoneSelect({
  value: valueProp,
  defaultValue,
  onValueChange,
  open: openProp,
  defaultOpen,
  onOpenChange,
  zones,
  additionalZones,
  referenceDate,
  groupBy = "region",
  showDetected = true,
  recentZones,
  showCurrentTime = false,
  filterMode = "contains",
  virtualize = true,
  rowHeight = DEFAULT_ROW_HEIGHT,
  locale: localeProp,
  size,
  disabled: disabledProp,
  readOnly: readOnlyProp,
  required: requiredProp,
  invalid: invalidProp,
  name: nameProp,
  form,
  placeholder,
  dir,
  messages: messagesProp,
  classNames,
  className,
  inputProps,
  ...rest
}: TimeZoneSelectProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const messages = useMessages(DEFAULT_TIME_ZONE_SELECT_MESSAGES, messagesProp);
  const baseId = React.useId();
  const listId = `${baseId}-list`;

  const field = useFieldContext();
  const { props: fieldProps } = useFieldControl({
    ...(inputProps ?? {}),
    name: nameProp,
    disabled: disabledProp,
    readOnly: readOnlyProp,
    required: requiredProp,
    "aria-invalid": inputProps?.["aria-invalid"] ?? (invalidProp ? true : undefined),
  });
  const disabled = fieldProps.disabled ?? false;
  const readOnly = fieldProps.readOnly ?? false;
  const required = fieldProps.required ?? false;
  const invalid = (fieldProps["aria-invalid"] ?? undefined) === true;
  const name = fieldProps.name;

  // Bind to form state only when the consumer isn't controlling the value themselves.
  const control = field?.control;
  const bound =
    control && valueProp === undefined && defaultValue === undefined && !onValueChange
      ? control
      : null;

  const [innerValue, setInnerValue] = useControllableState<string | null>({
    value: valueProp,
    defaultValue: defaultValue ?? null,
    onChange: onValueChange,
  });
  const value = bound ? readBoundZone(bound.value) : innerValue;

  const setValue = React.useCallback(
    (next: string | null) => {
      if (bound) bound.setValue(next ?? "");
      else setInnerValue(next);
    },
    [bound, setInnerValue],
  );

  const [open, setOpenState] = useControllableState<boolean>({
    value: openProp,
    defaultValue: defaultOpen ?? false,
    onChange: onOpenChange,
  });

  /* ---- the live clock: ONE subscription for the whole list ---- */

  /**
   * The minute ticker is subscribed **here**, at the list level, not in each row.
   *
   * Four hundred rows each calling `useTicker` would be four hundred subscriptions — which the
   * shared registry would collapse into one timer, but still four hundred `useSyncExternalStore`
   * subscriptions and four hundred re-renders per tick. One subscription re-renders this component,
   * which re-renders the ~15 rows the virtualizer has mounted.
   */
  const tick = useTicker(TICK_MINUTE, showCurrentTime && open);
  const referenceMs = referenceDate ?? (showCurrentTime && tick !== 0 ? tick : nowMs());

  /* ---- options ---- */

  const ids = React.useMemo(
    () => (zones ? listTimeZones(zones) : listTimeZones(additionalZones)),
    [zones, additionalZones],
  );

  const detected = React.useMemo(
    () => (showDetected ? getLocalTimeZone() : null),
    [showDetected],
  );

  /**
   * Offsets change with the reference instant, so the options are rebuilt when it does — but only
   * when it crosses a **minute**, since offsets are whole minutes and rebuilding four hundred
   * options on every millisecond of a `Date.now()` default would be absurd.
   */
  const referenceMinute = Math.floor(referenceMs / 60_000);

  const allOptions = React.useMemo<TimeZoneOption[]>(() => {
    const instant = referenceMinute * 60_000;
    const pinnedIds: { id: string; pinned: "detected" | "recent" }[] = [];
    if (detected && ids.includes(detected)) pinnedIds.push({ id: detected, pinned: "detected" });
    for (const raw of recentZones ?? []) {
      if (typeof raw !== "string") continue;
      const canonical = canonicalizeTimeZone(raw);
      if (!ids.includes(canonical)) continue;
      if (pinnedIds.some((entry) => entry.id === canonical)) continue;
      pinnedIds.push({ id: canonical, pinned: "recent" });
    }

    const pinnedSet = new Set(pinnedIds.map((entry) => entry.id));
    const out: TimeZoneOption[] = [];
    for (const [index, entry] of pinnedIds.entries()) {
      out.push({
        ...buildTimeZoneOption(entry.id, instant, locale, `${baseId}-pinned-${index}`),
        pinned: entry.pinned,
      });
    }
    for (const [index, id] of ids.entries()) {
      // A pinned zone still appears in its own group: the pinned copy is a shortcut, not a move,
      // so a user who scrolls to "Asia" still finds Kolkata where they expect it.
      out.push(
        buildTimeZoneOption(id, instant, locale, `${baseId}-option-${index}`),
      );
      void pinnedSet;
    }
    return out;
  }, [ids, detected, recentZones, referenceMinute, locale, baseId]);

  /* ---- query and filtering ---- */

  const [query, setQuery] = React.useState("");
  const [dirty, setDirty] = React.useState(false);
  const effectiveQuery = dirty ? query : "";

  const selected = React.useMemo(
    () => allOptions.find((option) => option.id === value && option.pinned === undefined) ?? null,
    [allOptions, value],
  );

  const filtered = React.useMemo(() => {
    const ranked = rankItems(
      allOptions,
      effectiveQuery,
      (option) => ({ label: option.label, keywords: option.keywords }),
      {
        mode: filterMode,
        // An empty query keeps the pinned-then-grouped order; a real query ranks by score, which
        // is the whole point of typing.
        preserveOrder: effectiveQuery.trim() === "",
      },
    );
    return ranked.map((entry) => ({ option: entry.item, ranges: entry.ranges }));
  }, [allOptions, effectiveQuery, filterMode]);

  /**
   * The rows, in display order, with their group headings.
   *
   * Grouping is applied **after** filtering, and is skipped entirely while a query is active:
   * once the list is ranked by relevance, splitting it back into alphabetical regions would
   * scatter the best matches down the list, which is the opposite of what the user asked for.
   */
  const rows = React.useMemo<Row[]>(() => {
    const out: Row[] = [];
    const searching = effectiveQuery.trim() !== "";

    const pinned = filtered.filter((entry) => entry.option.pinned !== undefined);
    const rest = filtered.filter((entry) => entry.option.pinned === undefined);

    if (!searching) {
      for (const kind of ["detected", "recent"] as const) {
        const group = pinned.filter((entry) => entry.option.pinned === kind);
        if (group.length === 0) continue;
        out.push({
          type: "group",
          id: `${baseId}-group-${kind}`,
          label: kind === "detected" ? messages.detected : messages.recent,
        });
        for (const entry of group) out.push({ type: "option", ...entry });
      }
    }

    if (searching || groupBy === "none") {
      // While searching, pinned duplicates would show the same zone twice: keep only the real one.
      const source = searching ? rest : rest;
      for (const entry of source) out.push({ type: "option", ...entry });
      return out;
    }

    if (groupBy === "offset") {
      const sorted = [...rest].sort(
        (a, b) =>
          a.option.offsetMinutes - b.option.offsetMinutes ||
          a.option.label.localeCompare(b.option.label, "en"),
      );
      let current: number | null = null;
      for (const entry of sorted) {
        if (entry.option.offsetMinutes !== current) {
          current = entry.option.offsetMinutes;
          out.push({
            type: "group",
            id: `${baseId}-group-offset-${current}`,
            label: formatOffset(current, { utcPrefix: true }),
          });
        }
        out.push({ type: "option", ...entry });
      }
      return out;
    }

    let region: string | null = null;
    for (const entry of rest) {
      if (entry.option.region !== region) {
        region = entry.option.region;
        out.push({ type: "group", id: `${baseId}-group-${region}`, label: region });
      }
      out.push({ type: "option", ...entry });
    }
    return out;
  }, [filtered, effectiveQuery, groupBy, baseId, messages.detected, messages.recent]);

  const optionRows = React.useMemo(
    () => rows.filter((row): row is OptionRowData => row.type === "option"),
    [rows],
  );

  /* ---- virtual highlight ---- */

  const navItems = React.useMemo(
    () => optionRows.map((row) => ({ key: row.option.elementId })),
    [optionRows],
  );

  const nav = useListNavigation({ items: navItems, loop: true, fallback: "first" });
  const { setActiveKey } = nav;

  const activeRow = optionRows.find((row) => row.option.elementId === nav.activeKey);
  const activeIndex = optionRows.findIndex((row) => row.option.elementId === nav.activeKey);

  // Typing re-aims the highlight at the best remaining match, so Enter picks what the user is
  // looking at. Only when the query actually changed — never on a plain re-render, which would
  // yank the highlight away from an option the user arrowed to.
  const lastQuery = React.useRef<string | null>(null);
  React.useLayoutEffect(() => {
    if (lastQuery.current === effectiveQuery) return;
    const changed = lastQuery.current !== null;
    lastQuery.current = effectiveQuery;
    if (!changed || effectiveQuery === "") return;
    setActiveKey(navItems[0]?.key ?? null, "keyboard");
  }, [effectiveQuery, navItems, setActiveKey]);

  const pointerProps = usePointerMoveHighlight(nav.highlightFromPointer);

  /* ---- refs ---- */

  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const [fieldEl, setFieldEl] = React.useState<HTMLElement | null>(null);

  React.useEffect(() => {
    warnIfUnlabelled(inputRef.current, "TimeZoneSelect");
  }, []);

  /* ---- commands ---- */

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (next && (disabled || readOnly)) return;
      setOpenState(next);
    },
    [disabled, readOnly, setOpenState],
  );

  const choose = React.useCallback(
    (option: TimeZoneOption) => {
      setValue(option.id);
      setDirty(false);
      setQuery("");
      setOpen(false);
      inputRef.current?.focus();
    },
    [setValue, setOpen],
  );

  const clear = React.useCallback(() => {
    setValue(null);
    setDirty(true);
    setQuery("");
    inputRef.current?.focus();
  }, [setValue]);

  /**
   * What the input shows. While the user hasn't typed, it derives from the selection, so a
   * `defaultValue` or a changed controlled `value` appears immediately rather than waiting for a
   * blur-time revert.
   */
  const inputValue = dirty ? query : (selected?.label ?? "");

  /* ---- keyboard (APG editable combobox) ---- */

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.defaultPrevented || disabled || readOnly) return;
    // Never act on a key that is part of an IME composition: Enter is committing a candidate.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (!open) {
          setOpen(true);
          if (!event.altKey) setActiveKey(navItems[0]?.key ?? null, "keyboard");
        } else if (!event.altKey) {
          nav.move(1);
        }
        return;
      case "ArrowUp":
        event.preventDefault();
        if (event.altKey) {
          if (open) setOpen(false);
          return;
        }
        if (!open) {
          setOpen(true);
          setActiveKey(navItems[navItems.length - 1]?.key ?? null, "keyboard");
        } else {
          nav.move(-1);
        }
        return;
      case "PageDown":
        if (!open) return;
        event.preventDefault();
        nav.movePage(1);
        return;
      case "PageUp":
        if (!open) return;
        event.preventDefault();
        nav.movePage(-1);
        return;
      case "Enter":
        if (!open || !activeRow) return;
        event.preventDefault();
        choose(activeRow.option);
        return;
      case "Escape":
        event.preventDefault();
        if (open) setOpen(false);
        else if (inputValue !== "") clear();
        return;
      case "Tab":
        if (open) setOpen(false);
        return;
      default:
        break;
    }
  };

  /* ---- announcement ---- */

  const announcement = useResultAnnouncement({
    count: optionRows.length,
    enabled: open,
    format: messages.results,
  });

  /* ---- rendering ---- */

  const threshold =
    typeof virtualize === "number"
      ? virtualize
      : virtualize
        ? DEFAULT_VIRTUALIZE_THRESHOLD
        : Number.POSITIVE_INFINITY;
  const virtualized = rows.length > threshold;

  const context: TimeZoneListContext = {
    baseId,
    listId,
    rows,
    optionRows,
    activeKey: nav.activeKey,
    activeIndex,
    virtualized,
    rowHeight,
    selectedId: value,
    choose,
    pointerProps: (key: string) => pointerProps(key) as unknown as Record<string, unknown>,
    showCurrentTime,
    referenceMs,
    locale,
    classNames,
    emptyMessage: messages.empty,
  };

  const reduceMotion = useReducedMotionConfig();

  return (
    <div
      {...rest}
      data-slot="time-zone-select"
      data-state={open ? "open" : "closed"}
      data-disabled={dataAttr(disabled)}
      className={cn("relative w-full min-w-0", className)}
    >
      <div
        ref={setFieldEl}
        data-slot="time-zone-select-field"
        data-state={open ? "open" : "closed"}
        data-disabled={dataAttr(disabled)}
        data-invalid={dataAttr(invalid)}
        onPointerDown={(event) => {
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          inputRef.current?.focus();
        }}
        className={cn(timeZoneSelectVariants({ size }), classNames?.field)}
      >
        <input
          {...(fieldProps as React.ComponentProps<"input">)}
          ref={useMergedRefs<HTMLInputElement>(
            inputRef,
            bound?.ref as React.Ref<HTMLInputElement> | undefined,
          )}
          type="text"
          role="combobox"
          data-slot="time-zone-select-input"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          name={undefined}
          value={inputValue}
          placeholder={placeholder ?? messages.placeholder}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={open ? activeRow?.option.elementId : undefined}
          aria-haspopup="listbox"
          aria-required={required || undefined}
          data-state={open ? "open" : "closed"}
          onChange={(event) => {
            setDirty(true);
            setQuery(event.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={composeEventHandlers(
            inputProps?.onKeyDown as
              | ((event: React.KeyboardEvent<HTMLInputElement>) => void)
              | undefined,
            onInputKeyDown,
          )}
          onBlur={composeEventHandlers(
            fieldProps.onBlur as
              | ((event: React.FocusEvent<HTMLInputElement>) => void)
              | undefined,
            (event: React.FocusEvent<HTMLInputElement>) => {
              const next = event.relatedTarget as Node | null;
              if (next && fieldEl?.contains(next)) return;
              // Strict: the box must always show a real zone, never a half-typed query.
              setDirty(false);
              setQuery("");
            },
          )}
          className={cn(
            "min-w-0 flex-1 bg-transparent py-1.5 text-base outline-none placeholder:text-muted-foreground md:text-(length:--time-zone-select-font-size)",
            "disabled:cursor-not-allowed",
            classNames?.input,
          )}
        />

        {value !== null && !disabled && !readOnly && (
          <button
            type="button"
            data-slot="time-zone-select-clear"
            tabIndex={-1}
            aria-label={messages.clear}
            onClick={clear}
            className={cn(
              "flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none",
              "hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
              classNames?.clear,
            )}
          >
            <X aria-hidden="true" className="size-3.5" />
          </button>
        )}

        <button
          type="button"
          data-slot="time-zone-select-trigger"
          // The input owns the combobox role and aria-expanded; this button must not duplicate
          // them, so it is skipped in the tab order and hidden from assistive tech.
          tabIndex={-1}
          aria-hidden="true"
          aria-label={messages.showList}
          disabled={disabled || readOnly}
          onClick={() => {
            setOpen(!open);
            inputRef.current?.focus();
          }}
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none",
            "hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
            "disabled:pointer-events-none disabled:opacity-50",
            classNames?.trigger,
          )}
        >
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "size-4 transition-transform duration-motion-fast ease-motion-out",
              open && "rotate-180",
              reduceMotion && "transition-none",
            )}
          />
        </button>
      </div>

      <FloatingPanel
        open={open}
        anchor={fieldEl}
        side="bottom"
        align="start"
        offset={6}
        collisionPadding={8}
        matchTriggerWidth
        dir={dir}
        focusOutDismiss
        returnFocus={false}
        onOpenChange={(next) => setOpen(next)}
        // Keep DOM focus on the input when pressing inside the list.
        onMouseDown={(event) => event.preventDefault()}
      >
        <div
          data-slot="time-zone-select-content"
          className={cn(
            "[--time-zone-select-max-height:20rem]",
            "overflow-hidden rounded-md border border-border bg-popover text-popover-foreground shadow-md",
            classNames?.content,
          )}
        >
          <TimeZoneList context={context} />
        </div>
      </FloatingPanel>

      {/* Polite result count. The region exists from the first render so later messages read. */}
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      {/*
        Hidden input, so an uncontrolled TimeZoneSelect inside a plain <form> submits the IANA id
        under `name` and FormData just works.
      */}
      {name !== undefined && (
        <input
          type="hidden"
          data-slot="time-zone-select-hidden"
          name={name}
          form={form}
          value={value ?? ""}
          disabled={disabled || undefined}
        />
      )}
    </div>
  );
}

/** The form binding stores the IANA id as a plain string. */
function readBoundZone(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

/** `Date.now()` behind a name, so the one place this component reads the clock is obvious. */
function nowMs(): number {
  return Date.now();
}

/* -------------------------------------------------------------------------------------------------
 * The list
 * -----------------------------------------------------------------------------------------------*/

interface OptionRowData {
  type: "option";
  option: TimeZoneOption;
  ranges: readonly MatchRange[];
}

type Row = OptionRowData | { type: "group"; id: string; label: string };

interface TimeZoneListContext {
  baseId: string;
  listId: string;
  rows: Row[];
  optionRows: OptionRowData[];
  activeKey: string | null;
  activeIndex: number;
  virtualized: boolean;
  rowHeight: number;
  selectedId: string | null;
  choose: (option: TimeZoneOption) => void;
  pointerProps: (key: string) => Record<string, unknown>;
  showCurrentTime: boolean;
  referenceMs: number;
  locale: string | undefined;
  classNames: SlotClassNames<TimeZoneSelectSlot> | undefined;
  emptyMessage: string;
}

function TimeZoneList({ context }: { context: TimeZoneListContext }) {
  const {
    rows,
    optionRows,
    listId,
    virtualized,
    rowHeight,
    activeIndex,
    activeKey,
    classNames,
    emptyMessage,
  } = context;

  const virtual = useVirtualList({
    count: rows.length,
    rowHeight,
    overscan: 8,
    enabled: virtualized,
  });
  const { scrollToIndex } = virtual;

  // The index into `rows` (headings included) of the highlighted option.
  const activeRowIndex = React.useMemo(() => {
    if (activeKey === null) return -1;
    return rows.findIndex((row) => row.type === "option" && row.option.elementId === activeKey);
  }, [rows, activeKey]);

  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  // Keyboard navigation keeps the highlighted row in view; pointer hover must not scroll.
  React.useLayoutEffect(() => {
    if (activeRowIndex < 0) return;
    if (virtualized) {
      scrollToIndex(activeRowIndex, "nearest");
      return;
    }
    const container = scrollRef.current;
    if (!container || activeKey === null) return;
    container.querySelector(`[id="${CSS.escape(activeKey)}"]`)?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeRowIndex, virtualized]);

  let body: React.ReactNode;
  if (virtualized) {
    const { start, end, totalHeight } = virtual.range;
    const nodes: React.ReactNode[] = [];
    const push = (index: number) => {
      const row = rows[index];
      if (!row) return;
      nodes.push(
        <RowNode
          key={row.type === "group" ? row.id : row.option.elementId}
          row={row}
          index={index}
          context={context}
          style={{
            position: "absolute",
            insetInline: 0,
            top: index * rowHeight,
            height: rowHeight,
          }}
        />,
      );
    };
    for (let i = start; i < end; i++) push(i);
    // The highlighted option MUST stay mounted: `aria-activedescendant` points at its id, and an
    // id that is not in the DOM is a dangling reference the screen reader cannot resolve.
    if (activeRowIndex >= 0 && (activeRowIndex < start || activeRowIndex >= end)) {
      push(activeRowIndex);
    }
    body = (
      <div
        data-slot="time-zone-select-virtual-spacer"
        style={{ height: totalHeight, position: "relative" }}
      >
        {nodes}
      </div>
    );
  } else {
    body = rows.map((row, index) => (
      <RowNode
        key={row.type === "group" ? row.id : row.option.elementId}
        row={row}
        index={index}
        context={context}
      />
    ));
  }

  return (
    <div
      ref={useMergedRefs<HTMLDivElement>(virtual.ref as React.Ref<HTMLDivElement>, scrollRef)}
      onScroll={virtual.onScroll}
      id={listId}
      role="listbox"
      data-slot="time-zone-select-list"
      aria-label="Time zones"
      className={cn(
        "[--time-zone-select-item-height:2.5rem]",
        "max-h-[min(var(--time-zone-select-max-height),var(--floating-available-height,var(--time-zone-select-max-height)))] overflow-y-auto overscroll-contain p-1 outline-none",
        classNames?.list,
      )}
    >
      {optionRows.length === 0 ? (
        <div
          role="presentation"
          data-slot="time-zone-select-empty"
          className={cn(
            "flex min-h-10 items-center px-3 py-2 text-sm text-muted-foreground",
            classNames?.empty,
          )}
        >
          {emptyMessage}
        </div>
      ) : (
        body
      )}
      {/* `activeIndex` is read so a highlight change always re-renders the rows. */}
      <span hidden data-active-index={activeIndex} />
    </div>
  );
}

function RowNode({
  row,
  index,
  context,
  style,
}: {
  row: Row;
  index: number;
  context: TimeZoneListContext;
  style?: React.CSSProperties;
}) {
  if (row.type === "group") {
    return (
      <div
        role="presentation"
        data-slot="time-zone-select-group-label"
        style={style}
        className={cn(
          "flex items-center px-2 py-1.5 text-xs font-medium text-muted-foreground",
          context.classNames?.["group-label"],
        )}
      >
        {row.label}
      </div>
    );
  }
  return <TimeZoneOptionRow row={row} index={index} context={context} style={style} />;
}

function TimeZoneOptionRow({
  row,
  context,
  style,
}: {
  row: OptionRowData;
  index: number;
  context: TimeZoneListContext;
  style?: React.CSSProperties;
}) {
  const { option, ranges } = row;
  const selected = context.selectedId === option.id;
  const active = context.activeKey === option.elementId;
  const pointer = context.pointerProps(option.elementId);
  const position = context.optionRows.findIndex(
    (entry) => entry.option.elementId === option.elementId,
  );

  return (
    <div
      {...pointer}
      id={option.elementId}
      role="option"
      data-slot="time-zone-select-item"
      data-state={selected ? "selected" : "unselected"}
      data-active={dataAttr(active)}
      data-zone={option.id}
      aria-selected={selected}
      aria-posinset={position + 1}
      aria-setsize={context.optionRows.length}
      style={style}
      onClick={() => context.choose(option)}
      className={cn(
        "relative flex min-h-(--time-zone-select-item-height) w-full cursor-default items-center gap-2 rounded-sm py-1.5 ps-8 pe-2 text-sm outline-none select-none",
        "data-active:bg-accent data-active:text-accent-foreground",
        "data-[state=selected]:font-medium",
        context.classNames?.item,
      )}
    >
      <span
        aria-hidden="true"
        data-slot="time-zone-select-item-indicator"
        className="absolute start-2 flex size-4 items-center justify-center"
      >
        {selected ? <Check className="size-4" /> : null}
      </span>
      <span className="min-w-0 flex-1 truncate">
        <Highlight text={option.label} ranges={ranges} />
      </span>
      {context.showCurrentTime && (
        <span
          data-slot="time-zone-select-time"
          className={cn(
            "shrink-0 text-xs text-muted-foreground tabular-nums",
            context.classNames?.time,
          )}
        >
          {formatZoneTime(context.referenceMs, option.id, context.locale)}
        </span>
      )}
    </div>
  );
}

const timeFormatters = new Map<string, Intl.DateTimeFormat>();

/** The zone's current wall clock, memoized per zone + locale (a list formats dozens per tick). */
function formatZoneTime(instant: number, timeZone: string, locale: string | undefined): string {
  const key = `${locale ?? ""}|${timeZone}`;
  let format = timeFormatters.get(key);
  if (!format) {
    try {
      format = new Intl.DateTimeFormat(locale, {
        timeZone,
        hour: "numeric",
        minute: "2-digit",
      });
    } catch {
      return "";
    }
    timeFormatters.set(key, format);
  }
  try {
    return format.format(instant);
  } catch {
    return "";
  }
}
