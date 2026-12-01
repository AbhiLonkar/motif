import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NumberTickerText } from "./number-ticker-text";

/** The screen-reader copy always holds the formatted target value. */
const srText = (container: HTMLElement) =>
  container.querySelector("[data-slot=text-sr]")?.textContent ?? "";

describe("NumberTickerText formatting", () => {
  it("formats with the locale", () => {
    const { container } = render(
      <NumberTickerText value={1234.5} locale="en-US" trigger="mount" />,
    );
    expect(srText(container)).toBe("1,234.5");
  });

  it("uses other locales' separators", () => {
    const { container } = render(
      <NumberTickerText value={1234.5} locale="de-DE" trigger="mount" />,
    );
    expect(srText(container)).toBe("1.234,5");
  });

  it("formats negative numbers", () => {
    const { container } = render(<NumberTickerText value={-42} locale="en-US" trigger="mount" />);
    expect(srText(container)).toMatch(/^[-−]42$/);
  });

  it("formats currency and compact notation", () => {
    const { container, rerender } = render(
      <NumberTickerText
        value={1999.5}
        locale="en-US"
        format={{ style: "currency", currency: "USD" }}
        trigger="mount"
      />,
    );
    expect(srText(container)).toBe("$1,999.50");
    rerender(
      <NumberTickerText
        value={1_500_000}
        locale="en-US"
        format={{ notation: "compact" }}
        trigger="mount"
      />,
    );
    expect(srText(container)).toBe("1.5M");
  });

  it("shows the fallback for non-finite input", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const { container, unmount } = render(<NumberTickerText value={value} trigger="mount" />);
      expect(srText(container)).toBe("—");
      expect(container.querySelector("[data-slot=text]")).toHaveAttribute("data-invalid");
      unmount();
    }
  });

  it("falls back to plain formatting for invalid Intl options instead of throwing", () => {
    const { container } = render(
      <NumberTickerText
        value={12}
        locale="en-US"
        format={{ style: "currency", currency: "NOT-A-CURRENCY" }}
        trigger="mount"
      />,
    );
    expect(srText(container)).toBe("12");
  });
});
