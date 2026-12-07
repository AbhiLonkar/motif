import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
  type MenubarProps,
} from "./menubar";
import { AppMenubar, collectShortcuts, type AppMenu } from "./app-menubar";

function Bar(props: Partial<MenubarProps>) {
  return (
    <>
      <button type="button">Before</button>
      <Menubar aria-label="Application" {...props}>
        <MenubarMenu value="file">
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent>
            <MenubarItem>New</MenubarItem>
            <MenubarItem>Open</MenubarItem>
            <MenubarSub>
              <MenubarSubTrigger>Export</MenubarSubTrigger>
              <MenubarSubContent>
                <MenubarItem>PDF</MenubarItem>
              </MenubarSubContent>
            </MenubarSub>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu value="edit">
          <MenubarTrigger>Edit</MenubarTrigger>
          <MenubarContent>
            <MenubarItem>Undo</MenubarItem>
            <MenubarItem>Redo</MenubarItem>
          </MenubarContent>
        </MenubarMenu>
        <MenubarMenu value="view">
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent>
            <MenubarCheckboxItem defaultChecked>Sidebar</MenubarCheckboxItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>
      <button type="button">After</button>
    </>
  );
}

const top = (name: string) => screen.getByRole("menuitem", { name });
const item = (name: string) => screen.getByRole("menuitem", { name });
const menus = () => screen.queryAllByRole("menu");

