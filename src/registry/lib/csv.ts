/**
 * CSV export (RFC 4180), shared by every component that offers "Download CSV".
 *
 * - Fields containing a comma, quote, CR or LF are quoted and inner quotes doubled.
 * - **Formula injection guard:** a text cell starting with `=`, `+`, `-`, `@`, tab or CR is
 *   prefixed with `'`, so a spreadsheet never executes data as a formula (OWASP "CSV
 *   injection"). Real numbers are written as numbers, so a negative value is never prefixed.
 * - Rows end with CRLF (what RFC 4180 and Excel expect); a UTF-8 BOM is added by
 *   `downloadCSV` so Excel opens accented text correctly.
 * - `null` / `undefined` / `NaN` become empty cells.
 */

export type CSVValue = string | number | boolean | null | undefined | Date;

export interface CSVColumn<Row> {
  /** Header text. */
  header: string;
  /** The cell's value. Return a formatted string to export what the screen shows. */
  value: (row: Row, index: number) => CSVValue;
}

export interface ToCSVOptions {
  /** Field separator. Default ",". Use ";" for locales whose decimal mark is a comma. */
  delimiter?: string;
  /** Write the header row. Default true. */
  header?: boolean;
  /** Line terminator. Default "\r\n". */
  newline?: string;
}

const FORMULA_START = /^[=+\-@\t\r]/;

export function escapeCSVField(value: CSVValue, delimiter = ","): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return value ? "true" : "false";
  let text = value instanceof Date ? value.toISOString() : value;
  if (FORMULA_START.test(text)) text = `'${text}`;
  const mustQuote =
    text.includes(delimiter) || text.includes('"') || text.includes("\n") || text.includes("\r");
  return mustQuote ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Builds the CSV text for `rows` with the given columns. */
export function toCSV<Row>(
  rows: readonly Row[],
  columns: readonly CSVColumn<Row>[],
  { delimiter = ",", header = true, newline = "\r\n" }: ToCSVOptions = {},
): string {
  const lines: string[] = [];
  if (header) lines.push(columns.map((c) => escapeCSVField(c.header, delimiter)).join(delimiter));
  rows.forEach((row, index) => {
    lines.push(columns.map((c) => escapeCSVField(c.value(row, index), delimiter)).join(delimiter));
  });
  return lines.join(newline) + newline;
}

/** Saves text as a file through a temporary object URL (revoked right after the click). */
export function downloadBlob(blob: Blob, filename: string) {
  if (typeof document === "undefined") return;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Some engines read the URL asynchronously after the click; revoke on the next task.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Builds and downloads a CSV file (`filename` gets `.csv` if it has no extension). */
export function exportToCSV<Row>(
  filename: string,
  rows: readonly Row[],
  columns: readonly CSVColumn<Row>[],
  options?: ToCSVOptions,
) {
  const text = toCSV(rows, columns, options);
  const name = /\.[a-z0-9]+$/i.test(filename) ? filename : `${filename}.csv`;
  downloadBlob(new Blob(["﻿", text], { type: "text/csv;charset=utf-8" }), name);
  return text;
}
