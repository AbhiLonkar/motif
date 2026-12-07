import * as React from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { triggerResize } from "@/test/observers";
import {
  Dock,
  DockBadge,
  DockIcon,
  DockIndicator,
  DockItem,
  DockSeparator,
  getMagnifiedScale,
  getMagnifiedShifts,
  type DockProps,
} from "./dock";
import { ExpandableDock, ExpandableDockItem } from "./expandable-dock";
import { ReorderableDock, type ReorderableDockItem } from "./reorderable-dock";
import { TabBarDock, TabBarDockItem } from "./tab-bar-dock";

function Toolbar(props: Partial<DockProps> & { onMail?: () => void }) {
  const { onMail, ...rest } = props;
  return (
    <Dock aria-label="Apps" {...(rest as DockProps)}>
      <DockItem label="Finder">
        <DockIcon>F</DockIcon>
        <DockIndicator />
      </DockItem>
      <DockItem label="Mail" onClick={onMail}>
        <DockIcon>M</DockIcon>
        <DockBadge value={3} />
      </DockItem>
      <DockItem label="Photos" disabled>
        <DockIcon>P</DockIcon>
      </DockItem>
      <DockSeparator />
      <DockItem label="Trash" active>
        <DockIcon>T</DockIcon>
      </DockItem>
    </Dock>
  );
}

describe("Dock toolbar mode", () => {
  it("is a labelled toolbar with one tab stop", () => {
    render(<Toolbar />);
    const toolbar = screen.getByRole("toolbar", { name: "Apps" });
    expect(toolbar).toHaveAttribute("aria-orientation", "horizontal");
    const buttons = within(toolbar).getAllByRole("button");
    expect(buttons.filter((b) => b.tabIndex === 0)).toHaveLength(1);
    expect(screen.getByRole("separator")).toHaveAttribute("aria-orientation", "vertical");
  });

  it("builds names from label + badge + indicator, not the tooltip", () => {
    render(<Toolbar />);
    expect(screen.getByRole("button", { name: /^Finder\s?, running$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Mail\s?, 3 new$/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Trash" })).toHaveAttribute("aria-current", "true");
  });

  it("moves with arrows (skipping disabled), Home and End", async () => {
    const user = userEvent.setup();
    render(<Toolbar />);
    await user.tab();
    expect(screen.getByRole("button", { name: /Finder/ })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: /Mail/ })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: "Trash" })).toHaveFocus();
    await user.keyboard("{Home}");
    expect(screen.getByRole("button", { name: /Finder/ })).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("button", { name: "Trash" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("button", { name: /Finder/ })).toHaveFocus();
  });

  it("flips arrows in RTL and uses ↑/↓ when vertical", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Toolbar dir="rtl" />);
    await user.tab();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("button", { name: /Mail/ })).toHaveFocus();
    unmount();
    render(<Toolbar orientation="vertical" />);
    expect(screen.getByRole("toolbar")).toHaveAttribute("aria-orientation", "vertical");
    await user.tab();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("button", { name: /Mail/ })).toHaveFocus();
  });

  it("activates with Enter / Space but never while disabled", async () => {
    const user = userEvent.setup();
    const onMail = vi.fn();
    render(<Toolbar onMail={onMail} />);
    await user.click(screen.getByRole("button", { name: /Mail/ }));
    screen.getByRole("button", { name: /Mail/ }).focus();
    await user.keyboard("{Enter}");
    await user.keyboard(" ");
    expect(onMail).toHaveBeenCalledTimes(3);
    const photos = screen.getByRole("button", { name: "Photos" });
    expect(photos).toHaveAttribute("aria-disabled", "true");
  });

  it("magnifies the keyboard-focused item (attribute) when magnification is on", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Toolbar magnification={1.8} />);
    await user.tab();
    const item = screen.getByRole("button", { name: /Finder/ }).closest("[data-slot=dock-item]");
    expect(item).toHaveAttribute("data-magnified");
    await user.keyboard("{ArrowRight}");
    expect(item).not.toHaveAttribute("data-magnified");
    unmount();
    render(<Toolbar />);
    await user.tab();
    expect(
      screen.getByRole("button", { name: /Finder/ }).closest("[data-slot=dock-item]"),
    ).not.toHaveAttribute("data-magnified");
  });

  it("has no axe violations", async () => {
    const { container } = render(<Toolbar magnification={1.6} />);
    await expectNoAxeViolations(container);
  });
});

