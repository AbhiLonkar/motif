import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ariaKeyShortcuts,
  formatHotkey,
  getGlobalHotkeyCount,
  matchHotkey,
  parseHotkey,
  resolveHotkey,
  useHotkeys,
  type UseHotkeysOptions,
} from "./use-hotkeys";

const ev = (init: Partial<KeyboardEvent>) => ({
  key: "",
  code: "",
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...init,
});

describe("parseHotkey / resolveHotkey", () => {
  it("parses modifiers and aliases", () => {
    expect(parseHotkey("Mod+Shift+K")).toEqual({
      mod: true,
      ctrl: false,
      meta: false,
      alt: false,
      shift: true,
      key: "k",
    });
    expect(parseHotkey("Cmd+Opt+Esc")).toMatchObject({ meta: true, alt: true, key: "escape" });
    expect(parseHotkey("Mod++").key).toBe("+");
    expect(parseHotkey("F8").key).toBe("f8");
    expect(parseHotkey("Control+Space").key).toBe(" ");
  });

  it("maps Mod per platform", () => {
    const p = parseHotkey("Mod+K");
    expect(resolveHotkey(p, "mac")).toMatchObject({ meta: true, ctrl: false });
    expect(resolveHotkey(p, "other")).toMatchObject({ meta: false, ctrl: true });
  });
});

describe("matchHotkey", () => {
  it("requires exact modifiers", () => {
    expect(matchHotkey(ev({ key: "k", metaKey: true }), "Mod+K", { platform: "mac" })).toBe(true);
    expect(matchHotkey(ev({ key: "k", ctrlKey: true }), "Mod+K", { platform: "mac" })).toBe(false);
    expect(matchHotkey(ev({ key: "k", ctrlKey: true }), "Mod+K", { platform: "other" })).toBe(true);
    expect(
      matchHotkey(ev({ key: "k", ctrlKey: true, shiftKey: true }), "Mod+K", { platform: "other" }),
    ).toBe(false);
    expect(matchHotkey(ev({ key: "K", shiftKey: true }), "Shift+K")).toBe(true);
  });

  it("is lenient about Shift for punctuation", () => {
    expect(matchHotkey(ev({ key: "?", shiftKey: true }), "?")).toBe(true);
    expect(matchHotkey(ev({ key: "?", shiftKey: false }), "Shift+?")).toBe(false);
  });

  it("falls back to code with Alt (mac special characters) and supports useCode", () => {
    expect(matchHotkey(ev({ key: "†", code: "KeyT", altKey: true }), "Alt+T")).toBe(true);
    expect(matchHotkey(ev({ key: "†", code: "KeyT" }), "T")).toBe(false);
    // AZERTY: physical Z key types "w".
    expect(
      matchHotkey(ev({ key: "w", code: "KeyZ", ctrlKey: true }), "Mod+Z", {
        platform: "other",
        useCode: true,
      }),
    ).toBe(true);
    expect(
      matchHotkey(ev({ key: "w", code: "KeyZ", ctrlKey: true }), "Mod+Z", { platform: "other" }),
    ).toBe(false);
  });

  it("never matches an empty combo", () => {
    expect(matchHotkey(ev({ key: "" }), "")).toBe(false);
  });
});

describe("formatHotkey / ariaKeyShortcuts", () => {
  it("formats per platform", () => {
    expect(formatHotkey("Mod+K", "mac")).toMatchObject({ text: "⌘K", label: "Command K" });
    expect(formatHotkey("Mod+K", "other")).toMatchObject({ text: "Ctrl+K", label: "Control K" });
    expect(formatHotkey("Mod+Shift+K", "mac").text).toBe("⇧⌘K");
    expect(formatHotkey("Mod+Shift+K", "other").text).toBe("Ctrl+Shift+K");
    expect(formatHotkey("ArrowUp", "other")).toMatchObject({ text: "↑", label: "Up arrow" });
    expect(formatHotkey("Shift+?", "other").label).toBe("Shift Question mark");
  });

  it("builds aria-keyshortcuts", () => {
    expect(ariaKeyShortcuts("Mod+Shift+K", "mac")).toBe("Meta+Shift+K");
    expect(ariaKeyShortcuts("Mod+S", "other")).toBe("Control+S");
    expect(ariaKeyShortcuts("Delete", "other")).toBe("Delete");
    expect(ariaKeyShortcuts("Mod+ArrowUp", "other")).toBe("Control+ArrowUp");
    expect(ariaKeyShortcuts("F2", "other")).toBe("F2");
    expect(ariaKeyShortcuts("Ctrl+Space", "other")).toBe("Control+Space");
  });
});

