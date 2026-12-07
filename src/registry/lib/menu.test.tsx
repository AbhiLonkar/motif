import * as React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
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
  MenuAsync,
  MenuCheckboxItem,
  MenuContent,
  MenuEmpty,
  MenuGroup,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuRoot,
  MenuSearch,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
  findTypeaheadMatch,
  matchesMenuQuery,
  type MenuRootProps,
} from "./menu";

function Basic({
  onSelect = () => {},
  rootProps,
  disabledCopy = false,
}: {
  onSelect?: (value: string) => void;
  rootProps?: Partial<MenuRootProps>;
  disabledCopy?: boolean;
}) {
  return (
    <>
      <button type="button">Before</button>
      <MenuRoot {...rootProps}>
        <MenuTrigger>Edit</MenuTrigger>
        <MenuContent>
          <MenuItem onSelect={() => onSelect("undo")}>Undo</MenuItem>
          <MenuItem onSelect={() => onSelect("cut")}>Cut</MenuItem>
          <MenuItem disabled={disabledCopy} onSelect={() => onSelect("copy")}>
            Copy
          </MenuItem>
          <MenuItem onSelect={() => onSelect("paste")}>Paste</MenuItem>
          <MenuSeparator />
          <MenuItem onSelect={() => onSelect("cat")}>Cat</MenuItem>
          <MenuItem onSelect={() => onSelect("car")}>Car</MenuItem>
        </MenuContent>
      </MenuRoot>
      <button type="button">After</button>
    </>
  );
}

const trigger = () => screen.getByRole("button", { name: "Edit" });
const item = (name: string) => screen.getByRole("menuitem", { name });

describe("menu engine: opening", () => {
  it("Enter / Space / ArrowDown focus the first item, ArrowUp the last", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    for (const key of ["{Enter}", " ", "{ArrowDown}"]) {
      trigger().focus();
      await user.keyboard(key);
      await waitFor(() => expect(item("Undo")).toHaveFocus());
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
      expect(trigger()).toHaveFocus();
    }
    trigger().focus();
    await user.keyboard("{ArrowUp}");
    await waitFor(() => expect(item("Car")).toHaveFocus());
  });

  it("a pointer click opens with focus on the menu container", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.click(trigger());
    const menu = await screen.findByRole("menu");
    await waitFor(() => expect(menu).toHaveFocus());
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(trigger()).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger()).toHaveAttribute("aria-controls", menu.id);
    expect(menu).toHaveAttribute("aria-labelledby", trigger().id);
    // ArrowDown from the container goes to the first item.
    await user.keyboard("{ArrowDown}");
    expect(item("Undo")).toHaveFocus();
  });

  it("clicking the trigger again closes it", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.click(trigger());
    await screen.findByRole("menu");
    await user.click(trigger());
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });
});

describe("menu engine: keyboard map", () => {
  it("arrows move (looping), Home / End jump", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    trigger().focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("Undo")).toHaveFocus());
    await user.keyboard("{ArrowDown}");
    expect(item("Cut")).toHaveFocus();
    await user.keyboard("{ArrowUp}{ArrowUp}");
    expect(item("Car")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(item("Undo")).toHaveFocus();
    await user.keyboard("{End}");
    expect(item("Car")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(item("Undo")).toHaveFocus();
  });

  it("loop={false} stops at the ends", async () => {
    const user = userEvent.setup();
    render(<Basic rootProps={{ loop: false }} />);
    trigger().focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("Undo")).toHaveFocus());
    await user.keyboard("{ArrowUp}");
    expect(item("Undo")).toHaveFocus();
    await user.keyboard("{End}{ArrowDown}");
    expect(item("Car")).toHaveFocus();
  });

  it("typeahead: repeated letters cycle, several letters search", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    trigger().focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("Undo")).toHaveFocus());
    await user.keyboard("c");
    expect(item("Cut")).toHaveFocus();
    await user.keyboard("c");
    expect(item("Copy")).toHaveFocus();
    await user.keyboard("c");
    expect(item("Cat")).toHaveFocus();
    await new Promise((r) => setTimeout(r, 600));
    await user.keyboard("car");
    expect(item("Car")).toHaveFocus();
  });

  it("Enter and Space activate and close; focus returns to the trigger", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Basic onSelect={onSelect} />);
    trigger().focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("Undo")).toHaveFocus());
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenLastCalledWith("cut");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(trigger()).toHaveFocus();

    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("Undo")).toHaveFocus());
    await user.keyboard(" ");
    expect(onSelect).toHaveBeenLastCalledWith("undo");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it("Tab closes the menu and moves on in the page's tab order; Shift+Tab returns to the trigger", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    trigger().focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("Undo")).toHaveFocus());
    await user.keyboard("{Tab}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();

    trigger().focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("Undo")).toHaveFocus());
    await user.keyboard("{Shift>}{Tab}{/Shift}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(trigger()).toHaveFocus();
  });

  it("disabled items are focusable, announced and never activate", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<Basic onSelect={onSelect} disabledCopy />);
    trigger().focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("Undo")).toHaveFocus());
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(item("Copy")).toHaveFocus();
    expect(item("Copy")).toHaveAttribute("aria-disabled", "true");
    await user.keyboard("{Enter} ");
    await user.click(item("Copy"));
    expect(onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  it("an outside press closes it without moving focus to the trigger", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Basic rootProps={{ onOpenChange }} />);
    await user.click(trigger());
    await screen.findByRole("menu");
    await user.click(screen.getByRole("button", { name: "After" }));
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(onOpenChange).toHaveBeenLastCalledWith(false, "outside-press");
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  });

  it("passes axe while open", async () => {
    const user = userEvent.setup();
    render(<Basic disabledCopy />);
    await user.click(trigger());
    await screen.findByRole("menu");
    await expectNoAxeViolations(document.body);
  });
});

