import { describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { BarChart } from "./bar-chart";
import type { ChartConfig } from "@/lib/chart-core";

const config = {
  revenue: { label: "Revenue", format: { style: "currency", currency: "USD", maximumFractionDigits: 0 } },
  expenses: { label: "Expenses", format: { style: "currency", currency: "USD", maximumFractionDigits: 0 } },
} satisfies ChartConfig;

const data = [
  { name: "Jan", revenue: 12000, expenses: 8000 },
  { name: "Feb", revenue: 14000, expenses: 9100 },
  { name: "Mar", revenue: 12400, expenses: 8100 },
];

const size = { width: 640, height: 320 };

describe("BarChart", () => {
  it("renders bars for every value, inside a named figure", () => {
    const { container } = render(<BarChart title="Revenue" config={config} data={data} initialSize={size} animation="none" />);
    expect(screen.getByRole("figure", { name: "Revenue" })).toBeInTheDocument();
    expect(container.querySelectorAll('[data-slot="chart-bar"]')).toHaveLength(6);
    expect(container.querySelector("svg.recharts-surface")?.closest("[aria-hidden]")).not.toBeNull();
  });

  it("navigates with arrows and announces the point", async () => {
    const user = userEvent.setup();
    render(<BarChart title="Revenue" config={config} data={data} initialSize={size} animation="none" />);
    const surface = screen.getByRole("application", { name: "Revenue" });
    act(() => surface.focus());
    expect(surface).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    await vi.waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Jan: Revenue $12,000; Expenses $8,000"));
    await user.keyboard("{ArrowDown}");
    await vi.waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Jan: Expenses $8,000; Revenue $12,000"));
  });

  it("has no axe violations", async () => {
    const { container } = render(<BarChart title="Revenue" config={config} data={data} initialSize={size} animation="none" />);
    await expectNoAxeViolations(container);
    expect(within(container).getByRole("group", { name: "Series" })).toBeInTheDocument();
  });
});
