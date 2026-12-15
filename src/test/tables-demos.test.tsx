/**
 * Axe over every Day 16 table demo, rendered as the playground renders it (inside the settings
 * provider). Cross-family: the demos combine DataTable with the Table, Badge, Pagination,
 * AlertDialog and Toast families, so a violation can come from how they are put together.
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { PlaygroundSettingsProvider } from "@/playground/lib/settings";
import { PowerTableDemo } from "@/playground/sections/tables/PowerTableDemo";
import { InfiniteTableDemo, VirtualTableDemo } from "@/playground/sections/tables/VirtualTablesDemo";
import { EditableGridDemo } from "@/playground/sections/tables/EditableGridDemo";
import { GroupedOrdersDemo, OrderDetailsDemo, TreeTableDemo } from "@/playground/sections/tables/TreeGroupedDemos";
import { CardsDemo } from "@/playground/sections/tables/CardsDemo";
import { expectNoAxeViolations } from "./axe";

const DEMOS: [string, ComponentType, string][] = [
  ["power table", PowerTableDemo, "Team members"],
  ["100k virtual table", VirtualTableDemo, "All users"],
  ["infinite server table", InfiniteTableDemo, "Users (server)"],
  ["editable grid", EditableGridDemo, "Inventory"],
  ["tree", TreeTableDemo, "Repository files"],
  ["expandable detail rows", OrderDetailsDemo, "Orders with details"],
  ["grouped orders", GroupedOrdersDemo, "Orders by region"],
];

describe("table demos: axe", () => {
  it.each(DEMOS)("%s has no violations", async (_name, Demo, caption) => {
    const { container } = render(
      <PlaygroundSettingsProvider>
        <Demo />
      </PlaygroundSettingsProvider>,
    );
    expect(screen.getAllByText(caption).length).toBeGreaterThan(0);
    await expectNoAxeViolations(container);
  }, 30_000);

  it("375px cards has no violations", async () => {
    const { container } = render(
      <PlaygroundSettingsProvider>
        <CardsDemo />
      </PlaygroundSettingsProvider>,
    );
    expect(container.querySelector('[data-slot="data-table-cards"]')).not.toBeNull();
    await expectNoAxeViolations(container);
  });
});
