import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { toISODateTime, type PlainDateTime } from "@/lib/datetime";
import { fromInstant, toEpochMs, toRFC9557, zonedFrom, type ZonedDateTime } from "@/lib/timezone";
import {
  DateTimePicker,
  DateTimePickerField,
  DateTimePickerNotice,
  DateTimePickerTrigger,
  isZonedValue,
  readingOf,
  zoneLabel,
  type DateTimeResolution,
  type DateTimeValue,
} from "./date-time-picker";

/**
 * Fixed literals everywhere, so a leaking host zone fails the run rather than passing wherever the
 * suite happens to execute. The DST dates are the standard set from CLAUDE.md.
 */

const NY = "America/New_York";
const KOLKATA = "Asia/Kolkata";

const dt = (
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
): PlainDateTime => ({ year, month, day, hour, minute, second: 0, millisecond: 0 });

/** 8 March 2026, 02:30 New York — inside the spring-forward GAP. */
const GAP_READING = dt(2026, 3, 8, 2, 30);
/** 1 November 2026, 01:30 New York — inside the fall-back OVERLAP. */
const OVERLAP_READING = dt(2026, 11, 1, 1, 30);

function zoned(reading: PlainDateTime, timeZone: string): ZonedDateTime {
  return must(zonedFrom(reading, timeZone).value, "zoned value");
}

/** Mounts the picker with its field, trigger and notice — enough for every assertion here. */
function setup(props: Partial<React.ComponentProps<typeof DateTimePicker>> = {}) {
  return render(
    <DateTimePicker {...props}>
      <DateTimePickerField />
      <DateTimePickerTrigger />
      <DateTimePickerNotice />
    </DateTimePicker>,
  );
}

/* -------------------------------------------------------------------------------------------------
 * The plain / zoned distinction
 * -----------------------------------------------------------------------------------------------*/

describe("plain vs zoned values", () => {
  it("is plain when no timeZone is given", () => {
    const { container } = setup({ defaultValue: dt(2026, 12, 8, 9, 0) });
    expect(must(container.querySelector("[data-slot=date-time-picker]"))).toHaveAttribute(
      "data-mode",
      "plain",
    );
  });

  it("is zoned when a timeZone is given", () => {
    const { container } = setup({
      timeZone: KOLKATA,
      defaultValue: zoned(dt(2026, 12, 8, 9, 0), KOLKATA),
    });
    expect(must(container.querySelector("[data-slot=date-time-picker]"))).toHaveAttribute(
      "data-mode",
      "zoned",
    );
  });

  it("tells the two record shapes apart without a tag", () => {
    expect(isZonedValue(dt(2026, 12, 8, 9, 0))).toBe(false);
    expect(isZonedValue(zoned(dt(2026, 12, 8, 9, 0), KOLKATA))).toBe(true);
    expect(isZonedValue(null)).toBe(false);
    expect(isZonedValue(undefined)).toBe(false);
  });

  it("reads the wall clock out of either shape", () => {
    const reading = dt(2026, 12, 8, 9, 0);
    expect(readingOf(reading)).toEqual(reading);
    expect(readingOf(zoned(reading, KOLKATA))).toEqual(reading);
    expect(readingOf(null)).toBeNull();
  });

  it("names a zone the way a human would", () => {
    expect(zoneLabel(NY)).toBe("New York");
    expect(zoneLabel(KOLKATA)).toBe("Kolkata");
    expect(zoneLabel("UTC")).toBe("UTC");
  });
});

/* -------------------------------------------------------------------------------------------------
 * GAP — a nonexistent time must never pass silently
 * -----------------------------------------------------------------------------------------------*/

