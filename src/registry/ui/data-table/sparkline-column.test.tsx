import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { DataTable } from "./data-table";
import { useDataTable } from "./use-data-table";
import {
  textColumn,
  sparklineColumn,
  sparklineSortKey,
  getColumnMeta,
  type SparklineSortBy,
} from "./columns";

interface Metric {
  id: string;
  name: string;
  trend: (number | null)[] | null;
}

const METRICS: Metric[] = [
  { id: "a", name: "Alpha", trend: [1, 5, 3] }, // last 3, change +2, sum 9
  { id: "b", name: "Bravo", trend: [10, 2] }, // last 2, change -8, sum 12
  { id: "c", name: "Charlie", trend: null }, // no data
  { id: "d", name: "Delta", trend: [4, null, 7] }, // last 7, change +3, sum 11
  { id: "e", name: "Echo", trend: [6] }, // last 6, change: none, sum 6
];

function Harness({ sortBy, data = METRICS }: { sortBy?: SparklineSortBy; data?: Metric[] }) {
  const { table } = useDataTable<Metric>({
    data,
    columns: [
      textColumn<Metric>({ header: "Name", accessor: (row) => row.name }),
      sparklineColumn<Metric>({
        header: "Trend",
        accessor: (row) => row.trend,
        sortBy,
        render: (values, row) => (
          <span data-testid={`spark-${row.id}`}>{values.map((v) => (v === null ? "_" : v)).join(" ")}</span>
        ),
      }),
    ],
    getRowId: (row) => row.id,
    pageSize: 10,
    locale: "en-US",
  });
  return <DataTable table={table} caption="Metrics" />;
}

function names(): string[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => must(within(row).getAllByRole("cell")[0]).textContent ?? "");
}

const sortTrend = () => screen.getByRole("button", { name: /sort by trend|clear sorting on trend/i });

describe("sparklineSortKey", () => {
  it("defaults to the last present value", () => {
    expect(sparklineSortKey([1, 5, 3])).toBe(3);
    expect(sparklineSortKey([4, 7, null])).toBe(7);
  });

  it("computes change and sum, skipping gaps and non-finite values", () => {
    expect(sparklineSortKey([10, null, 2], "change")).toBe(-8);
    expect(sparklineSortKey([1, Number.NaN, 2, Infinity], "sum")).toBe(3);
  });

  it("has no key for empty series, or a single value when sorting by change", () => {
    expect(sparklineSortKey(null)).toBeUndefined();
    expect(sparklineSortKey([])).toBeUndefined();
    expect(sparklineSortKey([null, null])).toBeUndefined();
    expect(sparklineSortKey([6], "change")).toBeUndefined();
  });

  it("accepts a custom key and rejects non-finite results", () => {
    expect(sparklineSortKey([1, 2, 3], (values) => values.length)).toBe(3);
    expect(sparklineSortKey([1], () => Number.NaN)).toBeUndefined();
  });
});

describe("sparklineColumn", () => {
  it("renders through the render prop with gaps as null, and an empty cell without data", () => {
    render(<Harness />);
    expect(screen.getByTestId("spark-d")).toHaveTextContent("4 _ 7");
    expect(screen.queryByTestId("spark-c")).toBeNull();
    const charlie = must(screen.getAllByRole("row").find((row) => row.textContent?.includes("Charlie")));
    expect(within(charlie).getByText("Empty")).toBeInTheDocument();
  });

  it("sorts by the last value with empty series last in both directions", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(sortTrend());
    expect(names()).toEqual(["Bravo", "Alpha", "Echo", "Delta", "Charlie"]);
    await user.click(sortTrend());
    expect(names()).toEqual(["Delta", "Echo", "Alpha", "Bravo", "Charlie"]);
  });

  it("sorts by change; a single-point series has no change and goes last", async () => {
    const user = userEvent.setup();
    render(<Harness sortBy="change" />);
    await user.click(sortTrend());
    expect(names().slice(0, 3)).toEqual(["Bravo", "Alpha", "Delta"]);
    expect(names().slice(3).sort()).toEqual(["Charlie", "Echo"]);
    await user.click(sortTrend());
    expect(names().slice(0, 3)).toEqual(["Delta", "Alpha", "Bravo"]);
    expect(names().slice(3).sort()).toEqual(["Charlie", "Echo"]);
  });

  it("sorts by sum", async () => {
    const user = userEvent.setup();
    render(<Harness sortBy="sum" />);
    await user.click(sortTrend());
    expect(names()).toEqual(["Echo", "Alpha", "Delta", "Bravo", "Charlie"]);
  });

  it("is centred, excluded from the global search and exports the comma-joined series", () => {
    const column = sparklineColumn<Metric>({
      header: "Trend",
      accessor: (row) => row.trend,
      render: () => null,
    });
    const meta = getColumnMeta({ columnDef: column });
    expect(meta.align).toBe("center");
    expect(meta.excludeFromSearch).toBe(true);
    expect(column.enableGlobalFilter).toBe(false);
    expect(column.size).toBe(140);
    expect(meta.exportValue?.(must(METRICS[3]))).toBe("4,,7");
    expect(meta.exportValue?.(must(METRICS[2]))).toBe("");
  });

  it("has no axe violations", async () => {
    const { container } = render(<Harness />);
    await expectNoAxeViolations(container);
  });
});
