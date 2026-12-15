import { downloadBlob, exportToCSV, toCSV, type CSVColumn, type CSVValue } from "@/lib/csv";

/**
 * Chart exports: SVG, PNG and CSV.
 *
 * A chart's SVG paints with CSS variables (`fill="var(--color-revenue)"`) and inherits its font
 * from the page, so the raw markup is meaningless outside the page: every colour would be lost.
 * `serializeChartSvg` walks the live SVG beside a clone and writes each element's **computed**
 * paint and text styles onto the clone, so the file keeps the exact colours (of the current
 * theme, including a Theme override) and fonts the user saw. PNG renders that SVG to a canvas
 * at the device pixel ratio. CSV reuses `@/lib/csv`.
 */

/** Presentation properties resolved from the live element onto the exported clone. */
const PAINT_PROPERTIES = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-opacity",
  "stroke-width",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "opacity",
  "stop-color",
  "stop-opacity",
  "color",
] as const;

const TEXT_PROPERTIES = ["font-family", "font-size", "font-weight", "font-style", "letter-spacing", "text-anchor", "dominant-baseline"] as const;

export interface SerializeChartSvgOptions {
  /** Paint a background rect (default: the container's computed background, if opaque). */
  background?: string | false;
  /** Element to read the background from. Default: the SVG's parent. */
  backgroundFrom?: Element | null;
  /** Accessible title written into the file. */
  title?: string;
}

/** The SVG's size in CSS pixels: its laid-out length, else its box (engines without SVG DOM). */
function svgSize(svg: SVGSVGElement) {
  const box = svg.getBoundingClientRect();
  const read = (name: "width" | "height", fallback: number) => {
    // `width.baseVal` is missing in some DOM implementations (jsdom), so it is optional here.
    const length = (svg as Partial<Pick<SVGSVGElement, "width" | "height">>)[name]?.baseVal.value;
    if (length) return length;
    const attr = Number.parseFloat(svg.getAttribute(name) ?? "");
    return Number.isFinite(attr) && attr > 0 && !/%/.test(svg.getAttribute(name) ?? "") ? attr : fallback;
  };
  return { width: read("width", box.width), height: read("height", box.height) };
}

function isTransparent(color: string) {
  return !color || color === "transparent" || /rgba?\([^)]*,\s*0\)$/.test(color) || /\/\s*0\)$/.test(color);
}

/**
 * The SVG as a standalone string with every CSS variable resolved to a computed value. Must run
 * in a browser (it reads `getComputedStyle`).
 */
