import { useState } from "react";
import {
  DataTable,
  DataTableGroupByMenu,
  DataTableToolbar,
  currencyColumn,
  dateColumn,
  numberColumn,
  selectionColumn,
  statusColumn,
  textColumn,
  useDataTable,
  useDataTableColumnControls,
  useDataTableExpansion,
  useDataTableGrid,
  useDataTableGrouping,
  useLazyTreeChildren,
  expanderColumn,
} from "@/registry/ui/data-table";
import { Badge, type BadgeVariant } from "@/registry/ui/badge";
import { PreviewFrame } from "../../components/PreviewFrame";
import { RenderProbe } from "../../components/RenderProbe";
import { Segmented } from "../../components/Segmented";
import { usePlaygroundSettings } from "../../lib/settings";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS } from "../../lib/mock";
import { TABLE_COMPONENTS } from "./PowerTableDemo";

/* -------------------------------------------------------------------------------------------------
 * Tree
 * -----------------------------------------------------------------------------------------------*/

interface FileNode {
  id: string;
  name: string;
  kind: "folder" | "file";
  size: number;
  modified: string;
  children?: FileNode[];
  /** Children exist on the server but are not loaded yet. */
  lazy?: boolean;
}

const FILES: FileNode[] = [
  {
    id: "src",
    name: "src",
    kind: "folder",
    size: 48_200,
    modified: "2026-12-12",
    children: [
      {
        id: "src/registry",
        name: "registry",
        kind: "folder",
        size: 41_000,
        modified: "2026-12-12",
        children: [
          { id: "src/registry/types.ts", name: "types.ts", kind: "file", size: 2_100, modified: "2026-11-02" },
          { id: "src/registry/ui", name: "ui", kind: "folder", size: 38_900, modified: "2026-12-12", lazy: true },
        ],
      },
      { id: "src/main.tsx", name: "main.tsx", kind: "file", size: 640, modified: "2026-10-18" },
    ],
  },
  { id: "docs", name: "docs", kind: "folder", size: 12_400, modified: "2026-12-01", lazy: true },
  { id: "package.json", name: "package.json", kind: "file", size: 1_900, modified: "2026-12-14" },
];

const fileColumns = [
  selectionColumn<FileNode>({ headerLabel: "Select all files" }),
  textColumn<FileNode>({ id: "name", header: "Name", accessor: (row) => row.name, size: 260 }),
  textColumn<FileNode>({ id: "kind", header: "Kind", accessor: (row) => row.kind, size: 100 }),
  numberColumn<FileNode>({
    id: "size",
    header: "Size",
    accessor: (row) => row.size / 1000,
    size: 120,
    format: { style: "unit", unit: "kilobyte", maximumFractionDigits: 1 },
  }),
  dateColumn<FileNode>({ id: "modified", header: "Modified", accessor: (row) => row.modified, size: 140 }),
];

function useLoadChildren() {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  return (row: FileNode, { signal }: { signal: AbortSignal }) =>
    new Promise<FileNode[]>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (failNetwork) {
          reject(new Error("Couldn't list the folder (simulated)."));
          return;
        }
        resolve(
          Array.from({ length: 4 }, (_, i) => ({
            id: `${row.id}/item-${i + 1}`,
            name: i === 0 ? "nested" : `file-${i}.ts`,
            kind: i === 0 ? ("folder" as const) : ("file" as const),
            size: 900 * (i + 1),
            modified: "2026-12-1" + String(i),
            lazy: i === 0,
          })),
        );
      }, BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0));
      signal.addEventListener("abort", () => {
        window.clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      });
    });
}

