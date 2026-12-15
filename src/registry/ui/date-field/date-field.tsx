import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useFieldControl } from "@/lib/use-field";
import { useLocale, useMessages } from "@/lib/locale";
import {
  clamp,
  compare,
  isEqual,
  parseISODate,
  toISODate,
  today as todayIn,
  type PlainDate,
} from "@/lib/date";
import { formatDateLabel } from "@/lib/date-locale";
import {
  EMPTY_EDITOR,
  backspaceSegment,
  buildSegments,
  clearSegment,
  editableSegments,
  expandTwoDigitYear,
  formatSegment,
  fromPlainDate,
  getSegmentRange,
  isDateComplete,
  jumpSegment,
  needsYearExpansion,
  pageStep,
  parsePastedDate,
  segmentValueText,
  stepSegment,
  toPlainDate,
  typeDigit,
  typeMonthName,
  type CenturyWindow,
  type EditorState,
  type Segment,
  type SegmentType,
} from "@/lib/date-segments";

/* -------------------------------------------------------------------------------------------------
 * Messages
 * -----------------------------------------------------------------------------------------------*/

/**
 * Every built-in string, overridable through the `messages` prop (see the i18n section of
 * CLAUDE.md). Functions are used wherever a sentence interpolates a value, so a translation can
 * reorder the parts rather than filling fixed slots.
 */
export interface DateFieldMessages {
  year: string;
  month: string;
  day: string;
  /** Placeholders shown in the empty segments. */
  yearPlaceholder: string;
  monthPlaceholder: string;
  dayPlaceholder: string;
  /** Spoken for a segment with no value yet. */
  empty: string;
  clear: string;
  /** Announced when a complete date can't exist (30 February). */
  invalidDate: string;
  /** Announced when `minDate` / `maxDate` reject the entered date. */
  dateBeforeMin: (min: string) => string;
  dateAfterMax: (max: string) => string;
  /** Announced when `isDateUnavailable` rejects it. */
  dateUnavailable: string;
  /** Announced after a paste that could not be understood. */
  pasteNotUnderstood: string;
  /** Announced after a successful paste. */
  pasteApplied: (date: string) => string;
}

export const DEFAULT_DATE_FIELD_MESSAGES: DateFieldMessages = {
  year: "Year",
  month: "Month",
  day: "Day",
  yearPlaceholder: "yyyy",
  monthPlaceholder: "mm",
  dayPlaceholder: "dd",
  empty: "Empty",
  clear: "Clear date",
  invalidDate: "That date does not exist.",
  dateBeforeMin: (min) => `Date must be ${min} or later.`,
  dateAfterMax: (max) => `Date must be ${max} or earlier.`,
  dateUnavailable: "That date is not available.",
  pasteNotUnderstood: "Could not read that date.",
  pasteApplied: (date) => `${date} entered.`,
};

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/**
 * The field box. Deliberately mirrors `inputVariants` from the Input family rather than importing
 * it (no cross-family imports), so a DateField sits beside an Input at the same height with the
 * same border, ring and invalid styling.
 */
