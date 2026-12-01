import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getSwipe, useDrag, type DragState, type UseDragOptions } from "./use-drag";

function Draggable({ onClick, ...options }: UseDragOptions & { onClick?: () => void }) {
  const drag = useDrag(options);
  return (
    <div data-testid="area" {...drag.bind}>
      <a
        href="#x"
        onClick={(e) => {
          e.preventDefault();
          onClick?.();
        }}
      >
        Link
      </a>
    </div>
  );
}

const area = () => screen.getByTestId("area");
const down = (x = 0, y = 0, pointerType = "mouse") =>
  fireEvent.pointerDown(area(), { pointerId: 1, clientX: x, clientY: y, pointerType, button: 0 });
const move = (x: number, y = 0) =>
  fireEvent.pointerMove(area(), { pointerId: 1, clientX: x, clientY: y });
const up = (x: number, y = 0) =>
  fireEvent.pointerUp(area(), { pointerId: 1, clientX: x, clientY: y });

const state = (over: Partial<DragState>): DragState => ({
  dx: 0,
  dy: 0,
  vx: 0,
  vy: 0,
  pointerType: "mouse",
  dir: "ltr",
  ...over,
});

describe("useDrag", () => {
  it("starts only after the threshold", () => {
    const onDragStart = vi.fn();
    const onDrag = vi.fn();
    render(<Draggable onDragStart={onDragStart} onDrag={onDrag} threshold={8} />);
    down();
    move(5);
    expect(onDragStart).not.toHaveBeenCalled();
    move(12);
    expect(onDragStart).toHaveBeenCalledTimes(1);
    expect(onDrag).toHaveBeenLastCalledWith(expect.objectContaining({ dx: 12 }), expect.anything());
    expect(area()).toHaveAttribute("data-dragging");
    up(12);
    expect(area()).not.toHaveAttribute("data-dragging");
  });

  it("locks to its axis: a vertical move is left to the page", () => {
    const onDragStart = vi.fn();
    render(<Draggable onDragStart={onDragStart} />);
    down();
    move(2, 20);
    move(40, 22);
    expect(onDragStart).not.toHaveBeenCalled();
  });

  it("sets touch-action for its axis, and leaves it alone when touch is off", () => {
    const { unmount } = render(<Draggable axis="x" />);
    expect(area().style.touchAction).toBe("pan-y");
    unmount();
    render(<Draggable axis="x" touch={false} />);
    expect(area().style.touchAction).toBe("");
  });

  it("ignores touch pointers when touch is off", () => {
    const onDragStart = vi.fn();
    render(<Draggable touch={false} onDragStart={onDragStart} />);
    down(0, 0, "touch");
    move(50);
    expect(onDragStart).not.toHaveBeenCalled();
  });

  it("swallows the click after a real drag, but not a plain click", () => {
    const onClick = vi.fn();
    render(<Draggable onClick={onClick} />);
    const link = screen.getByRole("link");
    down();
    move(60);
    up(60);
    fireEvent.click(link);
    expect(onClick).not.toHaveBeenCalled();

    down();
    up(1);
    fireEvent.click(link);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("reports the swipe on release (RTL-aware)", () => {
    const onDragEnd = vi.fn();
    const { unmount } = render(<Draggable onDragEnd={onDragEnd} dir="ltr" />);
    down(100);
    move(60);
    up(20); // dragged left in LTR: next
    expect(onDragEnd).toHaveBeenLastCalledWith(
      expect.objectContaining({ swipe: 1, dx: -80 }),
      expect.anything(),
    );
    unmount();
    render(<Draggable onDragEnd={onDragEnd} dir="rtl" />);
    down(100);
    move(140);
    up(180); // dragged right in RTL: next
    expect(onDragEnd).toHaveBeenLastCalledWith(
      expect.objectContaining({ swipe: 1, dx: 80, dir: "rtl" }),
      expect.anything(),
    );
  });

  it("ignores a child's lost implicit capture (touch) but cancels on its own", () => {
    const onDragCancel = vi.fn();
    const onDragEnd = vi.fn();
    render(<Draggable onDragCancel={onDragCancel} onDragEnd={onDragEnd} />);
    down(0, 0, "touch");
    move(-30);
    // Taking capture on the area makes the child (implicitly captured) lose it; it bubbles.
    fireEvent.lostPointerCapture(screen.getByRole("link"), { pointerId: 1 });
    expect(onDragCancel).not.toHaveBeenCalled();
    up(-80);
    expect(onDragEnd).toHaveBeenCalledTimes(1);

    down(0, 0, "touch");
    move(-30);
    fireEvent.lostPointerCapture(area(), { pointerId: 1 });
    expect(onDragCancel).toHaveBeenCalledTimes(1);
  });

  it("cancels on pointercancel, blur and Escape", () => {
    const onDragCancel = vi.fn();
    const onDragEnd = vi.fn();
    render(<Draggable onDragCancel={onDragCancel} onDragEnd={onDragEnd} />);
    down();
    move(30);
    fireEvent.pointerCancel(area(), { pointerId: 1 });
    expect(onDragCancel).toHaveBeenCalledTimes(1);

    down();
    move(30);
    fireEvent.blur(window);
    expect(onDragCancel).toHaveBeenCalledTimes(2);

    down();
    move(30);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onDragCancel).toHaveBeenCalledTimes(3);
    up(30);
    expect(onDragEnd).not.toHaveBeenCalled();
  });
});

describe("getSwipe", () => {
  it("needs distance or a flick", () => {
    expect(getSwipe(state({ dx: -20 }), "x")).toEqual({ swipe: 0, flick: false });
    expect(getSwipe(state({ dx: -60 }), "x")).toEqual({ swipe: 1, flick: false });
    expect(getSwipe(state({ dx: 60 }), "x")).toEqual({ swipe: -1, flick: false });
    expect(getSwipe(state({ dx: -20, vx: -0.8 }), "x")).toEqual({ swipe: 1, flick: true });
  });

  it("ignores a flick against the drag direction", () => {
    expect(getSwipe(state({ dx: -20, vx: 0.8 }), "x").swipe).toBe(0);
  });

  it("flips in RTL and uses dy on the y axis", () => {
    expect(getSwipe(state({ dx: 60, dir: "rtl" }), "x").swipe).toBe(1);
    expect(getSwipe(state({ dy: -60, dir: "rtl" }), "y").swipe).toBe(1);
    expect(getSwipe(state({ dy: 60 }), "y").swipe).toBe(-1);
  });

  it("respects custom thresholds", () => {
    expect(getSwipe(state({ dx: -60 }), "x", { swipeDistance: 100 }).swipe).toBe(0);
    expect(getSwipe(state({ dx: -10, vx: -0.3 }), "x", { flickVelocity: 0.2 }).swipe).toBe(1);
  });
});
