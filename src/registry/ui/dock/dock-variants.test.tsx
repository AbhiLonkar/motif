import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { DockIcon, DockItem } from "./dock";
import { MagnifyDock } from "./magnify-dock";
import { FloatingGlassDock } from "./floating-glass-dock";
import { SidebarDock } from "./sidebar-dock";

const ITEMS = ["Home", "Mail", "Music"].map((label) => (
  <DockItem key={label} label={label} href={`#${label}`}>
    <DockIcon>{label[0]}</DockIcon>
  </DockItem>
));

describe("dock variants", () => {
  it("magnify: a toolbar with magnification configured", async () => {
    const { container } = render(<MagnifyDock aria-label="Apps">{ITEMS}</MagnifyDock>);
    expect(screen.getByRole("toolbar", { name: "Apps" })).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it("floating glass: fixed to the bottom by default, inline on request", async () => {
    const { container, rerender } = render(
      <FloatingGlassDock aria-label="Launch">{ITEMS}</FloatingGlassDock>,
    );
    expect(container.querySelector("[data-slot=dock]")).toHaveAttribute("data-position", "bottom");
    rerender(
      <FloatingGlassDock aria-label="Launch" position="inline">
        {ITEMS}
      </FloatingGlassDock>,
    );
    expect(container.querySelector("[data-slot=dock]")).toHaveAttribute("data-position", "inline");
    await expectNoAxeViolations(container);
  });

  it("sidebar: bottom tab bar (labels below) on narrow screens, nav mode works", async () => {
    const { container } = render(
      <SidebarDock aria-label="Workspace" mode="nav">
        {ITEMS}
      </SidebarDock>,
    );
    // jsdom matches no media query → the narrow layout.
    expect(container.querySelector("[data-slot=dock]")).toHaveAttribute(
      "data-orientation",
      "horizontal",
    );
    expect(container.querySelectorAll("[data-slot=dock-item-label]")).toHaveLength(3);
    expect(screen.getByRole("navigation", { name: "Workspace" })).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });
});