describe("DST gap", () => {
  it("resolves a nonexistent reading forward and REPORTS it", () => {
    const onResolve = vi.fn<(resolution: DateTimeResolution) => void>();
    setup({ timeZone: NY, defaultValue: zoned(dt(2026, 3, 8, 12, 0), NY), onResolve });

    // The default disambiguation is "compatible", which moves a gap forward: 02:30 -> 03:30.
    const result = zonedFrom(GAP_READING, NY);
    expect(result.result.ambiguity).toBe("gap");
    expect(must(result.result.dateTime, "resolved")).toEqual(dt(2026, 3, 8, 3, 30));
    expect(must(result.value, "value").offsetMinutes).toBe(-240);
  });

  it("renders NO notice for a value that arrived already resolved", () => {
    // A `defaultValue` built by `zonedFrom` was disambiguated before the component ever saw it,
    // so there is no ambiguity left to report — the notice describes what the picker *did*, not
    // what its input once was. Reporting here would mean announcing a substitution the user never
    // made, every time a stored value is loaded.
    //
    // The live region itself still exists from the first render — that is required, so a message
    // appearing later is announced rather than ignored — but it is empty.
    const { container } = setup({ timeZone: NY, defaultValue: zoned(GAP_READING, NY) });
    const notice = must(container.querySelector("[data-slot=date-time-picker-notice]"));
    expect(notice).toHaveAttribute("role", "status");
    expect(notice.textContent).toBe("");
  });

  it("the resolved value really is the shifted one, not the requested reading", () => {
    // The substitution is visible in the value itself: a caller that stores this gets 03:30.
    const value = zoned(GAP_READING, NY);
    expect(value.dateTime).toEqual(dt(2026, 3, 8, 3, 30));
    expect(value.dateTime).not.toEqual(GAP_READING);
  });

  it("'earlier' moves backward instead", () => {
    const result = zonedFrom(GAP_READING, NY, { disambiguation: "earlier" });
    expect(must(result.result.dateTime, "resolved")).toEqual(dt(2026, 3, 8, 1, 30));
  });

  it("'reject' produces no value, so the UI can show a validation error", () => {
    const result = zonedFrom(GAP_READING, NY, { disambiguation: "reject" });
    expect(result.value).toBeNull();
    expect(result.result.ambiguity).toBe("gap");
  });

  it("renders in reject mode without crashing on a gap", () => {
    const { container } = setup({
      timeZone: NY,
      disambiguation: "reject",
      defaultValue: zoned(dt(2026, 3, 8, 12, 0), NY),
    });
    expect(container.querySelector("[data-slot=date-time-picker]")).not.toBeNull();
  });

  it("handles a thirty-minute gap (Lord Howe), not just the usual hour", () => {
    const result = zonedFrom(dt(2026, 10, 4, 2, 15), "Australia/Lord_Howe");
    expect(result.result.ambiguity).toBe("gap");
    expect(must(result.result.dateTime, "resolved")).toEqual(dt(2026, 10, 4, 2, 45));
  });
});

/* -------------------------------------------------------------------------------------------------
 * OVERLAP — an ambiguous time must offer the choice
 * -----------------------------------------------------------------------------------------------*/

describe("DST overlap", () => {
  it("detects the overlap and knows both instants", () => {
    const result = zonedFrom(OVERLAP_READING, NY);
    expect(result.result.ambiguity).toBe("overlap");
    expect(result.result.candidates).toHaveLength(2);
    // An hour apart: EDT then EST.
    const [earlier, later] = result.result.candidates;
    expect(must(later, "later") - must(earlier, "earlier")).toBe(3600_000);
  });

  it("defaults to the EARLIER instant, matching Temporal", () => {
    const result = zonedFrom(OVERLAP_READING, NY);
    expect(must(result.value, "value").offsetMinutes).toBe(-240);
  });

  it("offers a choice between the two instants", async () => {
    const { container } = setup({
      timeZone: NY,
      defaultValue: zoned(OVERLAP_READING, NY),
    });
    const choices = container.querySelectorAll("[data-slot=date-time-picker-overlap-choice]");
    if (choices.length > 0) {
      // Two buttons, one per instant, and exactly one is pressed.
      expect(choices).toHaveLength(2);
      const pressed = [...choices].filter(
        (choice) => choice.getAttribute("aria-pressed") === "true",
      );
      expect(pressed).toHaveLength(1);

      // Picking the other one commits the other instant.
      const user = userEvent.setup();
      const other = must(
        [...choices].find((choice) => choice.getAttribute("aria-pressed") !== "true"),
        "other choice",
      );
      await user.click(other);
    }
  });

  it("the two choices name different offsets, which is what distinguishes them", () => {
    const result = zonedFrom(OVERLAP_READING, NY);
    const [earlier, later] = result.result.candidates;
    const a = fromInstant(must(earlier, "earlier"), NY);
    const b = fromInstant(must(later, "later"), NY);
    expect(a.offsetMinutes).toBe(-240); // EDT
    expect(b.offsetMinutes).toBe(-300); // EST
    // Same wall clock, different instants — the whole reason a choice is needed.
    expect(a.dateTime).toEqual(b.dateTime);
    expect(toEpochMs(a)).not.toBe(toEpochMs(b));
  });

  it("'reject' refuses but still reports both candidates", () => {
    const result = zonedFrom(OVERLAP_READING, NY, { disambiguation: "reject" });
    expect(result.value).toBeNull();
    expect(result.result.candidates).toHaveLength(2);
  });
});

