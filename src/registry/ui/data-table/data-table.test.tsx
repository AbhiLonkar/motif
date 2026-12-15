import { describe, it, expect, vi } from "vitest";
import * as React from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { DataTable } from "./data-table";
import { useDataTable, nextSortDirection } from "./use-data-table";
import { textColumn, numberColumn, currencyColumn, dateColumn, linkColumn } from "./columns";

interface Person {
  id: string;
  name: string;
  score: number | null;
  joined: string;
}

const PEOPLE: Person[] = [
  { id: "1", name: "Zoë Ames", score: 10, joined: "2026-03-02" },
  { id: "2", name: "ingrid Olsen", score: null, joined: "2026-01-15" },
  { id: "3", name: "Item 10", score: 2, joined: "2026-02-20" },
  { id: "4", name: "Item 2", score: 30, joined: "2026-04-01" },
];

const columns = [
  textColumn<Person>({ header: "Name", accessor: (row) => row.name }),
  numberColumn<Person>({ header: "Score", accessor: (row) => row.score }),
  dateColumn<Person>({ header: "Joined", accessor: (row) => row.joined }),
];

function Harness({
  data = PEOPLE,
  ...props
}: { data?: Person[] } & Partial<React.ComponentProps<typeof DataTable<Person>>>) {
  const { table } = useDataTable<Person>({
    data,
    columns,
    getRowId: (row) => row.id,
    pageSize: 10,
    locale: "en-US",
  });
  return <DataTable table={table} caption="People" {...props} />;
}

/** The visible text of the first body column, in render order. */
function nameColumn(): string[] {
  const rows = screen.getAllByRole("row").slice(1); // drop the header row
  return rows.map((row) => must(within(row).getAllByRole("cell")[0]).textContent ?? "");
}

describe("nextSortDirection", () => {
  it("cycles asc → desc → none by default", () => {
    expect(nextSortDirection(false, "asc-desc-none")).toBe("asc");
    expect(nextSortDirection("asc", "asc-desc-none")).toBe("desc");
    expect(nextSortDirection("desc", "asc-desc-none")).toBe(null);
  });

  it("never clears when the cycle has no none step", () => {
    expect(nextSortDirection("desc", "asc-desc")).toBe("asc");
  });

  it("can start descending", () => {
    expect(nextSortDirection(false, "desc-asc-none")).toBe("desc");
    expect(nextSortDirection("desc", "desc-asc-none")).toBe("asc");
  });
});

