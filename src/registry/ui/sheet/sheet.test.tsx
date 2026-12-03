import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { getScrollLockCount } from "@/lib/overlay";
import {
  BottomSheetContent,
  CartSheet,
  FiltersSheet,
  FiltersSheetTrigger,
  NavigationSheet,
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  defaultSnapLabel,
  getSnapRelease,
  normalizeSnapPoints,
  resolveSheetSide,
  shouldDismissOnRelease,
  shouldStartSheetDrag,
  type CartItem,
  type SheetContentProps,
  type SheetProps,
} from "./index";

afterEach(() => {
  document.body.removeAttribute("style");
  document.documentElement.removeAttribute("style");
});

/* =================================================================================================
 * Pure helpers
 * ===============================================================================================*/

describe("resolveSheetSide", () => {
  it("keeps physical sides and flips logical ones in RTL", () => {
    expect(resolveSheetSide("top", "rtl")).toBe("top");
    expect(resolveSheetSide("left", "rtl")).toBe("left");
    expect(resolveSheetSide("start", "ltr")).toBe("left");
    expect(resolveSheetSide("start", "rtl")).toBe("right");
    expect(resolveSheetSide("end", "ltr")).toBe("right");
    expect(resolveSheetSide("end", "rtl")).toBe("left");
  });
});

describe("shouldStartSheetDrag", () => {
  it("always drags from the handle", () => {
    expect(shouldStartSheetDrag({ scrollTop: 300, deltaY: -10, fromHandle: true })).toBe(true);
  });
  it("leaves scrolled content to the scroller", () => {
    expect(shouldStartSheetDrag({ scrollTop: 1, deltaY: 20, fromHandle: false })).toBe(false);
    expect(shouldStartSheetDrag({ scrollTop: Number.NaN, deltaY: 20, fromHandle: false })).toBe(
      false,
    );
  });
  it("pulls down from content scrolled to the top", () => {
    expect(shouldStartSheetDrag({ scrollTop: 0, deltaY: 20, fromHandle: false })).toBe(true);
  });
  it("moving up from content only expands when a higher snap point exists", () => {
    expect(shouldStartSheetDrag({ scrollTop: 0, deltaY: -20, fromHandle: false })).toBe(false);
    expect(
      shouldStartSheetDrag({ scrollTop: 0, deltaY: -20, fromHandle: false, canExpand: true }),
    ).toBe(true);
    expect(shouldStartSheetDrag({ scrollTop: 0, deltaY: 0, fromHandle: false })).toBe(false);
  });
});

describe("shouldDismissOnRelease", () => {
  it("dismisses past the distance threshold or on a downward flick", () => {
    expect(shouldDismissOnRelease({ offset: 120, velocity: 0, size: 300 })).toBe(true);
    expect(shouldDismissOnRelease({ offset: 60, velocity: 0, size: 300 })).toBe(false);
    expect(shouldDismissOnRelease({ offset: 20, velocity: 0.8, size: 300 })).toBe(true);
    expect(shouldDismissOnRelease({ offset: -40, velocity: 2, size: 300 })).toBe(false);
    expect(shouldDismissOnRelease({ offset: 200, velocity: 0, size: 0 })).toBe(false);
  });
});

describe("getSnapRelease", () => {
  const base = { snapPoints: [0.25, 0.5, 0.9], viewportHeight: 1000 };
  it("stays on the current point for a small drag", () => {
    expect(getSnapRelease({ ...base, index: 1, offset: 30, velocity: 0 })).toEqual({
      type: "snap",
      index: 1,
    });
  });
  it("moves to the nearest point by distance and by projected velocity", () => {
    expect(getSnapRelease({ ...base, index: 1, offset: -350, velocity: 0 })).toEqual({
      type: "snap",
      index: 2,
    });
    expect(getSnapRelease({ ...base, index: 1, offset: -40, velocity: -1.2 })).toEqual({
      type: "snap",
      index: 2,
    });
    expect(getSnapRelease({ ...base, index: 1, offset: 200, velocity: 0 })).toEqual({
      type: "snap",
      index: 0,
    });
  });
  it("dismisses below the lowest point or on a flick down from it", () => {
    expect(getSnapRelease({ ...base, index: 0, offset: 200, velocity: 0 })).toEqual({
      type: "dismiss",
    });
    expect(getSnapRelease({ ...base, index: 0, offset: 10, velocity: 0.9 })).toEqual({
      type: "dismiss",
    });
  });
  it("never dismisses when not dismissible, and handles bad input", () => {
    expect(
      getSnapRelease({ ...base, index: 0, offset: 400, velocity: 2, dismissible: false }),
    ).toEqual({ type: "snap", index: 0 });
    expect(getSnapRelease({ ...base, index: 99, offset: 0, velocity: 0 })).toEqual({
      type: "snap",
      index: 2,
    });
    expect(
      getSnapRelease({ snapPoints: [], viewportHeight: 1000, index: 0, offset: 0, velocity: 0 }),
    ).toEqual({ type: "dismiss" });
  });
});

