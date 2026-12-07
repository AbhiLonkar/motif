import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { getToasts, MAX_TOASTS, toast, Toaster, toastUndo, useUndoableList } from "./index";

afterEach(() => {
  act(() => {
    toast.dismiss();
  });
});

const items = () => screen.queryAllByRole("listitem");
/** Toast text inside the visible lists (the live regions hold a copy of every message). */
const inLists = (text: string | RegExp) =>
  [...document.querySelectorAll<HTMLElement>('[data-slot="toast-list"]')].flatMap((list) =>
    within(list).queryAllByText(text),
  );
const region = (name: RegExp | string = /^Notifications/) => screen.getByRole("region", { name });

function deferred<T>() {
  const handlers = {
    resolve: (_value: T) => {},
    reject: (_reason: unknown) => {},
  };
  const promise = new Promise<T>((res, rej) => {
    handlers.resolve = res;
    handlers.reject = rej;
  });
  return {
    promise,
    resolve: (value: T) => handlers.resolve(value),
    reject: (reason: unknown) => handlers.reject(reason),
  };
}

describe("toast store (outside React)", () => {
  it("adds, updates by id (dedupe) and dismisses without any component mounted", () => {
    const id = toast("Saved", { id: "save" });
    expect(id).toBe("save");
    toast("Saved again", { id: "save" });
    toast("Saved again", { id: "save" });
    expect(getToasts()).toHaveLength(1);
    expect(getToasts()[0]?.title).toBe("Saved again");
    expect(getToasts()[0]?.version).toBe(2);

    expect(toast.update("save", { type: "success", title: "Done" })).toBe(true);
    expect(getToasts()[0]).toMatchObject({ type: "success", title: "Done" });
    expect(toast.update("missing", { title: "x" })).toBe(false);

    const onDismiss = vi.fn();
    toast.error("Oops", { onDismiss });
    toast.dismiss("save");
    expect(getToasts().map((t) => t.title)).toEqual(["Oops"]);
    toast.dismiss();
    expect(getToasts()).toHaveLength(0);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("caps the store", () => {
    for (let i = 0; i < MAX_TOASTS + 20; i++) toast(`T${i}`);
    expect(getToasts()).toHaveLength(MAX_TOASTS);
    expect(getToasts()[0]?.title).toBe("T20");
  });

  it("promise: loading → success, returns the original promise with the id", async () => {
    const d = deferred<number>();
    const result = toast.promise(d.promise, {
      loading: "Saving…",
      success: (n) => `Saved ${n}`,
      error: "Failed",
    });
    expect(result).toBe(d.promise);
    expect(getToasts()[0]).toMatchObject({ id: result.id, type: "loading", title: "Saving…" });
    d.resolve(3);
    await expect(result).resolves.toBe(3);
    await waitFor(() =>
      expect(getToasts()[0]).toMatchObject({ id: result.id, type: "success", title: "Saved 3" }),
    );
  });

  it("promise: loading → error (with an object message), no unhandled rejection", async () => {
    const d = deferred<number>();
    const result = toast.promise(() => d.promise, {
      loading: "Paying…",
      success: "Paid",
      error: (e) => ({ title: "Payment failed", description: String(e) }),
    });
    d.reject("card declined");
    await expect(result).rejects.toBe("card declined");
    await waitFor(() =>
      expect(getToasts()[0]).toMatchObject({
        type: "error",
        title: "Payment failed",
        description: "card declined",
      }),
    );
  });
});

describe("Toaster", () => {
  it("renders a labelled region with polite / assertive announcements", async () => {
    render(<Toaster />);
    expect(region()).toHaveAccessibleName("Notifications (F8)");
    act(() => {
      toast("Profile saved");
      toast.error("Upload failed");
      toast.info("Heads up", { important: true });
    });
    const status = screen.getByRole("status");
    const alert = screen.getByRole("alert");
    await waitFor(() => expect(status).toHaveTextContent("Profile saved"));
    expect(status).not.toHaveTextContent("Upload failed");
    expect(alert).toHaveTextContent("Upload failed");
    expect(alert).toHaveTextContent("Heads up");
    // The visible toasts are not live regions (nothing is read twice).
    for (const item of items()) expect(item).not.toHaveAttribute("aria-live");
  });

  it("does not re-announce identical dedupe updates", async () => {
    render(<Toaster />);
    for (let i = 0; i < 20; i++) {
      act(() => {
        toast("Copied", { id: "copy" });
      });
    }
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Copied"));
    expect(within(screen.getByRole("status")).getAllByText("Copied")).toHaveLength(1);
    expect(items()).toHaveLength(1);
  });

  it("shows at most visibleToasts (newest first) and queues the rest", async () => {
    render(<Toaster visibleToasts={2} />);
    act(() => {
      toast("One");
      toast("Two");
      toast("Three", { id: "three" });
    });
    expect(items().map((li) => li.textContent)).toEqual([
      expect.stringContaining("Three"),
      expect.stringContaining("Two"),
    ]);
    act(() => {
      toast.dismiss("three");
    });
    await waitFor(() => expect(inLists("One")).toHaveLength(1));
  });

  it("toasterId targets a specific toaster", () => {
    render(
      <>
        <Toaster />
        <Toaster toasterId="dialog" label="Dialog notifications" />
      </>,
    );
    act(() => {
      toast("Global");
      toast("Scoped", { toasterId: "dialog" });
    });
    const scoped = screen.getByRole("region", { name: "Dialog notifications" });
    const list = (el: HTMLElement) => must(el.querySelector<HTMLElement>('[data-slot="toast-list"]'));
    expect(within(list(scoped)).getByText("Scoped")).toBeInTheDocument();
    expect(within(list(scoped)).queryByText("Global")).not.toBeInTheDocument();
    expect(within(list(region(/^Notifications/))).queryByText("Scoped")).not.toBeInTheDocument();
    expect(within(list(region(/^Notifications/))).getByText("Global")).toBeInTheDocument();
    // Scoped toasters have no hotkey by default.
    expect(scoped).toHaveAccessibleName("Dialog notifications");
  });

  it("action runs and closes; preventDefault keeps it open; cancel closes", async () => {
    const user = userEvent.setup();
    render(<Toaster />);
    const undo = vi.fn();
    act(() => {
      toast("Archived", { action: { label: "Undo", onClick: undo } });
      toast("Pinned", {
        action: { label: "Keep", onClick: (event) => event.preventDefault() },
        cancel: { label: "Close it" },
      });
    });
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(getToasts().map((t) => t.title)).toEqual(["Pinned"]);
    await user.click(screen.getByRole("button", { name: "Keep" }));
    expect(getToasts()).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Close it" }));
    expect(getToasts()).toHaveLength(0);
  });

  it("close button dismisses (onDismiss), not shown when dismissible is false", async () => {
    const user = userEvent.setup();
    render(<Toaster />);
    const onDismiss = vi.fn();
    act(() => {
      toast("Closable", { onDismiss });
      toast("Sticky", { dismissible: false });
    });
    const buttons = screen.getAllByRole("button", { name: "Dismiss notification" });
    expect(buttons).toHaveLength(1);
    await user.click(must(buttons[0]));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(getToasts().map((t) => t.title)).toEqual(["Sticky"]);
  });

  it("toast.custom renders its own content", () => {
    render(<Toaster />);
    act(() => {
      toast.custom(({ dismiss }) => (
        <div>
          Custom body{" "}
          <button type="button" onClick={dismiss}>
            Done
          </button>
        </div>
      ));
    });
    expect(inLists(/Custom body/)).toHaveLength(1);
    // Button labels are not part of the announcement.
    expect(screen.getByRole("status")).toHaveTextContent(/^Custom body$/);
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(getToasts()).toHaveLength(0);
  });

  it("has no axe violations", async () => {
    const { baseElement } = render(<Toaster />);
    act(() => {
      toast.success("Saved", { description: "Your changes are live.", action: { label: "View" } });
      toast.error("Failed");
    });
    await expectNoAxeViolations(baseElement);
  });
});

describe("Toaster timers (fake timers)", () => {
  it("auto-closes after the duration and calls onAutoClose", () => {
    vi.useFakeTimers();
    render(<Toaster duration={3000} />);
    const onAutoClose = vi.fn();
    act(() => {
      toast("Bye", { onAutoClose });
    });
    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(getToasts()).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(getToasts()).toHaveLength(0);
    expect(onAutoClose).toHaveBeenCalledTimes(1);
  });

  it("pauses on hover and resumes with the remaining time", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => {
      toast("Hover me", { duration: 5000 });
    });
    act(() => {
      vi.advanceTimersByTime(3000);
    });
    const list = must(document.querySelector('[data-slot="toast-list"]'), "list");
    fireEvent.pointerEnter(list, { pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(getToasts()).toHaveLength(1);
    fireEvent.pointerLeave(list, { pointerType: "mouse" });
    act(() => {
      vi.advanceTimersByTime(1999);
    });
    expect(getToasts()).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(getToasts()).toHaveLength(0);
  });

  it("pauses while the tab is hidden", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => {
      toast("Background", { duration: 4000 });
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(getToasts()).toHaveLength(1);
    Reflect.deleteProperty(document, "hidden");
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(getToasts()).toHaveLength(1);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(getToasts()).toHaveLength(0);
  });

  it("pauses while focus is inside the toaster", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => {
      toast("Focus me", { duration: 2000 });
    });
    act(() => {
      must(items()[0]).focus();
    });
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(getToasts()).toHaveLength(1);
  });

  it("loading toasts never auto-close; persistent toasts stay; an update restarts the timer", () => {
    vi.useFakeTimers();
    render(<Toaster duration={1000} />);
    let id = "";
    act(() => {
      id = toast.loading("Uploading…");
      toast("Pinned", { duration: Infinity });
    });
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(getToasts()).toHaveLength(2);
    act(() => {
      toast.update(id, { type: "success", title: "Uploaded" });
    });
    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(getToasts()).toHaveLength(2);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(getToasts().map((t) => t.title)).toEqual(["Pinned"]);
  });
});

