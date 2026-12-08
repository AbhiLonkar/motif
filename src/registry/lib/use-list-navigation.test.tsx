import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";
import {
  useListNavigation,
  usePointerMoveHighlight,
  useResultAnnouncement,
  type ListNavigationItem,
  type UseListNavigationOptions,
} from "./use-list-navigation";

const items = (...keys: string[]): ListNavigationItem[] => keys.map((key) => ({ key }));

/** A React keyboard event is all `onKeyDown` reads, so a bare object is enough here. */
const keyEvent = (key: string) => ({ key }) as React.KeyboardEvent;

function renderNavigation(options: UseListNavigationOptions<ListNavigationItem>) {
  return renderHook(
    (props: UseListNavigationOptions<ListNavigationItem>) => useListNavigation(props),
    { initialProps: options },
  );
}

describe("useListNavigation", () => {
  it("highlights the first item by default", () => {
    const { result } = renderNavigation({ items: items("a", "b", "c") });
    expect(result.current.activeKey).toBe("a");
    expect(result.current.activeIndex).toBe(0);
    expect(result.current.activeItem?.key).toBe("a");
  });

  it("ArrowDown and ArrowUp move the highlight", () => {
    const { result } = renderNavigation({ items: items("a", "b", "c") });
    act(() => void result.current.onKeyDown(keyEvent("ArrowDown")));
    expect(result.current.activeKey).toBe("b");
    act(() => void result.current.onKeyDown(keyEvent("ArrowDown")));
    expect(result.current.activeKey).toBe("c");
    act(() => void result.current.onKeyDown(keyEvent("ArrowUp")));
    expect(result.current.activeKey).toBe("b");
  });

  it("onKeyDown reports whether it consumed the key", () => {
    const { result } = renderNavigation({ items: items("a", "b") });
    let consumed = false;
    act(() => {
      consumed = result.current.onKeyDown(keyEvent("ArrowDown"));
    });
    expect(consumed).toBe(true);
    act(() => {
      consumed = result.current.onKeyDown(keyEvent("Enter"));
    });
    expect(consumed).toBe(false);
  });

  it("moveTo jumps to the first and last item (Home / End)", () => {
    const { result } = renderNavigation({ items: items("a", "b", "c") });
    act(() => result.current.moveTo("last"));
    expect(result.current.activeKey).toBe("c");
    act(() => result.current.moveTo("first"));
    expect(result.current.activeKey).toBe("a");
  });

  it("loop: true wraps at both ends", () => {
    const { result } = renderNavigation({ items: items("a", "b", "c"), loop: true });
    act(() => result.current.move(-1)); // from "a" backwards
    expect(result.current.activeKey).toBe("c");
    act(() => result.current.move(1)); // from "c" forwards
    expect(result.current.activeKey).toBe("a");
  });

  it("loop: false clamps at both ends", () => {
    const { result } = renderNavigation({ items: items("a", "b", "c"), loop: false });
    act(() => result.current.move(-1));
    expect(result.current.activeKey).toBe("a");
    act(() => result.current.moveTo("last"));
    act(() => result.current.move(1));
    expect(result.current.activeKey).toBe("c");
  });

  it("move skips disabled items", () => {
    const { result } = renderNavigation({
      items: [{ key: "a" }, { key: "b", disabled: true }, { key: "c" }],
    });
    expect(result.current.activeKey).toBe("a");
    act(() => result.current.move(1));
    expect(result.current.activeKey).toBe("c");
    act(() => result.current.move(-1));
    expect(result.current.activeKey).toBe("a");
  });

  it("never highlights a disabled first item", () => {
    const { result } = renderNavigation({
      items: [{ key: "a", disabled: true }, { key: "b" }],
    });
    expect(result.current.activeKey).toBe("b");
  });

  it("does nothing when every item is disabled", () => {
    const { result } = renderNavigation({
      items: [{ key: "a", disabled: true }, { key: "b", disabled: true }],
    });
    expect(result.current.activeKey).toBeNull();
    act(() => result.current.move(1));
    expect(result.current.activeKey).toBeNull();
  });

  describe("movePage", () => {
    const many = items(...Array.from({ length: 25 }, (_, index) => `i${index}`));

    it("PageDown / PageUp move by pageSize", () => {
      const { result } = renderNavigation({ items: many, pageSize: 10 });
      act(() => void result.current.onKeyDown(keyEvent("PageDown")));
      expect(result.current.activeKey).toBe("i10");
      act(() => void result.current.onKeyDown(keyEvent("PageUp")));
      expect(result.current.activeKey).toBe("i0");
    });

    it("clamps at the ends and does NOT loop, even with loop: true", () => {
      const { result } = renderNavigation({ items: many, pageSize: 10, loop: true });
      // Up from the first item stays put rather than wrapping to the end.
      act(() => result.current.movePage(-1));
      expect(result.current.activeKey).toBe("i0");
      // Paging past the end clamps to the last item.
      act(() => result.current.movePage(1));
      act(() => result.current.movePage(1));
      act(() => result.current.movePage(1));
      expect(result.current.activeKey).toBe("i24");
      act(() => result.current.movePage(1));
      expect(result.current.activeKey).toBe("i24");
    });

    it("respects a custom pageSize", () => {
      const { result } = renderNavigation({ items: many, pageSize: 3 });
      act(() => result.current.movePage(1));
      expect(result.current.activeKey).toBe("i3");
    });
  });

  describe("highlight preservation when the list changes", () => {
    it("keeps the highlighted key when the item still exists after reordering", () => {
      const { result, rerender } = renderNavigation({ items: items("a", "b", "c") });
      act(() => result.current.setActiveKey("c"));
      expect(result.current.activeKey).toBe("c");
      // Re-ranking under the cursor must not move the highlight.
      rerender({ items: items("c", "a", "b") });
      expect(result.current.activeKey).toBe("c");
      expect(result.current.activeIndex).toBe(0);
    });

    it("keeps the highlighted key when the list is filtered down to it", () => {
      const { result, rerender } = renderNavigation({ items: items("a", "b", "c") });
      act(() => result.current.setActiveKey("c"));
      rerender({ items: items("c") });
      expect(result.current.activeKey).toBe("c");
    });

    it("falls back to the first enabled item when the key disappears", () => {
      const { result, rerender } = renderNavigation({ items: items("a", "b", "c") });
      act(() => result.current.setActiveKey("c"));
      rerender({ items: items("a", "b") });
      expect(result.current.activeKey).toBe("a");
    });

    it("falls back past a disabled first item", () => {
      const { result, rerender } = renderNavigation({ items: items("a", "b", "c") });
      act(() => result.current.setActiveKey("c"));
      rerender({ items: [{ key: "a", disabled: true }, { key: "b" }] });
      expect(result.current.activeKey).toBe("b");
    });

    it("falls back when the highlighted item becomes disabled", () => {
      const { result, rerender } = renderNavigation({ items: items("a", "b", "c") });
      act(() => result.current.setActiveKey("c"));
      rerender({ items: [{ key: "a" }, { key: "b" }, { key: "c", disabled: true }] });
      expect(result.current.activeKey).toBe("a");
    });

    it("highlights nothing when the list becomes empty", () => {
      const { result, rerender } = renderNavigation({ items: items("a", "b") });
      rerender({ items: [] });
      expect(result.current.activeKey).toBeNull();
      expect(result.current.activeIndex).toBe(-1);
      expect(result.current.activeItem).toBeUndefined();
    });

    it("fallback: 'none' leaves nothing highlighted when the key disappears", () => {
      const { result, rerender } = renderNavigation({
        items: items("a", "b", "c"),
        fallback: "none",
      });
      act(() => result.current.setActiveKey("c"));
      rerender({ items: items("a", "b"), fallback: "none" });
      expect(result.current.activeKey).toBeNull();
    });
  });

  describe("startEmpty", () => {
    it("fallback: 'none' + startEmpty highlights nothing until the user navigates", () => {
      const { result } = renderNavigation({
        items: items("a", "b", "c"),
        fallback: "none",
        startEmpty: true,
      });
      expect(result.current.activeKey).toBeNull();
      act(() => void result.current.onKeyDown(keyEvent("ArrowDown")));
      expect(result.current.activeKey).toBe("a");
    });

    it("startEmpty highlights nothing until navigation, then falls back normally", () => {
      const { result } = renderNavigation({ items: items("a", "b", "c"), startEmpty: true });
      expect(result.current.activeKey).toBeNull();
      act(() => result.current.move(1));
      expect(result.current.activeKey).toBe("a");
    });

    it("ArrowUp from empty starts at the last item", () => {
      const { result } = renderNavigation({ items: items("a", "b", "c"), startEmpty: true });
      act(() => result.current.move(-1));
      expect(result.current.activeKey).toBe("c");
    });
  });

  describe("clear and setActiveKey", () => {
    it("clear resets to the fallback", () => {
      const { result } = renderNavigation({ items: items("a", "b", "c") });
      act(() => result.current.setActiveKey("c"));
      act(() => result.current.clear());
      expect(result.current.activeKey).toBe("a");
    });

    it("clear with startEmpty returns to nothing highlighted", () => {
      const { result } = renderNavigation({ items: items("a", "b", "c"), startEmpty: true });
      act(() => result.current.setActiveKey("c"));
      act(() => result.current.clear());
      expect(result.current.activeKey).toBeNull();
    });

    it("setActiveKey(null) with fallback 'none' clears the highlight", () => {
      const { result } = renderNavigation({ items: items("a", "b"), fallback: "none" });
      act(() => result.current.setActiveKey("b"));
      act(() => result.current.setActiveKey(null));
      expect(result.current.activeKey).toBeNull();
    });
  });

  describe("source and onHighlightChange", () => {
    it("records how the highlight last moved", () => {
      const { result } = renderNavigation({ items: items("a", "b", "c") });
      act(() => result.current.move(1));
      expect(result.current.source.current).toBe("keyboard");
      act(() => result.current.highlightFromPointer("c"));
      expect(result.current.source.current).toBe("pointer");
    });

    it("highlightFromPointer ignores the already-highlighted key", () => {
      const onHighlightChange = vi.fn();
      const { result } = renderNavigation({ items: items("a", "b"), onHighlightChange });
      onHighlightChange.mockClear();
      act(() => result.current.highlightFromPointer("a"));
      expect(result.current.source.current).not.toBe("pointer");
      expect(onHighlightChange).not.toHaveBeenCalled();
    });

    it("reports the key, index and source when the highlight changes", () => {
      const onHighlightChange = vi.fn();
      const { result } = renderNavigation({ items: items("a", "b", "c"), onHighlightChange });
      expect(onHighlightChange).toHaveBeenCalledWith("a", 0, "reset");
      onHighlightChange.mockClear();
      act(() => result.current.move(1));
      expect(onHighlightChange).toHaveBeenCalledWith("b", 1, "keyboard");
    });

    it("does not report when the resolved highlight is unchanged", () => {
      const onHighlightChange = vi.fn();
      const { result, rerender } = renderNavigation({
        items: items("a", "b", "c"),
        onHighlightChange,
      });
      onHighlightChange.mockClear();
      // "a" stays highlighted across this filter, so nothing should be reported.
      rerender({ items: items("a", "b"), onHighlightChange });
      expect(onHighlightChange).not.toHaveBeenCalled();
      expect(result.current.activeKey).toBe("a");
    });
  });
});

