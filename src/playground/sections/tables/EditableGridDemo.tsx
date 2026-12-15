import { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  DataTable,
  actionsColumn,
  booleanColumn,
  currencyColumn,
  dateColumn,
  numberColumn,
  textColumn,
  useDataTable,
  useDataTableEditing,
  useDataTableGrid,
} from "@/registry/ui/data-table";
import { ConfirmProvider, useConfirm } from "@/registry/ui/alert-dialog";
import { toast } from "@/registry/ui/toast";
import { required, maxLength } from "@/registry/ui/form/validators";
import { KeyboardMap } from "../../components/KeyboardMap";
import { PreviewFrame } from "../../components/PreviewFrame";
import { RenderProbe } from "../../components/RenderProbe";
import { Segmented } from "../../components/Segmented";
import { usePlaygroundSettings } from "../../lib/settings";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS } from "../../lib/mock";
import { TABLE_COMPONENTS } from "./PowerTableDemo";

// A type alias (not an interface), so the Form family's validators — typed against a plain
// record of values — accept it as the row.
type Product = {
  id: string;
  name: string;
  sku: string;
  supplier: string;
  price: number | null;
  stock: number;
  restock: string | null;
  active: boolean;
  locked?: boolean;
};

const SUPPLIERS = ["Acme Tools", "Bolt & Co", "Cogworks", "Dynamo Ltd", "Élan Supply", "Forge Partners"];

const INITIAL: Product[] = [
  { id: "p1", name: "Anvil", sku: "ANV-001", supplier: "Acme Tools", price: 129, stock: 12, restock: "2026-12-20", active: true },
  { id: "p2", name: "Ball-peen hammer", sku: "HAM-014", supplier: "Bolt & Co", price: 24.5, stock: 140, restock: null, active: true },
  { id: "p3", name: "Chisel set", sku: "CHI-220", supplier: "Cogworks", price: 58, stock: 0, restock: "2027-01-08", active: false },
  { id: "p4", name: "Drift punch", sku: "DRP-003", supplier: "Dynamo Ltd", price: 11.25, stock: 64, restock: null, active: true, locked: true },
  { id: "p5", name: "Engineer's square", sku: "ENG-090", supplier: "Élan Supply", price: 32, stock: 9, restock: "2026-12-29", active: true },
];

const getRowId = (row: Product) => row.id;