describe("normalizeSnapPoints / defaultSnapLabel", () => {
  it("sorts, dedupes and drops invalid points", () => {
    expect(normalizeSnapPoints([0.9, 0.25, 0.5, 0.5, 0, -1, 2, Number.NaN])).toEqual([
      0.25, 0.5, 0.9,
    ]);
    expect(normalizeSnapPoints(undefined)).toEqual([]);
  });
  it("labels heights", () => {
    expect(defaultSnapLabel(0.5)).toBe("Half height");
    expect(defaultSnapLabel(1)).toBe("Full height");
    expect(defaultSnapLabel(0.25)).toBe("25% height");
  });
});

/* =================================================================================================
 * Sheet
 * ===============================================================================================*/

function Basic({
  root,
  content,
}: {
  root?: Partial<SheetProps>;
  content?: Partial<SheetContentProps>;
}) {
  return (
    <div>
      <Sheet {...root}>
        <SheetTrigger>Open sheet</SheetTrigger>
        <SheetContent {...content}>
          <SheetHeader>
            <SheetTitle>Edit profile</SheetTitle>
            <SheetDescription>Change your details.</SheetDescription>
          </SheetHeader>
          <SheetBody>
            <label>
              Name <input />
            </label>
          </SheetBody>
          <SheetFooter>
            <SheetClose>Done</SheetClose>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      <button>Outside</button>
    </div>
  );
}

