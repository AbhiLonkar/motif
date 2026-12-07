import * as React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Pencil } from "lucide-react";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { ConfirmProvider, useConfirm } from "@/registry/ui/alert-dialog";
import {
  AccountDropdownMenu,
  ActionsDropdownMenu,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuGroup,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  FilterDropdownMenu,
  type MenuAction,
} from "./index";

const item = (name: string) => screen.getByRole("menuitem", { name });

describe("DropdownMenu", () => {
  it("trigger ARIA reflects state and points at the menu", async () => {
    const user = userEvent.setup();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Options</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>One</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const trigger = screen.getByRole("button", { name: "Options" });
    expect(trigger).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).not.toHaveAttribute("aria-controls");
    expect(trigger).toHaveAttribute("data-slot", "dropdown-menu-trigger");
    await user.click(trigger);
    const menu = await screen.findByRole("menu", { name: "Options" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute("aria-controls", menu.id);
    expect(menu).toHaveAttribute("data-slot", "dropdown-menu-content");
    expect(item("One")).toHaveAttribute("data-slot", "dropdown-menu-item");
  });

  it("link items render a real <a href role=menuitem>; render supports router links", async () => {
    const user = userEvent.setup();
    const onNavigate = vi.fn();
    function RouterLink({ to, ...props }: React.ComponentProps<"a"> & { to: string }) {
      return (
        <a
          {...props}
          href={to}
          data-router=""
          onClick={(event) => {
            props.onClick?.(event);
            event.preventDefault();
            onNavigate(to);
          }}
        />
      );
    }
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Go</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem href="/docs">Docs</DropdownMenuItem>
          <DropdownMenuItem
            render={({ ref, ...props }) => (
              <RouterLink {...props} ref={ref as React.Ref<HTMLAnchorElement>} to="/settings" />
            )}
          >
            Settings
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    await user.click(screen.getByRole("button", { name: "Go" }));
    const docs = await screen.findByRole("menuitem", { name: "Docs" });
    expect(docs.tagName).toBe("A");
    expect(docs).toHaveAttribute("href", "/docs");
    const settings = item("Settings");
    expect(settings.tagName).toBe("A");
    expect(settings).toHaveAttribute("data-router");
    expect(settings).toHaveAttribute("tabindex", "-1");
    settings.focus();
    await user.keyboard(" ");
    expect(onNavigate).toHaveBeenCalledWith("/settings");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });

  it("shortcuts become aria-keyshortcuts and stay out of the accessible name", async () => {
    const user = userEvent.setup();
    render(
      <DropdownMenu>
        <DropdownMenuTrigger>Edit</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem shortcut="Mod+S" icon={<Pencil />} description="Write to disk">
            Save
          </DropdownMenuItem>
          <DropdownMenuItem>
            Print
            <DropdownMenuShortcut keys="Mod+P" />
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const save = await screen.findByRole("menuitem", { name: "Save" });
    expect(save).toHaveAttribute("aria-keyshortcuts", "Control+S");
    expect(save).toHaveAccessibleDescription("Write to disk");
    const print = screen.getByRole("menuitem", { name: "Print" });
    await waitFor(() => expect(print).toHaveAttribute("aria-keyshortcuts", "Control+P"));
    await expectNoAxeViolations(document.body);
  });
});

function ActionsHarness({ onDelete, onRename }: { onDelete: () => void; onRename: () => void }) {
  const confirm = useConfirm();
  const actions: MenuAction[] = [
    { id: "rename", label: "Rename", onSelect: onRename },
    {
      id: "delete",
      label: "Delete",
      destructive: true,
      confirm: { title: "Delete project?", confirmLabel: "Delete" },
      onSelect: onDelete,
    },
  ];
  return <ActionsDropdownMenu actions={actions} confirm={confirm} />;
}

describe("ActionsDropdownMenu", () => {
  it("destructive item → alert dialog → focus returns to the ⋯ trigger (confirm and cancel)", async () => {
    const user = userEvent.setup();
    const onDelete = vi.fn();
    const onRename = vi.fn();
    render(
      <ConfirmProvider>
        <ActionsHarness onDelete={onDelete} onRename={onRename} />
      </ConfirmProvider>,
    );
    const trigger = screen.getByRole("button", { name: "More actions" });

    for (const choice of ["Cancel", "Delete"] as const) {
      trigger.focus();
      await user.keyboard("{Enter}");
      await waitFor(() => expect(item("Rename")).toHaveFocus());
      const del = item("Delete…");
      expect(del).toHaveAttribute("data-variant", "destructive");
      await user.keyboard("{End}{Enter}");
      const dialog = await screen.findByRole("alertdialog", { name: "Delete project?" });
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
      await user.click(within(dialog).getByRole("button", { name: choice }));
      await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
      await waitFor(() => expect(trigger).toHaveFocus());
    }
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onRename).not.toHaveBeenCalled();
  });

  it("passes axe", async () => {
    const user = userEvent.setup();
    render(
      <ConfirmProvider>
        <ActionsHarness onDelete={() => {}} onRename={() => {}} />
      </ConfirmProvider>,
    );
    await user.click(screen.getByRole("button", { name: "More actions" }));
    await screen.findByRole("menu");
    await expectNoAxeViolations(document.body);
  });
});

describe("FilterDropdownMenu", () => {
  const options = Array.from({ length: 9 }, (_, i) => ({
    value: `s${i}`,
    label: i === 0 ? "Open" : i === 1 ? "Closed" : `Status ${i}`,
    count: i,
  }));

  it("filters, keeps the menu open on toggles, counts and clears", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<FilterDropdownMenu label="Status" options={options} onValueChange={onValueChange} />);
    const trigger = screen.getByRole("button", { name: /Status/ });
    trigger.focus();
    await user.keyboard("{Enter}");
    const search = await screen.findByRole("searchbox", { name: "Filter status options" });
    await waitFor(() => expect(search).toHaveFocus());
    await user.keyboard("clo");
    expect(screen.getAllByRole("menuitemcheckbox")).toHaveLength(1);
    await user.keyboard("{ArrowDown} ");
    expect(onValueChange).toHaveBeenLastCalledWith(["s1"]);
    const closed = screen.getByRole("menuitemcheckbox", { name: /^Closed/ });
    expect(closed).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(trigger).toHaveAccessibleName(/^Status\s*, 1 selected$/);

    await user.keyboard("{ArrowUp}{Control>}a{/Control}{Backspace}");
    await user.click(screen.getByRole("menuitemcheckbox", { name: /^Open/ }));
    expect(onValueChange).toHaveBeenLastCalledWith(["s0", "s1"]);
    await user.click(screen.getByRole("menuitem", { name: "Clear filters" }));
    expect(onValueChange).toHaveBeenLastCalledWith([]);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
  });
});