export function serializeChartSvg(svg: SVGSVGElement, options: SerializeChartSvgOptions = {}): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const live = [svg, ...Array.from(svg.querySelectorAll("*"))];
  const copies = [clone, ...Array.from(clone.querySelectorAll("*"))];

  live.forEach((element, index) => {
    const copy = copies[index];
    if (!copy || !(copy instanceof Element)) return;
    const computed = getComputedStyle(element);
    const styles: string[] = [];
    for (const property of PAINT_PROPERTIES) {
      const value = computed.getPropertyValue(property);
      // An unresolved value (an engine without var() support) is dropped, never copied.
      if (value && !value.includes("var(")) styles.push(`${property}:${value}`);
    }
    // Bar corners are CSS (`rx: min(var(--chart-bar-radius), …)`), which a standalone file
    // would lose with the style attribute: write the computed radius as geometry.
    // Tag names, not `instanceof`: element classes differ across realms (iframes) and engines.
    const tag = element.localName;
    if (tag === "rect") {
      for (const property of ["rx", "ry"] as const) {
        const value = Number.parseFloat(computed.getPropertyValue(property));
        if (Number.isFinite(value)) copy.setAttribute(property, String(value));
      }
    }
    if (tag === "text" || tag === "tspan" || element === svg) {
      for (const property of TEXT_PROPERTIES) {
        const value = computed.getPropertyValue(property);
        if (value && !value.includes("var(")) styles.push(`${property}:${value}`);
      }
    }
    // Attributes that still name a variable (fill="var(--x)") are replaced by the computed value.
    for (const attr of Array.from(copy.attributes)) {
      if (attr.value.includes("var(")) {
        const resolved = computed.getPropertyValue(attr.name);
        if (resolved && !resolved.includes("var(")) copy.setAttribute(attr.name, resolved);
        else copy.removeAttribute(attr.name);
      }
    }
    copy.removeAttribute("class");
    copy.setAttribute("style", styles.join(";"));
  });

  const { width, height } = svgSize(svg);
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  if (!clone.getAttribute("viewBox")) clone.setAttribute("viewBox", `0 0 ${width} ${height}`);
  clone.removeAttribute("aria-hidden");
  clone.removeAttribute("tabindex");
  clone.setAttribute("role", "img");

  if (options.title) {
    const title = document.createElementNS("http://www.w3.org/2000/svg", "title");
    title.textContent = options.title;
    clone.insertBefore(title, clone.firstChild);
  }

  const from = options.backgroundFrom ?? svg.parentElement;
  let background = options.background;
  if (background === undefined && from) {
    // The first opaque background up the tree is what the chart was drawn on.
    let node: Element | null = from;
    while (node && background === undefined) {
      const bg = getComputedStyle(node).backgroundColor;
      if (!isTransparent(bg)) background = bg;
      node = node.parentElement;
    }
  }
  if (background) {
    const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rect.setAttribute("width", "100%");
    rect.setAttribute("height", "100%");
    rect.setAttribute("fill", background);
    clone.insertBefore(rect, options.title ? clone.children[1] ?? null : clone.firstChild);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(clone)}`;
}

function withExtension(name: string, ext: string) {
  return new RegExp(`\\.${ext}$`, "i").test(name) ? name : `${name}.${ext}`;
}

export function downloadChartSvg(svg: SVGSVGElement, filename = "chart", options?: SerializeChartSvgOptions) {
  const text = serializeChartSvg(svg, options);
  downloadBlob(new Blob([text], { type: "image/svg+xml;charset=utf-8" }), withExtension(filename, "svg"));
  return text;
}

/**
 * Renders the chart to a PNG blob at `scale` × its CSS size (default the device pixel ratio,
 * capped at 3), so the image is sharp on the screen it was exported from.
 */
export function chartToPng(
  svg: SVGSVGElement,
  { scale, ...options }: SerializeChartSvgOptions & { scale?: number } = {},
): Promise<Blob> {
  const text = serializeChartSvg(svg, options);
  const { width, height } = svgSize(svg);
  const ratio = Math.min(3, Math.max(1, scale ?? (typeof window === "undefined" ? 1 : window.devicePixelRatio || 1)));
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml;charset=utf-8" }));
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(url);
        reject(new Error("Canvas 2D is not available"));
        return;
      }
      context.scale(ratio, ratio);
      context.drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG encoding failed"))), "image/png");
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("The chart SVG could not be rendered"));
    };
    image.src = url;
  });
}

export async function downloadChartPng(
  svg: SVGSVGElement,
  filename = "chart",
  options?: SerializeChartSvgOptions & { scale?: number },
) {
  const blob = await chartToPng(svg, options);
  downloadBlob(blob, withExtension(filename, "png"));
  return blob;
}

export interface ChartCSVSeries {
  key: string;
  label: string;
}

/**
 * CSV columns for chart rows: the category (formatted, as on the axis) then each series' raw
 * number (unformatted, so a spreadsheet can compute with it).
 */
export interface ChartCSVOptions<Row> {
  categoryKey: string;
  categoryLabel?: string;
  formatCategory?: (value: unknown, row: Row) => string;
  series: readonly ChartCSVSeries[];
}

export function chartCSVColumns<Row extends Record<string, unknown>>({
  categoryKey,
  categoryLabel = "Category",
  formatCategory,
  series,
}: ChartCSVOptions<Row>): CSVColumn<Row>[] {
  return [
    {
      header: categoryLabel,
      value: (row) => (formatCategory ? formatCategory(row[categoryKey], row) : (row[categoryKey] as CSVValue)),
    },
    ...series.map(
      (s): CSVColumn<Row> => ({
        header: s.label,
        value: (row) => {
          const v = row[s.key];
          return typeof v === "number" && Number.isFinite(v) ? v : null;
        },
      }),
    ),
  ];
}

export function chartToCSV<Row extends Record<string, unknown>>(
  rows: readonly Row[],
  options: ChartCSVOptions<Row>,
): string {
  return toCSV(rows, chartCSVColumns(options));
}

export function downloadChartCSV<Row extends Record<string, unknown>>(
  rows: readonly Row[],
  filename: string,
  options: ChartCSVOptions<Row>,
): string {
  return exportToCSV(filename, rows, chartCSVColumns(options));
}
