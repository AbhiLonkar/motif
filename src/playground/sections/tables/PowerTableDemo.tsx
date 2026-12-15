import { useState } from "react";
import {
  DataTable,
  DataTablePagination,
  DataTableSavedViewsMenu,
  DataTableSearch,
  DataTableToolbar,
  DataTableViewOptions,
  actionsColumn,
  currencyColumn,
  dateColumn,
  numberColumn,
  selectionColumn,
  statusColumn,
  textColumn,
  useDataTable,
  useDataTableColumnControls,
  useDataTablePersistence,
  useDataTableSavedViews,
} from "@/registry/ui/data-table";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/registry/ui/table";
import { Badge, type BadgeVariant } from "@/registry/ui/badge";
import { Pagination, RangeLabel } from "@/registry/ui/pagination";
import { PreviewFrame } from "../../components/PreviewFrame";
import { RenderProbe } from "../../components/RenderProbe";
import { makeUsers, type DemoUser } from "./mock-users";

export const TABLE_COMPONENTS = {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableRow,
  TableHead,
  TableCell,
  TableCaption,
};

const STATUS_VARIANT: Record<string, BadgeVariant> = {
  active: "success",
  pending: "warning",
  invited: "info",
  archived: "secondary",
};

const USERS = makeUsers(240, 7);
const getRowId = (row: DemoUser) => row.id;

const columns = [
  selectionColumn<DemoUser>(),
  textColumn<DemoUser>({ id: "name", header: "Name", accessor: (row) => row.name, size: 200, headerMenu: true, enableHiding: false }),
  textColumn<DemoUser>({ id: "email", header: "Email", accessor: (row) => row.email, size: 260 }),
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
  actionsColumn<DemoUser>({
    render: (row) => (
      <button
        type="button"
        aria-label={`Open ${row.name}`}
        className="rounded-sm px-2 py-1 text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        Open
      </button>
    ),
  }),
];

const COLUMN_IDS = ["select", "name", "email", "role", "status", "logins", "spend", "joined", "actions"];

/**
 * Column controls end to end: header menus (every column), keyboard + pointer resize, drag
 * reorder, pinning (selection and actions are pinned by default), view options, persistence to
 * localStorage (reload the page: the layout survives) and saved views.
 */
export function PowerTableDemo() {
  const [search, setSearch] = useState("");
  const persisted = useDataTablePersistence({
    storageKey: "motif-playground-power-table",
    version: 1,
    columnIds: COLUMN_IDS,
    defaults: { columnPinning: { start: ["select", "name"], end: ["actions"] } },
  });
  const savedViews = useDataTableSavedViews({ storageKey: "motif-playground-power-table-views", version: 1 });

  const { table } = useDataTable<DemoUser>({
    data: USERS,
    columns,
    getRowId,
    getRowLabel: (row) => row.name,
    pageSize: 10,
    globalFilter: search,
    onGlobalFilterChange: setSearch,
    enableColumnResizing: true,
    enableColumnPinning: true,
    ...persisted.tableOptions,
  });
  const controls = useDataTableColumnControls(table, { headerMenu: true });
  const filteredCount = table.getFilteredRowModel().rows.length;

  const viewsMenu = (
    <DataTableSavedViewsMenu
        views={savedViews.views}
        onSave={(name) =>
          savedViews.save(name, {
            columns: persisted.state,
            sorting: table.getState().sorting,
            columnFilters: table.getState().columnFilters,
            globalFilter: search,
          })
        }
        onApply={(view) => {
          persisted.apply(view.columns);
          table.setSorting(view.sorting);
          setSearch(view.globalFilter);
        }}
        onRemove={savedViews.remove}
      />
  );

  return (
    <PreviewFrame
      title="Power table: resize, reorder, pin, hide, persist"
      description="Every header has a menu (sort, pin to a side, move, autosize, hide). Drag a header edge, or focus the separator and use ←/→ (Shift for bigger steps, Enter to autosize). Drag headers to reorder; Name and the selection column are pinned, Actions is pinned to the end. The layout persists across reloads; save named views from Views."
      meta="data-table-column-controls.tsx · data-table-persistence.tsx"
    >
      <RenderProbe label="Power table">
        <div className="w-full min-w-0">
          <DataTableToolbar
            actions={
              <>
                {viewsMenu}
                <DataTableViewOptions
                  table={table}
                  density={persisted.density}
                  onDensityChange={persisted.setDensity}
                  onReset={persisted.reset}
                />
              </>
            }
          >
            <DataTableSearch value={search} onValueChange={setSearch} resultCount={filteredCount} containerClassName="w-64 max-w-full" />
          </DataTableToolbar>
          <DataTable
            table={table}
            components={TABLE_COMPONENTS}
            caption="Team members"
            density={persisted.density}
            filtered={search !== ""}
            onClearFilters={() => setSearch("")}
            striped
            stickyHeader
            maxHeight="28rem"
            scrollAreaLabel="Team members"
            features={[controls]}
          />
          <DataTablePagination
            table={table}
            render={({ page, pageCount, pageSize, totalItems, goTo }) => (
              <>
                <RangeLabel page={page} pageSize={pageSize} totalItems={totalItems} />
                <Pagination page={page} totalPages={pageCount} onPageChange={goTo} />
              </>
            )}
          />
        </div>
      </RenderProbe>
    </PreviewFrame>
  );
}
