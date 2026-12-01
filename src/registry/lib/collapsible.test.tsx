import { act, render, screen } from "@testing-library/react";
import { MotionConfig } from "motion/react";
import { describe, expect, it, vi } from "vitest";
import { Collapsible } from "./collapsible";

const content = () => document.querySelector("[data-slot=collapsible-content]");

describe("Collapsible", () => {
  it("reflects open / closed in data-state", () => {
    const { rerender } = render(<Collapsible open>Body</Collapsible>);
    expect(document.querySelector("[data-slot=collapsible]")).toHaveAttribute("data-state", "open");
    rerender(<Collapsible open={false}>Body</Collapsible>);
    expect(document.querySelector("[data-slot=collapsible]")).toHaveAttribute(
      "data-state",
      "closed",
    );
  });

  it("hides content once the close settles, and shows it again on open", () => {
    vi.useFakeTimers();
    const { rerender } = render(<Collapsible open>Body</Collapsible>);
    expect(content()).not.toHaveAttribute("hidden");
    rerender(<Collapsible open={false}>Body</Collapsible>);
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(content()).toHaveAttribute("hidden");
    rerender(<Collapsible open>Body</Collapsible>);
    expect(content()).not.toHaveAttribute("hidden");
  });

  it("hides immediately with reduced motion", () => {
    const { rerender } = render(
      <MotionConfig reducedMotion="always">
        <Collapsible open>Body</Collapsible>
      </MotionConfig>,
    );
    rerender(
      <MotionConfig reducedMotion="always">
        <Collapsible open={false}>Body</Collapsible>
      </MotionConfig>,
    );
    expect(content()).toHaveAttribute("hidden");
  });

  it("starts hidden when initially closed", () => {
    render(<Collapsible open={false}>Body</Collapsible>);
    expect(content()).toHaveAttribute("hidden");
  });

  it("unmounts children after closing when unmountOnClose", () => {
    vi.useFakeTimers();
    const { rerender } = render(
      <Collapsible open unmountOnClose>
        Body
      </Collapsible>,
    );
    rerender(
      <Collapsible open={false} unmountOnClose>
        Body
      </Collapsible>,
    );
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(screen.queryByText("Body")).toBeNull();
  });

  it("puts contentProps on the element that gets hidden", () => {
    render(
      <Collapsible
        open={false}
        contentProps={{ id: "panel", role: "region", "aria-label": "Details" }}
      >
        Body
      </Collapsible>,
    );
    const el = document.getElementById("panel");
    expect(el).toHaveAttribute("data-slot", "collapsible-content");
    expect(el).toHaveAttribute("hidden");
  });
});
