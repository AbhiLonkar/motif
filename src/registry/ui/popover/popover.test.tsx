import * as React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { createVirtualAnchor } from "@/lib/floating";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/registry/ui/dialog/dialog";
import {
  Popover,
  PopoverAnchor,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
  type PopoverProps,
} from "./popover";
import { RenamePopover } from "./form-popover";
import { PickerPopover } from "./picker-popover";
import { SharePopover } from "./share-popover";

function Basic(props: PopoverProps) {
  return (
    <>
      <button>before</button>
      <Popover {...props}>
        <PopoverTrigger>Settings</PopoverTrigger>
        <PopoverContent>
          <PopoverTitle>Dimensions</PopoverTitle>
          <PopoverDescription>Set the layer size.</PopoverDescription>
          <input aria-label="Width" />
          <input aria-label="Height" />
          <PopoverClose>Done</PopoverClose>
        </PopoverContent>
      </Popover>
      <button>after</button>
    </>
  );
}

const trigger = () => screen.getByRole("button", { name: "Settings" });
// The panel is `visibility: hidden` until floating-ui positions it (async): query hidden too.
const dialog = () => screen.getByRole("dialog", { hidden: true });
const queryDialog = () => screen.queryByRole("dialog", { hidden: true });

describe("Popover", () => {
  it("wires the trigger ARIA and names the dialog", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    expect(trigger()).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).not.toHaveAttribute("aria-controls");
    await user.click(trigger());
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(trigger()).toHaveAttribute("aria-controls", dialog().id);
    expect(dialog()).toHaveAccessibleName("Dimensions");
    expect(dialog()).toHaveAccessibleDescription("Set the layer size.");
    expect(dialog()).not.toHaveAttribute("aria-modal");
  });

  it("moves focus in on open; Escape closes and returns focus", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.click(trigger());
    await waitFor(() => expect(screen.getByLabelText("Width")).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(queryDialog()).not.toBeInTheDocument());
    expect(trigger()).toHaveFocus();
  });

  it("initialFocus={false} leaves focus on the trigger; Enter/Space toggle", async () => {
    const user = userEvent.setup();
    render(
      <Popover>
        <PopoverTrigger>Settings</PopoverTrigger>
        <PopoverContent initialFocus={false}>
          <input aria-label="Width" />
        </PopoverContent>
      </Popover>,
    );
    await user.tab();
    await user.keyboard("{Enter}");
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(trigger()).toHaveFocus();
    await user.keyboard(" ");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("Tab out of the last control closes it and continues after the trigger", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.click(trigger());
    await waitFor(() => expect(screen.getByLabelText("Width")).toHaveFocus());
    await user.tab();
    await user.tab();
    expect(screen.getByRole("button", { name: "Done", hidden: true })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("Shift+Tab from the first control closes it and returns to the trigger", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.click(trigger());
    await waitFor(() => expect(screen.getByLabelText("Width")).toHaveFocus());
    await user.tab({ shift: true });
    expect(trigger()).toHaveFocus();
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("modal traps focus and marks aria-modal", async () => {
    const user = userEvent.setup();
    render(<Basic modal />);
    await user.click(trigger());
    await waitFor(() => expect(screen.getByLabelText("Width")).toHaveFocus());
    expect(dialog()).toHaveAttribute("aria-modal", "true");
    await user.tab();
    await user.tab();
    await user.tab();
    expect(screen.getByLabelText("Width")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Settings", hidden: true })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("closes on outside press, trigger toggle and PopoverClose", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Basic onOpenChange={onOpenChange} />);
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: "after" }));
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger());
    await user.click(trigger());
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger());
    await user.click(screen.getByRole("button", { name: "Done", hidden: true }));
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(onOpenChange.mock.calls.map((c) => c[0])).toEqual([
      true,
      false,
      true,
      false,
      true,
      false,
    ]);
  });

  it("controlled: onOpenChange fires and the prop wins", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender } = render(<Basic open={false} onOpenChange={onOpenChange} />);
    await user.click(trigger());
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(queryDialog()).not.toBeInTheDocument();
    rerender(<Basic open onOpenChange={onOpenChange} />);
    expect(dialog()).toBeInTheDocument();
  });

  it("Escape inside a dialog closes only the popover", async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger>Open dialog</DialogTrigger>
        <DialogContent>
          <DialogTitle>Edit</DialogTitle>
          <Popover>
            <PopoverTrigger>Settings</PopoverTrigger>
            <PopoverContent>
              <PopoverTitle>Dimensions</PopoverTitle>
              <input aria-label="Width" />
            </PopoverContent>
          </Popover>
        </DialogContent>
      </Dialog>,
    );
    await user.click(screen.getByRole("button", { name: "Open dialog" }));
    const outer = await screen.findByRole("dialog", { name: "Edit" });
    await user.click(within(outer).getByRole("button", { name: "Settings" }));
    await waitFor(() => expect(screen.getByLabelText("Width")).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Dimensions", hidden: true })).toBeNull(),
    );
    expect(screen.getByRole("dialog", { name: "Edit" })).toBeInTheDocument();
    expect(within(outer).getByRole("button", { name: "Settings" })).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Edit" })).toBeNull());
  });

  it("positions against PopoverAnchor or a virtual anchor", async () => {
    const user = userEvent.setup();
    const { unmount } = render(
      <Popover>
        <PopoverAnchor data-testid="anchor">row</PopoverAnchor>
        <PopoverTrigger>Settings</PopoverTrigger>
        <PopoverContent>
          <PopoverTitle>Anchored</PopoverTitle>
        </PopoverContent>
      </Popover>,
    );
    await user.click(trigger());
    await waitFor(() => expect(dialog()).toHaveAccessibleName("Anchored"));
    unmount();

    // jsdom's viewport is 0×0 (flip / shift would move the panel): give it a real size.
    const html = document.documentElement;
    Object.defineProperty(html, "clientWidth", { value: 1024, configurable: true });
    Object.defineProperty(html, "clientHeight", { value: 768, configurable: true });
    const rect = vi.fn(() => createVirtualAnchor({ x: 40, y: 50 }).getBoundingClientRect());
    render(
      <Popover defaultOpen anchor={{ getBoundingClientRect: rect }}>
        <PopoverContent>
          <PopoverTitle>At pointer</PopoverTitle>
        </PopoverContent>
      </Popover>,
    );
    // floating-ui measured the virtual rect and positioned the panel (it is visible now).
    await waitFor(() => expect(dialog()).toHaveAccessibleName("At pointer"));
    expect(rect).toHaveBeenCalled();
    const panel = must(dialog().closest<HTMLElement>("[data-slot=floating-panel]"));
    // Below the 0×0 point at (40, 50), 8px offset (jsdom: the panel itself measures 0×0).
    expect(panel.style.transform).toBe("translate(40px, 58px)");
    Reflect.deleteProperty(html, "clientWidth");
    Reflect.deleteProperty(html, "clientHeight");
  });

  it("has no axe violations (closed and open)", async () => {
    const user = userEvent.setup();
    const { container } = render(<Basic />);
    await expectNoAxeViolations(container);
    await user.click(trigger());
    await expectNoAxeViolations(document.body);
  });
});

