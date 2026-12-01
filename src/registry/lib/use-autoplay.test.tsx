import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MotionConfig } from "motion/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setIntersecting } from "@/test/observers";
import { useAutoplay, type UseAutoplayOptions } from "./use-autoplay";

function Harness(props: Partial<UseAutoplayOptions>) {
  const [ticks, setTicks] = React.useState(0);
  const autoplay = useAutoplay({
    interval: 1000,
    ...props,
    onTick: () => setTicks((n) => n + 1),
  });
  return (
    <div data-testid="root" ref={autoplay.ref} {...autoplay.rootProps}>
      <span data-testid="ticks">{ticks}</span>
      <span data-testid="running">{String(autoplay.isRunning)}</span>
      <button type="button" onClick={autoplay.toggle}>
        {autoplay.isPlaying ? "Pause" : "Play"}
      </button>
      <button type="button" onClick={autoplay.interact}>
        Manual
      </button>
    </div>
  );
}

const ticks = () => Number(screen.getByTestId("ticks").textContent);
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
});

describe("useAutoplay", () => {
  it("ticks once per interval", () => {
    render(<Harness />);
    advance(1100);
    expect(ticks()).toBe(1);
    advance(1000);
    expect(ticks()).toBe(2);
  });

  it("falls back to 5000ms for invalid intervals", () => {
    render(<Harness interval={Number.NaN} />);
    advance(1500);
    expect(ticks()).toBe(0);
    advance(4000);
    expect(ticks()).toBe(1);
  });

  it("pauses on mouse hover and resumes on leave (keeping progress)", () => {
    render(<Harness />);
    advance(600);
    fireEvent.pointerEnter(screen.getByTestId("root"), { pointerType: "mouse" });
    expect(screen.getByTestId("running")).toHaveTextContent("false");
    advance(3000);
    expect(ticks()).toBe(0);
    fireEvent.pointerLeave(screen.getByTestId("root"));
    advance(500);
    expect(ticks()).toBe(1);
  });

  it("pauses while focus is inside and resumes when it leaves", () => {
    render(
      <>
        <Harness />
        <button type="button">Outside</button>
      </>,
    );
    act(() => screen.getByRole("button", { name: "Manual" }).focus());
    advance(3000);
    expect(ticks()).toBe(0);
    act(() => screen.getByRole("button", { name: "Outside" }).focus());
    advance(1100);
    expect(ticks()).toBe(1);
  });

  it("pauses when the tab is hidden", () => {
    render(<Harness />);
    act(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    advance(3000);
    expect(ticks()).toBe(0);
    act(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: false });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    advance(1100);
    expect(ticks()).toBe(1);
  });

  it("pauses when offscreen", () => {
    render(<Harness />);
    act(() => setIntersecting(screen.getByTestId("root"), false));
    advance(3000);
    expect(ticks()).toBe(0);
    act(() => setIntersecting(screen.getByTestId("root"), true));
    advance(1100);
    expect(ticks()).toBe(1);
  });

  it("never starts under reduced motion, but Play is an explicit choice", () => {
    render(
      <MotionConfig reducedMotion="always">
        <Harness />
      </MotionConfig>,
    );
    advance(3000);
    expect(ticks()).toBe(0);
    act(() => screen.getByRole("button", { name: "Play" }).click());
    advance(1100);
    expect(ticks()).toBe(1);
  });

  it("can ignore reduced motion when forced", () => {
    render(
      <MotionConfig reducedMotion="always">
        <Harness ignoreReducedMotion />
      </MotionConfig>,
    );
    advance(1100);
    expect(ticks()).toBe(1);
  });

  it("stops for good after interaction (default)", () => {
    const onPlayingChange = vi.fn();
    render(<Harness onPlayingChange={onPlayingChange} />);
    act(() => screen.getByRole("button", { name: "Manual" }).click());
    // Clicking moved focus inside; blur it so only the stop is tested.
    act(() => (document.activeElement as HTMLElement).blur());
    advance(5000);
    expect(ticks()).toBe(0);
    expect(onPlayingChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
  });

  it("only restarts the step when stopOnInteraction is false", () => {
    render(<Harness stopOnInteraction={false} />);
    advance(800);
    act(() => screen.getByRole("button", { name: "Manual" }).click());
    act(() => (document.activeElement as HTMLElement).blur());
    advance(500);
    expect(ticks()).toBe(0);
    advance(600);
    expect(ticks()).toBe(1);
  });

  it("does nothing while disabled", () => {
    render(<Harness enabled={false} />);
    advance(5000);
    expect(ticks()).toBe(0);
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
  });
});
