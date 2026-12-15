import { useState } from "react";
import { Archive } from "lucide-react";
import {
  DataTable,
  DataTableCardControls,
  DataTablePagination,
  currencyColumn,
  dateColumn,
  numberColumn,
  selectionColumn,
  statusColumn,
  textColumn,
  useDataTable,
  useDataTableCards,
  useDataTableEditing,
} from "@/registry/ui/data-table";
import { Badge, type BadgeVariant } from "@/registry/ui/badge";
import { Pagination } from "@/registry/ui/pagination";
import { toast } from "@/registry/ui/toast";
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
const STATUSES = ["active", "pending", "invited", "archived"];
const ROLES = ["Owner", "Admin", "Editor", "Viewer", "Billing"];

const getRowId = (row: DemoUser) => row.id;

const columns = [
  selectionColumn<DemoUser>(),
  textColumn<DemoUser>({
    id: "name",
    header: "Name",
    accessor: (row) => row.name,
    size: 200,
    mobile: "title",
    editor: { type: "text", maxLength: 60 },
    validate: (value) => (String(value ?? "").trim() ? undefined : "Give the member a name"),
  }),
  textColumn<DemoUser>({ id: "email", header: "Email", accessor: (row) => row.email, size: 260, mobile: "subtitle" }),
  statusColumn<DemoUser>({
    id: "status",
    header: "Status",
    accessor: (row) => row.status,
    order: STATUSES,
    size: 130,
    mobile: "badge",
    render: (value) => (
      <Badge variant={STATUS_VARIANT[value] ?? "secondary"} size="sm">
        {value}
      </Badge>
    ),
  }),
  textColumn<DemoUser>({
    id: "role",
    header: "Role",
    accessor: (row) => row.role,
    size: 120,
    mobile: "meta",
    editor: { type: "select", options: ROLES.map((role) => ({ value: role, label: role })) },
  }),
  currencyColumn<DemoUser>({ id: "spend", header: "Spend", accessor: (row) => row.spend, currency: "USD", size: 130, mobile: "meta" }),
  numberColumn<DemoUser>({
    id: "logins",
    header: "Logins",
    accessor: (row) => row.logins,
    size: 110,
    mobile: "detail",
    editor: { type: "number", min: 0 },
  }),
  dateColumn<DemoUser>({ id: "joined", header: "Joined", accessor: (row) => row.joined, size: 140, mobile: "detail" }),
];

const INITIAL = makeUsers(36, 3);

/**
 * The same table at 375px: a `<ul>` of cards (heading, subtitle, badge, meta, Show more),
 * Sort-by select, filters in a bottom sheet, a sticky bulk bar, and editing in a sheet that runs
 * the same validation as the grid. Switch to "Table" — sorting, filters, selection and the page
 * carry over, because both layouts render one table instance.
 */
function CardsTable({ force }: { force: boolean }) {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const [rows, setRows] = useState(INITIAL);
  const latency = BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0);

  const editing = useDataTableEditing<DemoUser>({
    data: rows,
    columns,
    getRowId,
    onCellEdit: async (edit) => {
      await new Promise<void>((resolve, reject) =>
        window.setTimeout(() => (failNetwork ? reject(new Error("The server rejected the change (simulated)")) : resolve()), latency),
      );
      setRows((current) => current.map((row) => (row.id === edit.rowId ? edit.row : row)));
    },
    onCellEditError: (error) => toast.error(error instanceof Error ? error.message : "Couldn't save"),
  });

  const { table } = useDataTable<DemoUser>({
    data: editing.data,
    columns,
    getRowId,
    getRowLabel: (row) => row.name,
    pageSize: 6,
    autoResetPageIndex: false,
  });
  const cards = useDataTableCards(table, { force, editing, headingLevel: 4 });
  const statusFilter = (table.getColumn("status")?.getFilterValue() as string | undefined) ?? "";

  const archive = (ids: string[]) => {
    setRows((current) => current.map((row) => (ids.includes(row.id) ? { ...row, status: "archived" } : row)));
    table.resetRowSelection();
    toast.success(`${ids.length} archived`);
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-3">
      <DataTableCardControls
        table={table}
        activeFilterCount={statusFilter ? 1 : 0}
        renderFilters={() => (
          <label className="flex flex-col gap-1 text-sm font-medium">
            Status
            <select
              value={statusFilter}
              onChange={(event) => table.getColumn("status")?.setFilterValue(event.target.value || undefined)}
              className="h-11 rounded-md border border-input bg-background px-3 text-base focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <option value="">Any status</option>
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
        )}
        renderBulkActions={(selected) => (
          <button
            type="button"
            onClick={() => archive(selected.map((row) => row.id))}
            className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
          >
            <Archive aria-hidden className="size-4" />
            Archive
          </button>
        )}
      />
      <DataTable
        table={table}
        components={TABLE_COMPONENTS}
        caption="Team members"
        scrollAreaLabel="Team members"
        filtered={statusFilter !== ""}
        onClearFilters={() => table.getColumn("status")?.setFilterValue(undefined)}
        features={[cards]}
      />
      <DataTablePagination
        table={table}
        render={({ page, pageCount, goTo }) => <Pagination page={page} totalPages={pageCount} onPageChange={goTo} />}
      />
    </div>
  );
}

export function CardsDemo() {
  const [layout, setLayout] = useState<"cards" | "table">("cards");
  return (
    <PreviewFrame
      title="Mobile cards at 375px"
      description="Below the breakpoint the table becomes a list of cards (each column's mobile meta decides where it goes). Sort with the select, filter in a bottom sheet, select cards for the sticky bulk bar, and Edit opens a sheet form validated like the grid. Toggle the layout: sort, filters, selection and page are preserved."
      meta="data-table-cards.tsx"
      controls={
        <Segmented
          label="Layout"
          value={layout}
          options={[
            { value: "cards", label: "Cards" },
            { value: "table", label: "Table" },
          ]}
          onChange={setLayout}
        />
      }
    >
      <RenderProbe label="Cards">
        <div className="mx-auto w-[375px] max-w-full rounded-lg border border-border p-3">
          {/* One instance across layout switches, so the state demonstrably survives. */}
          <CardsTable force={layout === "cards"} />
        </div>
      </RenderProbe>
    </PreviewFrame>
  );
}
