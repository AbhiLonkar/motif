import { useMemo, useState } from "react";
import {
  DataTable,
  DataTableToolbar,
  DataTableSearch,
  DataTablePagination,
  useDataTable,
  textColumn,
  numberColumn,
  currencyColumn,
  dateColumn,
  statusColumn,
  userColumn,
  linkColumn,
  type DataTableStatus,
} from "@/registry/ui/data-table";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
  TableCaption,
} from "@/registry/ui/table";
import { Badge, type BadgeVariant } from "@/registry/ui/badge";
import { Avatar } from "@/registry/ui/avatar";
import { Pagination, PageSizeSelect, RangeLabel } from "@/registry/ui/pagination";
import { PreviewFrame } from "../../components/PreviewFrame";
import { Segmented } from "../../components/Segmented";
import { RenderProbe } from "../../components/RenderProbe";
import { makeUsers, type DemoUser } from "./mock-users";

/** The Table family supplied to DataTable (a registry family may not import another). */
const TABLE_COMPONENTS = {
  Table,
  TableHeader,
  TableBody,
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

const STATUS_ORDER = ["active", "pending", "invited", "archived"];

const USERS = makeUsers(500);

export function UsersTableDemo() {
  const [status, setStatus] = useState<DataTableStatus>("idle");
  const [search, setSearch] = useState("");

  const columns = useMemo(
    () => [
      userColumn<DemoUser>({
        header: "Person",
        accessor: (row) => ({ name: row.name, email: row.email }),
        render: (value) => (
          <div className="flex min-w-0 items-center gap-2">
            <Avatar size="sm" name={value.name} />
            <div className="min-w-0">
              <div className="truncate font-medium">{value.name}</div>
              <div className="truncate text-xs text-muted-foreground">{value.email}</div>
            </div>
          </div>
        ),
      }),
      statusColumn<DemoUser>({
        header: "Status",
        accessor: (row) => row.status,
        order: STATUS_ORDER,
        render: (value) => (
          <Badge variant={STATUS_VARIANT[value] ?? "secondary"} size="sm">
            {value}
          </Badge>
        ),
      }),
      textColumn<DemoUser>({ header: "Role", accessor: (row) => row.role }),
      numberColumn<DemoUser>({ header: "Logins", accessor: (row) => row.logins }),
      currencyColumn<DemoUser>({
        header: "Spend",
        accessor: (row) => row.spend,
        currency: "USD",
      }),
      dateColumn<DemoUser>({ header: "Joined", accessor: (row) => row.joined }),
      linkColumn<DemoUser>({
        header: "Profile",
        accessor: () => "View",
        href: (row) => `#user-${row.id}`,
      }),
    ],
    [],
  );

  // A filtered view, so the "no results" state is reachable from the search box.
  const data = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return USERS;
    return USERS.filter((user) =>
      [user.name, user.email, user.role, user.status].some((field) =>
        field.toLowerCase().includes(query),
      ),
    );
  }, [search]);

  const { table } = useDataTable<DemoUser>({
    data,
    columns,
    getRowId: (row) => row.id,
    pageSize: 8,
    defaultSorting: [{ id: "Person", desc: false }],
  });

  const controls = (
    <Segmented
      label="State"
      value={status}
      options={[
        { value: "idle", label: "Idle" },
        { value: "loading", label: "First load" },
        { value: "refetching", label: "Refetching" },
        { value: "error", label: "Error" },
      ]}
      onChange={setStatus}
    />
  );

  return (
    <PreviewFrame
      title="Users admin (client-side, 500 rows)"
      description="Column presets rendering with Badge, Avatar and a real link. Sort by any header (Shift+click adds a second column), search to reach the no-results state, and switch states to see skeletons on first load versus a progress bar that keeps the rows during a refetch."
      meta="data-table.tsx"
      controls={controls}
    >
      <RenderProbe label="Users table">
        <div className="w-full min-w-0">
          <DataTableToolbar>
            <DataTableSearch
              value={search}
              onValueChange={setSearch}
              resultCount={data.length}
              containerClassName="w-64 max-w-full"
            />
          </DataTableToolbar>

          <DataTable
            table={table}
            components={TABLE_COMPONENTS}
            caption="Users"
            status={status}
            filtered={search.trim() !== ""}
            onClearFilters={() => setSearch("")}
            onRetry={() => setStatus("idle")}
            striped
            scrollAreaLabel="Users"
          />

          <DataTablePagination
            table={table}
            render={({ page, pageCount, pageSize, totalItems, goTo, setPageSize }) => (
              <>
                <RangeLabel page={page} pageSize={pageSize} totalItems={totalItems} />
                <div className="flex items-center gap-2">
                  <PageSizeSelect
                    page={page}
                    pageSize={pageSize}
                    options={[8, 16, 32]}
                    // The helper keeps the first visible row on screen; apply both parts.
                    onPageSizeChange={(size, nextPage) => {
                      setPageSize(size);
                      goTo(nextPage);
                    }}
                  />
                  <Pagination page={page} totalPages={pageCount} onPageChange={goTo} />
                </div>
              </>
            )}
          />
        </div>
      </RenderProbe>
    </PreviewFrame>
  );
}