describe("AccountDropdownMenu", () => {
  it("names the account group with the header and signs out", async () => {
    const user = userEvent.setup();
    const onSignOut = vi.fn();
    render(
      <AccountDropdownMenu
        user={{ name: "Ada Lovelace", email: "ada@example.com" }}
        onSignOut={onSignOut}
      >
        <DropdownMenuItem>Profile</DropdownMenuItem>
      </AccountDropdownMenu>,
    );
    const trigger = screen.getByRole("button", { name: "Account menu for Ada Lovelace" });
    expect(trigger).toHaveTextContent("AL");
    await user.click(trigger);
    const group = await screen.findByRole("group", { name: /Ada Lovelace/ });
    expect(group).toHaveAccessibleName(expect.stringContaining("ada@example.com"));
    expect(within(group).getByRole("menuitem", { name: "Profile" })).toBeInTheDocument();
    await expectNoAxeViolations(document.body);
    await user.click(item("Sign out"));
    expect(onSignOut).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });
});

describe("mobile sheet presentation", () => {
  afterEach(() => vi.restoreAllMocks());

  it("below 640px renders a modal sheet; submenus expand inline as groups", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({
          matches: query.includes("max-width: 639px"),
          media: query,
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
          dispatchEvent: () => false,
        }) as MediaQueryList,
    );
    const user = userEvent.setup();
    render(
      <>
        <DropdownMenu mobile="sheet">
          <DropdownMenuTrigger>Sort</DropdownMenuTrigger>
          <DropdownMenuContent sheetTitle="Sort by">
            <DropdownMenuItem>Name</DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Date</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem>Created</DropdownMenuItem>
                <DropdownMenuItem>Modified</DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          </DropdownMenuContent>
        </DropdownMenu>
        <button type="button">Elsewhere</button>
      </>,
    );
    const trigger = screen.getByRole("button", { name: "Sort" });
    trigger.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("Name")).toHaveFocus());
    expect(document.querySelector('[data-slot="menu-sheet"]')).toBeInTheDocument();
    // The background is inert while the sheet is open.
    expect(must(screen.getByText("Elsewhere", { selector: "button" }).parentElement)).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await user.keyboard("{ArrowDown}");
    const date = item("Date");
    expect(date).toHaveFocus();
    expect(date).not.toHaveAttribute("aria-haspopup");
    expect(date).toHaveAttribute("aria-expanded", "false");
    await user.keyboard("{ArrowRight}");
    const group = await screen.findByRole("group", { name: "Date" });
    await waitFor(() => expect(within(group).getByRole("menuitem", { name: "Created" })).toHaveFocus());
    expect(screen.getAllByRole("menu")).toHaveLength(1);
    await user.keyboard("{ArrowLeft}");
    await waitFor(() => expect(date).toHaveFocus());
    expect(screen.queryByRole("group", { name: "Date" })).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});

describe("pressDragRelease", () => {
  it("opens on press; releasing over an item after moving selects; the opening release is ignored", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <DropdownMenu pressDragRelease>
        <DropdownMenuTrigger>File</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Recent</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => onSelect("a")}>Alpha</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onSelect("b")}>Beta</DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const trigger = screen.getByRole("button", { name: "File" });
    await user.pointer({ keys: "[MouseLeft>]", target: trigger, coords: { clientX: 5, clientY: 5 } });
    const beta = await screen.findByRole("menuitem", { name: "Beta" });
    // Release without moving: ignored.
    await user.pointer({ keys: "[/MouseLeft]", target: beta, coords: { clientX: 5, clientY: 5 } });
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole("menu")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    await user.pointer({ keys: "[MouseLeft>]", target: trigger, coords: { clientX: 5, clientY: 5 } });
    const beta2 = await screen.findByRole("menuitem", { name: "Beta" });
    await user.pointer({ target: beta2, coords: { clientX: 20, clientY: 60 } });
    await user.pointer({ keys: "[/MouseLeft]", target: beta2, coords: { clientX: 20, clientY: 60 } });
    expect(onSelect).toHaveBeenCalledWith("b");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });
});