describe("Dock nav mode", () => {
  function Nav() {
    return (
      <Dock mode="nav" aria-label="Main">
        <DockItem label="Home" href="#home" active>
          <DockIcon>H</DockIcon>
        </DockItem>
        <DockItem label="Search" href="#search">
          <DockIcon>S</DockIcon>
        </DockItem>
        <DockSeparator />
        <DockItem label="Admin" href="#admin" disabled>
          <DockIcon>A</DockIcon>
        </DockItem>
      </Dock>
    );
  }

  it("is a nav with a list of links and aria-current on the active one", () => {
    render(<Nav />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("list")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Search" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Admin" })).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("link", { name: "Admin" })).not.toHaveAttribute("href");
    expect(screen.queryByRole("toolbar")).toBeNull();
  });

  it("keeps normal tab order", async () => {
    const user = userEvent.setup();
    render(<Nav />);
    await user.tab();
    expect(screen.getByRole("link", { name: "Home" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("link", { name: "Search" })).toHaveFocus();
  });

  it("tab bar variant passes axe", async () => {
    const { container } = render(
      <TabBarDock aria-label="Tabs">
        <TabBarDockItem label="Home" href="#h" active>
          <DockIcon>H</DockIcon>
        </TabBarDockItem>
        <TabBarDockItem label="Inbox" href="#i">
          <DockIcon>I</DockIcon>
        </TabBarDockItem>
      </TabBarDock>,
    );
    expect(screen.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    await expectNoAxeViolations(container);
  });

  it("has no axe violations", async () => {
    const { container } = render(<Nav />);
    await expectNoAxeViolations(container);
  });
});

describe("ExpandableDock", () => {
  function Expandable() {
    return (
      <ExpandableDock
        aria-label="Quick"
        panels={{
          settings: { title: "Quick settings", content: <button type="button">Wi-Fi</button> },
        }}
      >
        <ExpandableDockItem value="settings" label="Settings">
          <DockIcon>S</DockIcon>
        </ExpandableDockItem>
        <DockItem label="Other">
          <DockIcon>O</DockIcon>
        </DockItem>
      </ExpandableDock>
    );
  }

  it("opens a labelled panel, moves focus in, and Escape returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(<Expandable />);
    const trigger = screen.getByRole("button", { name: "Settings" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger);
    const panel = screen.getByRole("region", { name: "Quick settings" });
    expect(trigger).toHaveAttribute("aria-controls", panel.id);
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: "Quick settings" })).toBeNull();
    expect(screen.getByRole("button", { name: "Settings" })).toHaveFocus();
  });

  it("the close button also returns focus", async () => {
    const user = userEvent.setup();
    render(<Expandable />);
    await user.click(screen.getByRole("button", { name: "Settings" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByRole("button", { name: "Settings" })).toHaveFocus();
  });

  it("has no axe violations when open", async () => {
    const user = userEvent.setup();
    const { container } = render(<Expandable />);
    await user.click(screen.getByRole("button", { name: "Settings" }));
    await expectNoAxeViolations(container);
  });
});

describe("ReorderableDock", () => {
  const APPS: ReorderableDockItem[] = [
    { id: "a", label: "Alpha", icon: "A" },
    { id: "b", label: "Beta", icon: "B" },
    { id: "c", label: "Gamma", icon: "C" },
  ];
  const order = () =>
    screen.getAllByRole("button").map((b) => b.querySelector(".sr-only")?.textContent);

  it("picks up with Space, moves with arrows, drops with Space and announces each step", async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();
    render(<ReorderableDock aria-label="Apps" defaultValue={APPS} onReorder={onReorder} />);
    await user.tab();
    expect(screen.getByRole("button", { name: "Alpha" })).toHaveFocus();
    // One tab stop: the next Tab leaves the toolbar.
    expect(document.querySelectorAll("[tabindex='0']")).toHaveLength(1);
    await user.keyboard(" ");
    expect(screen.getByRole("status")).toHaveTextContent("Alpha picked up, position 1 of 3");
    await user.keyboard("{ArrowRight}");
    expect(order()).toEqual(["Beta", "Alpha", "Gamma"]);
    expect(screen.getByRole("status")).toHaveTextContent("Alpha moved to position 2 of 3");
    expect(screen.getByRole("button", { name: "Alpha" })).toHaveFocus();
    await user.keyboard("{End}");
    expect(order()).toEqual(["Beta", "Gamma", "Alpha"]);
    await user.keyboard(" ");
    expect(screen.getByRole("status")).toHaveTextContent("Alpha dropped at position 3 of 3");
    expect(onReorder).toHaveBeenCalledTimes(1);
    expect(onReorder.mock.calls[0]?.[1]).toEqual({ item: APPS[0], from: 0, to: 2 });
    // Not picked up: arrows move focus again (toolbar behaviour).
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("button", { name: "Gamma" })).toHaveFocus();
  });

  it("Escape cancels and restores the order", async () => {
    const user = userEvent.setup();
    const onReorder = vi.fn();
    render(<ReorderableDock aria-label="Apps" defaultValue={APPS} onReorder={onReorder} />);
    await user.tab();
    await user.keyboard(" ");
    await user.keyboard("{ArrowRight}{ArrowRight}");
    expect(order()).toEqual(["Beta", "Gamma", "Alpha"]);
    await user.keyboard("{Escape}");
    expect(order()).toEqual(["Alpha", "Beta", "Gamma"]);
    expect(screen.getByRole("status")).toHaveTextContent("Reorder cancelled");
    expect(onReorder).not.toHaveBeenCalled();
  });

  it("is controlled through value / onValueChange", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<ReorderableDock aria-label="Apps" value={APPS} onValueChange={onValueChange} />);
    await user.tab();
    await user.keyboard(" {ArrowRight}");
    expect(onValueChange).toHaveBeenCalledWith([APPS[1], APPS[0], APPS[2]]);
    expect(order()).toEqual(["Alpha", "Beta", "Gamma"]);
  });

  it("has no axe violations", async () => {
    const { container } = render(<ReorderableDock aria-label="Apps" defaultValue={APPS} />);
    await expectNoAxeViolations(container);
  });
});