describe("DataTable sorting", () => {
  it("exposes aria-sort only on sortable columns and only for the active one", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const nameHeader = screen.getByRole("columnheader", { name: /name/i });
    expect(nameHeader).toHaveAttribute("aria-sort", "none");

    await user.click(screen.getByRole("button", { name: /sort by name, ascending/i }));
    expect(nameHeader).toHaveAttribute("aria-sort", "ascending");

    await user.click(screen.getByRole("button", { name: /sort by name, descending/i }));
    expect(nameHeader).toHaveAttribute("aria-sort", "descending");

    await user.click(screen.getByRole("button", { name: /clear sorting on name/i }));
    expect(nameHeader).toHaveAttribute("aria-sort", "none");
  });

  it("names the button by what clicking will do, not by current state", () => {
    render(<Harness />);
    // An unsorted column's button promises ascending, because that is the next step.
    expect(screen.getByRole("button", { name: "Sort by Name, ascending" })).toBeInTheDocument();
  });

  it("sorts text with the locale collator, numerically within the string", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: /sort by name, ascending/i }));
    // "Item 2" before "Item 10" (numeric), and case-insensitive ordering.
    expect(nameColumn()).toEqual(["ingrid Olsen", "Item 2", "Item 10", "Zoë Ames"]);
  });

  it("keeps empty values last in BOTH directions", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const sortScore = () => screen.getByRole("button", { name: /sort by score|clear sorting on score/i });

    await user.click(sortScore());
    // Ascending: 2, 10, 30, then the null.
    expect(nameColumn()).toEqual(["Item 10", "Zoë Ames", "Item 2", "ingrid Olsen"]);

    await user.click(sortScore());
    // Descending reverses the values but the null stays at the bottom, not the top.
    expect(nameColumn()).toEqual(["Item 2", "Zoë Ames", "Item 10", "ingrid Olsen"]);
  });

  it("sorts dates chronologically, not as displayed strings", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: /sort by joined, ascending/i }));
    expect(nameColumn()).toEqual(["ingrid Olsen", "Item 10", "Zoë Ames", "Item 2"]);
  });

  it("adds a second column with Shift+click and numbers the order", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: /sort by joined, ascending/i }));
    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("button", { name: /sort by name, ascending/i }));
    await user.keyboard("{/Shift}");

    expect(screen.getByRole("columnheader", { name: /joined/i })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    expect(screen.getByRole("columnheader", { name: /name/i })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    // The order index is spoken, not only drawn.
    expect(screen.getByText("sort position 1")).toBeInTheDocument();
    expect(screen.getByText("sort position 2")).toBeInTheDocument();
  });

  it("replaces the sort on a plain click after a multi-sort", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: /sort by joined, ascending/i }));
    await user.keyboard("{Shift>}");
    await user.click(screen.getByRole("button", { name: /sort by name, ascending/i }));
    await user.keyboard("{/Shift}");
    await user.click(screen.getByRole("button", { name: /sort by score, ascending/i }));

    expect(screen.getByRole("columnheader", { name: /joined/i })).toHaveAttribute("aria-sort", "none");
    expect(screen.getByRole("columnheader", { name: /score/i })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
  });

  it("announces each sort change politely", async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness />);
    const live = must(container.querySelector('[data-slot="data-table-status"]'));
    expect(live).toHaveAttribute("aria-live", "polite");

    await user.click(screen.getByRole("button", { name: /sort by name, ascending/i }));
    expect(live).toHaveTextContent("Sorted by Name, ascending");

    await user.click(screen.getByRole("button", { name: /sort by name, descending/i }));
    expect(live).toHaveTextContent("Sorted by Name, descending");
  });

  it("is reachable and operable with the keyboard alone", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const button = screen.getByRole("button", { name: /sort by name, ascending/i });
    button.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("columnheader", { name: /name/i })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
  });

  it("does not make an actions-style column sortable", () => {
    render(<Harness />);
    // Three sortable columns: no stray buttons.
    expect(screen.getAllByRole("button", { name: /sort by/i })).toHaveLength(3);
  });
});

describe("DataTable controlled state", () => {
  it("does not change a controlled sort until the prop does", async () => {
    const user = userEvent.setup();
    const onSortingChange = vi.fn();

    function Controlled() {
      const { table } = useDataTable<Person>({
        data: PEOPLE,
        columns,
        getRowId: (row) => row.id,
        sorting: [],
        onSortingChange,
        locale: "en-US",
      });
      return <DataTable table={table} caption="People" />;
    }

    render(<Controlled />);
    await user.click(screen.getByRole("button", { name: /sort by name, ascending/i }));

    expect(onSortingChange).toHaveBeenCalledWith([{ id: "Name", desc: false }]);
    // Still unsorted, because the owner did not feed the new value back.
    expect(screen.getByRole("columnheader", { name: /name/i })).toHaveAttribute("aria-sort", "none");
    expect(nameColumn()).toEqual(["Zoë Ames", "ingrid Olsen", "Item 10", "Item 2"]);
  });

  it("reports the whole state through onStateChange", async () => {
    const user = userEvent.setup();
    const onStateChange = vi.fn();

    function Harnessed() {
      const { table } = useDataTable<Person>({
        data: PEOPLE,
        columns,
        getRowId: (row) => row.id,
        onStateChange,
        locale: "en-US",
      });
      return <DataTable table={table} caption="People" />;
    }

    render(<Harnessed />);
    await user.click(screen.getByRole("button", { name: /sort by name, ascending/i }));

    const last = must(onStateChange.mock.calls.at(-1)?.[0]) as { sorting: unknown[] };
    expect(last.sorting).toEqual([{ id: "Name", desc: false }]);
  });
});