export function TreeTableDemo() {
  const [mode, setMode] = useState<"table" | "treegrid">("treegrid");
  const loadChildren = useLoadChildren();
  const lazy = useLazyTreeChildren<FileNode>({
    data: FILES,
    loadChildren,
    getRowId: (row) => row.id,
    getChildren: (row) => row.children,
    hasChildren: (row) => row.kind === "folder" && (Boolean(row.children?.length) || Boolean(row.lazy)),
  });
  const { table } = useDataTable<FileNode>({
    data: lazy.data,
    columns: fileColumns,
    getRowId: (row) => row.id,
    getRowLabel: (row) => row.name,
    getSubRows: lazy.getSubRows,
    getRowCanExpand: lazy.getRowCanExpand,
    paginate: false,
    defaultExpanded: { src: true },
  });
  const expansion = useDataTableExpansion(table, { lazyChildren: lazy, expandAllButton: true });
  const grid = useDataTableGrid(table, { treegrid: true });
  const selected = table.getSelectedRowModel().flatRows.length;

  return (
    <PreviewFrame
      title="Tree data"
      description="Folders expand in place (indented, leaves aligned); 'ui' and 'docs' load their children on first expand — turn on Fail requests for the Retry. Selecting a folder selects everything inside; a partly selected folder shows the mixed state. As a treegrid: ← collapses or goes to the parent, → expands, aria-level / setsize / posinset describe the structure."
      meta="data-table-expansion.tsx"
      controls={
        <Segmented
          label="Semantics"
          value={mode}
          options={[
            { value: "treegrid", label: "Treegrid" },
            { value: "table", label: "Table" },
          ]}
          onChange={setMode}
        />
      }
    >
      <RenderProbe label="Tree">
        <div className="w-full min-w-0">
          <p className="mb-2 text-sm text-muted-foreground" aria-live="polite">
            {selected} selected
          </p>
          <DataTable
            table={table}
            components={TABLE_COMPONENTS}
            caption="Repository files"
            density="compact"
            scrollAreaLabel="Repository files"
            features={mode === "treegrid" ? [expansion, grid] : [expansion]}
          />
        </div>
      </RenderProbe>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Grouped orders
 * -----------------------------------------------------------------------------------------------*/

interface OrderRow {
  id: string;
  customer: string;
  region: string;
  channel: string;
  status: string;
  placed: string;
  items: number;
  total: number;
}

const REGIONS = ["North", "South", "East", "West"];
const CHANNELS = ["Web", "Store", "Phone"];
const ORDER_STATUSES = ["open", "paid", "shipped", "refunded"];
const CUSTOMERS = ["Zoë Ames", "Ingrid Olsen", "Hiroshi Tanaka", "Åsa Lindqvist", "Émile Dubois", "Søren Kristensen"];

function makeOrders(count: number): OrderRow[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `ord-${1000 + i}`,
    customer: CUSTOMERS[i % CUSTOMERS.length] ?? "Zoë Ames",
    region: REGIONS[(i * 7) % REGIONS.length] ?? "North",
    channel: CHANNELS[(i * 5) % CHANNELS.length] ?? "Web",
    status: ORDER_STATUSES[(i * 3) % ORDER_STATUSES.length] ?? "open",
    placed: `2026-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + ((i * 11) % 28)).padStart(2, "0")}`,
    items: 1 + ((i * 13) % 9),
    total: Math.round(((i * 7919) % 50000) + 999) / 100,
  }));
}

const ORDERS = makeOrders(180);

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  open: "info",
  paid: "success",
  shipped: "secondary",
  refunded: "warning",
};

const orderColumns = [
  textColumn<OrderRow>({ id: "id", header: "Order", accessor: (row) => row.id, size: 130, enableHiding: false }),
  textColumn<OrderRow>({ id: "customer", header: "Customer", accessor: (row) => row.customer, size: 180, aggregation: "uniqueCount" }),
  textColumn<OrderRow>({ id: "region", header: "Region", accessor: (row) => row.region, size: 120 }),
  textColumn<OrderRow>({ id: "channel", header: "Channel", accessor: (row) => row.channel, size: 110 }),
  statusColumn<OrderRow>({
    id: "status",
    header: "Status",
    accessor: (row) => row.status,
    order: ORDER_STATUSES,
    size: 120,
    render: (value) => (
      <Badge variant={STATUS_VARIANT[value] ?? "secondary"} size="sm">
        {value}
      </Badge>
    ),
  }),
  dateColumn<OrderRow>({ id: "placed", header: "Placed", accessor: (row) => row.placed, size: 140, aggregation: "max" }),
  numberColumn<OrderRow>({ id: "items", header: "Items", accessor: (row) => row.items, size: 100, aggregation: "avg", format: { maximumFractionDigits: 1 } }),
  currencyColumn<OrderRow>({ id: "total", header: "Total", accessor: (row) => row.total, currency: "USD", size: 130, aggregation: "sum" }),
];

