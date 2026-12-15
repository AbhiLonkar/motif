import { calendarMeta } from "@/registry/ui/calendar";
import { dateFieldMeta } from "@/registry/ui/date-field";
import { datePickerMeta } from "@/registry/ui/date-picker";
import { dateRangePickerMeta } from "@/registry/ui/date-range-picker";
import { dateTimePickerMeta } from "@/registry/ui/date-time-picker";
import { timeDisplayMeta } from "@/registry/ui/time-display";
import { timeFieldMeta } from "@/registry/ui/time-field";
import { timePickerMeta } from "@/registry/ui/time-picker";
import { timeRangePickerMeta } from "@/registry/ui/time-range-picker";
import { timeZoneSelectMeta } from "@/registry/ui/time-zone-select";

/** Every family shown in the "Date & Time" nav entry and counted in its header. */
export const dateFieldsMetas = [
  calendarMeta,
  dateFieldMeta,
  datePickerMeta,
  dateRangePickerMeta,
  timeFieldMeta,
  timePickerMeta,
  timeRangePickerMeta,
  dateTimePickerMeta,
  timeZoneSelectMeta,
  timeDisplayMeta,
];
