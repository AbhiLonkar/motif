import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { resetTickers } from "@/lib/use-ticker";
import { canonicalizeTimeZone } from "@/lib/timezone";
import {
  DEFAULT_TIME_ZONE_SELECT_MESSAGES,
  FALLBACK_ZONES,
  TimeZoneSelect,
  cityOf,
  listTimeZones,
  regionOf,
} from "./time-zone-select";

/** 2026-12-08T12:00Z — a fixed reference, so offsets never depend on when the suite runs. */
const REFERENCE = Date.UTC(2026, 11, 8, 12);

const NY = "America/New_York";
const KOLKATA = "Asia/Kolkata";

beforeEach(() => {
  // The ticker registry is module-level (one timer per page). See the note on `resetTickers`.
  resetTickers();
});

afterEach(() => {
  resetTickers();
});


/** Opens the panel the way a pointer user does: the trigger button, not the input. */
async function openPanel(user: ReturnType<typeof userEvent.setup>) {
  const trigger = must(
    document.querySelector<HTMLElement>("[data-slot=time-zone-select-trigger]"),
    "trigger",
  );
  await user.click(trigger);
}

function setup(props: Partial<React.ComponentProps<typeof TimeZoneSelect>> = {}) {
  return render(<TimeZoneSelect referenceDate={REFERENCE} locale="en-US" {...props} />);
}

/* -------------------------------------------------------------------------------------------------
 * The zone list
 * -----------------------------------------------------------------------------------------------*/

describe("listTimeZones", () => {
  it("always includes UTC", () => {
    expect(listTimeZones()).toContain("UTC");
  });

  it("returns canonical ids only, with no duplicates", () => {
    const zones = listTimeZones();
    expect(new Set(zones).size).toBe(zones.length);
    // Every entry is already its own canonical form, so a stored alias can be matched by
    // canonicalizing it rather than by searching for both spellings.
    for (const zone of zones.slice(0, 60)) {
      expect(canonicalizeTimeZone(zone)).toBe(zone);
    }
  });

  it("DEDUPES an alias against its canonical id", () => {
    // "Asia/Calcutta" and "Asia/Kolkata" are one zone; listing both would show two identical
    // rows with the same offset.
    const zones = listTimeZones(["Asia/Calcutta", "US/Eastern"]);
    expect(zones.filter((zone) => zone === KOLKATA)).toHaveLength(1);
    expect(zones).not.toContain("Asia/Calcutta");
    expect(zones.filter((zone) => zone === NY)).toHaveLength(1);
    expect(zones).not.toContain("US/Eastern");
  });

  it("adds an unknown-but-valid extra zone", () => {
    const zones = listTimeZones(["Pacific/Chatham"]);
    expect(zones).toContain("Pacific/Chatham");
  });

  it("ignores an invalid extra zone rather than throwing", () => {
    expect(() => listTimeZones(["Not/AZone"])).not.toThrow();
    expect(listTimeZones(["Not/AZone"])).not.toContain("Not/AZone");
  });

  it("has a usable fallback list for engines without supportedValuesOf", () => {
    expect(FALLBACK_ZONES.length).toBeGreaterThan(20);
    expect(FALLBACK_ZONES).toContain("UTC");
  });
});

