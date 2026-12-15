import { cn } from "@/lib/utils";
import { dataAttr } from "@/lib/compose";
import {
  TimePicker,
  TimePickerContent,
  TimePickerFooter,
  TimePickerTrigger,
  formatTime,
  useTimePicker,
  type LoadTimeSlots,
  type TimePickerProps,
  type TimeSlot,
} from "./time-picker";

/**
 * A booking picker: the times a server says are free for a given date, as a grid of buttons.
 *
 * **Why a grid of buttons rather than the listbox.** A booking picker shows at most a few dozen
 * slots and the user is choosing one of *these*, not navigating a long list — so each slot is a
 * real `<button>` with real focus, Tab and Enter, which is the simpler and more robust pattern
 * when the set is small and visible at once. The listbox's virtual focus exists to keep typing
 * alive in a long filtered list; there is nothing to type here. The two models are never mixed in
 * one widget, so this variant uses buttons throughout and the base's `TimePickerList` is not
 * rendered.
 *
 * Availability is loaded through the base's `loadSlots` / `slotsKey`, so the abort-the-previous,
 * drop-the-stale, retry-on-error machinery is the shared one.
 */
export type BookingTimePickerProps = Omit<TimePickerProps, "panel" | "children"> & {
  /** Loads the free slots for `date`. Reject with an AbortError to cancel silently. */
  loadSlots: LoadTimeSlots;
  /** The date availability is keyed on, usually an ISO date. Changing it reloads. */
  date?: string;
  /** Group the slots by morning / afternoon / evening. Default true. */
  group?: boolean;
  showTriggerLabel?: boolean;
  showTimeZone?: boolean;
  container?: HTMLElement | null;
  dir?: "ltr" | "rtl";
  contentClassName?: string;
};

