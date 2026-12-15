import type { RegistryItemMeta } from "@/registry/types";

/**
 * Shared library items. Each variant is installable on its own and is imported by
 * components as "@/lib/<file name without extension>" (e.g. "@/lib/use-merged-refs").
 * Components reference them in registryDependencies by `name` (e.g. "use-merged-refs").
 */
export const meta = {
  name: "lib",
  title: "Shared library",
  description: "Utilities and hooks shared by registry components.",
  category: "lib",
  variants: [
    {
      name: "utils",
      title: "cn()",
      description: "Merge class names, resolving Tailwind conflicts (clsx + tailwind-merge).",
      file: "utils.ts",
      dependencies: ["clsx", "tailwind-merge"],
      registryDependencies: [],
    },
    {
      name: "motion-tokens",
      title: "Motion tokens",
      description: "Durations, easings and spring presets mirroring the --motion-* CSS variables.",
      file: "motion.ts",
      dependencies: ["motion"],
      registryDependencies: [],
    },
    {
      name: "compose",
      title: "Compose helpers",
      description:
        "composeEventHandlers (consumer first, preventDefault opts out), SlotClassNames type, dataAttr().",
      file: "compose.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-controllable-state",
      title: "useControllableState",
      description: "State that works controlled (value + onChange) or uncontrolled (defaultValue).",
      file: "use-controllable-state.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-merged-refs",
      title: "useMergedRefs",
      description: "Combine the consumer's ref with internal refs (React 19 ref cleanup aware).",
      file: "use-merged-refs.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-media-query",
      title: "useMediaQuery",
      description:
        "Subscribe to a media query; plus useCanHover(), useIsTouch(), usePrefersReducedMotion().",
      file: "use-media-query.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-in-view",
      title: "useInView",
      description: "IntersectionObserver hook (threshold, rootMargin, once); SSR-safe, cleans up.",
      file: "use-in-view.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "split-text",
      title: "splitText",
      description:
        "Split text into words + grapheme characters for animation; words never break across lines.",
      file: "split-text.ts",
      dependencies: [],
      registryDependencies: [],
    },
    {
      name: "use-minimum-loading",
      title: "useMinimumLoading",
      description:
        "Delay showing a loader (avoid flashes) and keep it for a minimum duration (avoid flicker).",
      file: "use-minimum-loading.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-animation-frame",
      title: "useAnimationFrame",
      description:
        "One shared requestAnimationFrame loop for all subscribers; stops while the tab is hidden.",
      file: "use-animation-frame.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-resize-observer",
      title: "useResizeObserver",
      description:
        "Element size via ResizeObserver, rAF-batched; callback mode updates no React state.",
      file: "use-resize-observer.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-canvas",
      title: "useCanvas",
      description:
        "2D canvas sized to its parent × capped DPR; animates on the shared loop only while visible.",
      file: "use-canvas.ts",
      dependencies: ["react"],
      registryDependencies: ["use-animation-frame"],
    },
    {
      name: "use-pointer",
      title: "usePointer",
      description:
        "Single shared passive pointermove listener exposed as motion values; no re-render per move.",
      file: "use-pointer.ts",
      dependencies: ["react", "motion"],
      registryDependencies: [],
    },
    {
      name: "use-roving-focus",
      title: "useRovingFocus",
      description:
        "Roving tabindex for composite widgets: orientation, loop, disabled skip, Home/End, RTL, typeahead.",
      file: "use-roving-focus.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "collapsible",
      title: "Collapsible",
      description:
        "Animated open/close for unknown-height content (grid 0fr→1fr), find-in-page aware, reduced-motion instant.",
      file: "collapsible.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils"],
    },
    {
      name: "use-drag",
      title: "useDrag",
      description:
        "Pointer-Events drag / swipe: axis lock with correct touch-action, pointer capture, velocity, swipe + flick, cancel, click suppression after a drag, RTL-aware direction.",
      file: "use-drag.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-autoplay",
      title: "useAutoplay",
      description:
        "Autoplay timer on the shared frame loop: pauses on hover, focus, hidden tab, offscreen and press; stops after interaction; progress motion value; off under reduced motion.",
      file: "use-autoplay.ts",
      dependencies: ["react", "motion"],
      registryDependencies: ["use-animation-frame", "use-in-view"],
    },
    {
      name: "use-field",
      title: "Field context",
      description:
        "Field context + useFieldControl: wires inputs to labels, descriptions, errors and form state (id, aria-describedby, aria-invalid, required, name, touched).",
      file: "use-field.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-image-status",
      title: "useImageStatus",
      description:
        "Track image loading (loading / loaded / error) with cached-image and src-race handling.",
      file: "use-image-status.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "floating",
      title: "Floating panel",
      description:
        "The only way floating UI is positioned: useFloatingPanel / FloatingPanel (floating-ui) with side + align, offset, flip, shift, size, arrow, RTL, portal, z-index tokens, a layer stack (Escape closes the top-most layer), outside-press / focus-out dismiss and focus return.",
      file: "floating.tsx",
      dependencies: ["react", "react-dom", "@floating-ui/react-dom", "motion"],
      registryDependencies: ["utils", "motion-tokens", "use-merged-refs"],
    },
    {
      name: "use-virtual-list",
      title: "useVirtualList",
      description:
        "Fixed-row-height windowing for one scroll container: visible range, overscan and scrollToIndex; state changes only when the window changes.",
      file: "use-virtual-list.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "overlay",
      title: "Overlay foundations",
      description:
        "useOverlay (layer stack + scroll lock + background inert/aria-hidden + focus trap + dismissal interception), plus useScrollLock / lockScroll (ref-counted, no layout shift, iOS-safe), hideOthers, useFocusTrap, useDismissRequest, OverlayPortal (SSR-safe) and useVisualViewportVars.",
      file: "overlay.tsx",
      dependencies: ["react", "react-dom"],
      registryDependencies: ["floating"],
    },
    {
      name: "tooltip-core",
      title: "Tooltip core",
      description:
        "useTooltip + TooltipPanel + TooltipProvider: hover delay, keyboard focus, hoverable content with a close grace, persistence while hovered / focused, Escape via the layer stack, skip-delay groups (one open at a time), opt-in long press on touch. Shared by the Tooltip family and Dock.",
      file: "tooltip.tsx",
      dependencies: ["react"],
      registryDependencies: ["floating", "use-controllable-state"],
    },
    {
      name: "safe-area",
      title: "Safe area geometry",
      description:
        "Safe-triangle geometry for hover-driven surfaces (hover cards, submenus): point in box / polygon, the triangle from the pointer's exit point to the facing edge.",
      file: "safe-area.ts",
      dependencies: [],
      registryDependencies: [],
    },
    {
      name: "use-hotkeys",
      title: "useHotkeys",
      description:
        "Keyboard shortcuts with a platform-aware Mod (⌘ / Ctrl): global (one shared listener) or element scope, ignores typing in inputs unless allowed, skips IME composition, key or layout-independent code matching, dev warning on duplicate global combos. Plus parseHotkey / matchHotkey / formatHotkey (shared by Kbd and menu shortcuts).",
      file: "use-hotkeys.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "filter",
      title: "Text filtering",
      description:
        "Case- and diacritic-insensitive matching for filtered lists: multi-word contains, a dependency-free fuzzy scorer (prefix > word start > contiguous > scattered), keyword aliases, match ranges for highlighting, locale-aware equality and rankItems().",
      file: "filter.ts",
      dependencies: [],
      registryDependencies: [],
    },
    {
      name: "highlight",
      title: "Highlight",
      description:
        "Marks the matched ranges of a string with <mark> without adding screen-reader noise or breaking copy / paste.",
      file: "highlight.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "filter"],
    },
    {
      name: "use-list-navigation",
      title: "useListNavigation",
      description:
        "Virtual highlight for aria-activedescendant lists (Combobox, Command): arrows / Home / End / PageUp / PageDown, loop, disabled skipped, the highlight survives list changes, hover only on real pointer movement, plus a debounced result-count announcement.",
      file: "use-list-navigation.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-async-options",
      title: "useAsyncOptions",
      description:
        "Load list options as the user types: debounce, minimum length, AbortController per request, stale responses dropped, LRU + TTL cache, pagination (hasMore / loadMore) and idle / loading / empty / error states with retry.",
      file: "use-async-options.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "date",
      title: "PlainDate",
      description:
        "Time-zone-free calendar dates: a { year, month, day } record (Temporal.PlainDate-compatible) with strict ISO parse/format, comparison, month-end-clamping arithmetic, period boundaries, ISO week numbers and getMonthGrid(). No Date objects in the maths and no date library.",
      file: "date.ts",
      dependencies: [],
      registryDependencies: [],
    },
    {
      name: "date-locale",
      title: "Date locale info",
      description:
        "Locale data for calendars via Intl: week start and weekend days (getWeekInfo with a region fallback), month and weekday names, full spoken date labels, locale numerals (Arabic-Indic, Devanagari) and RTL detection. Formatters are memoized. Gregorian calendar only.",
      file: "date-locale.ts",
      dependencies: [],
      registryDependencies: ["date"],
    },
    {
      name: "locale",
      title: "LocaleProvider",
      description:
        "Supplies locale, direction, time zone, week start, hour cycle and numbering system as defaults to the components below it; explicit props always win, and nested providers merge. Plus useLocale / useResolvedLocale / useResolvedTimeZone / useLocaleDir and useMessages() for the partial-override messages convention.",
      file: "locale.tsx",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "date-segments",
      title: "Date segment engine",
      description:
        "The locale-driven model behind segmented date (and, later, time) inputs: segment order and separators from Intl.formatToParts, per-segment ranges that know the month's length, digit typing with overflow-based auto-advance, month-name typing, arrow / page / Home / End steps with wrapping, Backspace and Delete, sliding-window two-digit year expansion, and paste parsing for ISO, locale-order and month-name text. Pure: no React state, no DOM, no Date objects.",
      file: "date-segments.ts",
      dependencies: [],
      registryDependencies: ["date"],
    },
    {
      name: "datetime",
      title: "PlainTime / PlainDateTime",
      description:
        "Wall-clock times and date-times with no zone: { hour, minute, second, millisecond } and PlainDate & PlainTime, both Temporal-compatible. Milliseconds-since-midnight arithmetic (wrapping, with an explicit day overflow for overnight ranges), step rounding from midnight, comparison and clamping, and strict ISO parsers / formatters for \"HH:mm[:ss]\" and \"YYYY-MM-DDTHH:mm[:ss]\" that reject an offset rather than reading an instant as a wall clock. No Date objects in the maths.",
      file: "datetime.ts",
      dependencies: [],
      registryDependencies: ["date"],
    },
    {
      name: "timezone",
      title: "Time zones",
      description:
        "The zone engine, on Intl alone (no tzdata, no library): offsets at an instant including fractional ones (+05:45, +10:30) and historical ones, wall-clock to instant with Temporal's disambiguation modes (compatible / earlier / later / reject) that DETECT and REPORT gaps and overlaps instead of guessing, ZonedDateTime, DST-safe arithmetic (exact elapsed time vs calendar days), alias canonicalization, transition finding, instant-generated day slots so a DST day never shows an impossible time, localized zone names, and RFC 9557 (\"…+05:30[Asia/Kolkata]\") parse / format.",
      file: "timezone.ts",
      dependencies: [],
      registryDependencies: ["date", "datetime"],
    },
    {
      name: "time-locale",
      title: "Time locale info",
      description:
        "Everything Intl knows about writing a time: the locale's hour cycle (h11/h12/h23/h24, honouring a -u-hc- tag), the 12 AM = 00 / 12 PM = 12 conversions between stored and displayed hours, localized day-period names with typable first letters (plus an ASCII a/p fallback), segment order and separators from formatToParts (ko-KR puts the period first), the date/time separator for combined fields, and localized time and duration formatting. Every formatter is memoized.",
      file: "time-locale.ts",
      dependencies: [],
      registryDependencies: ["datetime"],
    },
    {
      name: "time-segments",
      title: "Time segment engine",
      description:
        "The time half of the segment engine, reusing Day 13's state shape unchanged: locale-ordered hour / minute / second / dayPeriod segments, digit typing with the same overflow-based auto-advance (h12 \"1\" waits and \"2\" advances; minutes advance from \"6\"), day-period letters, arrows that wrap within a segment WITHOUT carrying by default (opt-in carry), minute steps, Home / End, and ARIA values that report the displayed hour. Pure: no React state, no DOM, no Date objects.",
      file: "time-segments.ts",
      dependencies: [],
      registryDependencies: ["datetime", "time-locale", "date-segments"],
    },
    {
      name: "use-ticker",
      title: "useTicker",
      description:
        "One wall-clock-aligned timer for every live clock on the page (a four-hundred-row zone list is one interval, not four hundred): ticks land on the minute boundary so a displayed time is never stale, nothing runs while the tab is hidden and subscribers catch up on return, and tickIntervalFor() picks seconds / minutes / hours from how far away a relative time is.",
      file: "use-ticker.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "csv",
      title: "CSV export",
      description:
        "toCSV / exportToCSV: RFC 4180 quoting, a formula-injection guard (cells starting with = + - @ tab or CR are prefixed with an apostrophe so a spreadsheet never evaluates them), a UTF-8 BOM so Excel reads accents, and downloadBlob for any generated file.",
      file: "csv.ts",
      dependencies: [],
      registryDependencies: [],
    },
    {
      name: "date-picker-core",
      title: "Date picker engine",
      description:
        "The engine shared by DatePicker and DateRangePicker, for the same reason @/lib/menu exists: a registry component may not import another family, and a picker needs both Calendar and DateField. Holds the open / draft transaction (a dismissal is a cancel, never a commit), the visible month, the popover-or-sheet dialog on the shared layer stack, APG focus-on-open, range order / length / unavailable validation, previous-period derivation and Intl date and range formatting. Renders no calendar or field markup.",
      file: "date-picker-core.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [
        "utils",
        "compose",
        "motion-tokens",
        "use-controllable-state",
        "use-media-query",
        "floating",
        "overlay",
        "date",
      ],
    },
    {
      name: "menu",
      title: "Menu engine",
      description:
        "One APG Menu implementation shared by Dropdown Menu, Context Menu, Menubar and the Dock overflow: real-focus roving, ↑↓ / Home / End, typeahead (repeated letter cycles), Enter / Space, Esc per level, Tab closes the tree, submenus (→ / ← flipped in RTL, hover delay, safe triangle, flip at edges), disabled-but-focusable items, checkbox / radio items, link / render items, shortcuts (aria-keyshortcuts + useMenuShortcuts), filter box, async items and async onSelect, press-drag-release, and a modal bottom-sheet presentation.",
      file: "menu.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "floating",
        "overlay",
        "safe-area",
        "use-hotkeys",
      ],
      cssVars: [
        { name: "--menu-min-width", default: "8rem", description: "Minimum panel width" },
        { name: "--menu-padding", default: "0.25rem", description: "Panel padding" },
        { name: "--menu-item-height", default: "2rem", description: "Minimum item height" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
