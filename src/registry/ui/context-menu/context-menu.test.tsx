import * as React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  EditorContextMenu,
  FileExplorerContextMenu,
  TableRowContextMenu,
  createLongPressDetector,
  type ContextMenuTriggerProps,
} from "./index";

const item = (name: string) => screen.getByRole("menuitem", { name });

function Basic({
  onOpenChange,
  disabled,
  triggerProps,
}: {
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  triggerProps?: Partial<ContextMenuTriggerProps>;
}) {
  return (
    <ContextMenu onOpenChange={onOpenChange} disabled={disabled}>
      <ContextMenuTrigger data-testid="area" {...triggerProps}>
        <button type="button">Card</button>
        <input aria-label="Title" />
      </ContextMenuTrigger>
      <ContextMenuContent aria-label="Card actions">
        <ContextMenuItem>Copy</ContextMenuItem>
        <ContextMenuItem>Archive</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}

describe("ContextMenu", () => {
  afterEach(() => vi.useRealTimers());

  it("right-click opens at the pointer and focuses the menu", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Basic onOpenChange={onOpenChange} />);
    await user.pointer({
      keys: "[MouseRight]",
      target: screen.getByTestId("area"),
      coords: { clientX: 120, clientY: 80 },
    });
    const menu = await screen.findByRole("menu", { name: "Card actions" });
    expect(onOpenChange).toHaveBeenLastCalledWith(true, undefined);
    await waitFor(() => expect(menu).toHaveFocus());
    const panel = must(menu.closest<HTMLElement>('[data-slot="floating-panel"]'), "panel");
    // Positioned against a zero-size virtual anchor at the pointer.
    await waitFor(() => expect(panel.style.transform).toMatch(/, (78|82)px\)/));
    expect(screen.getByTestId("area")).toHaveAttribute("data-state", "open");
  });

  it.each(["{Shift>}{F10}{/Shift}", "{ContextMenu}"])(
    "%s opens on the focused element; Escape returns focus there",
    async (keys) => {
      const user = userEvent.setup();
      render(<Basic />);
      const card = screen.getByRole("button", { name: "Card" });
      card.focus();
      await user.keyboard(keys);
      await waitFor(() => expect(item("Copy")).toHaveFocus());
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
      expect(card).toHaveFocus();
    },
  );

  it("keeps the native menu inside inputs unless overridden", async () => {
    const { unmount } = render(<Basic />);
    const input = screen.getByRole("textbox", { name: "Title" });
    expect(fireEvent.contextMenu(input)).toBe(true); // not defaultPrevented
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    // Elsewhere in the area it is replaced.
    expect(fireEvent.contextMenu(screen.getByRole("button", { name: "Card" }))).toBe(false);
    unmount();

    render(<Basic triggerProps={{ overrideNativeInInputs: true }} />);
    expect(fireEvent.contextMenu(screen.getByRole("textbox", { name: "Title" }))).toBe(false);
    expect(await screen.findByRole("menu")).toBeInTheDocument();
  });

  it("disabled never opens and keeps the native menu", async () => {
    const user = userEvent.setup();
    render(<Basic disabled />);
    expect(fireEvent.contextMenu(screen.getByRole("button", { name: "Card" }))).toBe(true);
    screen.getByRole("button", { name: "Card" }).focus();
    await user.keyboard("{Shift>}{F10}{/Shift}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByTestId("area")).toHaveAttribute("data-disabled");
  });

  it("long-press (touch) opens it", async () => {
    vi.useFakeTimers();
    render(<Basic />);
    const area = screen.getByTestId("area");
    fireEvent.pointerDown(area, { pointerType: "touch", clientX: 30, clientY: 40 });
    fireEvent.pointerMove(area, { pointerType: "touch", clientX: 33, clientY: 42 });
    await act(async () => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("passes axe while open", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.pointer({ keys: "[MouseRight]", target: screen.getByTestId("area") });
    await screen.findByRole("menu");
    await expectNoAxeViolations(document.body);
  });
});

describe("createLongPressDetector", () => {
  afterEach(() => vi.useRealTimers());

  it("fires after the delay; small moves are tolerated", () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const detector = createLongPressDetector({ delay: 500, tolerance: 10, onLongPress });
    detector.start({ x: 10, y: 10 });
    expect(detector.isPending()).toBe(true);
    detector.move({ x: 16, y: 16 }); // ~8.5px
    vi.advanceTimersByTime(499);
    expect(onLongPress).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLongPress).toHaveBeenCalledWith({ x: 10, y: 10 });
    expect(detector.fired()).toBe(true);
    expect(detector.isPending()).toBe(false);
  });

  it("is cancelled by moving beyond the tolerance (scrolling) and by release", () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const detector = createLongPressDetector({ onLongPress });
    detector.start({ x: 0, y: 0 });
    detector.move({ x: 0, y: 11 });
    vi.advanceTimersByTime(1000);
    detector.start({ x: 0, y: 0 });
    vi.advanceTimersByTime(300);
    detector.end();
    vi.advanceTimersByTime(1000);
    expect(onLongPress).not.toHaveBeenCalled();
    expect(detector.fired()).toBe(false);
  });

  it("sanitises invalid options", () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const detector = createLongPressDetector({ delay: Number.NaN, tolerance: -5, onLongPress });
    detector.start({ x: 0, y: 0 });
    detector.move({ x: 5, y: 5 });
    vi.advanceTimersByTime(500);
    expect(onLongPress).toHaveBeenCalledTimes(1);
  });
});