describe("Menubar: roving focus", () => {
  it("is one tab stop; ← / → move (looping), Home / End jump", async () => {
    const user = userEvent.setup();
    render(<Bar />);
    expect(screen.getByRole("menubar", { name: "Application" })).toBeInTheDocument();
    await user.tab();
    await user.tab();
    expect(top("File")).toHaveFocus();
    expect(top("Edit")).toHaveAttribute("tabindex", "-1");
    await user.keyboard("{ArrowRight}");
    expect(top("Edit")).toHaveFocus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(top("File")).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(top("View")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(top("File")).toHaveFocus();
    await user.keyboard("{End}");
    expect(top("View")).toHaveFocus();
    // Tab leaves the bar.
    await user.tab();
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
    expect(menus()).toHaveLength(0);
  });

  it("RTL flips ← / →", async () => {
    const user = userEvent.setup();
    render(
      <div dir="rtl">
        <Bar dir="rtl" />
      </div>,
    );
    top("File").focus();
    await user.keyboard("{ArrowLeft}");
    expect(top("Edit")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(top("File")).toHaveFocus();
  });
});

describe("Menubar: menus", () => {
  it("triggers expose menu semantics; ↓ opens on the first item, ↑ on the last", async () => {
    const user = userEvent.setup();
    render(<Bar />);
    const file = top("File");
    expect(file).toHaveAttribute("aria-haspopup", "menu");
    expect(file).toHaveAttribute("aria-expanded", "false");
    file.focus();
    await user.keyboard("{ArrowDown}");
    await waitFor(() => expect(item("New")).toHaveFocus());
    expect(file).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(menus()).toHaveLength(0));
    expect(file).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    await waitFor(() => expect(item("Export")).toHaveFocus());
  });

  it.each([
    ["ltr", "{ArrowRight}", "{ArrowLeft}"],
    ["rtl", "{ArrowLeft}", "{ArrowRight}"],
  ] as const)("%s: while open, the arrows move to AND open the adjacent menu", async (dir, next, prev) => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <div dir={dir}>
        <Bar dir={dir} onValueChange={onValueChange} />
      </div>,
    );
    top("File").focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("New")).toHaveFocus());
    await user.keyboard(next);
    await waitFor(() => expect(item("Undo")).toHaveFocus());
    expect(menus()).toHaveLength(1);
    expect(top("Edit")).toHaveAttribute("aria-expanded", "true");
    expect(top("File")).toHaveAttribute("aria-expanded", "false");
    expect(onValueChange).toHaveBeenLastCalledWith("edit");
    await user.keyboard(prev);
    await waitFor(() => expect(item("New")).toHaveFocus());
    // Wraps from the first menu to the last.
    await user.keyboard(prev);
    await waitFor(() =>
      expect(screen.getByRole("menuitemcheckbox", { name: "Sidebar" })).toHaveFocus(),
    );
    // Esc returns focus to the bar item of the open menu.
    await user.keyboard("{Escape}");
    await waitFor(() => expect(menus()).toHaveLength(0));
    expect(top("View")).toHaveFocus();
  });

  it("→ on a submenu trigger opens the submenu; → on a plain item inside it moves to the next menu", async () => {
    const user = userEvent.setup();
    render(<Bar />);
    top("File").focus();
    await user.keyboard("{ArrowUp}");
    await waitFor(() => expect(item("Export")).toHaveFocus());
    await user.keyboard("{ArrowRight}");
    await waitFor(() => expect(item("PDF")).toHaveFocus());
    await user.keyboard("{ArrowRight}");
    await waitFor(() => expect(item("Undo")).toHaveFocus());
    expect(menus()).toHaveLength(1);
  });

  it("with a menu open from the bar item (hover-open), ← / → on the bar open the adjacent menu", async () => {
    const user = userEvent.setup();
    render(<Bar />);
    await user.click(top("File"));
    await screen.findByRole("menu");
    top("File").focus();
    await user.keyboard("{ArrowRight}");
    await waitFor(() => expect(top("Edit")).toHaveAttribute("aria-expanded", "true"));
    expect(top("Edit")).toHaveFocus();
    expect(top("File")).toHaveAttribute("aria-expanded", "false");
  });

  it("hover switches menus once one is open; a click closes it", async () => {
    const user = userEvent.setup();
    render(<Bar />);
    // Hover alone does not open.
    await user.hover(top("Edit"));
    expect(menus()).toHaveLength(0);
    await user.click(top("File"));
    await screen.findByRole("menu");
    await user.hover(top("Edit"));
    await waitFor(() => expect(top("Edit")).toHaveAttribute("aria-expanded", "true"));
    expect(top("File")).toHaveAttribute("aria-expanded", "false");
    expect(item("Undo")).toBeInTheDocument();
    // Clicking the hover-opened item keeps it open; a second click closes.
    await user.click(top("Edit"));
    expect(top("Edit")).toHaveAttribute("aria-expanded", "true");
    await user.click(top("Edit"));
    await waitFor(() => expect(menus()).toHaveLength(0));
  });

  it("Tab from inside a menu closes it and leaves the bar", async () => {
    const user = userEvent.setup();
    render(<Bar />);
    top("Edit").focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("Undo")).toHaveFocus());
    await user.keyboard("{Tab}");
    await waitFor(() => expect(menus()).toHaveLength(0));
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  });

  it("is controllable", async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [value, setValue] = React.useState<string | null>("edit");
      return (
        <>
          <span data-testid="value">{value ?? "none"}</span>
          <Bar value={value} onValueChange={setValue} />
        </>
      );
    }
    render(<Controlled />);
    expect(await screen.findByRole("menu")).toBeInTheDocument();
    expect(top("Edit")).toHaveAttribute("aria-expanded", "true");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.getByTestId("value")).toHaveTextContent("none"));
  });

  it("passes axe closed and open", async () => {
    const user = userEvent.setup();
    const { container } = render(<Bar />);
    await expectNoAxeViolations(container);
    await user.click(top("File"));
    await screen.findByRole("menu");
    await expectNoAxeViolations(document.body);
  });
});

describe("Menubar: collapsed layout", () => {
  it("renders one Menu button whose menus are submenus", async () => {
    const user = userEvent.setup();
    render(<Bar collapsed />);
    expect(screen.queryByRole("menubar")).not.toBeInTheDocument();
    const button = screen.getByRole("button", { name: "Menu" });
    expect(button).toHaveAttribute("aria-haspopup", "menu");
    button.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("File")).toHaveFocus());
    expect(item("File")).toHaveAttribute("aria-haspopup", "menu");
    await user.keyboard("{ArrowRight}");
    await waitFor(() => expect(item("New")).toHaveFocus());
    await user.keyboard("{ArrowLeft}");
    await waitFor(() => expect(item("File")).toHaveFocus());
    await user.keyboard("{ArrowDown}{ArrowRight}");
    await waitFor(() => expect(item("Undo")).toHaveFocus());
    await expectNoAxeViolations(document.body);
  });
});

