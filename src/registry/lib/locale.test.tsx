import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Calendar } from "@/registry/ui/calendar";
import {
  LocaleProvider,
  isRTL,
  useLocale,
  useLocaleDir,
  useMessages,
  useResolvedLocale,
  useResolvedTimeZone,
} from "./locale";

/** Renders whatever `useLocale()` reports, so the context can be asserted on. */
function Probe({ localeProp }: { localeProp?: string } = {}) {
  const config = useLocale();
  const resolved = useResolvedLocale(localeProp);
  return (
    <>
      <span data-testid="locale">{config.locale ?? "—"}</span>
      <span data-testid="resolved">{resolved ?? "—"}</span>
      <span data-testid="zone">{config.timeZone ?? "—"}</span>
      <span data-testid="week">{config.weekStartsOn ?? "—"}</span>
      <span data-testid="hour">{config.hourCycle ?? "—"}</span>
    </>
  );
}

describe("LocaleProvider", () => {
  it("supplies defaults to everything below it", () => {
    render(
      <LocaleProvider locale="fr-FR" timeZone="Europe/Paris" weekStartsOn={1} hourCycle="h23">
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("locale")).toHaveTextContent("fr-FR");
    expect(screen.getByTestId("zone")).toHaveTextContent("Europe/Paris");
    expect(screen.getByTestId("week")).toHaveTextContent("1");
    expect(screen.getByTestId("hour")).toHaveTextContent("h23");
  });

  it("reports empty values with no provider", () => {
    render(<Probe />);
    expect(screen.getByTestId("locale")).toHaveTextContent("—");
    expect(screen.getByTestId("zone")).toHaveTextContent("—");
  });

  it("lets an explicit prop beat the provider", () => {
    render(
      <LocaleProvider locale="fr-FR">
        <Probe localeProp="ja-JP" />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("resolved")).toHaveTextContent("ja-JP");
  });

  it("merges nested providers instead of replacing them", () => {
    render(
      <LocaleProvider locale="fr-FR" timeZone="Europe/Paris">
        {/* Only the zone is overridden: the locale must stay French. */}
        <LocaleProvider timeZone="Asia/Tokyo">
          <Probe />
        </LocaleProvider>
      </LocaleProvider>,
    );
    expect(screen.getByTestId("locale")).toHaveTextContent("fr-FR");
    expect(screen.getByTestId("zone")).toHaveTextContent("Asia/Tokyo");
  });

  it("renders no DOM of its own", () => {
    const { container } = render(
      <LocaleProvider locale="fr-FR">
        <span>child</span>
      </LocaleProvider>,
    );
    expect(container.innerHTML).toBe("<span>child</span>");
  });
});

describe("useResolvedTimeZone", () => {
  function ZoneProbe({ zone }: { zone?: string }) {
    return <span data-testid="zone">{useResolvedTimeZone(zone) ?? "—"}</span>;
  }

  it("prefers the prop, then the provider", () => {
    const { rerender } = render(
      <LocaleProvider timeZone="Europe/Paris">
        <ZoneProbe />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("zone")).toHaveTextContent("Europe/Paris");

    rerender(
      <LocaleProvider timeZone="Europe/Paris">
        <ZoneProbe zone="Asia/Tokyo" />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("zone")).toHaveTextContent("Asia/Tokyo");
  });
});

describe("direction", () => {
  function DirProbe({ dir }: { dir?: "ltr" | "rtl" }) {
    return <span data-testid="dir">{useLocaleDir(dir)}</span>;
  }

  it("derives direction from an RTL locale", () => {
    render(
      <LocaleProvider locale="ar-EG">
        <DirProbe />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("dir")).toHaveTextContent("rtl");
  });

  it("defaults to ltr", () => {
    render(<DirProbe />);
    expect(screen.getByTestId("dir")).toHaveTextContent("ltr");
  });

  it("lets an explicit dir win over the locale", () => {
    render(
      <LocaleProvider locale="ar-EG">
        <DirProbe dir="ltr" />
      </LocaleProvider>,
    );
    expect(screen.getByTestId("dir")).toHaveTextContent("ltr");
  });

  it("knows the RTL languages", () => {
    expect(isRTL("ar-EG")).toBe(true);
    expect(isRTL("he-IL")).toBe(true);
    expect(isRTL("fa-IR")).toBe(true);
    expect(isRTL("en-US")).toBe(false);
    expect(isRTL("ja-JP")).toBe(false);
    // An unparseable tag must not throw.
    expect(isRTL("!!!")).toBe(false);
  });
});

describe("useMessages", () => {
  const DEFAULTS = { clear: "Clear", count: (n: number) => `${n} items` };

  function MessageProbe({ overrides }: { overrides?: Partial<typeof DEFAULTS> }) {
    const messages = useMessages(DEFAULTS, overrides);
    return (
      <>
        <span data-testid="clear">{messages.clear}</span>
        <span data-testid="count">{messages.count(3)}</span>
      </>
    );
  }

  it("uses the defaults when nothing is overridden", () => {
    render(<MessageProbe />);
    expect(screen.getByTestId("clear")).toHaveTextContent("Clear");
    expect(screen.getByTestId("count")).toHaveTextContent("3 items");
  });

  it("applies a partial override and keeps the rest", () => {
    render(<MessageProbe overrides={{ clear: "Effacer" }} />);
    expect(screen.getByTestId("clear")).toHaveTextContent("Effacer");
    expect(screen.getByTestId("count")).toHaveTextContent("3 items");
  });

  it("supports functions for interpolation", () => {
    render(<MessageProbe overrides={{ count: (n) => `${n} éléments` }} />);
    expect(screen.getByTestId("count")).toHaveTextContent("3 éléments");
  });

  it("ignores undefined values, so an absent optional prop can't blank a default", () => {
    // `messages={{ clear: props.clearLabel }}` is `{ clear: undefined }` when the prop is absent.
    render(<MessageProbe overrides={{ clear: undefined }} />);
    expect(screen.getByTestId("clear")).toHaveTextContent("Clear");
  });
});

describe("Calendar reads the provider without a prop change", () => {
  it("takes the locale from the provider", () => {
    render(
      <LocaleProvider locale="fr-FR">
        <Calendar month={{ year: 2026, month: 12, day: 1 }} />
      </LocaleProvider>,
    );
    // "décembre 2026", not "December 2026".
    expect(screen.getByText(/décembre/i)).toBeInTheDocument();
  });

  it("still lets an explicit locale prop win", () => {
    render(
      <LocaleProvider locale="fr-FR">
        <Calendar locale="ja-JP" month={{ year: 2026, month: 12, day: 1 }} />
      </LocaleProvider>,
    );
    expect(screen.getByText(/2026年12月/)).toBeInTheDocument();
  });

  it("takes the week start from the provider", () => {
    const { container } = render(
      <LocaleProvider locale="en-US" weekStartsOn={1}>
        <Calendar month={{ year: 2026, month: 12, day: 1 }} />
      </LocaleProvider>,
    );
    const headers = Array.from(
      container.querySelectorAll('[data-slot="calendar-head-cell"] abbr'),
    ).map((node) => node.getAttribute("title"));
    // Monday first, although en-US would normally start on Sunday.
    expect(headers[0]).toBe("Monday");
  });
});