const FILES = [
  { id: "a", name: "Report.pdf", kind: "document" as const },
  { id: "b", name: "Photo.png", kind: "image" as const },
];

describe("FileExplorerContextMenu", () => {
  it("per-file menu on a file, folder menu on empty space", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const onNewFolder = vi.fn();
    render(<FileExplorerContextMenu files={FILES} onDelete={onDelete} onNewFolder={onNewFolder} />);
    const photo = screen.getByRole("button", { name: "Photo.png" });
    await user.pointer({ keys: "[MouseRight]", target: photo });
    const menu = await screen.findByRole("menu", { name: "Actions for Photo.png" });
    expect(within(menu).getByRole("menuitem", { name: "Share" })).toHaveAttribute(
      "aria-haspopup",
      "menu",
    );
    await expectNoAxeViolations(document.body);
    await user.click(within(menu).getByRole("menuitem", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledWith(FILES[1]);
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());

    await user.pointer({
      keys: "[MouseRight]",
      target: must(document.querySelector<HTMLElement>('[data-slot="file-explorer"]')),
    });
    const folder = await screen.findByRole("menu", { name: "Folder actions" });
    expect(within(folder).getByRole("menuitemradio", { name: "Name" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await user.click(within(folder).getByRole("menuitem", { name: "New folder" }));
    expect(onNewFolder).toHaveBeenCalled();
  });

  it("Shift+F10 on a focused tile opens that file's menu", async () => {
    const user = userEvent.setup();
    render(<FileExplorerContextMenu files={FILES} />);
    await user.tab();
    expect(screen.getByRole("button", { name: "Report.pdf" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "Photo.png" })).toHaveFocus();
    await user.keyboard("{Shift>}{F10}{/Shift}");
    await screen.findByRole("menu", { name: "Actions for Photo.png" });
    await waitFor(() => expect(item("Open")).toHaveFocus());
  });
});

describe("TableRowContextMenu", () => {
  it("names the menu after the row and runs the action with it", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const rows = [
      { id: "1", name: "Invoice 41" },
      { id: "2", name: "Invoice 42" },
    ];
    render(
      <TableRowContextMenu
        caption="Invoices"
        rows={rows}
        columns={[{ key: "name", header: "Name", cell: (r) => r.name }]}
        actions={[
          { id: "open", label: "Open", onSelect },
          { id: "void", label: "Void", destructive: true, onSelect },
        ]}
        getRowLabel={(r) => r.name}
      />,
    );
    await user.pointer({ keys: "[MouseRight]", target: screen.getByText("Invoice 42") });
    const menu = await screen.findByRole("menu", { name: "Actions for Invoice 42" });
    await expectNoAxeViolations(document.body);
    await user.click(within(menu).getByRole("menuitem", { name: "Void" }));
    expect(onSelect).toHaveBeenCalledWith(rows[1]);

    // Focus returned to the row that was right-clicked; ↑ moves, Shift+F10 opens its menu.
    const row = (name: string) => must(screen.getByText(name).closest("tr"), "row");
    await waitFor(() => expect(row("Invoice 42")).toHaveFocus());
    await user.keyboard("{ArrowUp}");
    expect(row("Invoice 41")).toHaveFocus();
    expect(row("Invoice 41")).toHaveAttribute("tabindex", "0");
    await user.keyboard("{Shift>}{F10}{/Shift}");
    await screen.findByRole("menu", { name: "Actions for Invoice 41" });
    await waitFor(() => expect(item("Open")).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(row("Invoice 41")).toHaveFocus());
  });
});

describe("EditorContextMenu", () => {
  it("format checkbox items and size radios keep the menu open", async () => {
    const user = userEvent.setup();
    const onFormatChange = vi.fn();
    render(<EditorContextMenu text={"Hello\n\nWorld"} onFormatChange={onFormatChange} />);
    const doc = screen.getByRole("article", { name: "Document" });
    await user.pointer({ keys: "[MouseRight]", target: doc });
    await screen.findByRole("menu", { name: "Editor" });
    // No selection: Cut / Copy are disabled.
    expect(item("Cut")).toHaveAttribute("aria-disabled", "true");
    const bold = screen.getByRole("menuitemcheckbox", { name: "Bold" });
    await user.click(bold);
    expect(bold).toHaveAttribute("aria-checked", "true");
    expect(onFormatChange).toHaveBeenLastCalledWith(expect.objectContaining({ bold: true }));
    await user.click(screen.getByRole("menuitemradio", { name: "Large" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(doc).toHaveClass("font-semibold", "text-lg");
    await expectNoAxeViolations(document.body);
  });
});