export function BookingTimePicker({
  loadSlots,
  date,
  group = true,
  showTriggerLabel = true,
  showTimeZone = true,
  container,
  dir,
  contentClassName,
  className,
  ...props
}: BookingTimePickerProps) {
  return (
    <TimePicker
      {...props}
      panel="list"
      loadSlots={loadSlots}
      slotsKey={date}
      className={className}
    >
      <TimePickerTrigger showLabel={showTriggerLabel} />
      <TimePickerContent container={container} dir={dir} className={cn(contentClassName)}>
        <BookingGrid group={group} />
        <TimePickerFooter showNow={false} showTimeZone={showTimeZone} />
      </TimePickerContent>
    </TimePicker>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Grouping
 * -----------------------------------------------------------------------------------------------*/

export interface SlotGroup {
  id: "morning" | "afternoon" | "evening";
  label: string;
  slots: readonly TimeSlot[];
}

const GROUP_LABELS: Record<SlotGroup["id"], string> = {
  morning: "Morning",
  afternoon: "Afternoon",
  evening: "Evening",
};

/**
 * Splits slots into morning (before 12), afternoon (12-17) and evening (17 onwards).
 *
 * The boundaries are the ones every booking site uses, and they are deliberately **not**
 * localized: `Intl` has no notion of "afternoon" that maps onto bookable hours (its dayPeriod
 * data is about how to write a time, not about when the afternoon is), and a locale-specific
 * split would make the same restaurant's slots group differently for two users. Pass your own
 * labels through `messages` if the wording needs translating.
 */
export function groupSlotsByPartOfDay(slots: readonly TimeSlot[]): SlotGroup[] {
  const buckets: Record<SlotGroup["id"], TimeSlot[]> = {
    morning: [],
    afternoon: [],
    evening: [],
  };
  for (const slot of slots) {
    const hour = slot.time.hour;
    if (hour < 12) buckets.morning.push(slot);
    else if (hour < 17) buckets.afternoon.push(slot);
    else buckets.evening.push(slot);
  }
  return (["morning", "afternoon", "evening"] as const)
    .filter((id) => buckets[id].length > 0)
    .map((id) => ({ id, label: GROUP_LABELS[id], slots: buckets[id] }));
}

/* -------------------------------------------------------------------------------------------------
 * The grid
 * -----------------------------------------------------------------------------------------------*/

function BookingGrid({ group }: { group: boolean }) {
  const ctx = useTimePicker("BookingTimePicker");
  const { slots, messages } = ctx;
  const status = ctx.async?.status;

  if (status === "loading") {
    return (
      <div
        role="status"
        aria-busy="true"
        data-slot="booking-time-picker-status"
        data-state="loading"
        className="[--booking-grid-width:17rem] grid w-(--booking-grid-width) grid-cols-3 gap-2 p-1"
      >
        <span className="sr-only">{messages.loading}</span>
        {Array.from({ length: 9 }, (_, index) => (
          <div
            key={index}
            aria-hidden="true"
            className="h-9 rounded-md bg-muted motion-safe:animate-pulse"
          />
        ))}
      </div>
    );
  }

  if (status === "error") {
    return (
      <div
        role="alert"
        data-slot="booking-time-picker-status"
        data-state="error"
        className="[--booking-grid-width:17rem] flex w-(--booking-grid-width) items-center gap-2 px-2 py-6 text-sm"
      >
        <span className="min-w-0 flex-1 text-foreground">{messages.error}</span>
        <button
          type="button"
          data-slot="booking-time-picker-retry"
          onClick={() => ctx.async?.retry()}
          className="shrink-0 rounded-sm px-2 py-1 text-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        >
          {messages.retry}
        </button>
      </div>
    );
  }

  if (slots.length === 0) {
    return (
      <div
        role="status"
        data-slot="booking-time-picker-status"
        data-state="empty"
        className="[--booking-grid-width:17rem] w-(--booking-grid-width) px-2 py-6 text-center text-sm text-muted-foreground"
      >
        {messages.empty}
      </div>
    );
  }

  const groups: SlotGroup[] = group
    ? groupSlotsByPartOfDay(slots)
    : [{ id: "morning", label: "", slots }];

  return (
    <div
      data-slot="booking-time-picker-grid"
      className="[--booking-grid-width:17rem] flex w-(--booking-grid-width) max-h-[min(20rem,var(--floating-available-height,20rem))] flex-col gap-3 overflow-y-auto overscroll-contain p-1"
    >
      {groups.map((entry) => (
        <BookingGroup key={entry.id} group={entry} showLabel={group} />
      ))}
      <span role="status" aria-live="polite" className="sr-only">
        {messages.slotCount(slots.filter((slot) => !slot.disabled).length)}
      </span>
    </div>
  );
}

function BookingGroup({ group, showLabel }: { group: SlotGroup; showLabel: boolean }) {
  const ctx = useTimePicker("BookingTimePicker");
  const labelId = `${ctx.baseId}-group-${group.id}`;

  return (
    <div
      role="group"
      aria-labelledby={showLabel ? labelId : undefined}
      aria-label={showLabel ? undefined : ctx.messages.listLabel}
      data-slot="booking-time-picker-group"
    >
      {showLabel && (
        <div
          id={labelId}
          data-slot="booking-time-picker-group-label"
          className="mb-1.5 px-1 text-xs font-medium text-muted-foreground"
        >
          {group.label}
        </div>
      )}
      <div className="grid grid-cols-3 gap-2">
        {group.slots.map((slot) => (
          <BookingSlot key={`${slot.time.hour}:${slot.time.minute}`} slot={slot} />
        ))}
      </div>
    </div>
  );
}

function BookingSlot({ slot }: { slot: TimeSlot }) {
  const ctx = useTimePicker("BookingTimePicker");
  const selected =
    ctx.displayValue !== null &&
    ctx.displayValue.hour === slot.time.hour &&
    ctx.displayValue.minute === slot.time.minute;
  const label =
    slot.label ??
    formatTime(slot.time, {
      locale: ctx.locale,
      hourCycle: ctx.hourCycle,
      granularity: ctx.granularity,
    });
  const detailId = `${ctx.baseId}-detail-${slot.time.hour}-${slot.time.minute}`;

  return (
    <button
      type="button"
      data-slot="booking-time-picker-slot"
      data-state={selected ? "selected" : "unselected"}
      data-disabled={dataAttr(slot.disabled === true)}
      // A real pressed state, because the grid is a set of toggle-ish choices rather than a
      // listbox; `aria-pressed` is what a screen reader reads out as "selected" on a button.
      aria-pressed={selected}
      // The detail is a description, not part of the name: "6:30 PM" is the slot, "3 left" is
      // information about it, and folding them together makes every name a unique sentence.
      aria-describedby={slot.detail ? detailId : undefined}
      disabled={slot.disabled}
      onClick={() => ctx.selectTime(slot.time)}
      className={cn(
        "group/slot flex h-9 flex-col items-center justify-center rounded-md border border-border px-1 text-sm tabular-nums outline-none transition-colors duration-motion-fast ease-motion-out",
        "hover:bg-accent hover:text-accent-foreground",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "data-[state=selected]:border-primary data-[state=selected]:bg-primary data-[state=selected]:text-primary-foreground data-[state=selected]:hover:bg-primary",
        "disabled:pointer-events-none disabled:opacity-40",
      )}
    >
      <span>{label}</span>
      {slot.detail && (
        <span
          id={detailId}
          data-slot="booking-time-picker-slot-detail"
          className="text-[0.625rem] leading-none text-muted-foreground group-data-[state=selected]/slot:text-primary-foreground"
        >
          {slot.detail}
        </span>
      )}
    </button>
  );
}