/** Fake supplier search: async, abortable (the editor aborts on every keystroke). */
function searchSuppliers(query: string, { signal }: { signal: AbortSignal }) {
  return new Promise<{ value: string; label: string }[]>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      const q = query.trim().toLowerCase();
      resolve(SUPPLIERS.filter((name) => name.toLowerCase().includes(q)).map((name) => ({ value: name, label: name })));
    }, 250);
    signal.addEventListener("abort", () => {
      window.clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
}

/** Built once per grid; reads the latest rows and delete handler through refs at event time. */
function makeColumns(getRows: () => Product[], onDelete: (row: Product) => void) {
  return [
    textColumn<Product>({
      id: "name",
      header: "Product",
      accessor: (row) => row.name,
      size: 200,
      editor: { type: "text", maxLength: 60 },
      // The Form family's validators fit cell validation unchanged.
      validate: [required("Give the product a name"), maxLength(60)],
    }),
    textColumn<Product>({
      id: "sku",
      header: "SKU",
      accessor: (row) => row.sku,
      size: 120,
      editor: { type: "text", getCanEdit: (row) => !row.locked },
      validate: (value) => (/^[A-Z]{3}-\d{3}$/.test(String(value)) ? undefined : "Use the form ABC-123"),
      // Server-side uniqueness check (simulated): aborted if the user edits again.
      validateAsync: async (value, { signal, row }) => {
        await new Promise((resolve) => window.setTimeout(resolve, 400));
        if (signal.aborted) return undefined;
        return getRows().some((other) => other.sku === value && other.id !== row.id)
          ? "That SKU is already used"
          : undefined;
      },
    }),
    textColumn<Product>({
      id: "supplier",
      header: "Supplier",
      accessor: (row) => row.supplier,
      size: 170,
      editor: { type: "combobox", loadOptions: searchSuppliers, options: SUPPLIERS.map((name) => ({ value: name, label: name })) },
    }),
    currencyColumn<Product>({
      id: "price",
      header: "Price",
      accessor: (row) => row.price,
      currency: "USD",
      size: 110,
      editor: { type: "number", min: 0, step: 0.01 },
    }),
    numberColumn<Product>({
      id: "stock",
      header: "Stock",
      accessor: (row) => row.stock,
      size: 90,
      editor: { type: "number", min: 0, max: 100000 },
    }),
    dateColumn<Product>({
      id: "restock",
      header: "Restock",
      accessor: (row) => row.restock,
      size: 140,
      editor: { type: "date", min: "2026-01-01" },
    }),
    booleanColumn<Product>({ id: "active", header: "Active", accessor: (row) => row.active, size: 90, editor: { type: "boolean" } }),
    actionsColumn<Product>({
      render: (row) => (
        <button
          type="button"
          aria-label={`Delete ${row.name}`}
          onClick={() => onDelete(row)}
          className="inline-flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Trash2 aria-hidden className="size-4" />
        </button>
      ),
    }),
  ];
}

function EditableGrid({ mode }: { mode: "cell" | "batch" }) {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const confirm = useConfirm();
  const [rows, setRows] = useState(INITIAL);
  const latency = BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0);
  const fakeRequest = () =>
    new Promise<void>((resolve, reject) =>
      window.setTimeout(() => (failNetwork ? reject(new Error("The server rejected the change (simulated)")) : resolve()), latency),
    );

  // The delete button needs the editing controller, which needs the columns: the columns call
  // through a ref that is pointed at the controller after each render.
  const rowsRef = useRef(rows);
  const deleteRef = useRef<(id: string) => void>(() => undefined);
  const [columns] = useState(() =>
    makeColumns(
      () => rowsRef.current,
      (row) => deleteRef.current(row.id),
    ),
  );

  const editing = useDataTableEditing<Product>({
    data: rows,
    columns,
    getRowId,
    mode,
    onCellEdit: async (edit) => {
      await fakeRequest();
      setRows((current) => current.map((row) => (row.id === edit.rowId ? edit.row : row)));
    },
    onCellEditError: (error) => toast.error(error instanceof Error ? error.message : "Couldn't save"),
    onSave: async (changes) => {
      await fakeRequest();
      // Simulate one row failing server validation when it has no stock and is active.
      const rowErrors: Record<string, Record<string, string>> = {};
      for (const change of changes) {
        if (change.type === "update" && change.row.active && change.row.stock === 0) {
          rowErrors[change.rowId] = { stock: "Active products need stock" };
        }
      }
      setRows((current) => {
        let next = current;
        for (const change of changes) {
          if (rowErrors[change.rowId]) continue;
          if (change.type === "update") next = next.map((row) => (row.id === change.rowId ? change.row : row));
          if (change.type === "create") next = [...next, change.row];
          if (change.type === "delete") next = next.filter((row) => row.id !== change.rowId);
        }
        return next;
      });
      const failed = Object.keys(rowErrors).length;
      if (failed === 0) toast.success(`${changes.length} change${changes.length === 1 ? "" : "s"} saved`);
      return { rowErrors };
    },
    onSaveError: () => toast.error("Couldn't save your changes"),
    onRowAdd: async (row) => {
      await fakeRequest();
      setRows((current) => [...current, row]);
    },
    onRowDelete: async (row) => {
      await fakeRequest();
      setRows((current) => current.filter((other) => other.id !== row.id));
    },
    onRowError: (error) => toast.error(error instanceof Error ? error.message : "Something went wrong"),
    confirmDelete: (row) =>
      confirm({
        title: `Delete ${row.name}?`,
        description: mode === "batch" ? "It is removed when you save." : "This can't be undone.",
        confirmLabel: "Delete",
        destructive: true,
      }),
  });
  useEffect(() => {
    rowsRef.current = rows;
    deleteRef.current = (id) => void editing.deleteRow(id);
  });

  const { table } = useDataTable<Product>({
    data: editing.data,
    columns,
    getRowId,
    getRowLabel: (row) => row.name,
    paginate: false,
    enableColumnPinning: true,
  });
  const grid = useDataTableGrid(table, { editing });

  return (
    <div className="w-full min-w-0">
      <div className="mb-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            const id = editing.addRow({
              id: `p${Date.now().toString(36)}`,
              name: "",
              sku: "",
              supplier: "",
              price: null,
              stock: 0,
              restock: null,
              active: false,
            });
            grid.focusCell(id, undefined, { edit: true });
          }}
          className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-sm font-medium hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Plus aria-hidden className="size-4" />
          Add product
        </button>
        <span className="text-sm text-muted-foreground">Drift punch is read-only for its SKU.</span>
      </div>
      <DataTable
        table={table}
        components={TABLE_COMPONENTS}
        caption="Inventory"
        stickyHeader
        maxHeight="26rem"
        scrollAreaLabel="Inventory"
        features={[grid]}
      />
    </div>
  );
}

const GRID_KEYS = [
  { keys: ["←", "→", "↑", "↓"], action: "Move between cells (flipped in RTL)" },
  { keys: ["Home", "End"], action: "First / last cell in the row" },
  { keys: ["Ctrl+Home", "Ctrl+End"], action: "First / last cell in the grid" },
  { keys: ["PageUp", "PageDown"], action: "Move a page of rows" },
  { keys: ["Enter", "F2"], action: "Edit the cell (or enter a cell with controls)" },
  { keys: ["A–Z, 0–9"], action: "Start editing with that character" },
  { keys: ["Space"], action: "Toggle a yes / no cell" },
  { keys: ["Enter", "Tab"], action: "Commit and move down / to the next editable cell" },
  { keys: ["Escape"], action: "Close the editor's popup, then cancel the edit" },
  { keys: ["Ctrl+C", "Ctrl+V"], action: "Copy / paste the focused cell" },
  { keys: ["Ctrl+Z", "Ctrl+Y"], action: "Undo / redo a draft (batch mode)" },
];

export function EditableGridDemo() {
  const [mode, setMode] = useState<"cell" | "batch">("cell");
  return (
    <PreviewFrame
      title="Editable grid"
      description="role=grid with one tab stop. Cell mode saves each edit optimistically (turn on Fail requests to see the rollback, the error state with Retry and the toast). Batch mode collects drafts behind a Save / Discard bar with undo / redo; saving an active product with no stock fails for that row only. Validation runs sync, then async (SKU uniqueness)."
      meta="data-table-grid.tsx · data-table-editing.tsx"
      controls={
        <Segmented
          label="Save mode"
          value={mode}
          options={[
            { value: "cell", label: "Per cell" },
            { value: "batch", label: "Batch" },
          ]}
          onChange={setMode}
        />
      }
    >
      <KeyboardMap title="Data grid" source="APG Data Grid" bindings={GRID_KEYS} />
      <RenderProbe label="Editable grid">
        <ConfirmProvider>
          {/* Remount on mode change: drafts belong to one mode. */}
          <EditableGrid key={mode} mode={mode} />
        </ConfirmProvider>
      </RenderProbe>
    </PreviewFrame>
  );
}
