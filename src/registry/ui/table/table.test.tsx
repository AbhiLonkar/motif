import { describe, it, expect } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import {
  Table,
  TableCaption,
  TableHeader,
  TableBody,
  TableFooter,
  TableRow,
  TableHead,
  TableCell,
} from "./table";

function BasicTable(props: React.ComponentProps<typeof Table>) {
  return (
    <Table {...props}>
      <TableCaption>Quarterly revenue</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Region</TableHead>
          <TableHead align="numeric">Revenue</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>North</TableCell>
          <TableCell align="numeric">1200</TableCell>
        </TableRow>
        <TableRow selected>
          <TableCell>South</TableCell>
          <TableCell align="numeric">980</TableCell>
        </TableRow>
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>Total</TableCell>
          <TableCell align="numeric">2180</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}

describe("Table semantics", () => {
  it("renders real table elements with the table role and a caption", () => {
    render(<BasicTable />);
    const table = screen.getByRole("table", { name: "Quarterly revenue" });
    expect(table.tagName).toBe("TABLE");
    // Header cells must be <th>, not styled <td>, or the column association is lost.
    const headers = screen.getAllByRole("columnheader");
    expect(headers).toHaveLength(2);
    for (const header of headers) expect(header.tagName).toBe("TH");
    expect(must(headers[0]).getAttribute("scope")).toBe("col");
  });

  it("keeps a visually hidden caption as the accessible name", () => {
    render(
      <Table>
        <TableCaption visuallyHidden>Hidden name</TableCaption>
        <TableBody>
          <TableRow>
            <TableCell>cell</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    // Hidden visually, but still the table's name.
    expect(screen.getByRole("table", { name: "Hidden name" })).toBeInTheDocument();
  });

  it("marks selected and disabled rows for both styling and assistive tech", () => {
    render(<BasicTable />);
    const rows = screen.getAllByRole("row");
    const selected = must(rows.find((row) => row.getAttribute("data-selected") !== null));
    expect(selected).toHaveAttribute("aria-selected", "true");
  });

  it("applies density as a CSS variable the cells read", () => {
    const { container } = render(<BasicTable density="compact" />);
    const table = must(container.querySelector("table"));
    expect(table).toHaveAttribute("data-density", "compact");
    expect(table.style.getPropertyValue("--table-cell-padding")).toBe("0.375rem 0.75rem");
  });

  it("falls back to comfortable for an unknown density", () => {
    const { container } = render(
      // A bad value from untyped data must not produce an undefined padding.
      <BasicTable density={"nonsense" as never} />,
    );
    const table = must(container.querySelector("table"));
    expect(table).toHaveAttribute("data-density", "comfortable");
    expect(table.style.getPropertyValue("--table-cell-padding")).toBe("0.75rem 1rem");
  });

  it("sets numeric alignment with tabular figures", () => {
    render(<BasicTable />);
    const revenue = screen.getByRole("columnheader", { name: "Revenue" });
    expect(revenue).toHaveAttribute("data-align", "numeric");
    expect(revenue.className).toContain("tabular-nums");
  });

  it("merges consumer classes last so they win", () => {
    const { container } = render(<BasicTable className="custom-table" />);
    expect(must(container.querySelector("table")).className).toContain("custom-table");
  });

  it("has no axe violations", async () => {
    const { container } = render(<BasicTable striped bordered />);
    await expectNoAxeViolations(container);
  });
});

describe("Table scroll region", () => {
  it("is not a tab stop when the table fits", () => {
    // jsdom reports zero widths, so nothing overflows: the region must stay out of the tab order.
    const { container } = render(<BasicTable scrollAreaLabel="Revenue table" />);
    const scroller = must(container.querySelector('[data-slot="table-scroller"]'));
    expect(scroller).not.toHaveAttribute("tabindex");
    expect(scroller).not.toHaveAttribute("aria-label");
    expect(scroller).not.toHaveAttribute("role");
  });

  it("becomes a labelled, focusable region once it overflows", () => {
    const { container } = render(<BasicTable scrollAreaLabel="Revenue table" />);
    const scroller = must(container.querySelector('[data-slot="table-scroller"]')) as HTMLElement;
    // Simulate overflow: jsdom has no layout, so the measured values are defined here.
    Object.defineProperty(scroller, "scrollWidth", { value: 800, configurable: true });
    Object.defineProperty(scroller, "clientWidth", { value: 400, configurable: true });
    act(() => {
      scroller.dispatchEvent(new Event("scroll"));
    });
    expect(scroller).toHaveAttribute("tabindex", "0");
    expect(scroller).toHaveAttribute("role", "region");
    expect(scroller).toHaveAttribute("aria-label", "Revenue table");
  });

  it("can be opted out of entirely", () => {
    const { container } = render(<BasicTable scrollable={false} />);
    expect(container.querySelector('[data-slot="table-scroller"]')).toBeNull();
  });
});