describe("AppMenubar", () => {
  function App({ hotkeys = true }: { hotkeys?: boolean }) {
    const [sidebar, setSidebar] = React.useState(true);
    const [log, setLog] = React.useState<string[]>([]);
    const add = (entry: string) => setLog((l) => [...l, entry]);
    const menus: AppMenu[] = [
      {
        id: "file",
        label: "File",
        items: [
          { type: "item", id: "new", label: "New file", shortcut: "Mod+N", onSelect: () => add("new") },
          { type: "item", id: "save", label: "Save", shortcut: "Mod+S", onSelect: () => add("save") },
          { type: "separator" },
          {
            type: "submenu",
            id: "export",
            label: "Export",
            items: [{ type: "item", id: "pdf", label: "PDF", shortcut: "Mod+Shift+E", onSelect: () => add("pdf") }],
          },
        ],
      },
      {
        id: "view",
        label: "View",
        items: [
          {
            type: "checkbox",
            id: "sidebar",
            label: "Show sidebar",
            shortcut: "Mod+B",
            checked: sidebar,
            onCheckedChange: setSidebar,
          },
        ],
      },
    ];
    return (
      <>
        <AppMenubar aria-label="App" menus={menus} hotkeys={hotkeys} />
        <input aria-label="Notes" />
        <output data-testid="log">{log.join(",")}</output>
        <output data-testid="sidebar">{String(sidebar)}</output>
      </>
    );
  }

  it("shortcuts work with the menu closed (and not while typing)", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.keyboard("{Control>}s{/Control}");
    expect(screen.getByTestId("log")).toHaveTextContent("save");
    await user.keyboard("{Control>}{Shift>}e{/Shift}{/Control}");
    expect(screen.getByTestId("log")).toHaveTextContent("save,pdf");
    await user.keyboard("{Control>}b{/Control}");
    expect(screen.getByTestId("sidebar")).toHaveTextContent("false");
    await user.click(screen.getByRole("textbox", { name: "Notes" }));
    await user.keyboard("{Control>}s{/Control}");
    expect(screen.getByTestId("log")).toHaveTextContent(/^save,pdf$/);
  });

  it("shows hints as aria-keyshortcuts and checkbox state; no bindings without `hotkeys`", async () => {
    const user = userEvent.setup();
    render(<App hotkeys={false} />);
    await user.keyboard("{Control>}s{/Control}");
    expect(screen.getByTestId("log")).toHaveTextContent("");
    await user.click(top("File"));
    expect(await screen.findByRole("menuitem", { name: "Save" })).toHaveAttribute(
      "aria-keyshortcuts",
      "Control+S",
    );
    await user.click(top("View"));
    const sidebar = await screen.findByRole("menuitemcheckbox", { name: "Show sidebar" });
    expect(sidebar).toHaveAttribute("aria-checked", "true");
    await user.click(sidebar);
    expect(screen.getByTestId("sidebar")).toHaveTextContent("false");
  });

  it("collectShortcuts flattens submenus and skips disabled entries", () => {
    const onSelect = vi.fn();
    const shortcuts = collectShortcuts([
      { type: "item", id: "a", label: "A", shortcut: "Mod+A", onSelect },
      { type: "item", id: "b", label: "B", onSelect },
      { type: "separator" },
      {
        type: "submenu",
        id: "s",
        label: "S",
        items: [{ type: "item", id: "c", label: "C", shortcut: "Mod+C", onSelect }],
      },
      {
        type: "submenu",
        id: "d",
        label: "D",
        disabled: true,
        items: [{ type: "item", id: "e", label: "E", shortcut: "Mod+E", onSelect }],
      },
    ]);
    expect(shortcuts.map((s) => s.shortcut)).toEqual(["Mod+A", "Mod+C"]);
    must(shortcuts[1]).onSelect();
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});