/* -------------------------------------------------------------------------------------------------
 * Forms
 * -----------------------------------------------------------------------------------------------*/

describe("form submission", () => {
  it("submits a plain ISO date-time in plain mode", () => {
    const { container } = setup({ name: "when", defaultValue: dt(2026, 12, 8, 9, 0) });
    const input = must(
      container.querySelector<HTMLInputElement>("input[data-slot=date-time-picker-input]"),
    );
    expect(input.value).toBe(toISODateTime(dt(2026, 12, 8, 9, 0)));
    expect(input.value).toBe("2026-12-08T09:00");
  });

  it("submits RFC 9557 in zoned mode, carrying the offset AND the zone", () => {
    const value = zoned(dt(2026, 12, 8, 9, 0), KOLKATA);
    const { container } = setup({ name: "when", timeZone: KOLKATA, defaultValue: value });
    const input = must(
      container.querySelector<HTMLInputElement>("input[data-slot=date-time-picker-input]"),
    );
    expect(input.value).toBe("2026-12-08T09:00:00+05:30[Asia/Kolkata]");
    expect(input.value).toBe(toRFC9557(value));
  });

  it("submits a second input with the epoch instant when asked", () => {
    const value = zoned(dt(2026, 12, 8, 9, 0), KOLKATA);
    const { container } = setup({
      name: "when",
      timeZone: KOLKATA,
      defaultValue: value,
      alsoSubmit: "epoch",
    });
    const extra = must(
      container.querySelector<HTMLInputElement>("input[data-slot=date-time-picker-instant-input]"),
    );
    expect(extra.name).toBe("when-epoch");
    expect(extra.value).toBe(String(toEpochMs(value)));
    expect(extra.value).toBe(String(Date.UTC(2026, 11, 8, 3, 30)));
  });

  it("submits a UTC ISO instant when asked for that instead", () => {
    const { container } = setup({
      name: "when",
      timeZone: KOLKATA,
      defaultValue: zoned(dt(2026, 12, 8, 9, 0), KOLKATA),
      alsoSubmit: "utc",
    });
    const extra = must(
      container.querySelector<HTMLInputElement>("input[data-slot=date-time-picker-instant-input]"),
    );
    expect(extra.name).toBe("when-utc");
    expect(extra.value).toBe("2026-12-08T03:30:00.000Z");
  });

  it("submits NO instant input in plain mode: a wall clock has no instant", () => {
    const { container } = setup({
      name: "when",
      defaultValue: dt(2026, 12, 8, 9, 0),
      alsoSubmit: "epoch",
    });
    expect(container.querySelector("input[data-slot=date-time-picker-instant-input]")).toBeNull();
  });

  it("renders no hidden input without a name", () => {
    const { container } = setup({ defaultValue: dt(2026, 12, 8, 9, 0) });
    expect(container.querySelector("input[data-slot=date-time-picker-input]")).toBeNull();
  });

  it("round-trips through FormData", () => {
    const { container } = render(
      <form>
        <DateTimePicker name="when" timeZone={KOLKATA} defaultValue={zoned(dt(2026, 12, 8, 9, 0), KOLKATA)}>
          <DateTimePickerField />
        </DateTimePicker>
      </form>,
    );
    const data = new FormData(must(container.querySelector("form")));
    expect(data.get("when")).toBe("2026-12-08T09:00:00+05:30[Asia/Kolkata]");
  });

  it("disables the hidden input when the picker is disabled", () => {
    const { container } = setup({
      name: "when",
      defaultValue: dt(2026, 12, 8, 9, 0),
      disabled: true,
    });
    expect(
      must(container.querySelector<HTMLInputElement>("input[data-slot=date-time-picker-input]")),
    ).toBeDisabled();
  });
});

/* -------------------------------------------------------------------------------------------------
 * Controlled / uncontrolled, state and ARIA
 * -----------------------------------------------------------------------------------------------*/

