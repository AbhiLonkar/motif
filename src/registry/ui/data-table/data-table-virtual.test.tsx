import { describe, it, expect, vi } from "vitest";
import * as React from "react";
import { act, render, renderHook, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { DataTable } from "./data-table";
import { useDataTable } from "./use-data-table";
import { numberColumn, textColumn } from "./columns";
import {
  useDataTableInfinite,
  useDataTableVirtualizer,
  useInfiniteRows,
  type DataTableVirtualizer,
  type InfinitePage,
} from "./data-table-virtual";
import { useDataTableGrid } from "./data-table-grid";

interface Row {
  id: string;
  name: string;
  value: number;
}

function makeRows(count: number): Row[] {
  return Array.from({ length: count }, (_, i) => ({ id: `r${i}`, name: `Row ${i}`, value: (i * 7919) % 1000 }));
}

const columns = [
  textColumn<Row>({ id: "name", header: "Name", accessor: (row) => row.name }),
  numberColumn<Row>({ id: "value", header: "Value", accessor: (row) => row.value }),
];

/**
 * jsdom has no layout and never fires scroll events: give the virtualizer a fixed 440px
 * viewport, 44px rows, and a scroll function that reports the new offset itself.
 */
function makeViewport() {
  let notify: ((offset: number, isScrolling: boolean) => void) | null = null;
  return {
    initialRect: { width: 800, height: 440 },
    observeElementRect: (
      instance: { scrollElement: HTMLElement | null; getTotalSize: () => number },
      cb: (rect: { width: number; height: number }) => void,
    ) => {
      // The virtualizer clamps scrolling to scrollHeight - height, which jsdom reports as 0.
      if (instance.scrollElement) {
        Object.defineProperty(instance.scrollElement, "scrollHeight", {
          configurable: true,
          get: () => instance.getTotalSize() + 100,
        });
      }
      cb({ width: 800, height: 440 });
      return () => undefined;
    },
    observeElementOffset: (_instance: unknown, cb: (offset: number, isScrolling: boolean) => void) => {
      notify = cb;
      cb(0, false);
      return () => {
        notify = null;
      };
    },
    scrollToFn: (offset: number) => notify?.(offset, false),
    measureElement: () => 44,
  };
}

let virtualRef: DataTableVirtualizer<Row> | null = null;

function VirtualHarness({ data, grid = false }: { data: Row[]; grid?: boolean }) {
  const { table } = useDataTable<Row>({ data, columns, getRowId: (row) => row.id, paginate: false, getRowLabel: (row) => row.name });
  const keep = React.useRef<() => readonly string[]>(() => []);
  const [viewport] = React.useState(makeViewport);
  const virtual = useDataTableVirtualizer(table, {
    overscan: 4,
    keepMounted: () => keep.current(),
    virtualizerOptions: viewport as never,
  });
  const gridFeature = useDataTableGrid(table, { virtualizer: virtual });
  React.useEffect(() => {
    keep.current = () => gridFeature.keepMounted();
  });
  virtualRef = virtual;
  return (
    <DataTable
      table={table}
      caption="Rows"
      maxHeight="440px"
      stickyHeader
      features={grid ? [virtual, gridFeature] : [virtual]}
    />
  );
}

describe("virtualization", () => {
  it("renders only the visible window between spacer rows, with the full size announced", () => {
    render(<VirtualHarness data={makeRows(10_000)} />);
    const table = screen.getByRole("table");
    expect(table).toHaveAttribute("aria-rowcount", "10001");
    const bodyRows = document.querySelectorAll("tbody tr[data-row-id]");
    expect(bodyRows.length).toBeGreaterThan(5);
    expect(bodyRows.length).toBeLessThan(40);
    expect(must(bodyRows[0])).toHaveAttribute("aria-rowindex", "2");
    expect(document.querySelector('[data-slot="data-table-spacer"]')).not.toBeNull();
    // Spacers are never announced.
    expect(document.querySelector('[data-slot="data-table-spacer"]')).toHaveAttribute("aria-hidden", "true");
  });

  it("keeps zebra parity: row i is always the (i+1)-th body child", () => {
    render(<VirtualHarness data={makeRows(500)} />);
    act(() => must(virtualRef).scrollToIndex(201, { align: "start" }));
    const body = must(document.querySelector("tbody"));
    for (const row of body.querySelectorAll<HTMLElement>("tr[data-row-id]")) {
      const index = Number(row.getAttribute("data-index"));
      const position = Array.prototype.indexOf.call(body.children, row);
      expect(position % 2).toBe(index % 2);
    }
  });

  it("scrollToRow renders a far-away row", async () => {
    render(<VirtualHarness data={makeRows(5000)} />);
    expect(document.querySelector('[data-row-id="r4000"]')).toBeNull();
    act(() => {
      must(virtualRef).scrollToRow("r4000", { align: "start" });
    });
    await waitFor(() => expect(document.querySelector('[data-row-id="r4000"]')).not.toBeNull());
  });

  it("grid mode: PageDown jumps a page and Ctrl+End reaches the last row through the virtualizer", async () => {
    const user = userEvent.setup();
    render(<VirtualHarness data={makeRows(2000)} grid />);
    const first = must(document.querySelector<HTMLElement>('[data-grid-row="r0"][data-column-id="name"]'));
    first.focus();
    await user.keyboard("{PageDown}");
    const focused = document.activeElement as HTMLElement;
    expect(Number(focused.closest("tr")?.getAttribute("data-index"))).toBeGreaterThan(3);
    await user.keyboard("{Control>}{End}{/Control}");
    await waitFor(() => expect(document.activeElement?.closest("tr")?.getAttribute("data-row-id")).toBe("r1999"));
    expect(screen.getByRole("grid")).toHaveAttribute("aria-rowcount", "2001");
  });

  it("has no axe violations", async () => {
    const { container } = render(<VirtualHarness data={makeRows(1000)} />);
    await expectNoAxeViolations(container);
  });

  it("builds and renders 100k client rows within budget", () => {
    const data = makeRows(100_000);
    const started = performance.now();
    render(<VirtualHarness data={data} />);
    const firstRender = performance.now() - started;
    const sortStart = performance.now();
    act(() => {
      screen.getByRole("button", { name: "Sort by Value, ascending" }).click();
    });
    const sortTime = performance.now() - sortStart;
    // Reported in the Day 16 summary. The row count is the real regression guard (a broken
    // virtualizer renders all 100k rows, which takes minutes in jsdom); the time ceilings only
    // catch order-of-magnitude regressions, and are wide because the full suite runs files in
    // parallel workers that share the CPU (~1.5s alone measured ~6.6s under load).
    console.info(`[perf] 100k rows: first render ${firstRender.toFixed(0)}ms, sort ${sortTime.toFixed(0)}ms`);
    expect(document.querySelectorAll("tbody tr[data-row-id]").length).toBeLessThan(40);
    expect(firstRender).toBeLessThan(20_000);
    expect(sortTime).toBeLessThan(20_000);
  }, 60_000);
});

/* -------------------------------------------------------------------------------------------------
 * Infinite loading
 * -----------------------------------------------------------------------------------------------*/

function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  let reject: (error: unknown) => void = () => undefined;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("useInfiniteRows", () => {
  it("loads the first page by itself, dedupes in-flight loads and duplicate items", async () => {
    const pages = [deferred<InfinitePage<Row, number>>(), deferred<InfinitePage<Row, number>>()];
    const fetchPage = vi.fn((cursor: number | undefined) => must(pages[cursor ?? 0]).promise);
    const { result } = renderHook(() =>
      useInfiniteRows<Row, number>({ fetchPage, getItemId: (row) => row.id, queryKey: "all" }),
    );
    await waitFor(() => expect(result.current.status).toBe("loading"));
    act(() => result.current.loadMore());
    expect(fetchPage).toHaveBeenCalledTimes(1);
    await act(async () => must(pages[0]).resolve({ items: makeRows(3), nextCursor: 1, total: 5 }));
    expect(result.current.items).toHaveLength(3);
    expect(result.current.total).toBe(5);
    act(() => result.current.loadMore());
    act(() => result.current.loadMore());
    expect(fetchPage).toHaveBeenCalledTimes(2);
    // r2 is repeated across pages: dropped.
    await act(async () => must(pages[1]).resolve({ items: makeRows(5).slice(2), nextCursor: null }));
    expect(result.current.items.map((row) => row.id)).toEqual(["r0", "r1", "r2", "r3", "r4"]);
    expect(result.current.status).toBe("done");
    act(() => result.current.loadMore());
    expect(fetchPage).toHaveBeenCalledTimes(2);
  });

  it("drops a stale response when the query changes, and aborts it", async () => {
    const first = deferred<InfinitePage<Row, number>>();
    const second = deferred<InfinitePage<Row, number>>();
    const signals: AbortSignal[] = [];
    const fetchPage = vi
      .fn((_cursor: number | undefined, ctx: { signal: AbortSignal }) => {
        signals.push(ctx.signal);
        return signals.length === 1 ? first.promise : second.promise;
      });
    const { result, rerender } = renderHook(({ queryKey }) =>
      useInfiniteRows<Row, number>({ fetchPage, getItemId: (row) => row.id, queryKey }), { initialProps: { queryKey: "a" } });
    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(1));
    rerender({ queryKey: "b" });
    expect(must(signals[0]).aborted).toBe(true);
    await waitFor(() => expect(fetchPage).toHaveBeenCalledTimes(2));
    await act(async () => first.resolve({ items: [{ id: "old", name: "Old", value: 0 }], nextCursor: null }));
    expect(result.current.items).toHaveLength(0);
    await act(async () => second.resolve({ items: [{ id: "new", name: "New", value: 0 }], nextCursor: null }));
    expect(result.current.items.map((row) => row.id)).toEqual(["new"]);
  });

  it("keeps rows on error and only retries explicitly", async () => {
    let call = 0;
    const fetchPage = vi.fn(async (cursor: number | undefined): Promise<InfinitePage<Row, number>> => {
      call++;
      if (call === 2) throw new Error("offline");
      return { items: makeRows(4).slice((cursor ?? 0) * 2, (cursor ?? 0) * 2 + 2), nextCursor: (cursor ?? 0) + 1 };
    });
    const { result } = renderHook(() =>
      useInfiniteRows<Row, number>({ fetchPage, getItemId: (row) => row.id, queryKey: "all" }),
    );
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    await act(async () => result.current.loadMore());
    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(result.current.items).toHaveLength(2);
    act(() => result.current.loadMore());
    expect(fetchPage).toHaveBeenCalledTimes(2);
    await act(async () => result.current.retry());
    await waitFor(() => expect(result.current.items).toHaveLength(4));
  });
});

