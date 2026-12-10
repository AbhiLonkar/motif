import { useState, type FormEvent } from "react";
import { Calendar, RangeCalendar } from "@/registry/ui/calendar";
import { DateField } from "@/registry/ui/date-field";
import {
  DatePicker,
  DatePickerCalendar,
  DatePickerContent,
  DatePickerField,
  DatePickerFooter,
  DatePickerTrigger,
} from "@/registry/ui/date-picker";
import {
  DateRangePicker,
  DateRangePickerCalendar,
  DateRangePickerContent,
  DateRangePickerField,
  DateRangePickerFooter,
  DateRangePickerTrigger,
  EMPTY_RANGE,
  type DateRangeValue,
} from "@/registry/ui/date-range-picker";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/registry/ui/dialog";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/registry/ui/sheet";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import { LocaleProvider } from "@/lib/locale";
import { toISODate, type PlainDate } from "@/lib/date";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { usePortalScope } from "@/playground/sections/overlays/portal-scope";
import { DebugValue } from "./DebugValue";

const btn =
  "inline-flex h-10 items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium hover:bg-accent hover:text-accent-foreground";

/* Nesting -------------------------------------------------------------------------------------- */

/**
 * The picker's panel is portalled and registers in the layer stack, so Escape must close the
 * calendar *without* closing the Dialog or Sheet that contains it, and the panel must sit above
 * the modal rather than behind it (`nestedZIndex`).
 */
export function PickerNestingLab() {
  const scope = usePortalScope();
  const [inDialog, setInDialog] = useState<PlainDate | null>(null);
  const [inSheet, setInSheet] = useState<DateRangeValue>(EMPTY_RANGE);

  return (
    <PreviewFrame
      title="Nesting: inside a Dialog and inside a Sheet"
      description="Escape closes the calendar first and the Dialog/Sheet only on a second press; the panel stacks above the modal; focus returns to the trigger inside the overlay, never to the page behind it."
      meta="date-picker.tsx + dialog.tsx / sheet.tsx"
      previewClassName="block"
    >
      <div className="flex flex-wrap gap-3">
        <Dialog>
          <DialogTrigger className={btn}>Date picker in a Dialog</DialogTrigger>
          <DialogContent {...scope}>
            <DialogHeader>
              <DialogTitle>Schedule a review</DialogTitle>
              <DialogDescription>
                Open the calendar, then press Escape once: the calendar closes, this dialog stays.
              </DialogDescription>
            </DialogHeader>
            <DialogBody className="grid gap-4">
              <DatePicker locale="en-US" value={inDialog} onValueChange={setInDialog}>
                <Field>
                  <FieldLabel>Review date</FieldLabel>
                  <div className="flex items-end gap-2">
                    <DatePickerField>
                      {(props) => <DateField {...props} aria-label="Review date" />}
                    </DatePickerField>
                    <DatePickerTrigger />
                  </div>
                </Field>
                <DatePickerContent {...scope}>
                  <DatePickerCalendar>{(props) => <Calendar {...props} />}</DatePickerCalendar>
                  <DatePickerFooter />
                </DatePickerContent>
              </DatePicker>
              <DebugValue label="value" value={inDialog ? toISODate(inDialog) : "null"} />
            </DialogBody>
            <DialogFooter>
              <DialogClose className={btn}>Done</DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Sheet>
          <SheetTrigger className={btn}>Range picker in a Sheet</SheetTrigger>
          <SheetContent {...scope}>
            <SheetHeader>
              <SheetTitle>Filter by date</SheetTitle>
              <SheetDescription>
                The range panel opens above the sheet and closes on its own Escape.
              </SheetDescription>
            </SheetHeader>
            <SheetBody className="grid gap-4">
              <DateRangePicker locale="en-US" value={inSheet} onValueChange={setInSheet}>
                <div className="flex items-end gap-2">
                  <DateRangePickerField>
                    {(props) => <DateField {...props} />}
                  </DateRangePickerField>
                  <DateRangePickerTrigger />
                </div>
                <DateRangePickerContent {...scope}>
                  <DateRangePickerCalendar>
                    {(props) => <RangeCalendar {...props} />}
                  </DateRangePickerCalendar>
                  <DateRangePickerFooter />
                </DateRangePickerContent>
              </DateRangePicker>
              <DebugValue
                label="range"
                value={`${inSheet.start ? toISODate(inSheet.start) : "null"} → ${
                  inSheet.end ? toISODate(inSheet.end) : "null"
                }`}
              />
            </SheetBody>
          </SheetContent>
        </Sheet>
      </div>
    </PreviewFrame>
  );
}

/* LocaleProvider ------------------------------------------------------------------------------- */

const providerLocales: readonly SegmentedOption<string>[] = [
  { value: "en-US", label: "en-US" },
  { value: "de-DE", label: "de-DE" },
  { value: "ja-JP", label: "ja-JP" },
  { value: "ar-EG", label: "ar-EG (RTL)" },
];