export const dateFieldVariants = cva(
  [
    "[--date-field-font-size:0.875rem] [--date-field-gap:0.0625rem] [--date-field-segment-radius:0.1875rem]",
    "flex w-full min-w-0 items-center rounded-md border border-input bg-background text-base text-foreground shadow-xs md:text-(length:--date-field-font-size)",
    "transition-[border-color,box-shadow,background-color] duration-motion-fast ease-motion-out",
    "hover:border-ring/60",
    // The ring is on the group, not the segment: a roaming ring per segment would flicker as
    // focus moves across the field, and the group is what the user perceives as one control.
    "has-[[data-slot=date-field-segment]:focus]:border-ring has-[[data-slot=date-field-segment]:focus]:ring-2 has-[[data-slot=date-field-segment]:focus]:ring-ring has-[[data-slot=date-field-segment]:focus]:ring-offset-2 has-[[data-slot=date-field-segment]:focus]:ring-offset-background",
    "data-disabled:cursor-not-allowed data-disabled:opacity-50 data-disabled:hover:border-input",
    "data-readonly:bg-muted/50",
    "aria-invalid:border-destructive has-[[data-slot=date-field-segment]:focus]:aria-invalid:ring-destructive",
    "data-valid:border-success",
  ],
  {
    variants: {
      size: {
        sm: "h-8 px-2 [--date-field-font-size:0.8125rem]",
        md: "h-10 px-2.5",
        lg: "h-12 px-3.5 [--date-field-font-size:1rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type DateFieldSize = NonNullable<VariantProps<typeof dateFieldVariants>["size"]>;

export type DateFieldSlot = "segment" | "literal" | "clear" | "segments";

/* -------------------------------------------------------------------------------------------------
 * Props
 * -----------------------------------------------------------------------------------------------*/

/**
 * What happens when the segments spell a date that cannot exist (30 February, or 29 February once
 * a non-leap year is entered).
 *
 * - `"flag"` (**default**) keeps what the user typed and reports invalid, so the field says "that
 *   date does not exist" and the user fixes the segment they got wrong.
 * - `"constrain"` silently rewrites it to the nearest real date (30 February → 28 February),
 *   matching Temporal's `overflow: "constrain"`.
 *
 * `"flag"` is the default because a date picker that quietly books a different day than the one
 * typed is the worse failure: the user sees a confirmation for a date they never chose. Constrain
 * is offered for forms where any nearby date is acceptable.
 */
export type InvalidDatePolicy = "flag" | "constrain";

export interface DateFieldValidation {
  /** `null` when the field is valid. */
  error: string | null;
  /** The segments are complete but spell an impossible date. */
  invalidDate: boolean;
  outOfRange: boolean;
  unavailable: boolean;
}

type DateFieldOwnProps = {
  value?: PlainDate | null;
  defaultValue?: PlainDate | null;
  /** Fires only when a *complete, valid* date is entered or cleared. */
  onValueChange?: (value: PlainDate | null) => void;
  /** Fires on every segment change, including partial input. For advanced use. */
  onPartialChange?: (values: EditorState["values"]) => void;
  /** Reported whenever the validity changes (so a form can show its own message). */
  onValidationChange?: (validation: DateFieldValidation) => void;

  /** BCP-47 tag. Defaults to the surrounding LocaleProvider, then the host locale. */
  locale?: string;
  /** IANA zone deciding "today" (for the century window and `Today` actions). */
  timeZone?: string;
  /** Show the month as "December" / "Dec" instead of digits. Default "digits". */
  monthStyle?: "digits" | "short" | "long";

  minDate?: PlainDate | null;
  maxDate?: PlainDate | null;
  isDateUnavailable?: (date: PlainDate) => boolean;
  /** Extra validation on a complete date; return a message to reject it. */
  validate?: (date: PlainDate) => string | null | undefined;

  /** See `InvalidDatePolicy`. Default "flag". */
  invalidDatePolicy?: InvalidDatePolicy;
  /** How a 1-2 digit year expands on blur. Default 80 back / 20 forward. */
  centuryWindow?: CenturyWindow;

  size?: DateFieldSize | null;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  invalid?: boolean;
  valid?: boolean;
  /** Show a clear button once a value is present. */
  clearable?: boolean;

  /**
   * Render a native `<input type="date">` instead of the segments.
   *
   * Default **false**: the segmented field is better on desktop (per-segment arrows, no format
   * guessing) and works on touch too (see the contentEditable note on `DateFieldSegment`). Set it
   * explicitly for flows where the OS picker is preferable — `native-on-mobile` in the DatePicker
   * family does exactly that via `useIsCoarsePointer()`.
   */
  native?: boolean;

  /** Submits the ISO date in a hidden input, so plain `<form>` + FormData works. */
  name?: string;
  form?: string;

  messages?: Partial<DateFieldMessages>;
  classNames?: SlotClassNames<DateFieldSlot>;
  /** Focuses the first segment. */
  ref?: React.Ref<DateFieldHandle>;
};

export type DateFieldProps = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "ref"
> &
  DateFieldOwnProps;

/** What the `ref` exposes. */
export interface DateFieldHandle {
  focus: () => void;
  blur: () => void;
  /** The real focusable element, for form libraries that scroll to the first invalid field. */
  element: HTMLElement | null;
}

/* -------------------------------------------------------------------------------------------------
 * DateField
 * -----------------------------------------------------------------------------------------------*/

/**
 * A segmented date input: one spinbutton per field of the date, in the locale's own order.
 *
 * **Why segments rather than a text box.** A free-text date input has to guess whether "08/12" is
 * 8 December or 12 August, and it cannot tell a user which part they got wrong. Segments remove
 * the guess: the order is the locale's, each part has its own range and arrows, and an error can
 * point at the month rather than at the whole string.
 *
 * **Focus model.** Real DOM focus moves between segments (like a menu, unlike Combobox): each
 * segment is a separate control the user types into, so `aria-activedescendant` would leave the
 * actual keystrokes with nowhere to go.
 *
 * **Tab behaviour (decision).** Tab leaves the whole field; ←/→ move between segments. This is
 * the APG spinbutton-group convention and what the native `<input type="date">` does on desktop
 * browsers. The alternative — Tab stopping on each segment — triples the tab stops of every form
 * containing a date, and gives a keyboard user three stops where they perceive one control. The
 * field is still fully reachable: it takes one tab stop, and arrows cover the rest.
 */
export function DateField({
  value: valueProp,
  defaultValue,
  onValueChange,
  onPartialChange,
  onValidationChange,
  locale: localeProp,
  timeZone: timeZoneProp,
  monthStyle = "digits",
  minDate,
  maxDate,
  isDateUnavailable,
  validate,
  invalidDatePolicy = "flag",
  centuryWindow,
  size,
  disabled: disabledProp,
  readOnly: readOnlyProp,
  required: requiredProp,
  invalid: invalidProp,
  valid: validProp,
  clearable = false,
  native = false,
  name,
  form,
  messages: messagesProp,
  classNames,
  className,
  ref,
  ...rest
}: DateFieldProps) {
  const localeConfig = useLocale();
  const locale = localeProp ?? localeConfig.locale;
  const timeZone = timeZoneProp ?? localeConfig.timeZone;
  const messages = useMessages(DEFAULT_DATE_FIELD_MESSAGES, messagesProp);

  const [value, setValue] = useControllableState<PlainDate | null>({
    value: valueProp,
    defaultValue: defaultValue ?? null,
    onChange: onValueChange,
  });

  // Field wiring. The props go on the group, because that is the element the label names and the
  // element `aria-describedby` / `aria-invalid` belong on for a composite widget.
  const { field, props: fieldProps } = useFieldControl({
    ...rest,
    // `name` goes through the Field wiring so it can also come from form state (the binding
    // supplies it when the consumer passes none), which is what the hidden input submits under.
    name,
    disabled: disabledProp,
    readOnly: readOnlyProp,
    required: requiredProp,
    "aria-invalid": rest["aria-invalid"] ?? (invalidProp ? true : undefined),
  });
  const resolvedName = fieldProps.name;
  const disabled = fieldProps.disabled ?? false;
  const readOnly = fieldProps.readOnly ?? false;
  const required = fieldProps.required ?? false;

  // Bind to form state only when the consumer doesn't control the value themselves.
  const control = field?.control;
  const bound =
    control && valueProp === undefined && onValueChange === undefined && defaultValue === undefined
      ? control
      : null;
  const boundValue = bound ? toPlainDate(fromPlainDate(readBoundDate(bound.value))) : null;
  const effectiveValue = bound ? boundValue : value;

  const segments = React.useMemo(
    () => buildSegments({ locale, monthStyle }),
    [locale, monthStyle],
  );
  const order = React.useMemo(() => editableSegments(segments), [segments]);

  /**
   * The in-progress contents. Seeded from the value and resynced whenever the value changes from
   * the outside, but NOT on every render: a partially typed date (year blank) has no value, and
   * resyncing would erase what the user is typing.
   */
  const [editor, setEditor] = React.useState<EditorState>(() => ({
    ...EMPTY_EDITOR,
    values: fromPlainDate(effectiveValue ?? null),
  }));
  const lastSyncedValue = React.useRef<PlainDate | null>(effectiveValue ?? null);

  if (!isEqual(lastSyncedValue.current, effectiveValue ?? null)) {
    // A value arriving from outside (a calendar click, form reset) replaces the segments. Done
    // during render rather than in an effect so the segments never paint one frame stale.
    lastSyncedValue.current = effectiveValue ?? null;
    setEditor((current) => ({ ...current, values: fromPlainDate(effectiveValue ?? null, current.values) }));
  }

  const [focusedSegment, setFocusedSegment] = React.useState<SegmentType | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const segmentRefs = React.useRef(new Map<SegmentType, HTMLElement>());
  const groupRef = React.useRef<HTMLDivElement>(null);
  const nativeRef = React.useRef<HTMLInputElement>(null);

  const today = React.useMemo(() => todayIn(timeZone), [timeZone]);

  /* ---- validation ---- */

  const validation = React.useMemo<DateFieldValidation>(() => {
    const complete = isDateComplete(editor.values);
    if (!complete) {
      return { error: null, invalidDate: false, outOfRange: false, unavailable: false };
    }
    const date = toPlainDate(editor.values);
    if (!date) {
      return {
        error: messages.invalidDate,
        invalidDate: true,
        outOfRange: false,
        unavailable: false,
      };
    }
    if (minDate && compare(date, minDate) < 0) {
      return {
        error: messages.dateBeforeMin(formatDateLabel(minDate, locale)),
        invalidDate: false,
        outOfRange: true,
        unavailable: false,
      };
    }
    if (maxDate && compare(date, maxDate) > 0) {
      return {
        error: messages.dateAfterMax(formatDateLabel(maxDate, locale)),
        invalidDate: false,
        outOfRange: true,
        unavailable: false,
      };
    }
    if (isDateUnavailable?.(date)) {
      return {
        error: messages.dateUnavailable,
        invalidDate: false,
        outOfRange: false,
        unavailable: true,
      };
    }
    const custom = validate?.(date);
    if (custom) {
      return { error: custom, invalidDate: false, outOfRange: false, unavailable: false };
    }
    return { error: null, invalidDate: false, outOfRange: false, unavailable: false };
  }, [editor.values, messages, minDate, maxDate, isDateUnavailable, validate, locale]);

  const lastValidation = React.useRef<DateFieldValidation | null>(null);
  React.useEffect(() => {
    const previous = lastValidation.current;
    if (previous && previous.error === validation.error) return;
    lastValidation.current = validation;
    onValidationChange?.(validation);
  }, [validation, onValidationChange]);

  /* ---- committing ---- */

  /**
   * Pushes the editor's contents out as a value.
   *
   * Only a complete, real, in-range date becomes a value; anything else is `null`, which is what
   * makes "partially filled = null" true from the consumer's side while the segments keep what was
   * typed. `onPartialChange` is the escape hatch for code that needs the in-progress state.
   */
  const commit = React.useCallback(
    (next: EditorState) => {
      setEditor(next);
      onPartialChange?.(next.values);
      const date = toPlainDate(next.values);
      const settled = date && !(minDate && compare(date, minDate) < 0) && !(maxDate && compare(date, maxDate) > 0)
        ? date
        : null;
      // Avoid a redundant change when the resulting date is the one already held.
      if (isEqual(settled, lastSyncedValue.current)) return;
      lastSyncedValue.current = settled;
      if (bound) bound.setValue(settled ? toISODate(settled) : "");
      else setValue(settled);
    },
    [onPartialChange, minDate, maxDate, bound, setValue],
  );

  /* ---- focus movement ---- */

  const focusSegment = React.useCallback((type: SegmentType) => {
    segmentRefs.current.get(type)?.focus();
  }, []);

  const moveFocus = React.useCallback(
    (from: SegmentType, delta: number) => {
      const index = order.indexOf(from);
      const next = order[index + delta];
      if (next) focusSegment(next);
    },
    [order, focusSegment],
  );

  const registerSegment = React.useCallback((type: SegmentType, element: HTMLElement | null) => {
    if (element) segmentRefs.current.set(type, element);
    else segmentRefs.current.delete(type);
  }, []);

  /* ---- the ref handle ---- */

  const handle = React.useMemo<DateFieldHandle>(
    () => ({
      focus: () => {
        if (native) nativeRef.current?.focus();
        else {
          const first = order[0];
          if (first) segmentRefs.current.get(first)?.focus();
        }
      },
      blur: () => {
        if (native) nativeRef.current?.blur();
        else {
          const active = document.activeElement;
          if (active instanceof HTMLElement && groupRef.current?.contains(active)) active.blur();
        }
      },
      get element() {
        if (native) return nativeRef.current;
        const first = order[0];
        return (first ? segmentRefs.current.get(first) : null) ?? groupRef.current;
      },
    }),
    [native, order],
  );

  React.useImperativeHandle(ref, () => handle, [handle]);

  // Form libraries focus the first invalid field through the binding's ref.
  const boundRefCallback = React.useCallback(
    (node: HTMLElement | null) => {
      bound?.ref(node);
    },
    [bound],
  );
  const mergedGroupRef = useMergedRefs<HTMLDivElement>(groupRef, boundRefCallback);

  /* ---- keyboard ---- */

  const handleSegmentKeyDown = React.useCallback(
    (event: React.KeyboardEvent, type: SegmentType) => {
      if (event.defaultPrevented || disabled) return;
      // Let the browser's own shortcuts through (copy, paste, select-all, devtools).
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      const rtl = isRTL(event.currentTarget);
      const forward = rtl ? -1 : 1;

      switch (event.key) {
        case "ArrowRight":
          event.preventDefault();
          moveFocus(type, forward);
          return;
        case "ArrowLeft":
          event.preventDefault();
          moveFocus(type, -forward);
          return;
        case "ArrowUp":
          event.preventDefault();
          if (readOnly) return;
          commit(stepSegment(editor, type, 1, { currentYear: today.year }));
          return;
        case "ArrowDown":
          event.preventDefault();
          if (readOnly) return;
          commit(stepSegment(editor, type, -1, { currentYear: today.year }));
          return;
        case "PageUp":
          event.preventDefault();
          if (readOnly) return;
          commit(stepSegment(editor, type, pageStep(type), { currentYear: today.year }));
          return;
        case "PageDown":
          event.preventDefault();
          if (readOnly) return;
          commit(stepSegment(editor, type, -pageStep(type), { currentYear: today.year }));
          return;
        case "Home":
          event.preventDefault();
          if (readOnly) return;
          commit(jumpSegment(editor, type, "min"));
          return;
        case "End":
          event.preventDefault();
          if (readOnly) return;
          commit(jumpSegment(editor, type, "max"));
          return;
        case "Backspace": {
          event.preventDefault();
          if (readOnly) return;
          const result = backspaceSegment(editor, type);
          commit(result.state);
          if (result.moveBack) moveFocus(type, -1);
          return;
        }
        case "Delete":
          event.preventDefault();
          if (readOnly) return;
          commit(clearSegment(editor, type));
          return;
        default:
          break;
      }

      // A separator character finishes the segment and moves on, the way typing a date feels on
      // paper: "3/" means "that was the month".
      if (SEPARATOR_KEYS.has(event.key)) {
        event.preventDefault();
        moveFocus(type, forward);
        return;
      }

      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        if (readOnly) return;
        const result = typeDigit(editor, type, event.key);
        if (!result.accepted) return;
        commit(result.state);
        if (result.advance) moveFocus(type, forward);
        return;
      }

      // Month-name typing, only where the month renders as text.
      if (type === "month" && /^\p{L}$/u.test(event.key)) {
        const segment = segments.find((item) => item.type === "month");
        if (!segment?.textual) return;
        event.preventDefault();
        if (readOnly) return;
        const result = typeMonthName(editor, event.key, locale);
        if (!result.accepted) return;
        commit(result.state);
        if (result.advance) moveFocus(type, forward);
      }
    },
    [disabled, readOnly, editor, commit, moveFocus, today.year, segments, locale],
  );

  /* ---- blur: expand a 2-digit year, apply the invalid-date policy ---- */

  const handleGroupBlur = React.useCallback(
    (event: React.FocusEvent<HTMLDivElement>) => {
      if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
      setFocusedSegment(null);
      if (readOnly || disabled) return;

      let next = editor;

      if (needsYearExpansion(next.buffer, next.bufferSegment) && next.values.year !== null) {
        next = {
          ...next,
          values: {
            ...next.values,
            year: expandTwoDigitYear(next.values.year, today.year, centuryWindow),
          },
        };
      }
      // The buffer never survives a blur: returning to a segment starts a fresh value.
      next = { ...next, buffer: "", bufferSegment: null };

      if (invalidDatePolicy === "constrain" && isDateComplete(next.values) && !toPlainDate(next.values)) {
        // 30 February becomes 28/29 February: clamp the day to the month's real length.
        const range = getSegmentRange("day", next.values);
        next = { ...next, values: { ...next.values, day: Math.min(next.values.day ?? 1, range.max) } };
      }

      if (next !== editor) commit(next);
    },
    [editor, readOnly, disabled, today.year, centuryWindow, invalidDatePolicy, commit],
  );

  /* ---- paste ---- */

  const handlePaste = React.useCallback(
    (event: React.ClipboardEvent) => {
      if (readOnly || disabled) return;
      event.preventDefault();
      const text = event.clipboardData.getData("text/plain");
      const parsed = parsePastedDate(text, { locale, segments });
      if (!parsed) {
        setAnnouncement(messages.pasteNotUnderstood);
        return;
      }
      commit({ values: fromPlainDate(parsed, editor.values), buffer: "", bufferSegment: null });
      setAnnouncement(messages.pasteApplied(formatDateLabel(parsed, locale)));
    },
    [readOnly, disabled, locale, segments, messages, commit, editor.values],
  );

  const clear = React.useCallback(() => {
    commit({ values: fromPlainDate(null, editor.values), buffer: "", bufferSegment: null });
    const first = order[0];
    if (first) focusSegment(first);
  }, [commit, editor.values, order, focusSegment]);

  /* ---- native mode ---- */

  const isoValue = effectiveValue ? toISODate(effectiveValue) : "";

  // Hoisted above the `if (native)` return: a hook called inside conditionally returned JSX runs
  // only on that branch, so toggling `native` on a mounted field would change the hook count.
  const mergedNativeRef = useMergedRefs<HTMLInputElement>(nativeRef, boundRefCallback);

  if (native) {
    return (
      <div
        data-slot="date-field-root"
        className={cn("relative flex w-full min-w-0 items-center", className)}
      >
        <input
          {...(fieldProps as React.ComponentProps<"input">)}
          ref={mergedNativeRef}
          type="date"
          data-slot="date-field-native"
          data-valid={dataAttr(validProp ?? field?.valid ?? false)}
          name={resolvedName}
          form={form}
          value={isoValue}
          min={minDate ? toISODate(minDate) : undefined}
          max={maxDate ? toISODate(maxDate) : undefined}
          onChange={(event) => {
            const parsed = parseISODate(event.target.value);
            commit({ values: fromPlainDate(parsed, editor.values), buffer: "", bufferSegment: null });
          }}
          className={cn(dateFieldVariants({ size }), "block")}
        />
      </div>
    );
  }

  /* ---- segmented mode ---- */

  const invalid = (fieldProps["aria-invalid"] ?? undefined) === true || validation.error !== null;
  const hasValue = Object.values(editor.values).some((entry) => entry !== null);
  const showClear = clearable && hasValue && !disabled && !readOnly;

  // The group's accessible name: whatever the Field / consumer gave it, plus the value, so a
  // screen reader hears the whole date on entering the group rather than three loose numbers.
  const valueLabel = effectiveValue ? formatDateLabel(effectiveValue, locale) : undefined;

  // `name` is consumed by the hidden input below; a <div> has no name attribute, and React
  // would warn about it. Built by copy-and-delete rather than a rest destructure, because an
  // unused `_name` binding is an eslint error under the strict config.
  const groupProps: Record<string, unknown> = { ...fieldProps };
  delete groupProps.name;

  return (
    <div
      {...(groupProps as React.ComponentProps<"div">)}
      ref={mergedGroupRef}
      role="group"
      data-slot="date-field"
      data-disabled={dataAttr(disabled)}
      data-readonly={dataAttr(readOnly)}
      data-valid={dataAttr((validProp ?? field?.valid ?? false) && !invalid)}
      data-invalid={dataAttr(invalid)}
      aria-invalid={invalid || undefined}
      aria-disabled={disabled || undefined}
      aria-readonly={readOnly || undefined}
      aria-required={required || undefined}
      aria-describedby={fieldProps["aria-describedby"]}
      className={cn(dateFieldVariants({ size }), className)}
      onBlur={composeEventHandlers(
        fieldProps.onBlur as React.FocusEventHandler<HTMLDivElement> | undefined,
        handleGroupBlur,
      )}
      onPaste={handlePaste}
      onPointerDown={(event) => {
        // Clicking the padding or a separator focuses the nearest segment rather than doing
        // nothing, so the whole box behaves like one input.
        const target = event.target as HTMLElement;
        if (target.closest("[data-slot=date-field-segment], button")) return;
        event.preventDefault();
        const first = order[0];
        if (first && !disabled) focusSegment(first);
      }}
    >
      <div
        data-slot="date-field-segments"
        className={cn(
          "flex flex-1 items-center gap-(--date-field-gap) tabular-nums",
          classNames?.segments,
        )}
      >
        {segments.map((segment, index) =>
          segment.editable ? (
            <DateFieldSegment
              key={`${segment.type}-${index}`}
              segment={segment}
              editor={editor}
              locale={locale}
              messages={messages}
              disabled={disabled}
              readOnly={readOnly}
              focused={focusedSegment === segment.type}
              // Roving tabindex: exactly one segment is tabbable, so Tab moves past the whole
              // field instead of stopping on each part. Which one is the focused segment, else
              // the first — so Tab back into the field returns where the user left off.
              tabbable={segment.type === (focusedSegment ?? order[0])}
              className={classNames?.segment}
              register={registerSegment}
              onSegmentFocus={setFocusedSegment}
              onKeyDown={(event) => handleSegmentKeyDown(event, segment.type)}
            />
          ) : (
            <span
              key={`literal-${index}`}
              data-slot="date-field-literal"
              aria-hidden="true"
              className={cn("text-muted-foreground select-none", classNames?.literal)}
            >
              {segment.text}
            </span>
          ),
        )}
      </div>

      {showClear && (
        <button
          type="button"
          data-slot="date-field-clear"
          aria-label={messages.clear}
          onClick={clear}
          className={cn(
            "ms-1 inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground",
            "transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
            "outline-none focus-visible:ring-2 focus-visible:ring-ring",
            classNames?.clear,
          )}
        >
          <X aria-hidden="true" className="size-3.5" />
        </button>
      )}

      {/*
        Hidden input, so an uncontrolled DateField inside a plain <form> submits an ISO date under
        `name` and FormData just works. `required` is mirrored so native validation blocks submit.
      */}
      {resolvedName !== undefined && (
        <input
          type="hidden"
          data-slot="date-field-input"
          name={resolvedName}
          form={form}
          value={isoValue}
          disabled={disabled || undefined}
        />
      )}

      {/* The whole date, for a screen reader entering the group. */}
      {valueLabel && <span className="sr-only">{valueLabel}</span>}

      {/*
        Paste results are announced politely. The region exists from the first render so the
        message is read when it appears, and is cleared by the next paste.
      */}
      <span role="status" aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </div>
  );
}

/** Keys that mean "this segment is done": every common date separator, plus space. */
const SEPARATOR_KEYS = new Set(["/", ".", "-", " ", ",", "،"]);

function isRTL(element: Element | null): boolean {
  if (!element || typeof window === "undefined") return false;
  return window.getComputedStyle(element).direction === "rtl";
}

/** The form binding stores an ISO string; anything else means the form holds a different shape. */
function readBoundDate(value: unknown): PlainDate | null {
  if (typeof value === "string") return parseISODate(value);
  if (value && typeof value === "object" && "year" in value) return value as PlainDate;
  return null;
}

/* -------------------------------------------------------------------------------------------------
 * Segment
 * -----------------------------------------------------------------------------------------------*/

interface DateFieldSegmentProps {
  segment: Segment;
  editor: EditorState;
  locale: string | undefined;
  messages: DateFieldMessages;
  disabled: boolean;
  readOnly: boolean;
  focused: boolean;
  /** This segment owns the field's single tab stop (see the roving tabindex note). */
  tabbable: boolean;
  className?: string;
  register: (type: SegmentType, element: HTMLElement | null) => void;
  onSegmentFocus: (type: SegmentType) => void;
  onKeyDown: (event: React.KeyboardEvent) => void;
}

/**
 * One segment: a spinbutton that also opens the on-screen keyboard.
 *
 * **The mobile keyboard problem.** `role="spinbutton"` on a `<div>` is correct ARIA and completely
 * unusable on a phone: a non-editable element never raises the on-screen keyboard, so a touch user
 * can focus the segment and then has no way to type into it. Three approaches exist:
 *
 *  1. a hidden real `<input>` that proxies keystrokes to the segments — the keyboard opens, but
 *     focus and the visible highlight live on different elements, and screen readers announce the
 *     hidden input instead of the segment;
 *  2. a native `<input type="date">` everywhere — loses per-segment arrows and all styling;
 *  3. **`contentEditable` segments** — what this does.
 *
 * Each segment is `contentEditable="plaintext-only"` with `inputMode="numeric"`, so iOS and
 * Android raise the numeric keypad on focus, while the element keeps `role="spinbutton"` and its
 * own ARIA. Every keystroke is still handled in `onKeyDown` and `preventDefault`ed, so the
 * contentEditable region never actually edits itself — React owns the text. `onBeforeInput`
 * catches what key events miss: Android's virtual keyboards famously report `key: "Unidentified"`,
 * so the inserted character is read from the input event instead and routed through the same
 * engine.
 *
 * `plaintext-only` keeps rich-text paste out; the paste handler on the group parses it properly.
 */
function DateFieldSegment({
  segment,
  editor,
  locale,
  messages,
  disabled,
  readOnly,
  focused,
  tabbable,
  className,
  register,
  onSegmentFocus,
  onKeyDown,
}: DateFieldSegmentProps) {
  const { type } = segment;
  const value = editor.values[type as keyof EditorState["values"]];
  const range = getSegmentRange(type, editor.values);
  const placeholder = placeholderFor(type, messages);
  const text = formatSegment(editor, type, { locale, placeholder });
  const isEmpty = value === null && !(editor.bufferSegment === type && editor.buffer !== "");

  const ref = React.useCallback(
    (element: HTMLElement | null) => {
      register(type, element);
    },
    [register, type],
  );

  return (
    <span
      ref={ref}
      role="spinbutton"
      tabIndex={disabled || !tabbable ? -1 : 0}
      // contentEditable raises the on-screen keyboard; every key is intercepted, so the browser
      // never edits the text itself. React re-renders the content from `editor`.
      contentEditable={disabled || readOnly ? false : "plaintext-only"}
      suppressContentEditableWarning
      inputMode="numeric"
      enterKeyHint="next"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      data-slot="date-field-segment"
      data-segment={type}
      data-placeholder={dataAttr(isEmpty)}
      data-focused={dataAttr(focused)}
      aria-label={labelFor(type, messages)}
      aria-valuenow={value ?? undefined}
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      aria-valuetext={segmentValueText(editor, type, locale, messages.empty)}
      aria-disabled={disabled || undefined}
      aria-readonly={readOnly || undefined}
      onKeyDown={onKeyDown}
      onBeforeInput={(event: React.FormEvent<HTMLSpanElement>) => {
        // Android / IME virtual keyboards don't always produce usable key events. The character
        // arrives here instead; `onKeyDown` already handled real key presses, so anything
        // reaching this point is synthesised input that must not edit the DOM.
        event.preventDefault();
        const data = (event.nativeEvent as InputEvent).data;
        if (!data || readOnly || disabled) return;
        for (const character of data) {
          onKeyDown(syntheticKeyEvent(event.currentTarget, character));
        }
      }}
      onFocus={() => onSegmentFocus(type)}
      onPointerDown={(event) => {
        // Keep the caret out of it: focus the segment as a whole, never a character offset.
        if (disabled) return;
        event.preventDefault();
        event.currentTarget.focus();
      }}
      className={cn(
        "inline-flex min-w-[1ch] cursor-default justify-center rounded-(--date-field-segment-radius) px-0.5",
        "caret-transparent outline-none select-none",
        "focus:bg-primary focus:text-primary-foreground",
        "data-placeholder:text-muted-foreground",
        className,
      )}
    >
      {text}
    </span>
  );
}

/**
 * Wraps a character from `beforeinput` so it can go through the same keyboard handler.
 *
 * Only the fields the handler reads are populated; everything else is a no-op. This is the one
 * place the component fabricates an event, and it exists because Android's virtual keyboards
 * report `key: "Unidentified"` for ordinary digits.
 */
function syntheticKeyEvent(target: HTMLElement, key: string): React.KeyboardEvent {
  let prevented = false;
  return {
    key,
    currentTarget: target,
    target,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    get defaultPrevented() {
      return prevented;
    },
    preventDefault() {
      prevented = true;
    },
    stopPropagation() {},
  } as unknown as React.KeyboardEvent;
}

function labelFor(type: SegmentType, messages: DateFieldMessages): string {
  if (type === "year") return messages.year;
  if (type === "month") return messages.month;
  return messages.day;
}

function placeholderFor(type: SegmentType, messages: DateFieldMessages): string {
  if (type === "year") return messages.yearPlaceholder;
  if (type === "month") return messages.monthPlaceholder;
  return messages.dayPlaceholder;
}

/* -------------------------------------------------------------------------------------------------
 * Helpers for the picker families
 * -----------------------------------------------------------------------------------------------*/

/** Clamps a date into `[minDate, maxDate]`, used by Today / preset actions. */
export function clampToRange(
  date: PlainDate,
  minDate?: PlainDate | null,
  maxDate?: PlainDate | null,
): PlainDate {
  return clamp(date, minDate, maxDate);
}