function Nested({ dir }: { dir?: "ltr" | "rtl" }) {
  return (
    <div dir={dir}>
      <MenuRoot dir={dir}>
        <MenuTrigger>File</MenuTrigger>
        <MenuContent>
          <MenuItem>New</MenuItem>
          <MenuSub>
            <MenuSubTrigger>Share</MenuSubTrigger>
            <MenuSubContent>
              <MenuItem>Email</MenuItem>
              <MenuSub>
                <MenuSubTrigger>Social</MenuSubTrigger>
                <MenuSubContent>
                  <MenuItem>Mastodon</MenuItem>
                </MenuSubContent>
              </MenuSub>
            </MenuSubContent>
          </MenuSub>
          <MenuItem>Close</MenuItem>
        </MenuContent>
      </MenuRoot>
    </div>
  );
}

describe("menu engine: submenus", () => {
  it.each([
    ["ltr", "{ArrowRight}", "{ArrowLeft}"],
    ["rtl", "{ArrowLeft}", "{ArrowRight}"],
  ] as const)("%s: open with %s, close with %s back to the parent item", async (dir, open, close) => {
    const user = userEvent.setup();
    render(<Nested dir={dir} />);
    screen.getByRole("button", { name: "File" }).focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("New")).toHaveFocus());
    await user.keyboard("{ArrowDown}");
    const share = item("Share");
    expect(share).toHaveFocus();
    expect(share).toHaveAttribute("aria-haspopup", "menu");
    expect(share).toHaveAttribute("aria-expanded", "false");
    await user.keyboard(open);
    await waitFor(() => expect(item("Email")).toHaveFocus());
    expect(share).toHaveAttribute("aria-expanded", "true");
    expect(share).toHaveAttribute("aria-controls", item("Email").closest('[role="menu"]')?.id);
    // Third level.
    await user.keyboard(`{ArrowDown}${open}`);
    await waitFor(() => expect(item("Mastodon")).toHaveFocus());
    await user.keyboard(close);
    await waitFor(() => expect(item("Social")).toHaveFocus());
    expect(screen.queryByRole("menuitem", { name: "Mastodon" })).not.toBeInTheDocument();
    await user.keyboard(close);
    await waitFor(() => expect(share).toHaveFocus());
    expect(screen.queryByRole("menuitem", { name: "Email" })).not.toBeInTheDocument();
    // The root menu is still open.
    expect(item("New")).toBeInTheDocument();
  });

  it("Escape closes one level at a time; Tab closes the whole tree", async () => {
    const user = userEvent.setup();
    render(<Nested />);
    const file = screen.getByRole("button", { name: "File" });
    file.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("New")).toHaveFocus());
    await user.keyboard("{ArrowDown}{Enter}");
    await waitFor(() => expect(item("Email")).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(item("Share")).toHaveFocus());
    expect(screen.getAllByRole("menu")).toHaveLength(1);
    await user.keyboard("{ArrowRight}");
    await waitFor(() => expect(item("Email")).toHaveFocus());
    await user.keyboard("{Tab}");
    await waitFor(() => expect(screen.queryAllByRole("menu")).toHaveLength(0));
  });

  it("hover opens a submenu after a delay and moving to a sibling closes it", async () => {
    const user = userEvent.setup();
    render(<Nested />);
    await user.click(screen.getByRole("button", { name: "File" }));
    await screen.findByRole("menu");
    await user.hover(item("Share"));
    expect(item("Share")).toHaveFocus();
    await waitFor(() => expect(item("Email")).toBeInTheDocument());
    // Focus stays in the parent for a hover open.
    expect(item("Share")).toHaveFocus();
    await user.hover(item("Close"));
    await waitFor(() =>
      expect(screen.queryByRole("menuitem", { name: "Email" })).not.toBeInTheDocument(),
    );
    expect(item("Close")).toHaveFocus();
  });
});