const providerZones: readonly SegmentedOption<string>[] = [
  { value: "UTC", label: "UTC" },
  { value: "Asia/Tokyo", label: "Tokyo" },
  { value: "Pacific/Kiritimati", label: "Kiritimati" },
  { value: "Pacific/Pago_Pago", label: "Pago Pago" },
];

/**
 * One provider, four components, no locale props threaded through any of them — and one
 * component that passes `locale="en-GB"` explicitly, to show that an explicit prop still wins.
 */
export function LocaleProviderLab() {
  const [locale, setLocale] = useState("de-DE");
  const [timeZone, setTimeZone] = useState("Asia/Tokyo");
  const [value, setValue] = useState<PlainDate | null>(null);

  const dir = locale === "ar-EG" ? ("rtl" as const) : ("ltr" as const);

  return (
    <PreviewFrame
      title="LocaleProvider"
      description="locale, dir, timeZone, weekStartsOn, hourCycle and numberingSystem default from context; every explicit prop still wins, so retro-fitting it cannot change an existing component's behaviour."
      meta="lib/locale.tsx"
      controls={
        <>
          <Segmented
            label="Provider locale"
            value={locale}
            options={providerLocales}
            onChange={setLocale}
          />
          <Segmented
            label="Provider timeZone"
            value={timeZone}
            options={providerZones}
            onChange={setTimeZone}
          />
        </>
      }
    >
      <LocaleProvider locale={locale} timeZone={timeZone} dir={dir}>
        <div dir={dir} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <span className="text-xs text-muted-foreground">
                DateField — no locale prop at all
              </span>
              <DateField value={value} onValueChange={setValue} aria-label="From context" />
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-xs text-muted-foreground">
                DateField locale=&quot;en-GB&quot; — the prop wins
              </span>
              <DateField locale="en-GB" aria-label="Explicit prop" />
            </div>
          </div>
          <span className="text-xs text-muted-foreground">
            Calendar — segment order, month names, digits, week start and &ldquo;today&rdquo; all
            come from the provider.
          </span>
          <Calendar aria-label="From context" />
          <DebugValue label="value" value={value ? toISODate(value) : "null"} />
        </div>
      </LocaleProvider>
    </PreviewFrame>
  );
}

/* Form + FormData ------------------------------------------------------------------------------ */

/**
 * The library-agnostic rule, visible: a plain `<form>` with no state library, submitted and
 * dumped. Every date control contributes an ISO string under its own `name`.
 */
export function DateFormLab() {
  const scope = usePortalScope();
  const [submitted, setSubmitted] = useState<[string, string][] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const entries = [...data.entries()].map(
      ([key, entry]) => [key, String(entry)] as [string, string],
    );
    setSubmitted(entries);
    const start = data.get("stay.start");
    setError(start ? null : "Pick a start date before submitting.");
  };

  return (
    <PreviewFrame
      title="Forms: FormData and validation"
      description="No form library: a real <form>, hidden inputs carrying ISO dates, and the submitted FormData dumped below."
      meta="date-field.tsx / date-picker.tsx / date-range-picker.tsx"
      previewClassName="block"
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field>
          <FieldLabel>Date of birth</FieldLabel>
          <DateField name="dob" locale="en-GB" required clearable />
          <FieldDescription>Submits as an ISO date under “dob”.</FieldDescription>
        </Field>

        <Field>
          <FieldLabel>Appointment</FieldLabel>
          <DatePicker locale="en-US" name="appointment">
            <div className="flex items-end gap-2">
              <DatePickerField>
                {(props) => <DateField {...props} aria-label="Appointment" />}
              </DatePickerField>
              <DatePickerTrigger />
            </div>
            <DatePickerContent {...scope}>
              <DatePickerCalendar>{(props) => <Calendar {...props} />}</DatePickerCalendar>
              <DatePickerFooter />
            </DatePickerContent>
          </DatePicker>
        </Field>

        <Field>
          <FieldLabel>Stay</FieldLabel>
          <DateRangePicker locale="en-US" name="stay">
            <div className="flex items-end gap-2">
              <DateRangePickerField>{(props) => <DateField {...props} />}</DateRangePickerField>
              <DateRangePickerTrigger />
            </div>
            <DateRangePickerContent {...scope}>
              <DateRangePickerCalendar>
                {(props) => <RangeCalendar {...props} />}
              </DateRangePickerCalendar>
              <DateRangePickerFooter />
            </DateRangePickerContent>
          </DateRangePicker>
          <FieldDescription>Submits as “stay.start” and “stay.end”.</FieldDescription>
          {error ? <FieldError>{error}</FieldError> : null}
        </Field>

        <div>
          <button type="submit" className={btn}>
            Submit
          </button>
        </div>

        <div className="rounded-md border border-border bg-muted/30 p-3">
          {submitted === null ? (
            <p className="text-xs text-muted-foreground">Submit to see the FormData entries.</p>
          ) : submitted.length === 0 ? (
            <p className="text-xs text-muted-foreground">No entries (nothing was filled in).</p>
          ) : (
            submitted.map(([key, entry]) => (
              <DebugValue key={key} label={key} value={entry === "" ? '""' : entry} />
            ))
          )}
        </div>
      </form>
    </PreviewFrame>
  );
}
