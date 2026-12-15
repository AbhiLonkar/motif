import { useState } from "react";
import {
  Table,
  TableCaption,
  TableHeader,
  TableBody,
  TableFooter,
  TableRow,
  TableHead,
  TableCell,
  TruncatedCell,
  type TableDensity,
} from "@/registry/ui/table";
import { PreviewFrame } from "../../components/PreviewFrame";
import { Segmented } from "../../components/Segmented";
import { Switch } from "../../components/Switch";

interface Row {
  region: string;
  owner: string;
  note: string;
  revenue: number;
  units: number;
}

const ROWS: Row[] = [
  {
    region: "North",
    owner: "Zoë Ames",
    note: "Renewal confirmed for the next financial year after a long negotiation.",
    revenue: 128400.5,
    units: 1204,
  },
  {
    region: "South",
    owner: "إبراهيم خليل",
    note: "Short note.",
    revenue: 98210,
    units: 932,
  },
  {
    region: "East",
    owner: "Ingrid Olsen",
    note: "Pending legal review; the contract was sent back twice for amendments.",
    revenue: 7450.25,
    units: 88,
  },
  { region: "West", owner: "Hiroshi Tanaka", note: "—", revenue: 231000, units: 2310 },
];

const nf = new Intl.NumberFormat(undefined, { style: "currency", currency: "USD" });

export function TablePrimitivesDemo() {
  const [density, setDensity] = useState<TableDensity>("comfortable");
  const [striped, setStriped] = useState(true);
  const [bordered, setBordered] = useState(false);
  const [sticky, setSticky] = useState(false);

  const controls = (
    <>
      <Segmented
        label="Density"
        value={density}
        options={[
          { value: "compact", label: "Compact" },
          { value: "comfortable", label: "Comfortable" },
          { value: "spacious", label: "Spacious" },
        ]}
        onChange={setDensity}
      />
      <Switch label="Striped" checked={striped} onChange={setStriped} />
      <Switch label="Bordered" checked={bordered} onChange={setBordered} />
      <Switch label="Sticky header" checked={sticky} onChange={setSticky} />
    </>
  );

  return (
    <PreviewFrame
      title="Table primitives"
      description="Semantic table parts with density, striping, borders, a sticky header and a scroll container that only becomes a tab stop when it actually overflows. Narrow the window to see the edge fades; the truncated note column shows its tooltip only when the text is really cut off."
      meta="table.tsx"
      controls={controls}
      customize={<CustomizedTable density={density} />}
      customizeLabel="[--table-stripe:var(--color-primary)/10] [--table-cell-padding:0.5rem_1rem]"
    >
      <Table
        density={density}
        striped={striped}
        bordered={bordered}
        stickyHeader={sticky}
        maxHeight={sticky ? "14rem" : undefined}
        scrollAreaLabel="Revenue by region"
      >
        <TableCaption>Revenue by region, current quarter</TableCaption>
        <TableHeader>
          <TableRow>
            <TableHead>Region</TableHead>
            <TableHead>Owner</TableHead>
            <TableHead>Note</TableHead>
            <TableHead align="numeric">Units</TableHead>
            <TableHead align="numeric">Revenue</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROWS.map((row) => (
            <TableRow key={row.region}>
              <TableCell>{row.region}</TableCell>
              <TableCell>{row.owner}</TableCell>
              <TruncatedCell text={row.note} className="max-w-[16rem]" />
              <TableCell align="numeric">{row.units.toLocaleString()}</TableCell>
              <TableCell align="numeric">{nf.format(row.revenue)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow>
            <TableCell colSpan={3}>Total</TableCell>
            <TableCell align="numeric">
              {ROWS.reduce((sum, row) => sum + row.units, 0).toLocaleString()}
            </TableCell>
            <TableCell align="numeric">
              {nf.format(ROWS.reduce((sum, row) => sum + row.revenue, 0))}
            </TableCell>
          </TableRow>
        </TableFooter>
      </Table>
    </PreviewFrame>
  );
}

/** Proves the CSS variables and className overrides work without touching the source. */
function CustomizedTable({ density }: { density: TableDensity }) {
  return (
    <Table
      density={density}
      striped
      className="[--table-cell-padding:0.5rem_1rem] [--table-stripe:var(--color-primary)/10]"
      scrollAreaLabel="Customized revenue table"
    >
      <TableCaption visuallyHidden>Customized revenue table</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Region</TableHead>
          <TableHead align="numeric">Revenue</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.slice(0, 3).map((row) => (
          <TableRow key={row.region}>
            <TableCell>{row.region}</TableCell>
            <TableCell align="numeric">{nf.format(row.revenue)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