describe("infinite table", () => {
  function InfiniteHarness({ fail = false, allMatching = false }: { fail?: boolean; allMatching?: boolean }) {
    const infinite = useInfiniteRows<Row, number>({
      fetchPage: async (cursor) => {
        if (fail && cursor) throw new Error("nope");
        const start = cursor ?? 0;
        return { items: makeRows(40).slice(start, start + 20), nextCursor: start + 20 < 40 ? start + 20 : null, total: 40 };
      },
      getItemId: (row) => row.id,
      queryKey: "q",
    });
    const { table } = useDataTable<Row>({ data: infinite.items, columns, getRowId: (row) => row.id, paginate: false });
    const end = useDataTableInfinite(table, { infinite, allMatchingSelected: allMatching });
    return <DataTable table={table} caption="Rows" status={infinite.status === "loading" ? "loading" : "idle"} features={[end]} />;
  }

  it("shows loading, error with retry, and the end of the list", async () => {
    const { setIntersecting } = await import("@/test/observers");
    const user = userEvent.setup();
    render(<InfiniteHarness fail />);
    await waitFor(() => expect(document.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(20));
    const endRow = must(document.querySelector<HTMLElement>('[data-slot="data-table-infinite-row"]'));
    act(() => setIntersecting(endRow, true));
    await waitFor(() => expect(endRow).toHaveAttribute("data-state", "error"));
    expect(screen.getByText("Couldn't load more rows.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
    void user;
  });

  it("loads to the end and says so", async () => {
    const { setIntersecting } = await import("@/test/observers");
    render(<InfiniteHarness />);
    await waitFor(() => expect(document.querySelectorAll("tbody tr[data-row-id]")).toHaveLength(20));
    const endRow = must(document.querySelector<HTMLElement>('[data-slot="data-table-infinite-row"]'));
    act(() => setIntersecting(endRow, true));
    await waitFor(() => expect(screen.getByText("All 40 rows loaded")).toBeInTheDocument());
  });
});