function Harness({
  combo = "Mod+K",
  handler,
  options,
}: {
  combo?: string | string[];
  handler: () => void;
  options?: UseHotkeysOptions;
}) {
  useHotkeys(combo, handler, { platform: "other", ...options });
  return (
    <div>
      <input aria-label="Name" />
      <textarea aria-label="Notes" />
      <div aria-label="Editor" contentEditable suppressContentEditableWarning tabIndex={0}>
        text
      </div>
      <input type="checkbox" aria-label="Agree" />
    </div>
  );
}

function Scoped({ handler }: { handler: () => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  useHotkeys("Mod+K", handler, { platform: "other", target: ref });
  return (
    <>
      <div ref={ref}>
        <button type="button">Inside</button>
      </div>
      <button type="button">Outside</button>
    </>
  );
}

describe("useHotkeys", () => {
  afterEach(() => vi.restoreAllMocks());

  it("fires globally and cleans up on unmount", async () => {
    const user = userEvent.setup();
    const handler = vi.fn();
    const { unmount } = render(<Harness handler={handler} />);
    expect(getGlobalHotkeyCount()).toBe(1);
    await user.keyboard("{Control>}k{/Control}");
    expect(handler).toHaveBeenCalledTimes(1);
    unmount();
    expect(getGlobalHotkeyCount()).toBe(0);
    await user.keyboard("{Control>}k{/Control}");
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("ignores typing targets unless allowInInputs", async () => {
    const user = userEvent.setup();
    const handler = vi.fn();
    const { unmount } = render(<Harness handler={handler} />);
    for (const name of ["Name", "Notes"]) {
      screen.getByLabelText(name).focus();
      await user.keyboard("{Control>}k{/Control}");
    }
    fireEvent.keyDown(screen.getByLabelText("Editor"), { key: "k", ctrlKey: true });
    expect(handler).not.toHaveBeenCalled();
    // A checkbox is not a typing target.
    screen.getByLabelText("Agree").focus();
    await user.keyboard("{Control>}k{/Control}");
    expect(handler).toHaveBeenCalledTimes(1);
    unmount();

    const allowed = vi.fn();
    render(<Harness handler={allowed} options={{ allowInInputs: true }} />);
    screen.getByLabelText("Name").focus();
    await user.keyboard("{Control>}k{/Control}");
    expect(allowed).toHaveBeenCalledTimes(1);
  });

  it("ignores IME composition and auto-repeat (unless repeat)", () => {
    const handler = vi.fn();
    const { unmount } = render(<Harness handler={handler} />);
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true, isComposing: true });
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true, keyCode: 229 });
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true, repeat: true });
    expect(handler).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    expect(handler).toHaveBeenCalledTimes(1);
    unmount();

    const repeating = vi.fn();
    render(<Harness handler={repeating} options={{ repeat: true }} />);
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true, repeat: true });
    expect(repeating).toHaveBeenCalledTimes(1);
  });

  it("calls preventDefault on a match (configurable)", () => {
    const { unmount } = render(<Harness handler={() => {}} />);
    const prevented = !fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    expect(prevented).toBe(true);
    unmount();
    render(<Harness handler={() => {}} options={{ preventDefault: false }} />);
    expect(!fireEvent.keyDown(document.body, { key: "k", ctrlKey: true })).toBe(false);
  });

  it("an array binds several combos and reports which matched", () => {
    const handler = vi.fn();
    render(<Harness combo={["Mod+S", "Mod+Shift+S"]} handler={handler} />);
    fireEvent.keyDown(document.body, { key: "S", ctrlKey: true, shiftKey: true });
    expect(handler).toHaveBeenLastCalledWith(expect.anything(), "Mod+Shift+S");
    fireEvent.keyDown(document.body, { key: "s", ctrlKey: true });
    expect(handler).toHaveBeenLastCalledWith(expect.anything(), "Mod+S");
  });

  it("element scope only fires with focus inside the target", async () => {
    const user = userEvent.setup();
    const handler = vi.fn();
    render(<Scoped handler={handler} />);
    expect(getGlobalHotkeyCount()).toBe(0);
    screen.getByRole("button", { name: "Outside" }).focus();
    await user.keyboard("{Control>}k{/Control}");
    expect(handler).not.toHaveBeenCalled();
    screen.getByRole("button", { name: "Inside" }).focus();
    await user.keyboard("{Control>}k{/Control}");
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("warns in development about duplicate global bindings", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <>
        <Harness combo="Mod+J" handler={() => {}} />
        <Harness combo="Mod+J" handler={() => {}} />
      </>,
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"Mod+J"'));
  });
});
