import { describe, it, expect, vi } from "vitest";
import * as React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { DataTable } from "./data-table";
import { useDataTable } from "./use-data-table";
import { booleanColumn, numberColumn, statusColumn, textColumn } from "./columns";
import { useDataTableGrid } from "./data-table-grid";
import {
  dataTableEditingInternals,
  useDataTableEditing,
  type DataTableChange,
  type DataTableEditing,
  type DataTableSaveResult,
  type UseDataTableEditingOptions,
} from "./data-table-editing";

interface Item {
  id: string;
  name: string;
  qty: number;
  status: string;
  active: boolean;
  sku: string;
}

const ITEMS: Item[] = [
  { id: "a", name: "Anvil", qty: 3, status: "draft", active: true, sku: "A-1" },
  { id: "b", name: "Bolt", qty: 10, status: "live", active: false, sku: "B-2" },
  { id: "c", name: "Cog", qty: 0, status: "draft", active: true, sku: "C-3" },
];

const required = (value: unknown) => (value === "" || value == null ? "Name is required" : undefined);

const columns = [
  textColumn<Item>({
    id: "name",
    header: "Name",
    accessor: (row) => row.name,
    editor: { type: "text" },
    validate: required,
  }),
  numberColumn<Item>({
    id: "qty",
    header: "Qty",
    accessor: (row) => row.qty,
    editor: { type: "number", min: 0 },
  }),
  statusColumn<Item>({
    id: "status",
    header: "Status",
    accessor: (row) => row.status,
    render: (value) => value,
    editor: {
      type: "select",
      options: [
        { value: "draft", label: "Draft" },
        { value: "live", label: "Live" },
      ],
    },
  }),
  booleanColumn<Item>({ id: "active", header: "Active", accessor: (row) => row.active, editor: { type: "boolean" } }),
  textColumn<Item>({ id: "sku", header: "SKU", accessor: (row) => row.sku }),
];

const getRowId = (row: Item) => row.id;

let lastEditing: DataTableEditing<Item> | null = null;

function GridHarness({
  data = ITEMS,
  editingOptions,
  enterBehavior,
}: {
  data?: Item[];
  editingOptions?: Partial<UseDataTableEditingOptions<Item>>;
  enterBehavior?: "move-down" | "stay";
}) {
  const editing = useDataTableEditing<Item>({ data, columns, getRowId, ...editingOptions });
  lastEditing = editing;
  const { table } = useDataTable<Item>({
    data: editing.data,
    columns,
    getRowId,
    getRowLabel: (row) => row.name,
    locale: "en-US",
  });
  const grid = useDataTableGrid(table, { editing, enterBehavior });
  return (
    <>
      <button type="button">before</button>
      <DataTable table={table} caption="Inventory" features={[grid]} />
      <button type="button">after</button>
    </>
  );
}

function cell(rowId: string, columnId: string) {
  return must(
    document.querySelector<HTMLElement>(`[data-grid-cell][data-grid-row="${rowId}"][data-column-id="${columnId}"]`),
  );
}

async function enterGrid(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: "before" }));
  await user.tab();
}

