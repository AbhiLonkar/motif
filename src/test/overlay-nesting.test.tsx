import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { must } from "@/test/must";
import { getScrollLockCount } from "@/registry/lib/overlay";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/registry/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/registry/ui/alert-dialog";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/registry/ui/sheet";
import { Select } from "@/registry/ui/select";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/registry/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/registry/ui/tooltip";

/*
 * Cross-family nesting: every overlay registers on the one layer stack, so Escape and outside
 * presses close exactly one layer, from the top, and focus returns step by step.
 * Lower layers are `inert` + `aria-hidden` while a modal is above them, so presence checks use
 * `hidden: true`.
 */

const isDialogOpen = (name: string) =>
  screen.queryByRole("dialog", { name, hidden: true }) !== null;

const PRIORITIES = [
  { value: "low", label: "Low" },
  { value: "high", label: "High" },
];

function DialogStack() {
  const [priority, setPriority] = React.useState<string | null>(null);
  return (
    <Dialog>
      <DialogTrigger>Edit task</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit task</DialogTitle>
          <DialogDescription>Layer 1</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Select
            items={PRIORITIES}
            getLabel={(p) => p.label}
            getValue={(p) => p.value}
            value={priority}
            onValueChange={setPriority}
            placeholder="Pick a priority"
            triggerProps={{ "aria-label": "Priority" }}
          />
          <Popover>
            <PopoverTrigger>Assignee</PopoverTrigger>
            <PopoverContent>
              <PopoverTitle>Ada Lovelace</PopoverTitle>
              <Tooltip>
                <TooltipTrigger>Workload</TooltipTrigger>
                <TooltipContent>3 open tasks</TooltipContent>
              </Tooltip>
            </PopoverContent>
          </Popover>
          <button type="button">Plain button</button>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}

describe("Dialog → Select → Popover → Tooltip", () => {
  it("Escape closes one layer at a time from the top; focus returns at each step", async () => {
    const user = userEvent.setup();
    render(<DialogStack />);
    const openDialog = screen.getByRole("button", { name: "Edit task" });

    await user.click(openDialog);
    expect(screen.getByRole("dialog", { name: "Edit task" })).toBeInTheDocument();
    expect(getScrollLockCount()).toBe(1);

    // Layer 2: the select. Esc closes only the listbox.
    const combobox = screen.getByRole("combobox", { name: "Priority" });
    await user.click(combobox);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(isDialogOpen("Edit task")).toBe(true);
    expect(combobox).toHaveFocus();

    // Picking an option closes only the listbox too.
    await user.click(combobox);
    await user.click(screen.getByRole("option", { name: "High" }));
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    expect(combobox).toHaveTextContent("High");
    expect(isDialogOpen("Edit task")).toBe(true);

    // Layer 3: the popover (focus moves into it, past the dialog's focus trap).
    const assignee = screen.getByRole("button", { name: "Assignee" });
    await user.click(assignee);
    await screen.findByRole("dialog", { name: "Ada Lovelace" });
    const workload = screen.getByRole("button", { name: "Workload" });
    await waitFor(() => expect(workload).toHaveFocus());

    // Layer 4: the tooltip, opened by keyboard-style focus.
    await waitFor(() => expect(workload).not.toHaveAttribute("data-state", "closed"));

    await user.keyboard("{Escape}");
    await waitFor(() => expect(workload).toHaveAttribute("data-state", "closed"));
    expect(isDialogOpen("Ada Lovelace")).toBe(true);
    expect(workload).toHaveFocus();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(isDialogOpen("Ada Lovelace")).toBe(false));
    expect(isDialogOpen("Edit task")).toBe(true);
    await waitFor(() => expect(assignee).toHaveFocus());

    await user.keyboard("{Escape}");
    await waitFor(() => expect(isDialogOpen("Edit task")).toBe(false));
    await waitFor(() => expect(openDialog).toHaveFocus());
    expect(getScrollLockCount()).toBe(0);
  });

  it("a press inside the dialog but outside the popover closes only the popover", async () => {
    const user = userEvent.setup();
    render(<DialogStack />);
    await user.click(screen.getByRole("button", { name: "Edit task" }));
    await user.click(screen.getByRole("button", { name: "Assignee" }));
    await screen.findByRole("dialog", { name: "Ada Lovelace" });

    await user.click(screen.getByRole("button", { name: "Plain button" }));
    await waitFor(() => expect(isDialogOpen("Ada Lovelace")).toBe(false));
    expect(isDialogOpen("Edit task")).toBe(true);
    expect(getScrollLockCount()).toBe(1);
  });
});