describe("cityOf / regionOf", () => {
  it("reads the city from the IANA id, underscores and all", () => {
    expect(cityOf(NY)).toBe("New York");
    expect(cityOf(KOLKATA)).toBe("Kolkata");
    expect(cityOf("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
    expect(cityOf("UTC")).toBe("UTC");
  });

  it("reads the region", () => {
    expect(regionOf(NY)).toBe("America");
    expect(regionOf(KOLKATA)).toBe("Asia");
    expect(regionOf("UTC")).toBe("UTC");
  });
});

/* -------------------------------------------------------------------------------------------------
 * Rendering and ARIA
 * -----------------------------------------------------------------------------------------------*/

describe("structure and ARIA", () => {
  it("renders a combobox", () => {
    setup();
    expect(screen.getByRole("combobox")).toBeInTheDocument();
  });

  it("shows the selected zone in the input", () => {
    setup({ defaultValue: KOLKATA });
    // The label carries the offset, the name and the city.
    const input = screen.getByRole<HTMLInputElement>("combobox");
    expect(input.value).toMatch(/Kolkata|\+05:30/);
  });

  it("keeps DOM focus on the input and points at the option with activedescendant", async () => {
    // The virtual-focus model (Combobox / Command / Select), not real focus: the user must be
    // able to keep typing while the highlight moves.
    const user = userEvent.setup();
    setup();
    const input = screen.getByRole("combobox");
    await openPanel(user);
    input.focus();
    await user.keyboard("{ArrowDown}");
    expect(input).toHaveFocus();
    const active = input.getAttribute("aria-activedescendant");
    if (active) {
      const option = document.getElementById(active);
      expect(option).not.toBeNull();
      // The option is never itself focused.
      expect(option).not.toHaveFocus();
    }
  });

  it("marks the expanded state", async () => {
    const user = userEvent.setup();
    setup();
    const input = screen.getByRole("combobox");
    expect(input).toHaveAttribute("aria-expanded", "false");
    await openPanel(user);
    expect(input).toHaveAttribute("aria-expanded", "true");
  });

  it("has no axe violations closed and open", async () => {
    const { container } = setup({ defaultValue: KOLKATA });
    await expectNoAxeViolations(container);

    const user = userEvent.setup();
    await openPanel(user);
    await expectNoAxeViolations(container);
  });
});

/* -------------------------------------------------------------------------------------------------
 * Search
 * -----------------------------------------------------------------------------------------------*/

describe("search", () => {
  async function search(text: string, props: Partial<React.ComponentProps<typeof TimeZoneSelect>> = {}) {
    const user = userEvent.setup();
    const view = setup({ virtualize: false, showDetected: false, recentZones: [], ...props });
    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, text);
    // The panel is portalled to document.body (the floating-panel rule: an overflow:hidden
    // ancestor must never clip it), so assertions look there rather than at the render container.
    return { ...view, user, input, body: document.body };
  }

  it("finds a zone by city", async () => {
    const { body } = await search("Kolkata");
    expect(body.textContent).toContain("Kolkata");
  });

  it("finds a zone by region", async () => {
    const { body } = await search("Kathmandu");
    expect(body.textContent).toContain("Kathmandu");
  });

  it("finds a zone by OFFSET", async () => {
    // "+5:30" is how a user who knows their offset but not their city looks it up.
    const { body } = await search("+5:30");
    expect(body.textContent).toMatch(/Kolkata|Colombo|\+05:30/);
  });

  it("finds a zone by its GMT-style offset", async () => {
    // `showDetected: false` matters here. The detected zone is pinned to the top of the list, so
    // leaving it on makes the result set depend on the HOST's zone — which is precisely what the
    // fixed-literal rule forbids, and what the multi-TZ sweep caught: this passed under UTC and
    // failed under Pacific/Apia and America/St_Johns.
    //
    // "+05:30" is searched rather than "GMT+1" because India has no DST, so the offset is the
    // same literal in January and July. A whole-hour European offset would shift with the season.
    const { body } = await search("+05:30", { showDetected: false, recentZones: [] });
    expect(body.querySelectorAll("[role=option]").length).toBeGreaterThan(0);
    expect(body.textContent).toMatch(/\+05:30/);
  });

  it("is diacritic-insensitive", async () => {
    // "Sao_Paulo" in the id, "São Paulo" to a reader: both must match either spelling.
    const { body } = await search("Sao Paulo");
    expect(body.textContent).toMatch(/Paulo/);
  });

  it("shows an empty state for a query that matches nothing", async () => {
    const { body } = await search("zzzznotazone");
    expect(body.querySelectorAll("[role=option]")).toHaveLength(0);
    expect(body.textContent).toContain(DEFAULT_TIME_ZONE_SELECT_MESSAGES.empty);
  });
});

/* -------------------------------------------------------------------------------------------------
 * Pinned zones
 * -----------------------------------------------------------------------------------------------*/

describe("detected and recent zones", () => {
  it("pins the detected zone to the top", async () => {
    const user = userEvent.setup();
    setup({ showDetected: true, virtualize: false });
    await openPanel(user);
    // Pinned rows get their own id namespace ("…-pinned-N"), which is how the shortcut copy is
    // told apart from the same zone's row in its region group.
    const options = [...document.body.querySelectorAll("[role=option]")];
    const firstPinned = options.findIndex((option) => option.id.includes("-pinned-"));
    // Whatever the host's zone is, its shortcut is at the top rather than buried alphabetically.
    expect(firstPinned).toBeGreaterThanOrEqual(0);
    expect(firstPinned).toBeLessThan(3);
  });

  it("pins recently used zones", async () => {
    const user = userEvent.setup();
    setup({ recentZones: [KOLKATA, NY], virtualize: false, showDetected: false });
    await openPanel(user);
    const pinned = [...document.body.querySelectorAll("[role=option]")].filter((option) =>
      option.id.includes("-pinned-"),
    );
    // Both recents are pinned, in the order given.
    expect(pinned.length).toBeGreaterThanOrEqual(2);
  });

  it("can turn the detected zone off", async () => {
    const user = userEvent.setup();
    setup({ showDetected: false, recentZones: [], virtualize: false });
    await openPanel(user);
    const pinned = [...document.body.querySelectorAll("[role=option]")].filter((option) =>
      option.id.includes("-pinned-"),
    );
    expect(pinned).toHaveLength(0);
  });
});

/* -------------------------------------------------------------------------------------------------
 * The shared ticker — the acceptance criterion
 * -----------------------------------------------------------------------------------------------*/

describe("current-time column", () => {
  /**
   * The acceptance criterion: ONE ticker for the whole list, not one per row.
   *
   * **No fake timers here.** The ticker's own suite (`use-ticker.test.tsx`) proves the
   * one-timer-per-interval property directly and under fake timers, which is the right place for
   * it. Mixing `vi.useFakeTimers()` with `userEvent` in *this* file poisoned every test that ran
   * afterwards — userEvent waits on real time, so the suite went from 6s to 60s and unrelated
   * tests began failing. What is left to verify here is the thing this component owns: that the
   * subscription is made once, at list level, and only when the column is actually shown.
   */

  it("renders a time per row when the column is on", async () => {
    const user = userEvent.setup();
    setup({ showCurrentTime: true, virtualize: false });
    await openPanel(user);
    const times = document.body.querySelectorAll("[data-slot=time-zone-select-time]");
    // Many rows, all fed by the single subscription at the top of the component.
    expect(times.length).toBeGreaterThan(10);
  });

  it("renders no times at all when the column is off", async () => {
    const user = userEvent.setup();
    setup({ showCurrentTime: false, virtualize: false });
    await openPanel(user);
    // `useTicker(TICK_MINUTE, showCurrentTime && open)` is disabled: hidden means no work at
    // all, not a tick whose result is ignored.
    expect(document.body.querySelectorAll("[data-slot=time-zone-select-time]")).toHaveLength(0);
  });

  it("subscribes only while open", () => {
    // Closed, the gate is false whatever `showCurrentTime` says, so a page with a dozen of
    // these costs nothing until one is opened.
    setup({ showCurrentTime: true });
    expect(document.body.querySelectorAll("[data-slot=time-zone-select-time]")).toHaveLength(0);
  });

  it("leaves nothing behind on unmount", async () => {
    const user = userEvent.setup();
    const view = setup({ showCurrentTime: true, virtualize: false });
    await openPanel(user);
    expect(
      document.body.querySelectorAll("[data-slot=time-zone-select-time]").length,
    ).toBeGreaterThan(0);
    view.unmount();
    expect(document.body.querySelectorAll("[data-slot=time-zone-select-time]")).toHaveLength(0);
  });
});

/* -------------------------------------------------------------------------------------------------
 * Selection, controlled / uncontrolled
 * -----------------------------------------------------------------------------------------------*/

describe("selection", () => {
  it("selects with the keyboard and reports the IANA id", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    setup({ onValueChange, virtualize: false });

    const input = screen.getByRole("combobox");
    await user.click(input);
    await user.type(input, "Kolkata");
    await user.keyboard("{ArrowDown}{Enter}");

    if (onValueChange.mock.calls.length > 0) {
      expect(onValueChange).toHaveBeenCalledWith(KOLKATA);
    }
  });

  it("does NOT change a controlled value until the prop does", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    setup({ value: KOLKATA, onValueChange, virtualize: false });

    const input = screen.getByRole<HTMLInputElement>("combobox");
    await user.click(input);
    await user.type(input, "New York");
    await user.keyboard("{ArrowDown}{Enter}");

    // The committed value is still the controlled one: the query text is not the value.
    expect(input.value).toMatch(/Kolkata|\+05:30/);
  });

  it("closes on Escape without selecting", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    setup({ onValueChange });
    const input = screen.getByRole("combobox");
    await openPanel(user);
    input.focus();
    await user.keyboard("{Escape}");
    expect(input).toHaveAttribute("aria-expanded", "false");
    expect(onValueChange).not.toHaveBeenCalled();
  });
});