describe("usePointerMoveHighlight", () => {
  function List({ onHighlight }: { onHighlight: (key: string) => void }) {
    const getProps = usePointerMoveHighlight(onHighlight);
    return (
      <ul>
        {["a", "b"].map((key) => (
          <li key={key} data-testid={`row-${key}`} {...getProps(key)}>
            {key}
          </li>
        ))}
      </ul>
    );
  }

  // fireEvent, not userEvent: these assertions turn on screenX/screenY, and user-event
  // cannot set screen coordinates on the pointer events it dispatches.
  it("highlights on a pointer move with changed coordinates", () => {
    const onHighlight = vi.fn();
    render(<List onHighlight={onHighlight} />);
    fireEvent.pointerMove(screen.getByTestId("row-a"), { screenX: 10, screenY: 10 });
    expect(onHighlight).toHaveBeenCalledWith("a");
  });

  it("ignores a pointer event at exactly the previous coordinates", () => {
    const onHighlight = vi.fn();
    render(<List onHighlight={onHighlight} />);
    fireEvent.pointerMove(screen.getByTestId("row-a"), { screenX: 10, screenY: 10 });
    onHighlight.mockClear();
    // The list scrolled under a stationary pointer: row "b" slid beneath it and fired a
    // pointermove at the SAME screen point. The keyboard's highlight must not jump.
    fireEvent.pointerMove(screen.getByTestId("row-b"), { screenX: 10, screenY: 10 });
    expect(onHighlight).not.toHaveBeenCalled();
  });

  it("highlights again once the pointer really moves", () => {
    const onHighlight = vi.fn();
    render(<List onHighlight={onHighlight} />);
    fireEvent.pointerMove(screen.getByTestId("row-a"), { screenX: 10, screenY: 10 });
    fireEvent.pointerMove(screen.getByTestId("row-b"), { screenX: 10, screenY: 10 });
    onHighlight.mockClear();
    fireEvent.pointerMove(screen.getByTestId("row-b"), { screenX: 10, screenY: 11 });
    expect(onHighlight).toHaveBeenCalledWith("b");
  });

  it("detects a move on either axis alone", () => {
    const onHighlight = vi.fn();
    render(<List onHighlight={onHighlight} />);
    fireEvent.pointerMove(screen.getByTestId("row-a"), { screenX: 10, screenY: 10 });
    onHighlight.mockClear();
    fireEvent.pointerMove(screen.getByTestId("row-a"), { screenX: 11, screenY: 10 });
    expect(onHighlight).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(screen.getByTestId("row-a"), { screenX: 11, screenY: 12 });
    expect(onHighlight).toHaveBeenCalledTimes(2);
  });

  it("exposes the key as a data attribute and does not clear on leave", () => {
    const onHighlight = vi.fn();
    render(<List onHighlight={onHighlight} />);
    const row = screen.getByTestId("row-a");
    expect(row).toHaveAttribute("data-key", "a");
    fireEvent.pointerMove(row, { screenX: 5, screenY: 5 });
    onHighlight.mockClear();
    fireEvent.pointerLeave(row);
    expect(onHighlight).not.toHaveBeenCalled();
  });
});