describe("magnification maths", () => {
  it("scales with distance and falls to 1 at the range", () => {
    expect(getMagnifiedScale(0, 2, 100)).toBeCloseTo(2);
    expect(getMagnifiedScale(50, 2, 100)).toBeGreaterThan(1);
    expect(getMagnifiedScale(50, 2, 100)).toBeLessThan(2);
    expect(getMagnifiedScale(100, 2, 100)).toBe(1);
    expect(getMagnifiedScale(-30, 2, 100)).toBe(getMagnifiedScale(30, 2, 100));
    expect(getMagnifiedScale(0, 1, 100)).toBe(1);
  });

  it("shifts neighbours apart symmetrically", () => {
    const { shifts, total } = getMagnifiedShifts([1, 2, 1], [40, 40, 40]);
    expect(total).toBe(40);
    expect(shifts).toEqual([-20, 0, 20]);
    expect(getMagnifiedShifts([1, 1], [40, 40]).shifts).toEqual([0, 0]);
  });
});

describe("Dock overflow 'more'", () => {
  it("does not render More when everything fits (no layout in jsdom)", () => {
    render(<Toolbar overflow="more" />);
    expect(screen.queryByRole("button", { name: /More/ })).toBeNull();
  });

  /**
   * jsdom has no layout: give dock items a 44px width and the dock's parent 150px, then fire the
   * ResizeObserver. That fits 2 items, so Photos (disabled) and Trash (active) overflow.
   */
  async function renderOverflowing(ui: React.ReactElement, hidden = 2) {
    const spy = vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockImplementation(function (this: HTMLElement) {
        return this.dataset.slot === "dock-item" ? 44 : 0;
      });
    const result = render(ui);
    Object.defineProperty(result.container, "clientWidth", { configurable: true, value: 150 });
    act(() => triggerResize(result.container, 150, 60));
    const more = await screen.findByRole("button", { name: `More (${hidden})` });
    return { ...result, more, restore: () => spy.mockRestore() };
  }

  it("is a menu button and a roving toolbar item; hidden items become menu items", async () => {
    const user = userEvent.setup();
    const onTrash = vi.fn();
    const { more, restore } = await renderOverflowing(
      <Dock aria-label="Apps" overflow="more">
        <DockItem label="Finder">
          <DockIcon>F</DockIcon>
        </DockItem>
        <DockItem label="Mail">
          <DockIcon>M</DockIcon>
        </DockItem>
        <DockItem label="Photos" disabled>
          <DockIcon>P</DockIcon>
        </DockItem>
        <DockItem label="Trash" active onClick={onTrash}>
          <DockIcon>T</DockIcon>
        </DockItem>
      </Dock>,
    );
    try {
      expect(more).toHaveAttribute("aria-haspopup", "menu");
      expect(more).toHaveAttribute("aria-expanded", "false");
      // Hidden items are out of the toolbar; arrows reach More.
      expect(screen.queryByRole("button", { name: "Trash" })).toBeNull();
      await user.tab();
      await user.keyboard("{End}");
      expect(more).toHaveFocus();

      await user.keyboard("{Enter}");
      const photos = await screen.findByRole("menuitem", { name: "Photos" });
      await waitFor(() => expect(photos).toHaveFocus());
      expect(more).toHaveAttribute("aria-expanded", "true");
      expect(photos).toHaveAttribute("aria-disabled", "true");
      const trash = screen.getByRole("menuitem", { name: "Trash" });
      expect(trash).toHaveAttribute("aria-current", "true");

      // Escape returns focus to More.
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      expect(more).toHaveFocus();

      // ArrowDown opens too; activating an item runs the dock item's own onClick.
      await user.keyboard("{ArrowDown}");
      await waitFor(() => expect(screen.getByRole("menuitem", { name: "Photos" })).toHaveFocus());
      await user.keyboard("{ArrowDown}{Enter}");
      expect(onTrash).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      expect(more).toHaveFocus();

      // Disabled items never activate.
      await user.click(more);
      await user.click(await screen.findByRole("menuitem", { name: "Photos" }));
      expect(screen.getByRole("menu")).toBeInTheDocument();

      // Pointer: click an item.
      await user.click(screen.getByRole("menuitem", { name: "Trash" }));
      expect(onTrash).toHaveBeenCalledTimes(2);
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    } finally {
      restore();
    }
  });

  it("nav mode renders hidden links as <a role=menuitem>; passes axe while open", async () => {
    const user = userEvent.setup();
    const { more, restore } = await renderOverflowing(
      <Dock aria-label="Sections" mode="nav" overflow="more">
        <DockItem label="Home" href="#home">
          <DockIcon>H</DockIcon>
        </DockItem>
        <DockItem label="Search" href="#search">
          <DockIcon>S</DockIcon>
        </DockItem>
        <DockItem label="Library" href="#library" active>
          <DockIcon>L</DockIcon>
        </DockItem>
        <DockItem label="Profile" href="#profile">
          <DockIcon>P</DockIcon>
        </DockItem>
      </Dock>,
      // jsdom's default <ul> padding (40px) leaves room for one item.
      3,
    );
    try {
      await user.click(more);
      const library = await screen.findByRole("menuitem", { name: "Library" });
      expect(library.tagName).toBe("A");
      expect(library).toHaveAttribute("href", "#library");
      expect(library).toHaveAttribute("aria-current", "page");
      await expectNoAxeViolations(document.body);
      await user.click(screen.getByRole("menuitem", { name: "Profile" }));
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
      expect(window.location.hash).toBe("#profile");
    } finally {
      restore();
    }
  });
});