describe("menu engine: checkbox and radio items", () => {
  function Options({ onChecked }: { onChecked?: (v: boolean) => void }) {
    const [size, setSize] = React.useState("m");
    return (
      <MenuRoot>
        <MenuTrigger>View</MenuTrigger>
        <MenuContent>
          <MenuCheckboxItem defaultChecked onCheckedChange={onChecked} closeOnSelect={false}>
            Sidebar
          </MenuCheckboxItem>
          <MenuCheckboxItem>Status bar</MenuCheckboxItem>
          <MenuGroup>
            <MenuLabel>Size</MenuLabel>
            <MenuRadioGroup value={size} onValueChange={setSize}>
              <MenuRadioItem value="s" closeOnSelect={false}>
                Small
              </MenuRadioItem>
              <MenuRadioItem value="m" closeOnSelect={false}>
                Medium
              </MenuRadioItem>
            </MenuRadioGroup>
          </MenuGroup>
        </MenuContent>
      </MenuRoot>
    );
  }

  it("aria-checked toggles; closeOnSelect={false} keeps the menu open", async () => {
    const user = userEvent.setup();
    const onChecked = vi.fn();
    render(<Options onChecked={onChecked} />);
    await user.click(screen.getByRole("button", { name: "View" }));
    const sidebar = await screen.findByRole("menuitemcheckbox", { name: "Sidebar" });
    expect(sidebar).toHaveAttribute("aria-checked", "true");
    await user.click(sidebar);
    expect(onChecked).toHaveBeenLastCalledWith(false);
    expect(sidebar).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("menu")).toBeInTheDocument();

    const small = screen.getByRole("menuitemradio", { name: "Small" });
    expect(screen.getByRole("menuitemradio", { name: "Medium" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    small.focus();
    await user.keyboard(" ");
    expect(small).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menuitemradio", { name: "Medium" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(screen.getByRole("group", { name: "Size" })).toBeInTheDocument();

    // A default checkbox item closes the menu.
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Status bar" }));
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });
});

describe("menu engine: async", () => {
  it("loads items on open: skeleton + aria-busy, then items; errors offer Retry", async () => {
    const user = userEvent.setup();
    let settle: (fail: boolean) => void = () => {};
    const load = vi.fn(
      () =>
        new Promise<string[]>((resolve, reject) => {
          settle = (fail) => (fail ? reject(new Error("Offline")) : resolve(["Alpha", "Beta"]));
        }),
    );
    render(
      <MenuRoot>
        <MenuTrigger>Recent</MenuTrigger>
        <MenuContent>
          <MenuAsync load={load}>
            {(items) => items.map((name) => <MenuItem key={name}>{name}</MenuItem>)}
          </MenuAsync>
        </MenuContent>
      </MenuRoot>,
    );
    screen.getByRole("button", { name: "Recent" }).focus();
    await user.keyboard("{Enter}");
    const menu = await screen.findByRole("menu");
    await waitFor(() => expect(menu).toHaveAttribute("aria-busy", "true"));
    expect(document.querySelector('[data-slot="menu-skeleton"]')).toBeInTheDocument();
    await act(async () => settle(true));
    const retry = await screen.findByRole("menuitem", { name: "Retry" });
    expect(menu).not.toHaveAttribute("aria-busy");
    expect(screen.getByRole("alert")).toHaveTextContent("Offline");
    await user.click(retry);
    await act(async () => settle(false));
    await waitFor(() => expect(item("Alpha")).toBeInTheDocument());
    expect(load).toHaveBeenCalledTimes(2);
    // The menu stayed open through the retry.
    expect(screen.getByRole("menu")).toBe(menu);
  });

  it("async onSelect with awaitSelect shows pending, then closes; errors stay inline", async () => {
    const user = userEvent.setup();
    let resolveIt: () => void = () => {};
    let rejectIt: (e: Error) => void = () => {};
    render(
      <MenuRoot>
        <MenuTrigger>Actions</MenuTrigger>
        <MenuContent>
          <MenuItem
            awaitSelect
            onSelect={() =>
              new Promise<void>((resolve) => {
                resolveIt = resolve;
              })
            }
          >
            Publish
          </MenuItem>
          <MenuItem
            awaitSelect
            onSelect={() =>
              new Promise<void>((_, reject) => {
                rejectIt = reject;
              })
            }
          >
            Sync
          </MenuItem>
        </MenuContent>
      </MenuRoot>,
    );
    await user.click(screen.getByRole("button", { name: "Actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Publish" }));
    expect(item("Publish")).toHaveAttribute("aria-busy", "true");
    expect(item("Publish")).toHaveAttribute("data-state", "pending");
    await act(async () => resolveIt());
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Sync" }));
    await act(async () => rejectIt(new Error("Server down")));
    await waitFor(() => expect(item("Sync")).toHaveAttribute("data-state", "error"));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Server down");
  });
});

describe("menu engine: filter", () => {
  it("filters items, ↓ moves into the list, Escape clears before closing", async () => {
    const user = userEvent.setup();
    const names = Array.from({ length: 30 }, (_, i) => `Item ${i + 1}`);
    render(
      <MenuRoot>
        <MenuTrigger>Pick</MenuTrigger>
        <MenuContent header={<MenuSearch />}>
          {names.map((n) => (
            <MenuItem key={n}>{n}</MenuItem>
          ))}
          <MenuEmpty />
        </MenuContent>
      </MenuRoot>,
    );
    screen.getByRole("button", { name: "Pick" }).focus();
    await user.keyboard("{Enter}");
    const search = await screen.findByRole("searchbox", { name: "Filter items" });
    await waitFor(() => expect(search).toHaveFocus());
    await user.keyboard("item 2");
    expect(screen.getAllByRole("menuitem")).toHaveLength(11); // 2, 20-29
    await user.keyboard("{ArrowDown}");
    expect(item("Item 2")).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(search).toHaveFocus();
    await user.keyboard("zzz");
    expect(screen.getByRole("menuitem", { name: "No results" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await user.keyboard("{Escape}");
    expect(search).toHaveValue("");
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });
});

describe("menu engine: nesting", () => {
  it("Escape in a menu inside a dialog closes only the menu", async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger>Open dialog</DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Project</DialogTitle>
            <DialogDescription>With a menu</DialogDescription>
          </DialogHeader>
          <DialogBody>
            <MenuRoot>
              <MenuTrigger>Options</MenuTrigger>
              <MenuContent>
                <MenuItem>Rename</MenuItem>
              </MenuContent>
            </MenuRoot>
          </DialogBody>
        </DialogContent>
      </Dialog>,
    );
    await user.click(screen.getByRole("button", { name: "Open dialog" }));
    const options = await screen.findByRole("button", { name: "Options" });
    options.focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(item("Rename")).toHaveFocus());
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "Project" })).toBeInTheDocument();
    expect(options).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("menu engine: pure helpers", () => {
  it("findTypeaheadMatch", () => {
    const texts = ["cut", "copy", "paste", "cat"];
    expect(findTypeaheadMatch(texts, -1, "c")).toBe(0);
    expect(findTypeaheadMatch(texts, 0, "c")).toBe(1);
    expect(findTypeaheadMatch(texts, 3, "cc")).toBe(0);
    expect(findTypeaheadMatch(texts, 0, "ca")).toBe(3);
    expect(findTypeaheadMatch(texts, 0, "x")).toBe(-1);
    expect(findTypeaheadMatch([], 0, "a")).toBe(-1);
    expect(findTypeaheadMatch(texts, 0, "")).toBe(-1);
  });

  it("matchesMenuQuery", () => {
    expect(matchesMenuQuery("Paste", "")).toBe(true);
    expect(matchesMenuQuery("Paste", " as ")).toBe(true);
    expect(matchesMenuQuery("Paste", "x")).toBe(false);
    expect(matchesMenuQuery(undefined, "x")).toBe(true);
  });
});