describe("Popover variants", () => {
  it("RenamePopover validates, saves async and closes", async () => {
    const user = userEvent.setup();
    const onRename = vi.fn(async () => {});
    render(<RenamePopover value="Draft" onRename={onRename} />);
    await user.click(screen.getByRole("button", { name: "Rename" }));
    const input = await screen.findByLabelText("Name");
    await waitFor(() => expect(input).toHaveFocus());
    await user.clear(input);
    await user.keyboard("{Enter}");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Enter a name.");
    expect(onRename).not.toHaveBeenCalled();
    await user.type(input, "Final");
    expect(input).not.toHaveAttribute("aria-invalid");
    await user.keyboard("{Enter}");
    expect(onRename).toHaveBeenCalledWith("Final");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Rename" })).toHaveAttribute(
        "aria-expanded",
        "false",
      ),
    );
  });

  it("RenamePopover shows a returned server error and stays open", async () => {
    const user = userEvent.setup();
    render(<RenamePopover value="a" onRename={() => Promise.resolve("Name taken")} />);
    await user.click(screen.getByRole("button", { name: "Rename" }));
    await user.keyboard("{Enter}");
    expect(await screen.findByText("Name taken")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Rename" })).toHaveAttribute("aria-expanded", "true");
  });

  it("PickerPopover: one tab stop, arrows move, Enter picks and closes", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <PickerPopover
        title="Colour"
        defaultValue="b"
        onValueChange={onValueChange}
        options={[
          { value: "a", label: "Red" },
          { value: "b", label: "Green" },
          { value: "c", label: "Blue", disabled: true },
          { value: "d", label: "Violet" },
        ]}
      >
        Pick
      </PickerPopover>,
    );
    await user.click(screen.getByRole("button", { name: "Pick" }));
    const group = await screen.findByRole("radiogroup", { name: "Colour", hidden: true });
    const radios = within(group).getAllByRole("radio", { hidden: true });
    expect(radios.filter((r) => r.tabIndex === 0)).toHaveLength(1);
    await waitFor(() =>
      expect(within(group).getByRole("radio", { name: "Green", hidden: true })).toHaveFocus(),
    );
    await user.keyboard("{ArrowRight}");
    expect(within(group).getByRole("radio", { name: "Violet", hidden: true })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onValueChange).toHaveBeenCalledWith("d");
    await waitFor(() => expect(screen.getByRole("button", { name: "Pick" })).toHaveFocus());
  });

  it("SharePopover copies and announces politely; falls back when refused", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const onCopied = vi.fn();
    render(<SharePopover url="https://example.com/x" onCopied={onCopied} />);
    await user.click(screen.getByRole("button", { name: "Share" }));
    await user.click(await screen.findByRole("button", { name: "Copy link", hidden: true }));
    expect(writeText).toHaveBeenCalledWith("https://example.com/x");
    const status = screen.getByRole("status", { hidden: true });
    await waitFor(() => expect(status).toHaveTextContent("Copied"));
    expect(onCopied).toHaveBeenCalledWith("https://example.com/x");

    writeText.mockImplementationOnce(() => Promise.reject(new Error("denied")));
    await user.click(screen.getByRole("button", { name: "Copy link", hidden: true }));
    await waitFor(() => expect(status).toHaveTextContent(/to copy/));
    expect(must(screen.getByLabelText("Link"))).toHaveFocus();
  });
});