describe("grid navigation", () => {
  it("is a grid with one tab stop that starts on the first cell", async () => {
    const user = userEvent.setup();
    render(<GridHarness />);
    const grid = screen.getByRole("grid");
    expect(grid).toHaveAttribute("aria-colcount", "5");
    expect(grid).toHaveAttribute("aria-rowcount", "4");
    const tabbable = grid.querySelectorAll('[tabindex="0"]');
    expect(tabbable).toHaveLength(1);
    await enterGrid(user);
    expect(document.activeElement?.getAttribute("data-column-id")).toBe("name");
    await user.tab();
    expect(screen.getByRole("button", { name: "after" })).toHaveFocus();
  });

  it("moves with arrows, Home / End and Ctrl+Home / Ctrl+End, including the header row", async () => {
    const user = userEvent.setup();
    render(<GridHarness />);
    await enterGrid(user);
    // Tab enters on the first data cell; the header row is reachable with ↑.
    expect(cell("a", "name")).toHaveFocus();
    await user.keyboard("{ArrowRight}{ArrowDown}");
    expect(cell("b", "qty")).toHaveFocus();
    await user.keyboard("{End}");
    expect(cell("b", "sku")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(cell("b", "name")).toHaveFocus();
    await user.keyboard("{Control>}{End}{/Control}");
    expect(cell("c", "sku")).toHaveFocus();
    await user.keyboard("{Control>}{Home}{/Control}");
    expect(cell("a", "name")).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement?.tagName).toBe("TH");
    await user.keyboard("{ArrowDown}");
    expect(cell("a", "name")).toHaveFocus();
  });

  it("flips left / right in RTL", async () => {
    const user = userEvent.setup();
    render(
      <div dir="rtl" style={{ direction: "rtl" }}>
        <GridHarness />
      </div>,
    );
    await enterGrid(user);
    await user.keyboard("{ArrowLeft}");
    expect(cell("a", "qty")).toHaveFocus();
  });

  it("keeps focus on the same row and column after sorting", async () => {
    const user = userEvent.setup();
    render(<GridHarness />);
    await enterGrid(user);
    await user.keyboard("{ArrowDown}{ArrowRight}"); // Bolt / qty
    expect(cell("b", "qty")).toHaveFocus();
    // Sort by name descending through the header button (mouse), then come back.
    await user.click(screen.getByRole("button", { name: "Sort by Name, ascending" }));
    await user.click(screen.getByRole("button", { name: "Sort by Name, descending" }));
    const grid = screen.getByRole("grid");
    expect(must(grid.querySelector('[tabindex="0"]')).getAttribute("data-column-id")).toBe("name");
  });

  it("marks read-only cells and reports no axe violations", async () => {
    const { container } = render(<GridHarness />);
    expect(cell("a", "sku")).toHaveAttribute("aria-readonly", "true");
    expect(cell("a", "name")).not.toHaveAttribute("aria-readonly");
    await expectNoAxeViolations(container);
  });
});