export function GroupedOrdersDemo() {
  const [scope, setScope] = useState<"filtered" | "page">("filtered");
  const { table } = useDataTable<OrderRow>({
    data: ORDERS,
    columns: orderColumns,
    getRowId: (row) => row.id,
    enableGrouping: true,
    defaultGrouping: ["region"],
    pageSize: 20,
  });
  const controls = useDataTableColumnControls(table, { groupable: true, headerMenu: true });
  const grouping = useDataTableGrouping(table, { totals: true, totalsScope: scope, stickyFooter: true });

  return (
    <PreviewFrame
      title="Grouped orders with totals"
      description="Group by one or more columns from Group by or a header menu. Group rows show the count and each column's aggregate in the column's own format (sum of money is money, max of dates is a date, unique customers is a count). The sticky footer totals the filtered rows or just this page."
      meta="data-table-grouping.tsx"
      controls={
        <Segmented
          label="Totals"
          value={scope}
          options={[
            { value: "filtered", label: "All rows" },
            { value: "page", label: "This page" },
          ]}
          onChange={setScope}
        />
      }
    >
      <RenderProbe label="Grouped orders">
        <div className="w-full min-w-0">
          <DataTableToolbar actions={<DataTableGroupByMenu table={table} />} />
          <DataTable
            table={table}
            components={TABLE_COMPONENTS}
            caption="Orders by region"
            stickyHeader
            maxHeight="28rem"
            scrollAreaLabel="Orders by region"
            features={[controls, grouping]}
          />
        </div>
      </RenderProbe>
    </PreviewFrame>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Detail rows
 * -----------------------------------------------------------------------------------------------*/

interface Shipment {
  carrier: string;
  eta: string;
}

const detailColumns = [expanderColumn<OrderRow>(), ...orderColumns.slice(0, 2), ...orderColumns.slice(4)];

export function OrderDetailsDemo() {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const latency = BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0);
  const { table } = useDataTable<OrderRow>({
    data: ORDERS,
    columns: detailColumns,
    getRowId: (row) => row.id,
    getRowLabel: (row) => row.id,
    getRowCanExpand: () => true,
    pageSize: 6,
  });
  const expansion = useDataTableExpansion<OrderRow, Shipment>(table, {
    expandAllButton: true,
    loadDetail: (row, { signal }) =>
      new Promise((resolve, reject) => {
        const timer = window.setTimeout(
          () => (failNetwork ? reject(new Error("failed")) : resolve({ carrier: row.channel === "Store" ? "Pickup" : "DHL", eta: row.placed })),
          latency,
        );
        signal.addEventListener("abort", () => {
          window.clearTimeout(timer);
          reject(new DOMException("Aborted", "AbortError"));
        });
      }),
    renderDetail: (row, { data }) => (
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Customer</dt>
        <dd>{row.customer}</dd>
        <dt className="text-muted-foreground">Carrier</dt>
        <dd>{data?.carrier}</dd>
        <dt className="text-muted-foreground">Shipped on</dt>
        <dd>{data?.eta}</dd>
      </dl>
    ),
  });
  return (
    <PreviewFrame
      title="Expandable detail rows"
      description="Each row opens a full-width detail region (Collapsible; instant under reduced motion). Details load on first open with a skeleton, show Retry on failure, and are cached afterwards."
      meta="data-table-expansion.tsx"
    >
      <DataTable
        table={table}
        components={TABLE_COMPONENTS}
        caption="Orders with details"
        striped
        scrollAreaLabel="Orders with details"
        features={[expansion]}
      />
    </PreviewFrame>
  );
}