function SheetStack() {
  return (
    <Sheet>
      <SheetTrigger>Open sheet</SheetTrigger>
      <SheetContent side="end">
        <SheetHeader>
          <SheetTitle>Project</SheetTitle>
          <SheetDescription>Layer 1</SheetDescription>
        </SheetHeader>
        <SheetBody>
          <Dialog>
            <DialogTrigger>Edit item</DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Edit item</DialogTitle>
                <DialogDescription>Layer 2</DialogDescription>
              </DialogHeader>
              <DialogBody>
                <AlertDialog>
                  <AlertDialogTrigger>Delete…</AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this item?</AlertDialogTitle>
                      <AlertDialogDescription>Layer 3</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </DialogBody>
            </DialogContent>
          </Dialog>
        </SheetBody>
      </SheetContent>
    </Sheet>
  );
}

describe("Sheet → Dialog → AlertDialog", () => {
  async function openAll(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    await user.click(await screen.findByRole("button", { name: "Edit item" }));
    await user.click(await screen.findByRole("button", { name: "Delete…" }));
    await screen.findByRole("alertdialog", { name: "Delete this item?" });
  }

  const alertOpen = () =>
    screen.queryByRole("alertdialog", { name: "Delete this item?", hidden: true }) !== null;

  it("Escape closes one layer at a time with focus return; one shared scroll lock", async () => {
    const user = userEvent.setup();
    render(<SheetStack />);
    await openAll(user);
    expect(isDialogOpen("Project")).toBe(true);
    expect(isDialogOpen("Edit item")).toBe(true);
    expect(getScrollLockCount()).toBe(3);

    // Only the top layer is exposed to assistive tech.
    expect(screen.queryByRole("dialog", { name: "Edit item" })).not.toBeInTheDocument();
    expect(screen.getByRole("alertdialog", { name: "Delete this item?" })).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(alertOpen()).toBe(false));
    expect(isDialogOpen("Edit item")).toBe(true);
    expect(isDialogOpen("Project")).toBe(true);
    await waitFor(() => expect(screen.getByRole("button", { name: "Delete…" })).toHaveFocus());

    await user.keyboard("{Escape}");
    await waitFor(() => expect(isDialogOpen("Edit item")).toBe(false));
    expect(isDialogOpen("Project")).toBe(true);
    await waitFor(() => expect(screen.getByRole("button", { name: "Edit item" })).toHaveFocus());

    await user.keyboard("{Escape}");
    await waitFor(() => expect(isDialogOpen("Project")).toBe(false));
    await waitFor(() => expect(screen.getByRole("button", { name: "Open sheet" })).toHaveFocus());
    expect(getScrollLockCount()).toBe(0);
  });

  it("an outside press while the alert is open closes nothing", async () => {
    const user = userEvent.setup();
    render(<SheetStack />);
    await openAll(user);
    const overlay = must(
      document.querySelector('[data-slot="alert-dialog-overlay"]'),
      "alert overlay",
    );
    await user.pointer({ keys: "[MouseLeft]", target: overlay });
    expect(alertOpen()).toBe(true);
    expect(isDialogOpen("Edit item")).toBe(true);
    expect(isDialogOpen("Project")).toBe(true);
  });
});