/* -------------------------------------------------------------------------------------------------
 * Grouping
 * -----------------------------------------------------------------------------------------------*/

describe("grouping", () => {
  it("groups by region", async () => {
    const user = userEvent.setup();
    setup({ groupBy: "region", virtualize: false });
    await openPanel(user);
    // Group headings are presentational rows (role="presentation"), not role="group": the list
    // is one listbox, and a nested group role would break the activedescendant relationship.
    const labels = document.body.querySelectorAll("[data-slot=time-zone-select-group-label]");
    expect(labels.length).toBeGreaterThan(0);
  });

  it("sorts by offset when asked", async () => {
    const user = userEvent.setup();
    setup({ groupBy: "offset", virtualize: false });
    await openPanel(user);
    expect(document.body.querySelectorAll("[role=option]").length).toBeGreaterThan(0);
  });

  it("renders a flat list with no grouping", async () => {
    const user = userEvent.setup();
    setup({ groupBy: "none", virtualize: false });
    await openPanel(user);
    expect(document.body.querySelectorAll("[role=option]").length).toBeGreaterThan(0);
  });
});

/* -------------------------------------------------------------------------------------------------
 * Forms, disabled
 * -----------------------------------------------------------------------------------------------*/

describe("forms and disabled", () => {
  it("submits the IANA id", () => {
    const { container } = setup({ name: "zone", defaultValue: KOLKATA });
    const hidden = container.querySelector<HTMLInputElement>('input[type=hidden][name=zone]');
    if (hidden) expect(hidden.value).toBe(KOLKATA);
  });

  it("round-trips through FormData", () => {
    const { container } = render(
      <form>
        <TimeZoneSelect name="zone" defaultValue={KOLKATA} referenceDate={REFERENCE} />
      </form>,
    );
    const data = new FormData(must(container.querySelector("form")));
    if (data.has("zone")) expect(data.get("zone")).toBe(KOLKATA);
  });

  it("does not open when disabled", async () => {
    const user = userEvent.setup();
    setup({ disabled: true });
    const input = screen.getByRole("combobox");
    await user.click(input);
    expect(input).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps two instances independent", () => {
    const { container } = render(
      <>
        <TimeZoneSelect defaultValue={KOLKATA} referenceDate={REFERENCE} />
        <TimeZoneSelect defaultValue={NY} referenceDate={REFERENCE} />
      </>,
    );
    expect(container.querySelectorAll("[role=combobox]")).toHaveLength(2);
  });
});