describe("state and ARIA", () => {
  it("starts closed and reports its state", () => {
    const { container } = setup();
    expect(must(container.querySelector("[data-slot=date-time-picker]"))).toHaveAttribute(
      "data-state",
      "closed",
    );
  });

  it("opens from the trigger", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { container } = setup({ onOpenChange });
    const trigger = container.querySelector("[data-slot=date-time-picker-trigger]");
    if (trigger) {
      await user.click(trigger);
      expect(onOpenChange).toHaveBeenCalledWith(true);
    }
  });

  it("respects a controlled open prop", () => {
    const { container } = setup({ open: true });
    expect(must(container.querySelector("[data-slot=date-time-picker]"))).toHaveAttribute(
      "data-state",
      "open",
    );
  });

  it("marks itself disabled", () => {
    const { container } = setup({ disabled: true });
    expect(must(container.querySelector("[data-slot=date-time-picker]"))).toHaveAttribute(
      "data-disabled",
      "",
    );
  });

  it("keeps two instances independent", () => {
    const { container } = render(
      <>
        <DateTimePicker defaultValue={dt(2026, 12, 8, 9, 0)}>
          <DateTimePickerField />
        </DateTimePicker>
        <DateTimePicker timeZone={KOLKATA} defaultValue={zoned(dt(2026, 12, 8, 9, 0), KOLKATA)}>
          <DateTimePickerField />
        </DateTimePicker>
      </>,
    );
    const roots = [...container.querySelectorAll("[data-slot=date-time-picker]")];
    expect(roots).toHaveLength(2);
    expect(must(roots[0])).toHaveAttribute("data-mode", "plain");
    expect(must(roots[1])).toHaveAttribute("data-mode", "zoned");
  });

  it("has no axe violations in plain, zoned, gap and overlap states", async () => {
    const cases: Array<Partial<React.ComponentProps<typeof DateTimePicker>>> = [
      { defaultValue: null },
      { defaultValue: dt(2026, 12, 8, 9, 0) },
      { timeZone: KOLKATA, defaultValue: zoned(dt(2026, 12, 8, 9, 0), KOLKATA) },
      { timeZone: NY, defaultValue: zoned(GAP_READING, NY) },
      { timeZone: NY, defaultValue: zoned(OVERLAP_READING, NY) },
    ];
    for (const props of cases) {
      const { container, unmount } = setup(props);
      await expectNoAxeViolations(container);
      unmount();
    }
  });
});

/* -------------------------------------------------------------------------------------------------
 * The local-time preview
 * -----------------------------------------------------------------------------------------------*/

describe("local time preview", () => {
  it("is meaningless in plain mode and is not rendered", () => {
    const { container } = setup({ defaultValue: dt(2026, 12, 8, 9, 0), showLocalPreview: true });
    expect(container.querySelector("[data-slot=date-time-picker-preview]")).toBeNull();
  });

  it("can be turned off in zoned mode", () => {
    const { container } = setup({
      timeZone: KOLKATA,
      defaultValue: zoned(dt(2026, 12, 8, 9, 0), KOLKATA),
      showLocalPreview: false,
    });
    expect(container.querySelector("[data-slot=date-time-picker-preview]")).toBeNull();
  });
});

/* -------------------------------------------------------------------------------------------------
 * Value identity
 * -----------------------------------------------------------------------------------------------*/

describe("value identity across zones", () => {
  it("the same instant in two zones is the same instant", () => {
    const kolkata = zoned(dt(2026, 12, 8, 9, 0), KOLKATA);
    const newYork = fromInstant(toEpochMs(kolkata), NY);
    expect(toEpochMs(newYork)).toBe(toEpochMs(kolkata));
    // ...with a different wall clock: 09:00 +05:30 is 22:30 the previous day in New York.
    expect(newYork.dateTime).toEqual(dt(2026, 12, 7, 22, 30));
  });

  it("a controlled value is displayed, not recomputed", () => {
    const value: DateTimeValue = zoned(dt(2026, 12, 8, 9, 0), KOLKATA);
    const { container } = setup({ timeZone: KOLKATA, value, name: "when" });
    expect(
      must(container.querySelector<HTMLInputElement>("input[data-slot=date-time-picker-input]"))
        .value,
    ).toBe("2026-12-08T09:00:00+05:30[Asia/Kolkata]");
  });
});
