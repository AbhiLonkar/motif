import * as React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { FloatingPanel, getOpenLayerCount } from "./floating";
import {
  OverlayDepthProvider,
  OverlayPortal,
  getScrollLockCount,
  getTabbables,
  hideOthers,
  isDismissibleBy,
  lockScroll,
  useOverlay,
  type DismissAttemptHandler,
  type OverlayDismissible,
  type UseOverlayOptions,
} from "./overlay";

/* ------------------------------------------------------------------------------------------------ */

function TestDialog({
  label,
  open,
  onOpenChange,
  children,
  ...options
}: {
  label: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children?: React.ReactNode;
  dismissible?: OverlayDismissible;
  onDismissAttempt?: DismissAttemptHandler;
} & Pick<UseOverlayOptions, "initialFocus" | "finalFocus" | "fallbackFocus" | "modal">) {
  const [element, setElement] = React.useState<HTMLDivElement | null>(null);
  const { requestClose } = useOverlay({
    open,
    onClose: () => onOpenChange(false),
    element,
    ...options,
  });
  if (!open) return null;
  return (
    <OverlayPortal>
      <div
        ref={setElement}
        role="dialog"
        aria-modal={options.modal === false ? undefined : true}
        aria-label={label}
        tabIndex={-1}
      >
        <OverlayDepthProvider>{children}</OverlayDepthProvider>
        <button onClick={() => void requestClose("close-button")}>Close {label}</button>
      </div>
    </OverlayPortal>
  );
}

function Harness(
  props: Omit<React.ComponentProps<typeof TestDialog>, "label" | "open" | "onOpenChange"> & {
    nested?: boolean;
    extra?: boolean;
    onChange?: (open: boolean) => void;
  },
) {
  const { nested, extra, onChange, children, ...rest } = props;
  const [open, setOpen] = React.useState(false);
  const [inner, setInner] = React.useState(false);
  return (
    <div>
      <button onClick={() => setOpen(true)}>Open</button>
      <button>Background</button>
      <TestDialog
        label="Outer"
        open={open}
        onOpenChange={(next) => {
          onChange?.(next);
          setOpen(next);
        }}
        {...rest}
      >
        <input aria-label="First field" />
        {extra ? <button>Added later</button> : null}
        {children}
        {nested ? (
          <>
            <button onClick={() => setInner(true)}>Open inner</button>
            <TestDialog label="Inner" open={inner} onOpenChange={setInner}>
              <button>Inner action</button>
            </TestDialog>
          </>
        ) : null}
      </TestDialog>
    </div>
  );
}

afterEach(() => {
  document.body.removeAttribute("style");
  document.documentElement.removeAttribute("style");
});

/* ------------------------------------------------------------------------------------------------ */

describe("lockScroll", () => {
  it("is reference counted and restores styles and the exact scroll position", () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    Object.defineProperty(window, "scrollY", { configurable: true, value: 240 });
    document.body.style.paddingRight = "3px";
    const unlockA = lockScroll();
    const unlockB = lockScroll();
    expect(getScrollLockCount()).toBe(2);
    expect(document.documentElement.style.overflow).toBe("hidden");
    unlockA();
    unlockA(); // idempotent
    expect(getScrollLockCount()).toBe(1);
    expect(document.documentElement.style.overflow).toBe("hidden");
    Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
    unlockB();
    expect(getScrollLockCount()).toBe(0);
    expect(document.documentElement.style.overflow).toBe("");
    expect(document.body.style.paddingRight).toBe("3px");
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 240 }));
    scrollTo.mockRestore();
    Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
  });

  it("pads the body by the scrollbar width so content doesn't shift", () => {
    const inner = vi.spyOn(window, "innerWidth", "get").mockReturnValue(1015);
    const client = vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1000);
    const unlock = lockScroll();
    expect(document.body.style.paddingRight).toBe("15px");
    expect(document.documentElement.style.getPropertyValue("--scrollbar-width")).toBe("15px");
    unlock();
    expect(document.body.style.paddingRight).toBe("");
    inner.mockRestore();
    client.mockRestore();
  });
});

