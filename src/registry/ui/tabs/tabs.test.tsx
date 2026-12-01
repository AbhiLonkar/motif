import { useState } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { BadgeTabsTrigger } from "./badge-tabs";
import { ClosableTabs, type ClosableTab } from "./closable-tabs";
import { Tabs, TabsContent, TabsList, TabsTrigger, type TabsProps } from "./tabs";

function Example(props: Omit<TabsProps, "children">) {
  return (
    <Tabs defaultValue="a" {...props}>
      <TabsList aria-label="Example">
        <TabsTrigger value="a">Alpha</TabsTrigger>
        <TabsTrigger value="b">Beta</TabsTrigger>
        <TabsTrigger value="c" disabled>
          Gamma
        </TabsTrigger>
        <TabsTrigger value="d">Delta</TabsTrigger>
      </TabsList>
      <TabsContent value="a">Panel A</TabsContent>
      <TabsContent value="b">
        Panel B <input aria-label="Beta field" />
      </TabsContent>
      <TabsContent value="c">Panel C</TabsContent>
      <TabsContent value="d">Panel D</TabsContent>
    </Tabs>
  );
}

const tab = (name: string) => screen.getByRole("tab", { name });

describe("Tabs: ARIA", () => {
  it("wires tablist, tabs and panels", () => {
    render(<Example />);
    const list = screen.getByRole("tablist", { name: "Example" });
    expect(list).toHaveAttribute("aria-orientation", "horizontal");
    expect(tab("Alpha")).toHaveAttribute("aria-selected", "true");
    expect(tab("Beta")).toHaveAttribute("aria-selected", "false");
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveTextContent("Panel A");
    expect(tab("Alpha")).toHaveAttribute("aria-controls", panel.id);
    expect(panel).toHaveAttribute("aria-labelledby", tab("Alpha").id);
    expect(tab("Gamma")).toHaveAttribute("aria-disabled", "true");
  });

  it("puts only the active tab in the tab order", () => {
    render(<Example />);
    expect(tab("Alpha")).toHaveAttribute("tabindex", "0");
    expect(tab("Beta")).toHaveAttribute("tabindex", "-1");
    expect(tab("Delta")).toHaveAttribute("tabindex", "-1");
  });

  it("makes a panel without focusable content focusable", () => {
    render(<Example />);
    expect(screen.getByRole("tabpanel")).toHaveAttribute("tabindex", "0");
  });

  it("has no axe violations", async () => {
    const { container } = render(<Example />);
    await expectNoAxeViolations(container);
  });
});

describe("Tabs: keyboard (automatic activation)", () => {
  it("moves and selects with arrows, skipping disabled tabs and wrapping", async () => {
    const user = userEvent.setup();
    render(<Example />);
    await user.tab();
    expect(tab("Alpha")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(tab("Beta")).toHaveFocus();
    expect(tab("Beta")).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowRight}");
    expect(tab("Delta")).toHaveFocus(); // Gamma (disabled) skipped
    await user.keyboard("{ArrowRight}");
    expect(tab("Alpha")).toHaveFocus(); // wraps
    await user.keyboard("{ArrowLeft}");
    expect(tab("Delta")).toHaveFocus();
  });

  it("supports Home and End", async () => {
    const user = userEvent.setup();
    render(<Example />);
    await user.tab();
    await user.keyboard("{End}");
    expect(tab("Delta")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(tab("Alpha")).toHaveFocus();
  });

  it("flips left/right in RTL", async () => {
    const user = userEvent.setup();
    render(<Example dir="rtl" />);
    await user.tab();
    await user.keyboard("{ArrowLeft}");
    expect(tab("Beta")).toHaveFocus();
  });

  it("uses up/down when vertical", async () => {
    const user = userEvent.setup();
    render(<Example orientation="vertical" />);
    expect(screen.getByRole("tablist")).toHaveAttribute("aria-orientation", "vertical");
    await user.tab();
    await user.keyboard("{ArrowDown}");
    expect(tab("Beta")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(tab("Beta")).toHaveFocus(); // horizontal keys ignored
  });
});

describe("Tabs: manual activation", () => {
  it("moves focus with arrows and selects with Enter / Space", async () => {
    const user = userEvent.setup();
    render(<Example activationMode="manual" />);
    await user.tab();
    await user.keyboard("{ArrowRight}");
    expect(tab("Beta")).toHaveFocus();
    expect(tab("Alpha")).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");
    expect(tab("Beta")).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{ArrowRight}{ }");
    expect(tab("Delta")).toHaveAttribute("aria-selected", "true");
  });

  it("returns focus to the active tab when tabbing back in", async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">before</button>
        <Example activationMode="manual" />
      </>,
    );
    await user.tab(); // before
    await user.tab(); // Alpha
    await user.keyboard("{ArrowRight}"); // focus Beta, Alpha still selected
    await user.tab({ shift: true }); // back to "before"
    await user.tab();
    expect(tab("Alpha")).toHaveFocus();
  });
});