describe("Toaster keyboard and focus", () => {
  it("the hotkey moves focus to the region; Escape there returns to where the user was", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Before</button>
        <Toaster />
      </>,
    );
    act(() => {
      toast("Hello");
    });
    const before = screen.getByRole("button", { name: "Before" });
    before.focus();
    await user.keyboard("{F8}");
    expect(region()).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(before).toHaveFocus();
  });

  it("works while typing in an input (allowInInputs) and does nothing without toasts", async () => {
    const user = userEvent.setup();
    render(
      <>
        <input aria-label="Search" />
        <Toaster />
      </>,
    );
    const input = screen.getByRole("textbox", { name: "Search" });
    input.focus();
    await user.keyboard("{F8}");
    expect(input).toHaveFocus();
    act(() => {
      toast("Hi");
    });
    await user.keyboard("{F8}");
    expect(region()).toHaveFocus();
  });

  it("Escape dismisses the focused toast; focus moves to the next, then back", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">Before</button>
        <Toaster />
      </>,
    );
    act(() => {
      toast("Older");
      toast("Newer");
    });
    screen.getByRole("button", { name: "Before" }).focus();
    await user.keyboard("{F8}");
    await user.tab();
    const newer = must(items().find((li) => li.textContent?.includes("Newer")));
    expect(newer).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(getToasts().map((t) => t.title)).toEqual(["Older"]);
    await waitFor(() =>
      expect(must(items().find((li) => li.textContent?.includes("Older")))).toHaveFocus(),
    );

    await user.keyboard("{Escape}");
    expect(getToasts()).toHaveLength(0);
    await waitFor(() => expect(screen.getByRole("button", { name: "Before" })).toHaveFocus());
  });

  it("never steals focus when a toast appears", () => {
    render(
      <>
        <button type="button">Typing here</button>
        <Toaster />
      </>,
    );
    const button = screen.getByRole("button", { name: "Typing here" });
    button.focus();
    act(() => {
      toast.error("Something broke", { action: { label: "Retry" } });
    });
    expect(button).toHaveFocus();
  });
});