describe("hideOthers", () => {
  it("marks siblings inert + aria-hidden, reference counted, and restores originals", () => {
    const a = document.createElement("div");
    const b = document.createElement("div");
    b.setAttribute("aria-hidden", "false");
    const keep = document.createElement("div");
    const keep2 = document.createElement("div");
    document.body.append(a, b, keep, keep2);
    const undo1 = hideOthers(keep);
    expect(a).toHaveAttribute("inert");
    expect(a).toHaveAttribute("aria-hidden", "true");
    expect(keep2).toHaveAttribute("aria-hidden", "true");
    expect(keep).not.toHaveAttribute("aria-hidden");
    const undo2 = hideOthers(keep2);
    expect(keep).toHaveAttribute("aria-hidden", "true");
    undo2();
    expect(a).toHaveAttribute("inert"); // still hidden by the first call
    expect(keep).not.toHaveAttribute("aria-hidden");
    undo1();
    expect(a).not.toHaveAttribute("inert");
    expect(a).not.toHaveAttribute("aria-hidden");
    expect(b).toHaveAttribute("aria-hidden", "false");
    a.remove();
    b.remove();
    keep.remove();
    keep2.remove();
  });
});

describe("getTabbables", () => {
  it("skips disabled, hidden, inert, negative tabindex and unchecked radios", () => {
    const root = document.createElement("div");
    root.innerHTML = `
      <button>a</button>
      <button disabled>b</button>
      <div hidden><button>c</button></div>
      <div inert><button>d</button></div>
      <span tabindex="-1">e</span>
      <input type="radio" name="r" value="1" />
      <input type="radio" name="r" value="2" checked />
      <a href="#">f</a>
      <span tabindex="2">g</span>`;
    document.body.append(root);
    const names = getTabbables(root).map((el) => el.textContent || (el as HTMLInputElement).value);
    expect(names).toEqual(["g", "a", "2", "f"]);
    root.remove();
  });
});

describe("isDismissibleBy", () => {
  it("reads booleans and per-source flags", () => {
    expect(isDismissibleBy(false, "escape")).toBe(false);
    expect(isDismissibleBy({ outsidePress: false }, "outside-press")).toBe(false);
    expect(isDismissibleBy({ outsidePress: false }, "escape")).toBe(true);
  });
});

/* ------------------------------------------------------------------------------------------------ */

describe("useOverlay: focus", () => {
  it("focuses the first tabbable, traps Tab / Shift+Tab, and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByText("Open"));
    expect(screen.getByLabelText("First field")).toHaveFocus();
    await user.tab();
    expect(screen.getByText("Close Outer")).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText("First field")).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByText("Close Outer")).toHaveFocus();
    await user.click(screen.getByText("Close Outer"));
    await waitFor(() => expect(screen.getByText("Open")).toHaveFocus());
  });

  it("includes elements added after opening in the cycle", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Harness />);
    await user.click(screen.getByText("Open"));
    rerender(<Harness extra />);
    await user.tab();
    expect(screen.getByText("Added later")).toHaveFocus();
  });

  it("supports initialFocus: container, a ref, and false", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Harness initialFocus="container" />);
    await user.click(screen.getByText("Open"));
    expect(screen.getByRole("dialog", { name: "Outer" })).toHaveFocus();
    unmount();

    function WithRef() {
      const ref = React.useRef<HTMLButtonElement>(null);
      return (
        <Harness initialFocus={ref}>
          <button ref={ref}>Preferred</button>
        </Harness>
      );
    }
    const second = render(<WithRef />);
    await user.click(screen.getByText("Open"));
    expect(screen.getByText("Preferred")).toHaveFocus();
    second.unmount();

    render(<Harness initialFocus={false} />);
    await user.click(screen.getByText("Open"));
    expect(screen.getByText("Open")).toHaveFocus();
  });

  it("pulls stray focus back inside", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByText("Open"));
    act(() => screen.getByText("Background").focus());
    expect(screen.getByLabelText("First field")).toHaveFocus();
  });

  it("falls back when the trigger was removed, and honours finalFocus", async () => {
    const user = userEvent.setup();
    function Removing() {
      const [open, setOpen] = React.useState(false);
      const [showTrigger, setShowTrigger] = React.useState(true);
      const fallback = React.useRef<HTMLButtonElement>(null);
      return (
        <div>
          {showTrigger ? <button onClick={() => setOpen(true)}>Trigger</button> : null}
          <button ref={fallback}>Fallback</button>
          <TestDialog label="D" open={open} onOpenChange={setOpen} fallbackFocus={fallback}>
            <button onClick={() => setShowTrigger(false)}>Remove trigger</button>
          </TestDialog>
        </div>
      );
    }
    render(<Removing />);
    await user.click(screen.getByText("Trigger"));
    await user.click(screen.getByText("Remove trigger"));
    await user.click(screen.getByText("Close D"));
    await waitFor(() => expect(screen.getByText("Fallback")).toHaveFocus());
  });
});