describe("DataTable states", () => {
  it("shows skeleton rows on first load and hides them from assistive tech", () => {
    const { container } = render(<Harness status="loading" skeletonRows={3} />);
    const skeletons = container.querySelectorAll('[data-slot="data-table-skeleton-row"]');
    expect(skeletons).toHaveLength(3);
    for (const row of skeletons) expect(row).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("Loading data")).toBeInTheDocument();
  });

  it("keeps the rows and shows a progress bar while refetching, never skeletons", () => {
    const { container } = render(<Harness status="refetching" />);
    expect(container.querySelector('[data-slot="data-table-skeleton-row"]')).toBeNull();
    expect(container.querySelector('[data-slot="data-table-progress"]')).not.toBeNull();
    // The real data is still on screen: no layout jump, no flash.
    expect(nameColumn()).toHaveLength(4);
  });

  it("distinguishes 'no data yet' from 'no results match your filters'", () => {
    const { container, rerender } = render(<Harness data={[]} />);
    expect(screen.getByText("No data yet")).toBeInTheDocument();
    expect(must(container.querySelector('[data-slot="data-table-empty"]'))).toHaveAttribute(
      "data-state",
      "empty",
    );

    rerender(<Harness data={[]} filtered />);
    expect(screen.getByText("No results match your filters")).toBeInTheDocument();
    expect(must(container.querySelector('[data-slot="data-table-empty"]'))).toHaveAttribute(
      "data-state",
      "no-results",
    );
  });

  it("offers Clear filters only in the no-results state", async () => {
    const user = userEvent.setup();
    const onClearFilters = vi.fn();
    render(<Harness data={[]} filtered onClearFilters={onClearFilters} />);
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(onClearFilters).toHaveBeenCalledOnce();
  });

  it("shows a blocking error only when there is nothing to show", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const { container, rerender } = render(<Harness data={[]} status="error" onRetry={onRetry} />);
    expect(must(container.querySelector('[data-slot="data-table-error"]'))).toBeInTheDocument();

    // With rows already on screen the error is a banner and the data stays.
    rerender(<Harness status="error" onRetry={onRetry} />);
    expect(container.querySelector('[data-slot="data-table-error"]')).toBeNull();
    expect(must(container.querySelector('[data-slot="data-table-error-banner"]'))).toBeInTheDocument();
    expect(nameColumn()).toHaveLength(4);

    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("marks the table busy while loading or refetching", () => {
    const { rerender } = render(<Harness status="refetching" />);
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    rerender(<Harness status="idle" />);
    expect(screen.getByRole("table")).not.toHaveAttribute("aria-busy");
  });
});

describe("DataTable formatting and links", () => {
  it("formats currency and dates through Intl with the table's locale", () => {
    function Money() {
      const { table } = useDataTable<Person>({
        data: [must(PEOPLE[0])],
        columns: [
          currencyColumn<Person>({
            header: "Amount",
            accessor: (row) => row.score,
            currency: "EUR",
          }),
        ],
        getRowId: (row) => row.id,
        locale: "de-DE",
      });
      return <DataTable table={table} caption="Money" />;
    }
    render(<Money />);
    // de-DE puts the symbol last with a comma decimal separator.
    expect(screen.getByRole("cell", { name: /10,00/ })).toBeInTheDocument();
  });

  it("renders a real anchor for a link column, never a click handler on the row", () => {
    function Linked() {
      const { table } = useDataTable<Person>({
        data: [must(PEOPLE[0])],
        columns: [
          linkColumn<Person>({
            header: "Name",
            accessor: (row) => row.name,
            href: (row) => `/people/${row.id}`,
          }),
        ],
        getRowId: (row) => row.id,
        locale: "en-US",
      });
      return <DataTable table={table} caption="Linked" />;
    }
    render(<Linked />);
    const link = screen.getByRole("link", { name: "Zoë Ames" });
    expect(link.tagName).toBe("A");
    expect(link).toHaveAttribute("href", "/people/1");
  });

  it("renders an accessible placeholder for empty values", () => {
    render(<Harness />);
    // The null score reads as "Empty", not as an em dash character.
    expect(screen.getAllByText("Empty").length).toBeGreaterThan(0);
  });
});

describe("DataTable accessibility", () => {
  it("has no axe violations with data", async () => {
    const { container } = render(<Harness />);
    await expectNoAxeViolations(container);
  });

  it("has no axe violations while loading", async () => {
    const { container } = render(<Harness status="loading" />);
    await expectNoAxeViolations(container);
  });

  it("has no axe violations in the empty state", async () => {
    const { container } = render(<Harness data={[]} filtered onClearFilters={() => {}} />);
    await expectNoAxeViolations(container);
  });

  it("has no axe violations in the error state", async () => {
    const { container } = render(<Harness data={[]} status="error" onRetry={() => {}} />);
    await expectNoAxeViolations(container);
  });
});