describe("undo", () => {
  it("toastUndo runs exactly one of onUndo / onCommit", async () => {
    const user = userEvent.setup();
    render(<Toaster />);
    const onUndo = vi.fn();
    const onCommit = vi.fn();
    act(() => {
      toastUndo("Deleted", { onUndo, onCommit });
    });
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(onCommit).not.toHaveBeenCalled();

    act(() => {
      toastUndo("Deleted again", { onUndo, onCommit });
    });
    await user.click(screen.getByRole("button", { name: "Dismiss notification" }));
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  function List({ onCommit }: { onCommit?: (item: string) => unknown }) {
    const { items: rows, remove } = useUndoableList(["a", "b", "c"], {
      message: (item) => `Deleted ${item}`,
      onCommit,
    });
    return (
      <ul aria-label="Files">
        {rows.map((row) => (
          <li key={row}>
            {row}
            <button type="button" onClick={() => remove(row)}>
              Delete {row}
            </button>
          </li>
        ))}
      </ul>
    );
  }

  const rows = () =>
    within(screen.getByRole("list", { name: "Files" }))
      .getAllByRole("listitem")
      .map((li) => li.firstChild?.textContent);

  it("useUndoableList: optimistic delete, Undo restores at the same position", async () => {
    const user = userEvent.setup();
    render(
      <>
        <List />
        <Toaster />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Delete b" }));
    expect(rows()).toEqual(["a", "c"]);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(rows()).toEqual(["a", "b", "c"]);
  });

  it("useUndoableList: a failed commit restores the item with an error toast", async () => {
    const user = userEvent.setup();
    render(
      <>
        <List onCommit={() => Promise.reject(new Error("nope"))} />
        <Toaster />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Delete a" }));
    expect(rows()).toEqual(["b", "c"]);
    await user.click(screen.getByRole("button", { name: "Dismiss notification" }));
    await waitFor(() => expect(rows()).toEqual(["a", "b", "c"]));
    await waitFor(() =>
      expect(getToasts().some((t) => t.type === "error")).toBe(true),
    );
  });
});
