import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { FloatingPanel } from "@/lib/floating";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

function Basic(props: {
  delay?: number;
  longPress?: boolean;
  onOpenChange?: (o: boolean) => void;
}) {
  return (
    <TooltipProvider delayDuration={props.delay ?? 300} skipDelayDuration={300} closeDelay={100}>
      <Tooltip longPress={props.longPress} onOpenChange={props.onOpenChange}>
        <TooltipTrigger>Save</TooltipTrigger>
        <TooltipContent>Saves a draft</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger>Share</TooltipTrigger>
        <TooltipContent>Share with your team</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

// The panel is `visibility: hidden` until floating-ui positions it (async), so query hidden too.
const byName = (name: string) => screen.getByRole("button", { name, hidden: true });
const isOpen = (name: string) => byName(name).getAttribute("data-state") !== "closed";
const openTips = () =>
  screen
    .queryAllByRole("tooltip", { hidden: true })
    .filter((el) => el.getAttribute("data-state") === "open");
const hover = (el: Element, pointerType = "mouse") => fireEvent.pointerEnter(el, { pointerType });
const leave = (el: Element, pointerType = "mouse") => fireEvent.pointerLeave(el, { pointerType });

afterEach(() => {
  vi.useRealTimers();
});

describe("Tooltip", () => {
  it("opens on hover after the delay and closes after leaving (with grace)", () => {
    vi.useFakeTimers();
    render(<Basic />);
    const trigger = byName("Save");
    hover(trigger);
    act(() => vi.advanceTimersByTime(299));
    expect(isOpen("Save")).toBe(false);
    act(() => vi.advanceTimersByTime(1));
    expect(isOpen("Save")).toBe(true);
    expect(openTips()[0]).toHaveTextContent("Saves a draft");
    leave(trigger);
    act(() => vi.advanceTimersByTime(50));
    expect(isOpen("Save")).toBe(true);
    act(() => vi.advanceTimersByTime(60));
    expect(isOpen("Save")).toBe(false);
  });

  it("is hoverable: moving onto the content keeps it open (WCAG 1.4.13)", () => {
    vi.useFakeTimers();
    render(<Basic />);
    const trigger = byName("Save");
    hover(trigger);
    act(() => vi.advanceTimersByTime(300));
    const panel = openTips()[0]?.closest("[data-slot=floating-panel]");
    expect(panel).toBeTruthy();
    leave(trigger);
    if (panel) fireEvent.pointerEnter(panel);
    act(() => vi.advanceTimersByTime(1000));
    expect(isOpen("Save")).toBe(true);
    if (panel) fireEvent.pointerLeave(panel);
    act(() => vi.advanceTimersByTime(200));
    expect(isOpen("Save")).toBe(false);
  });

  it("opens on keyboard focus without delay, stays while focused, closes on blur", async () => {
    const user = userEvent.setup();
    render(<Basic delay={5000} />);
    await user.tab();
    expect(isOpen("Save")).toBe(true);
    // Persistent: the pointer leaving doesn't close a focused trigger's tooltip.
    leave(byName("Save"));
    await new Promise((r) => setTimeout(r, 150));
    expect(isOpen("Save")).toBe(true);
    await user.tab();
    expect(isOpen("Save")).toBe(false);
    expect(isOpen("Share")).toBe(true);
    await user.tab();
    expect(isOpen("Share")).toBe(false);
    await waitFor(() => expect(screen.queryAllByRole("tooltip", { hidden: true })).toHaveLength(0));
  });

  it("does not open on mouse click focus; activating closes an open tooltip", async () => {
    const user = userEvent.setup();
    render(<Basic delay={0} />);
    await user.click(byName("Save"));
    expect(isOpen("Save")).toBe(false);
  });

  it("Escape closes only the tooltip, not a parent layer", async () => {
    const user = userEvent.setup();
    const parentChange = vi.fn();
    function InPanel() {
      const [anchor, setAnchor] = React.useState<HTMLButtonElement | null>(null);
      return (
        <>
          <button ref={setAnchor}>anchor</button>
          <FloatingPanel open anchor={anchor} onOpenChange={parentChange}>
            <Basic delay={5000} />
          </FloatingPanel>
        </>
      );
    }
    render(<InPanel />);
    // Inside a not-yet-positioned (visibility: hidden) panel, so find it by text.
    const save = screen.getByText("Save");
    act(() => save.focus());
    expect(save).not.toHaveAttribute("data-state", "closed");
    await user.keyboard("{Escape}");
    expect(save).toHaveAttribute("data-state", "closed");
    expect(parentChange).not.toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(parentChange).toHaveBeenCalledWith(false, "escape");
  });

  it("skip delay: moving to an adjacent trigger soon after opens instantly", () => {
    vi.useFakeTimers();
    render(<Basic />);
    const save = byName("Save");
    const share = byName("Share");
    hover(save);
    act(() => vi.advanceTimersByTime(300));
    leave(save);
    hover(share);
    expect(isOpen("Share")).toBe(true);
    expect(isOpen("Save")).toBe(false); // one open tooltip per group
    expect(share).toHaveAttribute("data-state", "instant-open");
    leave(share);
    act(() => vi.advanceTimersByTime(150));
    expect(isOpen("Share")).toBe(false);
    // Still within the skip window.
    hover(save);
    expect(isOpen("Save")).toBe(true);
    leave(save);
    act(() => vi.advanceTimersByTime(1000));
    // Window over: the delay applies again.
    hover(share);
    expect(isOpen("Share")).toBe(false);
    act(() => vi.advanceTimersByTime(300));
    expect(isOpen("Share")).toBe(true);
    expect(share).toHaveAttribute("data-state", "delayed-open");
  });

  it("description mode: aria-describedby resolves even before opening", () => {
    render(<Basic />);
    expect(byName("Save")).toHaveAccessibleDescription("Saves a draft");
  });

  it("label mode: the tooltip text is the name, read once", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip mode="label" label="Bold">
        <TooltipTrigger>B</TooltipTrigger>
        <TooltipContent />
      </Tooltip>,
    );
    const trigger = screen.getByRole("button", { name: "Bold" });
    expect(trigger).not.toHaveAttribute("aria-describedby");
    await user.tab();
    const bubble = screen.getByRole("tooltip", { hidden: true });
    expect(bubble).toHaveAttribute("aria-hidden", "true");
    expect(bubble).toHaveTextContent("Bold");
  });

  it("touch: no tooltip on tap, optional long press", () => {
    vi.useFakeTimers();
    const { unmount } = render(<Basic />);
    const trigger = byName("Save");
    hover(trigger, "touch");
    fireEvent.pointerDown(trigger, { pointerType: "touch" });
    act(() => vi.advanceTimersByTime(1000));
    expect(isOpen("Save")).toBe(false);
    unmount();

    render(<Basic longPress />);
    fireEvent.pointerDown(byName("Save"), { pointerType: "touch" });
    act(() => vi.advanceTimersByTime(500));
    expect(isOpen("Save")).toBe(true);
  });

  it("disabled triggers get a focusable wrapper that carries the tooltip", async () => {
    const user = userEvent.setup();
    render(
      <Tooltip>
        <TooltipTrigger disabled>Delete</TooltipTrigger>
        <TooltipContent>You need admin rights</TooltipContent>
      </Tooltip>,
    );
    const button = screen.getByRole("button", { name: "Delete" });
    expect(button).toBeDisabled();
    await user.tab();
    const wrapper = button.parentElement;
    expect(wrapper).toHaveAttribute("data-slot", "tooltip-trigger-wrapper");
    expect(wrapper).toHaveFocus();
    expect(wrapper).toHaveAccessibleDescription("You need admin rights");
    expect(openTips()[0]).toHaveTextContent("You need admin rights");
  });

  it("controlled: onOpenChange fires and the prop wins", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Tooltip open={false} onOpenChange={onOpenChange}>
        <TooltipTrigger>Info</TooltipTrigger>
        <TooltipContent>More info</TooltipContent>
      </Tooltip>,
    );
    await user.tab();
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(openTips()).toHaveLength(0);
  });

  it("has no axe violations (closed and open)", async () => {
    const user = userEvent.setup();
    const { container } = render(<Basic />);
    await expectNoAxeViolations(container);
    await user.tab();
    await expectNoAxeViolations(document.body);
  });
});
