import { useEffect, useRef, useState } from "react";
import {
  DataTable,
  currencyColumn,
  dateColumn,
  numberColumn,
  selectionColumn,
  statusColumn,
  textColumn,
  useDataTable,
  useDataTableGrid,
  useDataTableInfinite,
  useDataTableVirtualizer,
  useInfiniteRows,
  type DataTableGrid,
} from "@/registry/ui/data-table";
import { Badge, type BadgeVariant } from "@/registry/ui/badge";
import { PreviewFrame } from "../../components/PreviewFrame";
import { RenderProbe } from "../../components/RenderProbe";
import { Segmented } from "../../components/Segmented";
import { usePlaygroundSettings } from "../../lib/settings";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS } from "../../lib/mock";
import { makeUsers, type DemoUser } from "./mock-users";
import { TABLE_COMPONENTS } from "./PowerTableDemo";

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  active: "success",
  pending: "warning",
  invited: "info",
  archived: "secondary",
};

const getRowId = (row: DemoUser) => row.id;

const columns = [
  textColumn<DemoUser>({ id: "id", header: "#", accessor: (row) => row.id, size: 90 }),
  textColumn<DemoUser>({ id: "name", header: "Name", accessor: (row) => row.name, size: 200 }),
  textColumn<DemoUser>({ id: "role", header: "Role", accessor: (row) => row.role, size: 120 }),
  statusColumn<DemoUser>({
    id: "status",
    header: "Status",
    accessor: (row) => row.status,
    order: ["active", "pending", "invited", "archived"],
    size: 130,
    render: (value) => (
      <Badge variant={STATUS_VARIANT[value] ?? "secondary"} size="sm">
        {value}
      </Badge>
    ),
  }),
  numberColumn<DemoUser>({ id: "logins", header: "Logins", accessor: (row) => row.logins, size: 110 }),
  currencyColumn<DemoUser>({ id: "spend", header: "Spend", accessor: (row) => row.spend, currency: "USD", size: 130 }),
  dateColumn<DemoUser>({ id: "joined", header: "Joined", accessor: (row) => row.joined, size: 140 }),
];

let bigData: DemoUser[] | null = null;
/** Built on first use, not at import: 100k rows is ~25ms the playground shouldn't pay upfront. */
function getBigData() {
  bigData ??= makeUsers(100_000, 11);
  return bigData;
}

/* -------------------------------------------------------------------------------------------------
 * 100k client rows
 * -----------------------------------------------------------------------------------------------*/

export function VirtualTableDemo() {
  const [mode, setMode] = useState<"table" | "grid">("table");
  const [data] = useState(getBigData);
  const { table } = useDataTable<DemoUser>({
    data,
    columns,
    getRowId,
    getRowLabel: (row) => row.name,
    paginate: false,
    defaultSorting: [{ id: "spend", desc: true }],
  });
  // The grid's focused row must stay mounted; the virtualizer asks the grid through this.
  const gridHolder = useRef<DataTableGrid<DemoUser> | null>(null);
  const virtual = useDataTableVirtualizer(table, {
    overscan: 10,
    keepMounted: () => gridHolder.current?.keepMounted() ?? [],
  });
  const grid = useDataTableGrid(table, { virtualizer: virtual });
  useEffect(() => {
    gridHolder.current = grid;
  });

  return (
    <PreviewFrame
      title="100,000 rows, virtualized"
      description="Only the rows in view are in the DOM (between spacer rows); aria-rowcount and aria-rowindex keep the full size known to screen readers. Sort any column: the scroll resets to the top. In grid mode, PageUp / PageDown and Ctrl+End move through rows that are not rendered yet. Browser find-in-page can only see rendered rows."
      meta="data-table-virtual.tsx"
      controls={
        <Segmented
          label="Mode"
          value={mode}
          options={[
            { value: "table", label: "Table" },
            { value: "grid", label: "Grid" },
          ]}
          onChange={setMode}
        />
      }
    >
      <RenderProbe label="Virtual table">
        <div className="w-full min-w-0">
          <p className="mb-2 text-sm text-muted-foreground">
            {new Intl.NumberFormat().format(data.length)} rows · rendered window only
          </p>
          <DataTable
            table={table}
            components={TABLE_COMPONENTS}
            caption="All users"
            density="compact"
            stickyHeader
            striped
            maxHeight="26rem"
            scrollAreaLabel="All users"
            features={mode === "grid" ? [virtual, grid] : [virtual]}
          />
        </div>
      </RenderProbe>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Infinite server table
 * -----------------------------------------------------------------------------------------------*/

const SERVER_TOTAL = 5000;
const PAGE = 50;

/** A fake API: sorts server-side, pages by cursor, honours Slow network / Fail requests. */
function useMockServer() {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  return (cursor: number | undefined, sort: { id: string; desc: boolean } | undefined, signal: AbortSignal) =>
    new Promise<{ items: DemoUser[]; nextCursor: number | null; total: number }>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (failNetwork && (cursor ?? 0) > 0) {
          reject(new Error("The server didn’t respond (simulated)."));
          return;
        }
        const all = getBigData().slice(0, SERVER_TOTAL);
        const sorted = sort
          ? [...all].sort((a, b) => {
              const key = sort.id as keyof DemoUser;
              const x = a[key] ?? "";
              const y = b[key] ?? "";
              const order = x < y ? -1 : x > y ? 1 : 0;
              return sort.desc ? -order : order;
            })
          : all;
        const start = cursor ?? 0;
        resolve({
          items: sorted.slice(start, start + PAGE),
          nextCursor: start + PAGE < SERVER_TOTAL ? start + PAGE : null,
          total: SERVER_TOTAL,
        });
      }, BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0));
      signal.addEventListener("abort", () => {
        window.clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      });
    });
}

