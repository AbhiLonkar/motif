import { describe, it, expect, vi } from "vitest";
import * as React from "react";
import { act, render, screen, within, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { DataTable, type DataTableFeature } from "./data-table";
import { useDataTable, type UseDataTableOptions } from "./use-data-table";
import { currencyColumn, numberColumn, selectionColumn, statusColumn, textColumn } from "./columns";
import {
  DataTableViewOptions,
  canHideColumn,
  moveColumn,
  useDataTableColumnControls,
} from "./data-table-column-controls";
import { readVersioned, sanitizeColumnState, writeVersioned, type StorageLike } from "./data-table-persistence";
import { aggregateValues, useDataTableGrouping } from "./data-table-grouping";
import { expanderColumn, useDataTableExpansion, useLazyTreeChildren } from "./data-table-expansion";
import { DataTableCardControls, getCardFieldLayout, useDataTableCards } from "./data-table-cards";
import { useDataTableEditing, type DataTableCellEdit } from "./data-table-editing";
import type { Table } from "@tanstack/react-table";

interface Order {
  id: string;
  customer: string;
  region: string;
  status: string;
  total: number;
  items: number;
}

const ORDERS: Order[] = [
  { id: "o1", customer: "Ada", region: "North", status: "paid", total: 120, items: 2 },
  { id: "o2", customer: "Bo", region: "South", status: "open", total: 80, items: 1 },
  { id: "o3", customer: "Cy", region: "North", status: "paid", total: 40, items: 4 },
  { id: "o4", customer: "Di", region: "South", status: "refunded", total: 60, items: 3 },
];

const orderColumns = [
  textColumn<Order>({ id: "customer", header: "Customer", accessor: (row) => row.customer, headerMenu: true }),
  textColumn<Order>({ id: "region", header: "Region", accessor: (row) => row.region }),
  statusColumn<Order>({
    id: "status",
    header: "Status",
    accessor: (row) => row.status,
    order: ["open", "paid", "refunded"],
    render: (value) => <span>{value}</span>,
    aggregation: "count",
  }),
  currencyColumn<Order>({
    id: "total",
    header: "Total",
    accessor: (row) => row.total,
    currency: "USD",
    aggregation: "sum",
  }),
  numberColumn<Order>({ id: "items", header: "Items", accessor: (row) => row.items, aggregation: "avg" }),
];

type HarnessProps = {
  options?: Partial<UseDataTableOptions<Order>>;
  features?: DataTableFeature<Order>[];
  children?: (table: Table<Order>) => React.ReactNode;
  data?: Order[];
};

function Harness({ options, children, data = ORDERS }: HarnessProps) {
  const { table } = useDataTable<Order>({
    data,
    columns: orderColumns,
    getRowId: (row) => row.id,
    locale: "en-US",
    getRowLabel: (row) => row.customer,
    ...options,
  });
  return (
    <>
      {children?.(table)}
      <DataTable table={table} caption="Orders" />
    </>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Column controls
 * -----------------------------------------------------------------------------------------------*/

describe("column controls", () => {
  function ControlsHarness(props: { options?: Partial<UseDataTableOptions<Order>> }) {
    const { table } = useDataTable<Order>({
      data: ORDERS,
      columns: orderColumns,
      getRowId: (row) => row.id,
      locale: "en-US",
      enableColumnResizing: true,
      ...props.options,
    });
    const controls = useDataTableColumnControls(table, { headerMenu: true });
    return (
      <>
        <DataTableViewOptions table={table} />
        <DataTable table={table} caption="Orders" features={[controls]} />
      </>
    );
  }

  it("renders an accessible separator per resizable column and resizes with the keyboard", async () => {
    const user = userEvent.setup();
    render(<ControlsHarness />);
    const handle = screen.getByRole("separator", { name: "Resize Customer column" });
    expect(handle).toHaveAttribute("aria-orientation", "vertical");
    const before = Number(handle.getAttribute("aria-valuenow"));
    expect(Number(handle.getAttribute("aria-valuemin"))).toBeGreaterThan(0);
    handle.focus();
    await user.keyboard("{ArrowRight}");
    expect(Number(handle.getAttribute("aria-valuenow"))).toBe(before + 10);
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    expect(Number(handle.getAttribute("aria-valuenow"))).toBe(before + 60);
    await user.keyboard("{Home}");
    expect(handle.getAttribute("aria-valuenow")).toBe(handle.getAttribute("aria-valuemin"));
  });

  it("flips the arrow keys in RTL", async () => {
    const user = userEvent.setup();
    render(
      <div dir="rtl" style={{ direction: "rtl" }}>
        <ControlsHarness />
      </div>,
    );
    const handle = screen.getByRole("separator", { name: "Resize Customer column" });
    const before = Number(handle.getAttribute("aria-valuenow"));
    handle.focus();
    await user.keyboard("{ArrowLeft}");
    expect(Number(handle.getAttribute("aria-valuenow"))).toBe(before + 10);
  });

  it("writes widths as CSS variables on the table (sized layout)", () => {
    render(<ControlsHarness options={{ defaultColumnSizing: { customer: 222 } }} />);
    const table = screen.getByRole("table");
    expect(table.style.getPropertyValue("--col-customer-size")).toBe("222px");
    expect(table.style.tableLayout).toBe("fixed");
  });

  it("moves a column from the header menu and announces its new position", async () => {
    const user = userEvent.setup();
    render(<ControlsHarness />);
    await user.click(screen.getByRole("button", { name: "Customer column options" }));
    await user.click(await screen.findByRole("menuitem", { name: "Move right" }));
    const headers = screen.getAllByRole("columnheader").map((th) => th.getAttribute("data-column-id"));
    expect(headers.slice(0, 2)).toEqual(["region", "customer"]);
    expect(screen.getByText("Customer moved to position 2 of 5")).toBeInTheDocument();
  });

  it("never lets the last visible column be hidden", () => {
    let captured: Table<Order> | null = null;
    render(
      <Harness options={{ defaultColumnVisibility: { region: false, status: false, total: false, items: false } }}>
        {(table) => {
          captured = table;
          return null;
        }}
      </Harness>,
    );
    const table = must<Table<Order>>(captured);
    expect(canHideColumn(table, must(table.getColumn("customer")))).toBe(false);
  });

  it("view options toggle visibility and disable the last column", async () => {
    const user = userEvent.setup();
    render(<ControlsHarness options={{ defaultColumnVisibility: { status: false, total: false, items: false } }} />);
    await user.click(screen.getByRole("button", { name: "View" }));
    const region = await screen.findByRole("menuitemcheckbox", { name: "Region" });
    expect(region).toHaveAttribute("aria-checked", "true");
    await user.click(region);
    expect(screen.queryByRole("columnheader", { name: /region/i })).not.toBeInTheDocument();
    expect(screen.getByRole("menuitemcheckbox", { name: /Customer/ })).toHaveAttribute("aria-disabled", "true");
  });

  it("moveColumn keeps pinned columns inside their pinned group", () => {
    let captured: Table<Order> | null = null;
    render(
      <Harness options={{ defaultColumnPinning: { start: ["customer"], end: [] } }}>
        {(table) => {
          captured = table;
          return null;
        }}
      </Harness>,
    );
    const table = must<Table<Order>>(captured);
    act(() => {
      moveColumn(table, "customer", 1);
    });
    expect(table.getState().columnPinning.left).toEqual(["customer"]);
  });

  it("has no axe violations", async () => {
    const { container } = render(<ControlsHarness />);
    await expectNoAxeViolations(container);
  });

  it("keeps the body frozen while a column is resizing", () => {
    const renders = vi.fn();
    const probeColumns = [
      ...orderColumns,
      textColumn<Order>({
        id: "probe",
        header: "Probe",
        accessor: (row) => {
          renders(row.id);
          return row.id;
        },
      }),
    ];
    function Probe() {
      const { table } = useDataTable<Order>({
        data: ORDERS,
        columns: probeColumns,
        getRowId: (row) => row.id,
        enableColumnResizing: true,
      });
      return (
        <>
          <button type="button" onClick={() => table.setColumnSizingInfo((old) => ({ ...old, isResizingColumn: "customer" }))}>
            start
          </button>
          <button type="button" onClick={() => table.setColumnSizing((old) => ({ ...old, customer: (old.customer ?? 150) + 20 }))}>
            grow
          </button>
          <ControlsSized table={table} />
        </>
      );
    }
    function ControlsSized({ table }: { table: Table<Order> }) {
      const controls = useDataTableColumnControls(table, { groupable: true });
      return <DataTable table={table} caption="Orders" features={[controls]} />;
    }
    render(<Probe />);
    act(() => screen.getByRole("button", { name: "start" }).click());
    const cellText = () => screen.getAllByRole("row").length;
    const rowsBefore = cellText();
    const cells = document.querySelectorAll('td[data-column-id="probe"]');
    const firstCell = must(cells[0]);
    act(() => screen.getByRole("button", { name: "grow" }).click());
    // Same DOM node, same row count: the frozen body did not re-render its rows.
    expect(document.querySelectorAll('td[data-column-id="probe"]')[0]).toBe(firstCell);
    expect(cellText()).toBe(rowsBefore);
    expect(screen.getByRole("table").style.getPropertyValue("--col-customer-size")).not.toBe("");
  });
});

/* -------------------------------------------------------------------------------------------------
 * Persistence
 * -----------------------------------------------------------------------------------------------*/

function memoryStorage(seed: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...seed };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

describe("persistence", () => {
  const defaults = {
    columnVisibility: {},
    columnOrder: [],
    columnSizing: {},
    columnPinning: { start: [], end: [] },
    density: "comfortable" as const,
  };
  const ids = ["customer", "region", "total"];

  it("drops unknown columns and malformed values", () => {
    const state = sanitizeColumnState(
      {
        columnVisibility: { region: false, gone: false, total: "nope" },
        columnOrder: ["total", "gone", "total", 7, "customer"],
        columnSizing: { customer: 99999, region: Number.NaN, gone: 100 },
        columnPinning: { start: ["customer", "gone"], end: ["customer", "total"] },
        density: "huge",
      },
      ids,
      defaults,
    );
    expect(state.columnVisibility).toEqual({ region: false });
    expect(state.columnOrder).toEqual(["total", "customer"]);
    expect(state.columnSizing).toEqual({ customer: 4000 });
    expect(state.columnPinning).toEqual({ start: ["customer"], end: ["total"] });
    expect(state.density).toBe("comfortable");
  });

  it("never restores a state with every column hidden", () => {
    const state = sanitizeColumnState(
      { columnVisibility: { customer: false, region: false, total: false } },
      ids,
      defaults,
    );
    expect(state.columnVisibility).toEqual({});
  });

  it("returns defaults for garbage", () => {
    expect(sanitizeColumnState("nope", ids, defaults)).toBe(defaults);
    expect(sanitizeColumnState(null, ids, defaults)).toBe(defaults);
  });

  it("versions records and survives throwing storage", () => {
    const storage = memoryStorage();
    writeVersioned(storage, "k", 2, { a: 1 });
    expect(readVersioned(storage, "k", 2)).toEqual({ a: 1 });
    expect(readVersioned(storage, "k", 3)).toBeNull();
    storage.data.k = "{not json";
    expect(readVersioned(storage, "k", 2)).toBeNull();
    const throwing: StorageLike = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => undefined,
    };
    expect(() => writeVersioned(throwing, "k", 1, {})).not.toThrow();
    expect(readVersioned(throwing, "k", 1)).toBeNull();
  });
});

/* -------------------------------------------------------------------------------------------------
 * Grouping
 * -----------------------------------------------------------------------------------------------*/

describe("aggregateValues", () => {
  it("covers every built-in kind and skips empty values", () => {
    const values = [3, null, 1, undefined, 2, ""];
    expect(aggregateValues("sum", values)).toBe(6);
    expect(aggregateValues("avg", values)).toBe(2);
    expect(aggregateValues("min", values)).toBe(1);
    expect(aggregateValues("max", values)).toBe(3);
    expect(aggregateValues("count", values)).toBe(6);
    expect(aggregateValues("uniqueCount", ["a", "b", "a", null])).toBe(2);
    expect(aggregateValues("sum", [])).toBeUndefined();
    expect(aggregateValues((list) => list.length * 10, [1, 2])).toBe(20);
    expect(aggregateValues("max", ["2026-01-02", "2026-03-01", "2025-12-31"])).toBe("2026-03-01");
  });
});

describe("grouping", () => {
  function GroupHarness({ totals = false, scope }: { totals?: boolean; scope?: "filtered" | "page" }) {
    const { table } = useDataTable<Order>({
      data: ORDERS,
      columns: orderColumns,
      getRowId: (row) => row.id,
      locale: "en-US",
      enableGrouping: true,
      defaultGrouping: ["region"],
      pageSize: 50,
    });
    const grouping = useDataTableGrouping(table, { totals, totalsScope: scope });
    return <DataTable table={table} caption="Orders" features={[grouping]} />;
  }

  it("renders group rows with value, count and formatted aggregates", () => {
    render(<GroupHarness />);
    const toggle = screen.getByRole("button", { name: "Region: North, 2 rows" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    const row = must(toggle.closest("tr"));
    // Sum of totals formatted as currency, average of items as a number.
    expect(within(row).getByText("$160.00")).toBeInTheDocument();
    expect(within(row).getByText("3")).toBeInTheDocument();
    // Count aggregation is a plain number, never formatted as the column's type.
    expect(within(row).getAllByText("2").length).toBeGreaterThan(0);
  });

  it("expands a group to show its rows", async () => {
    const user = userEvent.setup();
    render(<GroupHarness />);
    expect(screen.queryByText("Ada")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Region: North, 2 rows" }));
    expect(screen.getByRole("button", { name: "Region: North, 2 rows" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Ada")).toBeInTheDocument();
    expect(screen.getByText("Cy")).toBeInTheDocument();
  });

  it("draws footer totals over the filtered rows", () => {
    render(<GroupHarness totals />);
    const totalsRow = must(document.querySelector('[data-slot="data-table-totals-row"]'));
    expect(within(totalsRow as HTMLElement).getByText("Total")).toBeInTheDocument();
    expect(within(totalsRow as HTMLElement).getByText("$300.00")).toBeInTheDocument();
    expect(within(totalsRow as HTMLElement).getByText("2.5")).toBeInTheDocument();
  });

  it("has no axe violations", async () => {
    const { container } = render(<GroupHarness totals />);
    await expectNoAxeViolations(container);
  });
});

/* -------------------------------------------------------------------------------------------------
 * Expansion
 * -----------------------------------------------------------------------------------------------*/

const detailColumns = [expanderColumn<Order>(), ...orderColumns];

describe("expansion", () => {
  function DetailHarness({
    loadDetail,
    single,
  }: {
    loadDetail?: (row: Order, ctx: { signal: AbortSignal }) => Promise<string>;
    single?: boolean;
  }) {
    const { table } = useDataTable<Order>({
      data: ORDERS,
      columns: detailColumns,
      getRowId: (row) => row.id,
      getRowLabel: (row) => row.customer,
      getRowCanExpand: () => true,
    });
    const expansion = useDataTableExpansion<Order, string>(table, {
      loadDetail,
      single,
      expandAllButton: true,
      renderDetail: (row, { data }) => <p>Detail for {row.customer}{data ? `: ${data}` : ""}</p>,
    });
    return <DataTable table={table} caption="Orders" features={[expansion]} />;
  }

  it("names the expander by what it opens and links it to the detail region", async () => {
    const user = userEvent.setup();
    render(<DetailHarness />);
    const button = screen.getByRole("button", { name: "Show details for Ada" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).not.toHaveAttribute("aria-controls");
    await user.click(button);
    const open = screen.getByRole("button", { name: "Hide details for Ada" });
    expect(open).toHaveAttribute("aria-expanded", "true");
    const region = must(document.getElementById(must(open.getAttribute("aria-controls"))));
    expect(region).toHaveAttribute("role", "region");
    expect(region).toHaveTextContent("Detail for Ada");
  });

  it("loads details lazily with a skeleton, an error + retry, and a cache", async () => {
    const user = userEvent.setup();
    const loadDetail = vi
      .fn<(row: Order, ctx: { signal: AbortSignal }) => Promise<string>>()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValue("3 shipments");
    render(<DetailHarness loadDetail={loadDetail} />);
    await user.click(screen.getByRole("button", { name: "Show details for Ada" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the details.");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Detail for Ada: 3 shipments")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Hide details for Ada" }));
    await user.click(screen.getByRole("button", { name: "Show details for Ada" }));
    expect(loadDetail).toHaveBeenCalledTimes(2);
  });

  it("single mode keeps one row open", async () => {
    const user = userEvent.setup();
    render(<DetailHarness single />);
    await user.click(screen.getByRole("button", { name: "Show details for Ada" }));
    await user.click(screen.getByRole("button", { name: "Show details for Bo" }));
    expect(screen.getByRole("button", { name: "Show details for Ada" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Hide details for Bo" })).toBeInTheDocument();
  });

  it("expand all / collapse all", async () => {
    const user = userEvent.setup();
    render(<DetailHarness />);
    await user.click(screen.getByRole("button", { name: "Expand all rows" }));
    expect(screen.getAllByRole("button", { name: /^Hide details/ })).toHaveLength(4);
    await user.click(screen.getByRole("button", { name: "Collapse all rows" }));
    expect(screen.getAllByRole("button", { name: /^Show details/ })).toHaveLength(4);
  });

  it("keeps zebra parity with a hidden filler row after each detail row", async () => {
    const user = userEvent.setup();
    render(<DetailHarness />);
    await user.click(screen.getByRole("button", { name: "Show details for Ada" }));
    const detail = must(document.querySelector('[data-slot="data-table-detail-row"]'));
    expect(detail.nextElementSibling).toHaveAttribute("data-slot", "data-table-parity-row");
  });

  it("has no axe violations when expanded", async () => {
    const user = userEvent.setup();
    const { container } = render(<DetailHarness />);
    await user.click(screen.getByRole("button", { name: "Show details for Ada" }));
    await expectNoAxeViolations(container);
  });

  interface Node {
    id: string;
    name: string;
    size: number;
    children?: Node[];
    lazy?: boolean;
  }
  const TREE: Node[] = [
    { id: "a", name: "src", size: 3, children: [{ id: "a1", name: "index.ts", size: 1 }, { id: "a2", name: "app.ts", size: 2 }] },
    { id: "b", name: "docs", size: 0, lazy: true },
  ];
  const treeColumns = [
    selectionColumn<Node>(),
    textColumn<Node>({ id: "name", header: "Name", accessor: (row) => row.name }),
    numberColumn<Node>({ id: "size", header: "Size", accessor: (row) => row.size }),
  ];

  function TreeHarness({ loadChildren }: { loadChildren: (row: Node) => Promise<Node[]> }) {
    const lazy = useLazyTreeChildren<Node>({
      data: TREE,
      loadChildren,
      getRowId: (row) => row.id,
      getChildren: (row) => row.children,
      hasChildren: (row) => Boolean(row.children?.length || row.lazy),
    });
    const { table } = useDataTable<Node>({
      data: lazy.data,
      columns: treeColumns,
      getRowId: (row) => row.id,
      getRowLabel: (row) => row.name,
      getSubRows: lazy.getSubRows,
      getRowCanExpand: lazy.getRowCanExpand,
    });
    const expansion = useDataTableExpansion(table, { lazyChildren: lazy });
    return <DataTable table={table} caption="Files" features={[expansion]} />;
  }

  it("indents tree rows, loads lazy children, and propagates selection", async () => {
    const user = userEvent.setup();
    let resolve: (nodes: Node[]) => void = () => undefined;
    const loadChildren = vi.fn(() => new Promise<Node[]>((r) => (resolve = r)));
    render(<TreeHarness loadChildren={loadChildren} />);
    await user.click(screen.getByRole("button", { name: "Expand src" }));
    const child = screen.getByText("index.ts");
    expect(must(child.closest('[data-slot="data-table-tree-cell"]'))).toHaveStyle({
      paddingInlineStart: "calc(var(--data-table-indent, 20px) * 1)",
    });
    // Selecting the parent selects its children; one child makes the parent mixed.
    await user.click(screen.getByRole("checkbox", { name: "Select index.ts" }));
    expect((screen.getByRole("checkbox", { name: "Select src" }) as HTMLInputElement).indeterminate).toBe(true);

    await user.click(screen.getByRole("button", { name: "Expand docs" }));
    expect(loadChildren).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Collapse docs" })).toHaveAttribute("aria-busy", "true");
    await act(async () => resolve([{ id: "b1", name: "readme.md", size: 1 }]));
    expect(await screen.findByText("readme.md")).toBeInTheDocument();
  });
});

/* -------------------------------------------------------------------------------------------------
 * Cards
 * -----------------------------------------------------------------------------------------------*/

describe("card layout", () => {
  const cardColumns = [
    selectionColumn<Order>(),
    textColumn<Order>({ id: "customer", header: "Customer", accessor: (row) => row.customer, mobile: "title" }),
    textColumn<Order>({ id: "region", header: "Region", accessor: (row) => row.region, mobile: "subtitle" }),
    currencyColumn<Order>({ id: "total", header: "Total", accessor: (row) => row.total, currency: "USD" }),
    numberColumn<Order>({ id: "items", header: "Items", accessor: (row) => row.items, mobile: "detail" }),
    textColumn<Order>({ id: "status", header: "Status", accessor: (row) => row.status, mobile: "hidden" }),
  ];

  function CardHarness({ force = true }: { force?: boolean }) {
    const { table } = useDataTable<Order>({
      data: ORDERS,
      columns: cardColumns,
      getRowId: (row) => row.id,
      getRowLabel: (row) => row.customer,
      locale: "en-US",
    });
    const cards = useDataTableCards(table, { force, getRowHref: (row) => `/orders/${row.id}` });
    return (
      <>
        <DataTableCardControls table={table} renderBulkActions={() => <button type="button">Archive</button>} />
        <DataTable table={table} caption="Orders" features={[cards]} />
      </>
    );
  }

  it("places fields from mobile meta", () => {
    let layout: ReturnType<typeof getCardFieldLayout<Order>> | null = null;
    function Probe() {
      const { table } = useDataTable<Order>({ data: ORDERS, columns: cardColumns, getRowId: (row) => row.id });
      layout = getCardFieldLayout(table.getVisibleLeafColumns());
      return null;
    }
    render(<Probe />);
    const result = must(layout as ReturnType<typeof getCardFieldLayout<Order>> | null);
    expect(result.title?.id).toBe("customer");
    expect(result.subtitle?.id).toBe("region");
    expect(result.meta.map((c) => c.id)).toEqual(["total"]);
    expect(result.detail.map((c) => c.id)).toEqual(["items"]);
  });

  it("renders a list of cards with headings, links and checkboxes instead of the table", () => {
    render(<CardHarness />);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Rows" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(4);
    const heading = screen.getByRole("heading", { level: 3, name: "Ada" });
    expect(within(heading).getByRole("link")).toHaveAttribute("href", "/orders/o1");
    expect(screen.getByRole("checkbox", { name: "Select Ada" })).toBeInTheDocument();
  });

  it("keeps state across the breakpoint and sorts with the Sort-by select", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<CardHarness />);
    await user.selectOptions(screen.getByLabelText("Sort by"), "customer:desc");
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Di", "Cy", "Bo", "Ada"]);
    await user.click(screen.getByRole("checkbox", { name: "Select Bo" }));
    rerender(<CardHarness force={false} />);
    // Back to the table: the sort and the selection survived.
    expect(screen.getByRole("columnheader", { name: /customer/i })).toHaveAttribute("aria-sort", "descending");
    expect(screen.getByRole("checkbox", { name: "Select Bo" })).toBeChecked();
  });

  it("shows a sticky bulk bar while rows are selected", async () => {
    const user = userEvent.setup();
    render(<CardHarness />);
    expect(screen.queryByRole("region", { name: /selected/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole("checkbox", { name: "Select Ada" }));
    const bar = screen.getByRole("region", { name: "1 selected" });
    expect(within(bar).getByRole("button", { name: "Archive" })).toBeInTheDocument();
    await user.click(within(bar).getByRole("button", { name: "Clear selection" }));
    expect(screen.queryByRole("region", { name: /selected/ })).not.toBeInTheDocument();
  });

  it("reveals detail fields behind Show more", async () => {
    const user = userEvent.setup();
    render(<CardHarness />);
    const card = must(screen.getByRole("heading", { name: "Ada" }).closest("li"));
    const more = within(card).getByRole("button", { name: "Show more" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    await user.click(more);
    expect(within(card).getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
  });

  it("has no axe violations", async () => {
    const { container } = render(<CardHarness />);
    await expectNoAxeViolations(container);
  });

  it("edits a card in a sheet with the grid's validation, then commits through the controller", async () => {
    const user = userEvent.setup();
    const onCellEdit = vi.fn<(edit: DataTableCellEdit<Order>) => Promise<void>>(async () => undefined);
    const editColumns = [
      textColumn<Order>({
        id: "customer",
        header: "Customer",
        accessor: (row) => row.customer,
        mobile: "title",
        editor: { type: "text" },
        validate: (value) => (String(value ?? "").trim() ? undefined : "Name is required"),
      }),
      textColumn<Order>({ id: "region", header: "Region", accessor: (row) => row.region, mobile: "subtitle" }),
    ];
    function EditHarness() {
      const editing = useDataTableEditing<Order>({
        data: ORDERS,
        columns: editColumns,
        getRowId: (row) => row.id,
        onCellEdit,
      });
      const { table } = useDataTable<Order>({
        data: editing.data,
        columns: editColumns,
        getRowId: (row) => row.id,
        getRowLabel: (row) => row.customer,
      });
      const cards = useDataTableCards(table, { force: true, editing });
      return <DataTable table={table} caption="Orders" features={[cards]} />;
    }
    render(<EditHarness />);
    const card = must(screen.getByRole("heading", { name: "Ada" }).closest("li"));
    await user.click(within(card).getByRole("button", { name: "Edit Ada" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit Ada" });
    const field = within(dialog).getByRole("textbox", { name: "Customer" });

    // Invalid: the sheet stays open, the error is linked to the field, and nothing is saved.
    await user.clear(field);
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByText("Name is required")).toBeInTheDocument();
    expect(field).toHaveAttribute("aria-invalid", "true");
    await waitFor(() => expect(field).toHaveFocus());
    expect(onCellEdit).not.toHaveBeenCalled();

    // Valid: committed through the same controller as a grid edit, and the sheet closes.
    await user.type(field, "Ada L");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onCellEdit).toHaveBeenCalledTimes(1);
    expect(onCellEdit).toHaveBeenCalledWith(
      expect.objectContaining({ rowId: "o1", columnId: "customer", value: "Ada L" }),
    );
    expect(screen.getByRole("heading", { name: "Ada L" })).toBeInTheDocument();
  });

  it("opens filters in a modal sheet", async () => {
    const user = userEvent.setup();
    function FilterHarness() {
      const { table } = useDataTable<Order>({ data: ORDERS, columns: cardColumns, getRowId: (row) => row.id });
      return <DataTableCardControls table={table} renderFilters={() => <label>Region <input /></label>} />;
    }
    render(<FilterHarness />);
    await user.click(screen.getByRole("button", { name: "Filters" }));
    const dialog = await screen.findByRole("dialog", { name: "Filters" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
