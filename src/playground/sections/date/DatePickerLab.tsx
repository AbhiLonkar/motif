import { useState } from "react";
import { Calendar } from "@/registry/ui/calendar";
import { DateField } from "@/registry/ui/date-field";
import {
  DEFAULT_DATE_PRESETS,
  DatePicker,
  DatePickerCalendar,
  DatePickerContent,
  DatePickerField,
  DatePickerFooter,
  DatePickerPresets,
  DatePickerTrigger,
  SCHEDULING_PRESETS,
  datePickerMeta,
  useBirthdayPicker,
  useNativeDatePreferred,
} from "@/registry/ui/date-picker";
import { toISODate, type PlainDate } from "@/lib/date";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { usePortalScope } from "@/playground/sections/overlays/portal-scope";
import { DebugValue } from "./DebugValue";

function variantMeta(name: string): RegistryVariant {
  const found = datePickerMeta.variants.find((variant) => variant.name === name);
  if (!found) throw new Error(`date-picker meta has no variant "${name}"`);
  return found;
}

const BINDINGS = [
  { keys: ["Enter"], action: "On the trigger: open the dialog, focus the selected day" },
  { keys: ["Esc"], action: "Close and return focus to the trigger (draft mode: also revert)" },
  { keys: ["Tab"], action: "Inside the dialog: cycle its controls (modal) or leave it (popover)" },
  { keys: ["←", "→", "↑", "↓"], action: "Move within the grid (see the Calendar map)" },
  { keys: ["Enter"], action: "On a day: select it, and close unless draft / closeOnSelect=false" },
];

const presentationOptions: readonly SegmentedOption<string>[] = [
  { value: "auto", label: "auto" },
  { value: "popover", label: "popover" },
  { value: "sheet", label: "sheet" },
];

/* Classic ------------------------------------------------------------------------------------- */

export function ClassicDatePickerDemo() {
  const meta = variantMeta("default");
  const scope = usePortalScope();
  const [value, setValue] = useState<PlainDate | null>(null);
  const [presentation, setPresentation] = useState("auto");
  const [draft, setDraft] = useState(false);
  const [closeOnSelect, setCloseOnSelect] = useState(true);
  const [showLabel, setShowLabel] = useState(false);
  const [disabled, setDisabled] = useState(false);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="date-picker.tsx"
      controls={
        <>
          <Segmented
            label="Presentation"
            value={presentation}
            options={presentationOptions}
            onChange={setPresentation}
          />
          <Switch label="draft (Apply/Cancel)" checked={draft} onChange={setDraft} />
          <Switch label="closeOnSelect" checked={closeOnSelect} onChange={setCloseOnSelect} />
          <Switch label="trigger showLabel" checked={showLabel} onChange={setShowLabel} />
          <Switch label="disabled" checked={disabled} onChange={setDisabled} />
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <DatePicker
          locale="en-US"
          value={value}
          onValueChange={setValue}
          draft={draft}
          closeOnSelect={closeOnSelect}
          disabled={disabled}
          presentation={presentation as "auto" | "popover" | "sheet"}
        >
          <div className="flex items-end gap-2">
            <DatePickerField>
              {(props) => <DateField {...props} aria-label="Date" clearable />}
            </DatePickerField>
            <DatePickerTrigger showLabel={showLabel} placeholder="Pick a date" />
          </div>
          <DatePickerContent {...scope}>
            <DatePickerCalendar>{(props) => <Calendar {...props} />}</DatePickerCalendar>
            <DatePickerFooter />
          </DatePickerContent>
        </DatePicker>
        <DebugValue label="value" value={value ? toISODate(value) : "null"} />
      </div>
    </PreviewFrame>
  );
}

/* Presets ------------------------------------------------------------------------------------- */

