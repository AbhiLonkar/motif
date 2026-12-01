import { useState } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  RovingFocusProvider,
  useRovingFocus,
  useRovingFocusItem,
  type UseRovingFocusOptions,
} from "./use-roving-focus";

function Item({ value, disabled }: { value: string; disabled?: boolean }) {
  const item = useRovingFocusItem({ value, disabled });
  return (
    <button
      type="button"
      ref={item.ref}
      tabIndex={disabled ? -1 : item.tabIndex}
      onFocus={item.onFocus}
      aria-disabled={disabled || undefined}
    >
      {value}
    </button>
  );
}

function Toolbar({
  items,
  disabled = [],
  ...options
}: UseRovingFocusOptions & { items: string[]; disabled?: string[] }) {
  const roving = useRovingFocus(options);
  return (
    <div role="toolbar" aria-label="Tools" onKeyDown={roving.onKeyDown} onBlur={roving.onBlur}>
      <RovingFocusProvider value={roving}>
        {items.map((v) => (
          <Item key={v} value={v} disabled={disabled.includes(v)} />
        ))}
      </RovingFocusProvider>
    </div>
  );
}

const btn = (name: string) => screen.getByRole("button", { name });

describe("useRovingFocus", () => {
  it("has exactly one tab stop (activeValue, else the first enabled item)", () => {
    const { rerender } = render(<Toolbar items={["a", "b", "c"]} />);
    expect(btn("a")).toHaveAttribute("tabindex", "0");
    expect(btn("b")).toHaveAttribute("tabindex", "-1");
    rerender(<Toolbar items={["a", "b", "c"]} activeValue="b" />);
    expect(btn("b")).toHaveAttribute("tabindex", "0");
  });

  it("moves with arrows, skips disabled, loops, and supports Home / End", async () => {
    const user = userEvent.setup();
    render(<Toolbar items={["a", "b", "c", "d"]} disabled={["c"]} />);
    await user.tab();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(btn("d")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(btn("a")).toHaveFocus();
    await user.keyboard("{End}");
    expect(btn("d")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(btn("a")).toHaveFocus();
  });

  it("does not wrap when loop is false", async () => {
    const user = userEvent.setup();
    render(<Toolbar items={["a", "b"]} loop={false} />);
    await user.tab();
    await user.keyboard("{ArrowLeft}");
    expect(btn("a")).toHaveFocus();
  });

  it("respects orientation and RTL", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Toolbar items={["a", "b"]} orientation="vertical" />);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(btn("a")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(btn("b")).toHaveFocus();
    unmount();

    render(<Toolbar items={["a", "b"]} dir="rtl" />);
    await user.tab();
    await user.keyboard("{ArrowLeft}");
    expect(btn("b")).toHaveFocus();
  });

  it("jumps by typeahead", async () => {
    const user = userEvent.setup();
    render(<Toolbar items={["apple", "banana", "cherry"]} typeahead />);
    await user.tab();
    await user.keyboard("c");
    expect(btn("cherry")).toHaveFocus();
  });

  it("calls onNavigate after keyboard moves", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(<Toolbar items={["a", "b"]} onNavigate={onNavigate} />);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(onNavigate).toHaveBeenCalledWith("b");
  });

  it("moves focus to a neighbour when the focused item is removed", async () => {
    const user = userEvent.setup();
    function Removable() {
      const [items, setItems] = useState(["a", "b", "c"]);
      return (
        <>
          <Toolbar items={items} />
          <button type="button" onClick={() => setItems(["a", "c"])}>
            remove b
          </button>
        </>
      );
    }
    render(<Removable />);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(btn("b")).toHaveFocus();
    // Remove "b" while it has focus (programmatically, so focus stays put until removal).
    act(() => {
      btn("remove b").click();
    });
    await act(() => new Promise((r) => requestAnimationFrame(r)));
    expect(btn("c")).toHaveFocus();
  });
});