describe("Sheet", () => {
  it("wires trigger and dialog ARIA, moves focus in, traps Tab, and returns focus on Escape", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    const trigger = screen.getByRole("button", { name: "Open sheet" });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Edit profile" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleDescription("Change your details.");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute("aria-controls", dialog.id);
    expect(screen.getByLabelText("Name")).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Done" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText("Name")).toHaveFocus();
    expect(getScrollLockCount()).toBe(1);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(getScrollLockCount()).toBe(0);
  });

  it("hides the background from assistive tech while modal", async () => {
    const user = userEvent.setup();
    const { container } = render(<Basic />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    expect(container).toHaveAttribute("aria-hidden", "true");
    expect(container).toHaveAttribute("inert");
    await user.click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => expect(container).not.toHaveAttribute("aria-hidden"));
  });

  it("closes on a backdrop press unless outside presses are disabled", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    const { unmount } = render(<Basic />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    const overlay = must(document.querySelector('[data-slot="sheet-overlay"]'), "overlay");
    await user.pointer({ keys: "[MouseLeft]", target: overlay });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    unmount();

    render(<Basic content={{ dismissible: { outsidePress: false } }} />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    await user.pointer({
      keys: "[MouseLeft]",
      target: must(document.querySelector('[data-slot="sheet-overlay"]'), "overlay"),
    });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("works controlled: onOpenChange fires and nothing closes until the prop changes", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Basic root={{ open: true, onOpenChange }} />);
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("uncontrolled defaultOpen", () => {
    render(<Basic root={{ defaultOpen: true }} />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("onDismissAttempt can keep it open (sync) or decide later (async)", async () => {
    const user = userEvent.setup();
    const attempt = vi.fn(() => false);
    const { unmount } = render(<Basic content={{ onDismissAttempt: attempt }} />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(attempt).toHaveBeenCalledWith("close-button");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    unmount();

    let answer: (ok: boolean) => void = () => {};
    const later = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          answer = resolve;
        }),
    );
    render(<Basic content={{ onDismissAttempt: later }} />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await act(async () => answer(true));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("non-modal: no aria-modal, no inert background, no scroll lock, outside presses ignored", async () => {
    const user = userEvent.setup();
    const { container } = render(<Basic root={{ modal: false }} />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).not.toHaveAttribute("aria-modal");
    expect(container).not.toHaveAttribute("aria-hidden");
    expect(getScrollLockCount()).toBe(0);
    expect(document.querySelector('[data-slot="sheet-overlay"]')).toBeNull();
    await user.click(screen.getByRole("button", { name: "Outside" }));
    expect(screen.getByRole("button", { name: "Outside" })).toHaveFocus();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("resolves logical sides from dir or the trigger's direction", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Basic content={{ side: "start", dir: "rtl" }} />);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    expect(screen.getByRole("dialog")).toHaveAttribute("data-side", "right");
    expect(screen.getByRole("dialog")).toHaveAttribute("data-logical-side", "start");
    unmount();

    render(
      <Sheet>
        <SheetTrigger style={{ direction: "rtl" }}>Open</SheetTrigger>
        <SheetContent side="end">
          <SheetTitle>RTL</SheetTitle>
        </SheetContent>
      </Sheet>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("dialog")).toHaveAttribute("data-side", "left");
  });

  it("warns in development when there is no title", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <Sheet defaultOpen>
        <SheetContent>
          <p>Untitled</p>
        </SheetContent>
      </Sheet>,
    );
    await waitFor(() =>
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("no accessible name")),
    );
    warn.mockRestore();
  });

  it("has no axe violations", async () => {
    render(<Basic root={{ defaultOpen: true }} />);
    await expectNoAxeViolations(screen.getByRole("dialog"));
  });
});

/* =================================================================================================
 * Bottom sheet
 * ===============================================================================================*/

function Bottom(
  props: Partial<React.ComponentProps<typeof BottomSheetContent>> & {
    onOpenChange?: (open: boolean) => void;
  },
) {
  const { onOpenChange, ...content } = props;
  return (
    <Sheet defaultOpen onOpenChange={onOpenChange}>
      <SheetTrigger>Open bottom</SheetTrigger>
      <BottomSheetContent {...content}>
        <SheetHeader>
          <SheetTitle>Route</SheetTitle>
        </SheetHeader>
        <SheetBody>
          <p>Directions</p>
        </SheetBody>
      </BottomSheetContent>
    </Sheet>
  );
}

describe("BottomSheetContent", () => {
  it("exposes the snap points as a keyboard slider with aria-valuetext", async () => {
    const user = userEvent.setup();
    const onSnapPointChange = vi.fn();
    render(<Bottom onSnapPointChange={onSnapPointChange} />);
    const handle = screen.getByRole("slider", { name: "Sheet height" });
    expect(handle).toHaveAttribute("aria-valuetext", "Half height");
    expect(handle).toHaveAttribute("aria-valuenow", "1");
    expect(handle).toHaveAttribute("aria-valuemax", "2");
    act(() => handle.focus());
    await user.keyboard("{ArrowUp}");
    expect(handle).toHaveAttribute("aria-valuetext", "90% height");
    expect(onSnapPointChange).toHaveBeenLastCalledWith(0.9);
    await user.keyboard("{ArrowUp}");
    expect(handle).toHaveAttribute("aria-valuetext", "90% height");
    await user.keyboard("{Home}");
    expect(handle).toHaveAttribute("aria-valuetext", "25% height");
    await user.keyboard("{ArrowDown}");
    expect(handle).toHaveAttribute("aria-valuetext", "25% height");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{End}");
    expect(handle).toHaveAttribute("aria-valuetext", "90% height");
  });

  it("controlled snap point only moves when the prop changes", async () => {
    const user = userEvent.setup();
    const onSnapPointChange = vi.fn();
    render(<Bottom snapPoint={0.25} onSnapPointChange={onSnapPointChange} />);
    const handle = screen.getByRole("slider");
    act(() => handle.focus());
    await user.keyboard("{ArrowUp}");
    expect(onSnapPointChange).toHaveBeenCalledWith(0.5);
    expect(handle).toHaveAttribute("aria-valuetext", "25% height");
  });

  // Short drags / flicks are covered by the getSnapRelease unit tests: jsdom event timestamps are
  // microseconds apart, so every synthetic move reads as a fast flick.
  it("dragging the handle far down dismisses", async () => {
    const onOpenChange = vi.fn();
    render(<Bottom onOpenChange={onOpenChange} />);
    const handle = screen.getByRole("slider");
    const pointer = { pointerId: 1, pointerType: "mouse", button: 0 };
    fireEvent.pointerDown(handle, { ...pointer, clientX: 0, clientY: 100 });
    fireEvent.pointerMove(handle, { ...pointer, clientX: 0, clientY: 200 });
    fireEvent.pointerMove(handle, { ...pointer, clientX: 0, clientY: 500 });
    fireEvent.pointerUp(handle, { ...pointer, clientX: 0, clientY: 500 });
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("drag-to-dismiss goes through onDismissAttempt", async () => {
    const onOpenChange = vi.fn();
    const attempt = vi.fn(() => false);
    render(<Bottom onOpenChange={onOpenChange} onDismissAttempt={attempt} />);
    const handle = screen.getByRole("slider");
    const pointer = { pointerId: 1, pointerType: "mouse", button: 0 };
    fireEvent.pointerDown(handle, { ...pointer, clientX: 0, clientY: 100 });
    fireEvent.pointerMove(handle, { ...pointer, clientX: 0, clientY: 200 });
    fireEvent.pointerMove(handle, { ...pointer, clientX: 0, clientY: 600 });
    fireEvent.pointerUp(handle, { ...pointer, clientX: 0, clientY: 600 });
    await waitFor(() => expect(attempt).toHaveBeenCalled());
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("a plain bottom sheet's handle is decorative", () => {
    render(
      <Sheet defaultOpen>
        <SheetContent side="bottom">
          <SheetTitle>Plain</SheetTitle>
        </SheetContent>
      </Sheet>,
    );
    expect(screen.queryByRole("slider")).toBeNull();
    expect(document.querySelector('[data-slot="sheet-handle"]')).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("has no axe violations", async () => {
    render(<Bottom />);
    await expectNoAxeViolations(screen.getByRole("dialog"));
  });
});

/* =================================================================================================
 * Variants
 * ===============================================================================================*/

describe("NavigationSheet", () => {
  it("renders a labelled nav with aria-current and closes when a link is followed", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    render(
      <Sheet>
        <SheetTrigger aria-label="Open menu">☰</SheetTrigger>
        <NavigationSheet
          title="Menu"
          onNavigate={(item, event) => {
            event.preventDefault();
            onNavigate(item.href);
          }}
          items={[
            { href: "#home", label: "Home", current: true },
            { href: "#docs", label: "Docs" },
          ]}
        />
      </Sheet>,
    );
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    await expectNoAxeViolations(screen.getByRole("dialog"));
    await user.click(screen.getByRole("link", { name: "Docs" }));
    expect(onNavigate).toHaveBeenCalledWith("#docs");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("FiltersSheet", () => {
  it("announces the active count in the trigger, resets, and applies + closes", async () => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    const onReset = vi.fn();
    render(
      <Sheet>
        <FiltersSheetTrigger activeCount={3} />
        <FiltersSheet onApply={onApply} onReset={onReset} applyLabel="Show 12 results">
          <label>
            <input type="checkbox" /> In stock
          </label>
        </FiltersSheet>
      </Sheet>,
    );
    const trigger = screen.getByRole("button", { name: /^Filters\s*,\s*3 active$/ });
    await user.click(trigger);
    await expectNoAxeViolations(screen.getByRole("dialog"));
    await user.click(screen.getByRole("button", { name: "Reset" }));
    expect(onReset).toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show 12 results" }));
    expect(onApply).toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

function Cart({ initial }: { initial: CartItem[] }) {
  const [items, setItems] = React.useState(initial);
  return (
    <Sheet defaultOpen>
      <CartSheet
        items={items}
        onRemove={(id) => setItems((list) => list.filter((i) => i.id !== id))}
        onQuantityChange={(id, quantity) =>
          setItems((list) => list.map((i) => (i.id === id ? { ...i, quantity } : i)))
        }
      />
    </Sheet>
  );
}

describe("CartSheet", () => {
  const items: CartItem[] = [
    { id: "a", name: "Mug", price: 12, quantity: 1 },
    { id: "b", name: "Tee", price: 20, quantity: 2 },
    { id: "c", name: "Cap", price: 15, quantity: 1 },
  ];

  it("changes quantities and shows the subtotal", async () => {
    const user = userEvent.setup();
    render(<Cart initial={items} />);
    expect(screen.getByText("$67.00")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Decrease quantity of Mug" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Increase quantity of Mug" }));
    expect(screen.getByText("$79.00")).toBeInTheDocument();
    expect(screen.getByText("5 items")).toBeInTheDocument();
  });

  it("removing moves focus to the next item, then the previous, then the empty state", async () => {
    const user = userEvent.setup();
    render(<Cart initial={items} />);
    await user.click(screen.getByRole("button", { name: "Remove Tee" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove Cap" })).toHaveFocus());
    expect(screen.getByRole("status")).toHaveTextContent("Removed Tee.");
    await user.click(screen.getByRole("button", { name: "Remove Cap" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Remove Mug" })).toHaveFocus());
    await user.click(screen.getByRole("button", { name: "Remove Mug" }));
    expect(screen.getByText("Your cart is empty.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Continue shopping" })).toHaveFocus(),
    );
    await expectNoAxeViolations(screen.getByRole("dialog"));
  });

  it("has no axe violations with items", async () => {
    render(<Cart initial={items} />);
    await expectNoAxeViolations(screen.getByRole("dialog"));
  });
});