export function PresetsDatePickerDemo() {
  const meta = variantMeta("presets");
  const scope = usePortalScope();
  const [value, setValue] = useState<PlainDate | null>(null);
  const [zone, setZone] = useState("Europe/London");

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="presets-date-picker.tsx"
      controls={
        <Segmented
          label="timeZone"
          value={zone}
          options={[
            { value: "Europe/London", label: "London" },
            { value: "Asia/Tokyo", label: "Tokyo" },
            { value: "Pacific/Kiritimati", label: "Kiritimati" },
          ]}
          onChange={setZone}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted-foreground">
          Presets are computed from the picker&apos;s zoned <code className="font-mono">today</code>
          , so &ldquo;Tomorrow&rdquo; in Kiritimati can be a different date from
          &ldquo;Tomorrow&rdquo; in London.
        </p>
        <DatePicker locale="en-US" timeZone={zone} value={value} onValueChange={setValue}>
          <div className="flex items-end gap-2">
            <DatePickerField>{(props) => <DateField {...props} aria-label="Date" />}</DatePickerField>
            <DatePickerTrigger />
          </div>
          <DatePickerContent {...scope}>
            <div className="flex flex-col gap-3 sm:flex-row">
              <DatePickerPresets presets={[...DEFAULT_DATE_PRESETS, ...SCHEDULING_PRESETS]} />
              <DatePickerCalendar>{(props) => <Calendar {...props} />}</DatePickerCalendar>
            </div>
            <DatePickerFooter />
          </DatePickerContent>
        </DatePicker>
        <DebugValue label="value" value={value ? toISODate(value) : "null"} />
      </div>
    </PreviewFrame>
  );
}

/* Birthday ------------------------------------------------------------------------------------ */

export function BirthdayDatePickerDemo() {
  const meta = variantMeta("birthday");
  const scope = usePortalScope();
  const [value, setValue] = useState<PlainDate | null>(null);
  const birthday = useBirthdayPicker();

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="birthday-date-picker.tsx"
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted-foreground">
          Opens in the year view (a date of birth is decades from today, so paging months is
          hopeless), caps at today, and the field&apos;s century window never expands a 2-digit year
          into the future.
        </p>
        <DatePicker
          locale="en-US"
          {...birthday.pickerProps}
          value={value}
          onValueChange={setValue}
        >
          <div className="flex items-end gap-2">
            <DatePickerField>
              {(props) => <DateField {...props} {...birthday.fieldProps} aria-label="Date of birth" />}
            </DatePickerField>
            <DatePickerTrigger />
          </div>
          <DatePickerContent {...scope}>
            <DatePickerCalendar>
              {(props) => <Calendar {...props} {...birthday.calendarProps} />}
            </DatePickerCalendar>
            <DatePickerFooter showToday={false} />
          </DatePickerContent>
        </DatePicker>
        <DebugValue label="value" value={value ? toISODate(value) : "null"} />
        <DebugValue label="maxDate (today)" value={toISODate(birthday.today)} />
      </div>
    </PreviewFrame>
  );
}

/* Native on mobile ----------------------------------------------------------------------------- */

export function NativeDatePickerDemo() {
  const meta = variantMeta("native-on-mobile");
  const scope = usePortalScope();
  const [value, setValue] = useState<PlainDate | null>(null);
  const [force, setForce] = useState<string>("auto");

  const override = force === "auto" ? undefined : force === "native";
  const preferNative = useNativeDatePreferred(override);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta="native-date-picker.tsx"
      controls={
        <Segmented
          label="Force"
          value={force}
          options={[
            { value: "auto", label: "auto" },
            { value: "native", label: "native" },
            { value: "custom", label: "custom" },
          ]}
          onChange={setForce}
        />
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted-foreground">
          <strong>Default is opt-in, not automatic.</strong> A page that silently becomes a
          different control on a narrow window is surprising, and the segmented field already works
          with on-screen keyboards. <code className="font-mono">useNativeDatePreferred()</code> is
          offered so an app can choose the OS picker on coarse pointers.
        </p>
        {preferNative ? (
          <DateField native locale="en-US" value={value} onValueChange={setValue} aria-label="Date" />
        ) : (
          <DatePicker locale="en-US" value={value} onValueChange={setValue}>
            <div className="flex items-end gap-2">
              <DatePickerField>
                {(props) => <DateField {...props} aria-label="Date" />}
              </DatePickerField>
              <DatePickerTrigger />
            </div>
            <DatePickerContent {...scope}>
              <DatePickerCalendar>{(props) => <Calendar {...props} />}</DatePickerCalendar>
              <DatePickerFooter />
            </DatePickerContent>
          </DatePicker>
        )}
        <DebugValue label="prefers native" value={String(preferNative)} />
        <DebugValue label="value" value={value ? toISODate(value) : "null"} />
      </div>
    </PreviewFrame>
  );
}

export function DatePickerKeyboardMap() {
  return (
    <KeyboardMap
      title="DatePicker"
      source="https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/"
      bindings={BINDINGS}
    />
  );
}