describe("useOverlay: background, scroll and layers", () => {
  it("hides the background, locks scroll, and cleans up on close", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness />);
    await user.click(screen.getByText("Open"));
    expect(container).toHaveAttribute("aria-hidden", "true");
    expect(getScrollLockCount()).toBe(1);
    expect(screen.getByRole("dialog")).toHaveAttribute("aria-modal", "true");
    await expectNoAxeViolations(screen.getByRole("dialog"));
    await user.click(screen.getByText("Close Outer"));
    expect(container).not.toHaveAttribute("aria-hidden");
    expect(getScrollLockCount()).toBe(0);
    expect(getOpenLayerCount()).toBe(0);
  });

  it("nested overlays: Escape closes one layer at a time, focus returns at each step", async () => {
    const user = userEvent.setup();
    render(<Harness nested />);
    await user.click(screen.getByText("Open"));
    await user.click(screen.getByText("Open inner"));
    expect(screen.getByText("Inner action")).toHaveFocus();
    expect(getScrollLockCount()).toBe(2);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Inner" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Outer" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Open inner")).toHaveFocus());
    expect(getScrollLockCount()).toBe(1);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Outer" })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Open")).toHaveFocus());
  });

  it("a popover inside a dialog: Escape closes the popover only; focus may move into it", async () => {
    const user = userEvent.setup();
    function WithPopover() {
      const [open, setOpen] = React.useState(false);
      const [anchor, setAnchor] = React.useState<HTMLButtonElement | null>(null);
      return (
        <>
          <button ref={setAnchor} onClick={() => setOpen(true)}>
            Popover trigger
          </button>
          <FloatingPanel open={open} anchor={anchor} onOpenChange={setOpen}>
            <button>In popover</button>
          </FloatingPanel>
        </>
      );
    }
    render(
      <Harness>
        <WithPopover />
      </Harness>,
    );
    await user.click(screen.getByText("Open"));
    await user.click(screen.getByText("Popover trigger"));
    act(() => screen.getByText("In popover").focus());
    expect(screen.getByText("In popover")).toHaveFocus(); // not pulled back by the trap
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByText("In popover")).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "Outer" })).toBeInTheDocument();
  });

  it("a modal layer that ignores outside presses doesn't pass them to layers below", async () => {
    const onChange = vi.fn();
    function Stacked() {
      const [outer, setOuter] = React.useState(true);
      return (
        <TestDialog
          label="Outer"
          open={outer}
          onOpenChange={(v) => {
            onChange(v);
            setOuter(v);
          }}
        >
          <TestDialog
            label="Alert"
            open
            onOpenChange={() => {}}
            dismissible={{ outsidePress: false }}
          />
        </TestDialog>
      );
    }
    render(<Stacked />);
    const outside = document.createElement("div");
    document.body.append(outside);
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    await user.pointer({ keys: "[MouseLeft]", target: outside });
    expect(onChange).not.toHaveBeenCalled();
    outside.remove();
  });
});

describe("useOverlay: dismissal interception", () => {
  it("respects per-source dismissible flags", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness dismissible={{ escape: false }} onChange={onChange} />);
    await user.click(screen.getByText("Open"));
    await user.keyboard("{Escape}");
    expect(onChange).not.toHaveBeenCalled();
    await user.click(screen.getByText("Close Outer"));
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("a sync false keeps it open", async () => {
    const user = userEvent.setup();
    const attempt = vi.fn(() => false);
    render(<Harness onDismissAttempt={attempt} />);
    await user.click(screen.getByText("Open"));
    await user.keyboard("{Escape}");
    expect(attempt).toHaveBeenCalledWith("escape");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("waits for an async answer and ignores repeat attempts meanwhile", async () => {
    const user = userEvent.setup();
    let answer: (value: boolean) => void = () => {};
    const attempt = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          answer = resolve;
        }),
    );
    render(<Harness onDismissAttempt={attempt} />);
    await user.click(screen.getByText("Open"));
    await user.keyboard("{Escape}");
    await user.click(screen.getByText("Close Outer"));
    expect(attempt).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await act(async () => answer(true));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("OverlayPortal", () => {
  it("renders into a custom container or in place", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const { rerender } = render(
      <OverlayPortal container={host}>
        <span>ported</span>
      </OverlayPortal>,
    );
    expect(host).toContainElement(screen.getByText("ported"));
    rerender(
      <div data-testid="here">
        <OverlayPortal container={null}>
          <span>in place</span>
        </OverlayPortal>
      </div>,
    );
    expect(screen.getByTestId("here")).toContainElement(screen.getByText("in place"));
    host.remove();
  });
});