describe("Tabs: state", () => {
  it("works controlled", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(<Example value="b" onValueChange={onValueChange} />);
    expect(tab("Beta")).toHaveAttribute("aria-selected", "true");
    await user.click(tab("Delta"));
    expect(onValueChange).toHaveBeenCalledWith("d");
    expect(tab("Beta")).toHaveAttribute("aria-selected", "true"); // parent didn't update yet
    rerender(<Example value="d" onValueChange={onValueChange} />);
    expect(tab("Delta")).toHaveAttribute("aria-selected", "true");
  });

  it("calls onValueChange in uncontrolled mode and ignores disabled tabs", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Example onValueChange={onValueChange} />);
    await user.click(tab("Gamma"));
    expect(onValueChange).not.toHaveBeenCalled();
    await user.click(tab("Beta"));
    expect(onValueChange).toHaveBeenCalledWith("b");
  });

  it("falls back to the first enabled tab for an unknown value and warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<Example value="zzz" />);
    expect(tab("Alpha")).toHaveAttribute("aria-selected", "true");
    expect(warn).toHaveBeenCalled();
  });

  it("renders gracefully when every tab is disabled", () => {
    render(
      <Tabs defaultValue="a">
        <TabsList aria-label="None">
          <TabsTrigger value="a" disabled>
            A
          </TabsTrigger>
        </TabsList>
        <TabsContent value="a">A</TabsContent>
      </Tabs>,
    );
    expect(screen.getByRole("tab", { name: "A" })).toHaveAttribute("aria-selected", "false");
    expect(screen.queryByRole("tabpanel")).toBeNull();
  });

  it("mounts panels lazily, and keeps state when keepMounted", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Example />);
    expect(screen.queryByText("Panel B")).toBeNull();
    unmount();

    render(<Example keepMounted />);
    await user.click(tab("Beta"));
    await user.type(screen.getByLabelText("Beta field"), "draft");
    await user.click(tab("Alpha"));
    await user.click(tab("Beta"));
    expect(screen.getByLabelText("Beta field")).toHaveValue("draft");
  });
});

describe("ClosableTabs", () => {
  function Closable({ onClose }: { onClose?: (v: string) => boolean | Promise<boolean | void> }) {
    const [tabs, setTabs] = useState<ClosableTab[]>([
      { value: "one", label: "One" },
      { value: "two", label: "Two" },
      { value: "three", label: "Three" },
    ]);
    return (
      <ClosableTabs
        tabs={tabs}
        onTabsChange={setTabs}
        defaultValue="two"
        onClose={onClose}
        renderPanel={(t) => <p>{`Content ${t.value}`}</p>}
      />
    );
  }

  it("closes the focused tab with Delete and selects the next one", async () => {
    const user = userEvent.setup();
    render(<Closable />);
    await user.tab();
    expect(tab("Two")).toHaveFocus();
    await user.keyboard("{Delete}");
    expect(screen.queryByRole("tab", { name: "Two" })).toBeNull();
    expect(tab("Three")).toHaveAttribute("aria-selected", "true");
    await act(() => new Promise((r) => requestAnimationFrame(r)));
    expect(tab("Three")).toHaveFocus();
  });

  it("lets onClose cancel (e.g. unsaved changes)", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn(async () => false);
    render(<Closable onClose={onClose} />);
    await user.tab();
    await user.keyboard("{Delete}");
    expect(onClose).toHaveBeenCalledWith("two");
    expect(tab("Two")).toBeInTheDocument();
  });

  it("has no axe violations", async () => {
    const { container } = render(<Closable />);
    await expectNoAxeViolations(container);
  });
});

describe("BadgeTabsTrigger", () => {
  it("includes the count in the accessible name", () => {
    render(
      <Tabs defaultValue="inbox">
        <TabsList aria-label="Mail">
          <BadgeTabsTrigger value="inbox" count={5} countLabel={(n) => `${n} unread`}>
            Inbox
          </BadgeTabsTrigger>
          <BadgeTabsTrigger value="spam" count={0}>
            Spam
          </BadgeTabsTrigger>
        </TabsList>
      </Tabs>,
    );
    expect(screen.getByRole("tab", { name: /^Inbox\s*,\s*5 unread$/ })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Spam" })).toBeInTheDocument();
  });
});