const serverColumns = [selectionColumn<DemoUser>({ scope: "all" }), ...columns];

export function InfiniteTableDemo() {
  const server = useMockServer();
  const [sorting, setSorting] = useState<{ id: string; desc: boolean }[]>([]);
  const [allMatching, setAllMatching] = useState(false);
  const infinite = useInfiniteRows<DemoUser, number>({
    fetchPage: (cursor, { signal }) => server(cursor, sorting[0], signal),
    getItemId: getRowId,
    queryKey: JSON.stringify(sorting),
  });
  const { table } = useDataTable<DemoUser>({
    data: infinite.items,
    columns: serverColumns,
    getRowId,
    getRowLabel: (row) => row.name,
    mode: "server",
    paginate: false,
    sorting,
    onSortingChange: setSorting,
    totalCount: infinite.total,
  });
  const virtual = useDataTableVirtualizer(table, { totalRows: infinite.total ?? -1, estimateRowHeight: 40 });
  const end = useDataTableInfinite(table, { infinite, virtualizer: virtual, allMatchingSelected: allMatching });
  const selected = Object.keys(table.getState().rowSelection).length;

  return (
    <PreviewFrame
      title="Infinite server table"
      description="Pages of 50 load as you near the end (one request at a time; a sort change aborts the request in flight and drops its result). Turn on Fail requests to see the error row with Retry — loaded rows stay. 'Select all matching' keeps rows that arrive later selected."
      meta="data-table-virtual.tsx (useInfiniteRows, useDataTableInfinite)"
    >
      <RenderProbe label="Infinite table">
        <div className="w-full min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-3 text-sm">
            <span className="text-muted-foreground" aria-live="polite">
              {infinite.items.length} of {infinite.total ?? "?"} loaded · {selected} selected
            </span>
            <button
              type="button"
              aria-pressed={allMatching}
              onClick={() => {
                const next = !allMatching;
                setAllMatching(next);
                table.toggleAllRowsSelected(next);
              }}
              className="rounded-md border border-border px-2.5 py-1 font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none aria-pressed:bg-accent"
            >
              {allMatching ? `All ${infinite.total ?? ""} matching selected` : "Select all matching"}
            </button>
          </div>
          <DataTable
            table={table}
            components={TABLE_COMPONENTS}
            caption="Users (server)"
            density="compact"
            stickyHeader
            maxHeight="24rem"
            status={infinite.status === "loading" ? "loading" : "idle"}
            scrollAreaLabel="Users (server)"
            features={[virtual, end]}
          />
        </div>
      </RenderProbe>
    </PreviewFrame>
  );
}