// Keep React in scope for JSX in older setups.
void React;
void act;

describe("Dock tooltip labels (floating tooltip core)", () => {
  const label = (name: string) =>
    screen
      .queryAllByText(name, { selector: "[data-slot=dock-label]" })
      .find(
        (el) => el.closest("[data-slot=floating-panel]")?.getAttribute("data-state") === "open",
      );

  it("shows a decorative label on keyboard focus, in the tooltip layer, without changing names", async () => {
    const user = userEvent.setup();
    render(<Toolbar />);
    await user.tab();
    const finder = screen.getByRole("button", { name: /^Finder\s?, running$/ });
    expect(finder).toHaveFocus();
    const shown = label("Finder");
    expect(shown).toBeTruthy();
    expect(shown).toHaveAttribute("aria-hidden", "true");
    expect(shown?.closest("[data-slot=floating-panel]")).toHaveStyle({
      zIndex: "var(--z-tooltip, 1600)",
    });
    expect(finder).not.toHaveAttribute("aria-describedby");
    // Arrow keys move the label with focus (one at a time).
    await user.keyboard("{ArrowRight}");
    expect(label("Finder")).toBeUndefined();
    expect(label("Mail")).toBeTruthy();
  });

  it("Escape hides the label; a mouse click doesn't show one", async () => {
    const user = userEvent.setup();
    render(<Toolbar />);
    await user.tab();
    expect(label("Finder")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(label("Finder")).toBeUndefined();
    expect(screen.getByRole("button", { name: /^Finder/ })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: /^Mail/ }));
    expect(label("Mail")).toBeUndefined();
  });

  it("labels='none' renders no tooltip", async () => {
    const user = userEvent.setup();
    render(<Toolbar labels="none" />);
    await user.tab();
    expect(screen.queryAllByText("Finder", { selector: "[data-slot=dock-label]" })).toHaveLength(0);
  });
});