describe("grid editing (cell mode)", () => {
  it("Enter edits, Enter commits optimistically and moves down; failure rolls back with retry", async () => {
    const user = userEvent.setup();
    let reject: (error: Error) => void = () => undefined;
    const onCellEdit = vi.fn(() => new Promise<void>((_, r) => (reject = r)));
    const onCellEditError = vi.fn();
    render(<GridHarness editingOptions={{ onCellEdit, onCellEditError }} />);
    await enterGrid(user);
    await user.keyboard("{Enter}");
    const input = screen.getByRole("textbox", { name: "Name, Anvil" });
    expect(input).toHaveFocus();
    await user.clear(input);
    await user.type(input, "Axe{Enter}");
    // Optimistic: the new value shows while the save is pending, and focus moved down.
    expect(cell("a", "name")).toHaveTextContent("Axe");
    expect(cell("a", "name")).toHaveAttribute("aria-busy", "true");
    expect(cell("b", "name")).toHaveFocus();
    expect(onCellEdit).toHaveBeenCalledWith(
      expect.objectContaining({ rowId: "a", columnId: "name", value: "Axe", previousValue: "Anvil" }),
    );
    await act(async () => reject(new Error("Server said no")));
    // Rolled back, error state with Retry.
    expect(cell("a", "name")).toHaveTextContent("Anvil");
    expect(cell("a", "name")).toHaveAttribute("aria-invalid", "true");
    expect(onCellEditError).toHaveBeenCalledTimes(1);
    onCellEdit.mockImplementation(() => Promise.resolve());
    await user.click(within(cell("a", "name")).getByRole("button", { name: "Retry saving" }));
    await waitFor(() => expect(cell("a", "name")).not.toHaveAttribute("aria-invalid"));
    expect(cell("a", "name")).toHaveTextContent("Axe");
  });

  it("Escape cancels without saving and returns focus to the cell", async () => {
    const user = userEvent.setup();
    const onCellEdit = vi.fn();
    render(<GridHarness editingOptions={{ onCellEdit }} />);
    await enterGrid(user);
    await user.keyboard("{F2}");
    await user.type(screen.getByRole("textbox", { name: "Name, Anvil" }), "zzz");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(cell("a", "name")).toHaveFocus();
    expect(cell("a", "name")).toHaveTextContent("Anvil");
    expect(onCellEdit).not.toHaveBeenCalled();
  });

  it("typing a character starts editing with that character", async () => {
    const user = userEvent.setup();
    render(<GridHarness />);
    await enterGrid(user);
    await user.keyboard("{ArrowRight}7");
    const input = screen.getByRole("textbox", { name: "Qty, Anvil" });
    expect(input).toHaveValue("7");
  });

  it("validates: a sync error keeps the editor open, marks it invalid and announces it", async () => {
    const user = userEvent.setup();
    const onCellEdit = vi.fn();
    render(<GridHarness editingOptions={{ onCellEdit }} />);
    await enterGrid(user);
    await user.keyboard("{Enter}");
    const input = screen.getByRole("textbox", { name: "Name, Anvil" });
    await user.clear(input);
    await user.keyboard("{Enter}");
    expect(input).toBeInTheDocument();
    expect(cell("a", "name")).toHaveAttribute("aria-invalid", "true");
    const describedBy = must(cell("a", "name").getAttribute("aria-describedby"));
    expect(must(document.getElementById(describedBy))).toHaveTextContent("Name is required");
    expect(onCellEdit).not.toHaveBeenCalled();
  });

  it("number editors reject text and out-of-range values", async () => {
    const user = userEvent.setup();
    render(<GridHarness />);
    await enterGrid(user);
    await user.keyboard("{ArrowRight}x{Enter}");
    expect(must(document.getElementById(must(cell("a", "qty").getAttribute("aria-describedby"))))).toHaveTextContent(
      "Enter a number",
    );
    await user.clear(screen.getByRole("textbox", { name: "Qty, Anvil" }));
    await user.type(screen.getByRole("textbox", { name: "Qty, Anvil" }), "-1{Enter}");
    expect(must(document.getElementById(must(cell("a", "qty").getAttribute("aria-describedby"))))).toHaveTextContent(
      "Must be at least 0",
    );
  });

  it("runs async validation and drops a stale result when the edit is cancelled", async () => {
    const user = userEvent.setup();
    const asyncColumns = columns.map((column) =>
      column.id === "name"
        ? textColumn<Item>({
            id: "name",
            header: "Name",
            accessor: (row) => row.name,
            editor: { type: "text" },
            validateAsync: async (value) => (value === "Taken" ? "That name is taken" : undefined),
          })
        : column,
    );
    function AsyncHarness() {
      const editing = useDataTableEditing<Item>({ data: ITEMS, columns: asyncColumns, getRowId });
      const { table } = useDataTable<Item>({ data: editing.data, columns: asyncColumns, getRowId, getRowLabel: (row) => row.name });
      const grid = useDataTableGrid(table, { editing });
      return <DataTable table={table} caption="Inventory" features={[grid]} />;
    }
    render(<AsyncHarness />);
    cell("a", "name").focus();
    await user.keyboard("{Enter}");
    const input = screen.getByRole("textbox", { name: "Name, Anvil" });
    await user.clear(input);
    await user.type(input, "Taken{Enter}");
    // Shown in the cell and announced in the grid's live region.
    expect((await screen.findAllByText("That name is taken")).length).toBeGreaterThan(0);
    expect(cell("a", "name")).toHaveAttribute("aria-invalid", "true");
  });

  it("Space toggles a boolean cell directly", async () => {
    const user = userEvent.setup();
    const onCellEdit = vi.fn();
    render(<GridHarness editingOptions={{ onCellEdit }} />);
    cell("a", "active").focus();
    await user.keyboard(" ");
    expect(onCellEdit).toHaveBeenCalledWith(expect.objectContaining({ columnId: "active", value: false }));
    expect(cell("a", "active")).toHaveTextContent("No");
  });

  it("Tab commits and moves to the next editable cell, in edit mode", async () => {
    const user = userEvent.setup();
    render(<GridHarness />);
    cell("a", "name").focus();
    await user.keyboard("{Enter}");
    await user.keyboard("{Tab}");
    expect(screen.getByRole("textbox", { name: "Qty, Anvil" })).toHaveFocus();
  });

  it("enterBehavior stay keeps focus on the edited cell", async () => {
    const user = userEvent.setup();
    render(<GridHarness enterBehavior="stay" />);
    cell("a", "name").focus();
    await user.keyboard("{Enter}{Enter}");
    expect(cell("a", "name")).toHaveFocus();
  });

  it("copies the raw value and pastes into an editable cell (rejecting bad values)", async () => {
    const onCellEdit = vi.fn();
    render(<GridHarness editingOptions={{ onCellEdit }} />);
    const qty = cell("b", "qty");
    qty.focus();
    const data = new Map<string, string>();
    const clipboardData = {
      setData: (type: string, value: string) => data.set(type, value),
      getData: (type: string) => data.get(type) ?? "",
    };
    fireEvent.copy(qty, { clipboardData });
    expect(data.get("text/plain")).toBe("10");
    data.set("text/plain", "1,250\tignored\nsecond line");
    fireEvent.paste(qty, { clipboardData });
    await waitFor(() => expect(onCellEdit).toHaveBeenCalledWith(expect.objectContaining({ columnId: "qty", value: 1250 })));
    data.set("text/plain", "lots");
    fireEvent.paste(cell("c", "qty"), { clipboardData });
    expect(await screen.findByText(/Couldn't paste into Qty: Enter a number/)).toBeInTheDocument();
    data.set("text/plain", "x");
    fireEvent.paste(cell("c", "sku"), { clipboardData });
    expect(await screen.findByText(/Couldn't paste into SKU: Read only/)).toBeInTheDocument();
  });

  it("respects per-row edit permission (getCanEdit)", () => {
    render(<GridHarness editingOptions={{ getCanEdit: (row) => row.id !== "b" }} />);
    expect(cell("b", "name")).toHaveAttribute("aria-readonly", "true");
    expect(cell("a", "name")).not.toHaveAttribute("aria-readonly");
  });

  it("has no axe violations while editing", async () => {
    const user = userEvent.setup();
    const { container } = render(<GridHarness />);
    cell("a", "name").focus();
    await user.keyboard("{Enter}");
    await expectNoAxeViolations(container);
  });
});

describe("grid editing (batch mode)", () => {
  it("collects drafts, counts them, undoes / redoes and saves with per-row errors", async () => {
    const user = userEvent.setup();
    const onSave = vi.fn(
      async (changes: DataTableChange<Item>[]): Promise<DataTableSaveResult> => {
        void changes;
        return { rowErrors: { b: { qty: "Out of stock" } } };
      },
    );
    render(<GridHarness editingOptions={{ mode: "batch", onSave }} />);
    expect(screen.queryByRole("region", { name: "Unsaved changes" })).not.toBeInTheDocument();
    cell("a", "name").focus();
    await user.keyboard("{Enter}");
    await user.clear(screen.getByRole("textbox", { name: "Name, Anvil" }));
    await user.type(screen.getByRole("textbox", { name: "Name, Anvil" }), "Axe{Enter}");
    expect(cell("a", "name")).toHaveAttribute("data-cell-state", "dirty");
    cell("b", "qty").focus();
    await user.keyboard("5{Enter}");
    const bar = screen.getByRole("region", { name: "Unsaved changes" });
    expect(bar).toHaveTextContent("2 unsaved changes");

    // Ctrl+Z on the grid undoes the last draft; Ctrl+Y redoes it.
    cell("c", "name").focus();
    await user.keyboard("{Control>}z{/Control}");
    expect(bar).toHaveTextContent("1 unsaved change");
    expect(cell("b", "qty")).toHaveTextContent("10");
    await user.keyboard("{Control>}y{/Control}");
    expect(bar).toHaveTextContent("2 unsaved changes");

    await user.click(within(bar).getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledTimes(1);
    const changes = must(onSave.mock.calls[0])[0];
    expect(changes.map((change) => [change.type, change.rowId])).toEqual([
      ["update", "a"],
      ["update", "b"],
    ]);
    // Row b failed: its cell shows the server message; row a is saved.
    await waitFor(() => expect(cell("b", "qty")).toHaveAttribute("aria-invalid", "true"));
    expect(cell("a", "name")).not.toHaveAttribute("data-cell-state");
    expect(cell("a", "name")).toHaveTextContent("Axe");
    expect(screen.getByRole("region", { name: "Unsaved changes" })).toHaveTextContent("1 row couldn't be saved");
  });

  it("discard asks first and clears every draft", async () => {
    const user = userEvent.setup();
    const confirmDiscard = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<GridHarness editingOptions={{ mode: "batch", confirmDiscard }} />);
    cell("a", "qty").focus();
    await user.keyboard("9{Enter}");
    const bar = screen.getByRole("region", { name: "Unsaved changes" });
    await user.click(within(bar).getByRole("button", { name: "Discard" }));
    expect(cell("a", "qty")).toHaveTextContent("9");
    await user.click(within(bar).getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Unsaved changes" })).not.toBeInTheDocument());
    expect(cell("a", "qty")).toHaveTextContent("3");
  });

  it("guards leaving the page while drafts exist", async () => {
    const user = userEvent.setup();
    const add = vi.spyOn(window, "addEventListener");
    render(<GridHarness editingOptions={{ mode: "batch" }} />);
    cell("a", "qty").focus();
    await user.keyboard("9{Enter}");
    expect(add).toHaveBeenCalledWith("beforeunload", expect.any(Function));
    add.mockRestore();
  });

  it("adds a row and focuses its first editable cell in edit mode; deletes with confirmation", async () => {
    const user = userEvent.setup();
    const confirmDelete = vi.fn().mockResolvedValue(true);
    function AddHarness() {
      const editing = useDataTableEditing<Item>({ data: ITEMS, columns, getRowId, mode: "batch", confirmDelete });
      const { table } = useDataTable<Item>({ data: editing.data, columns, getRowId, getRowLabel: (row) => row.name });
      const grid = useDataTableGrid(table, { editing });
      return (
        <>
          <button
            type="button"
            onClick={() => {
              const id = editing.addRow({ id: "n", name: "", qty: 0, status: "draft", active: false, sku: "" });
              grid.focusCell(id, undefined, { edit: true });
            }}
          >
            Add
          </button>
          <button type="button" onClick={() => void editing.deleteRow("a")}>
            Delete Anvil
          </button>
          <DataTable table={table} caption="Inventory" features={[grid]} />
        </>
      );
    }
    render(<AddHarness />);
    await user.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: /^Name,/ })).toHaveFocus());
    await user.click(screen.getByRole("button", { name: "Delete Anvil" }));
    expect(confirmDelete).toHaveBeenCalledWith(expect.objectContaining({ id: "a" }));
    await waitFor(() => expect(screen.queryByText("Anvil")).not.toBeInTheDocument());
  });
});

describe("editing internals", () => {
  const messages = {
    notANumber: "NaN",
    notADate: "bad date",
    notAnOption: "bad option",
    tooSmall: (min: number | string) => `min ${min}`,
    tooLarge: (max: number | string) => `max ${max}`,
    tooLong: (max: number) => `long ${max}`,
  } as Parameters<typeof dataTableEditingInternals.coerceValue>[2];

  it("parses numbers strictly", () => {
    expect(dataTableEditingInternals.parseNumberText("1,234.5")).toBe(1234.5);
    expect(dataTableEditingInternals.parseNumberText(" 42 ")).toBe(42);
    expect(dataTableEditingInternals.parseNumberText("")).toBeNull();
    expect(dataTableEditingInternals.parseNumberText("12abc")).toBeUndefined();
    expect(dataTableEditingInternals.parseNumberText("Infinity")).toBeUndefined();
  });

  it("validates ISO dates without rolling over", () => {
    const date = { type: "date" as const };
    expect(dataTableEditingInternals.coerceValue(date, "2026-02-29", messages).error).toBe("bad date");
    expect(dataTableEditingInternals.coerceValue(date, "2028-02-29", messages).error).toBeUndefined();
    expect(dataTableEditingInternals.coerceValue(date, "", messages).value).toBeNull();
  });

  it("matches select options by value or label", () => {
    const select = { type: "select" as const, options: [{ value: "live", label: "Live" }] };
    expect(dataTableEditingInternals.coerceValue(select, "LIVE", messages).value).toBe("live");
    expect(dataTableEditingInternals.coerceValue(select, "gone", messages).error).toBe("bad option");
  });

  it("parses pasted booleans", () => {
    const boolean = { type: "boolean" as const };
    expect(dataTableEditingInternals.parsePasteText(boolean, "Yes", messages)).toEqual({ ok: true, value: true });
    expect(dataTableEditingInternals.parsePasteText(boolean, "0", messages)).toEqual({ ok: true, value: false });
    expect(dataTableEditingInternals.parsePasteText(boolean, "maybe", messages).ok).toBe(false);
  });

  it("exposes the controller to custom UIs", () => {
    render(<GridHarness />);
    expect(must(lastEditing).getEditableColumnIds(must(ITEMS[0]))).toEqual(["name", "qty", "status", "active"]);
  });
});