describe("useResultAnnouncement", () => {
  it("announces nothing before the delay elapses", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useResultAnnouncement({ count: 12, delay: 500 }));
    expect(result.current).toBe("");
    act(() => void vi.advanceTimersByTime(499));
    expect(result.current).toBe("");
  });

  it("announces the count after the delay", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useResultAnnouncement({ count: 12, delay: 500 }));
    act(() => void vi.advanceTimersByTime(500));
    expect(result.current).toBe("12 results");
  });

  it("uses the singular for one result", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useResultAnnouncement({ count: 1, delay: 500 }));
    act(() => void vi.advanceTimersByTime(500));
    expect(result.current).toBe("1 result");
  });

  it("announces 'No results' for zero", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useResultAnnouncement({ count: 0, delay: 500 }));
    act(() => void vi.advanceTimersByTime(500));
    expect(result.current).toBe("No results");
  });

  it("debounces fast typing into a single announcement", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ count }: { count: number }) => useResultAnnouncement({ count, delay: 500 }),
      { initialProps: { count: 50 } },
    );
    // Each keystroke restarts the quiet period, so nothing is announced mid-typing.
    for (const count of [40, 30, 20, 8]) {
      act(() => void vi.advanceTimersByTime(100));
      rerender({ count });
    }
    expect(result.current).toBe("");
    act(() => void vi.advanceTimersByTime(500));
    expect(result.current).toBe("8 results");
  });

  it("announces nothing while disabled, and clears a pending announcement", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) =>
        useResultAnnouncement({ count: 5, enabled, delay: 500 }),
      { initialProps: { enabled: true } },
    );
    act(() => void vi.advanceTimersByTime(500));
    expect(result.current).toBe("5 results");
    rerender({ enabled: false });
    expect(result.current).toBe("");
  });

  it("supports a custom format for i18n", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() =>
      useResultAnnouncement({ count: 3, delay: 500, format: (count) => `${count} Treffer` }),
    );
    act(() => void vi.advanceTimersByTime(500));
    expect(result.current).toBe("3 Treffer");
  });

  it("clears its timer on unmount", () => {
    vi.useFakeTimers();
    const { unmount } = renderHook(() => useResultAnnouncement({ count: 5, delay: 500 }));
    unmount();
    // No pending timer should remain to fire into an unmounted component.
    expect(vi.getTimerCount()).toBe(0);
  });
});
