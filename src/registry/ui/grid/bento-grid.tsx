import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import {
  clampInteger,
  dataAttr,
  GRID_BREAKPOINTS,
  MAX_GRID_COLUMNS,
  toCssLength,
  type GridBreakpoint,
} from "./grid";

/* -------------------------------------------------------------------------------------------------
 * BentoGrid
 * -----------------------------------------------------------------------------------------------*/

export type BentoGridProps = React.ComponentProps<"div"> & {
  /** Columns from `md` up, 1–12 (`--bento-columns`, default 4). Below `md` it is one column. */
  columns?: number;
  /** Height of one row (number = px, or any CSS length / `minmax()`). Default `minmax(10rem,auto)`. */
  rowHeight?: number | string;
  /** Gap (number = px, or any CSS length). Default `1rem`. */
  gap?: number | string;
};

/**
 * Bento layout: a CSS grid of `BentoItem`s with column / row spans. Below `md` it collapses to a
 * single column in source order (spans are ignored), so reading and tab order always match the
 * DOM. `grid-auto-flow: dense` is deliberately **not** used: it would reorder items visually
 * away from the tab order.
 *
 * CSS variables: `--bento-columns` (default 4), `--bento-row-height` (default
 * `minmax(10rem,auto)`), `--bento-gap` (default `1rem`).
 */
export function BentoGrid({ className, style, columns, rowHeight, gap, ...props }: BentoGridProps) {
  const cols = clampInteger(columns, 1, MAX_GRID_COLUMNS);
  const row = toCssLength(rowHeight);
  const gapLength = toCssLength(gap);
  const vars: Record<string, string> = {};
  if (cols !== undefined) vars["--bento-columns"] = String(cols);
  if (row) vars["--bento-row-height"] = row;
  if (gapLength) vars["--bento-gap"] = gapLength;

  return (
    <div
      data-slot="bento-grid"
      className={cn(
        "[--bento-columns:4] [--bento-gap:1rem] [--bento-row-height:minmax(10rem,auto)]",
        "grid max-w-full min-w-0 auto-rows-(--bento-row-height) grid-cols-1 gap-(--bento-gap)",
        "md:grid-cols-[repeat(var(--bento-columns),minmax(0,1fr))]",
        className,
      )}
      style={{ ...(vars as React.CSSProperties), ...style }}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * BentoItem
 * -----------------------------------------------------------------------------------------------*/

export const bentoItemVariants = cva(
  [
    "[--bento-glow-color:color-mix(in_oklab,var(--color-primary)_35%,transparent)] [--bento-item-padding:1.5rem]",
    "relative isolate flex min-w-0 flex-col overflow-hidden",
    "transition-[translate,box-shadow,border-color] duration-motion-base ease-motion-out",
    "data-reduced-motion:transition-none",
  ],
  {
    variants: {
      variant: {
        card: "rounded-xl border border-border bg-card p-(--bento-item-padding) text-card-foreground shadow-xs",
        muted: "rounded-xl bg-muted p-(--bento-item-padding) text-foreground",
        plain: "",
      },
      /** Span presets (from `md` up; mobile is always one column). */
      size: {
        sm: "",
        wide: "md:col-span-2",
        tall: "md:row-span-2",
        lg: "md:col-span-2 md:row-span-2",
        full: "md:col-span-full",
      },
      hover: {
        none: "",
        // Hover parity: the same effect while something inside has keyboard focus.
        // The translate is added by BentoItem only without reduced motion.
        lift: "hover:shadow-lg hover:shadow-foreground/5 has-focus-visible:shadow-lg has-focus-visible:shadow-foreground/5",
        glow: "hover:border-primary/50 hover:shadow-[0_0_0_1px_var(--bento-glow-color),0_10px_40px_-10px_var(--bento-glow-color)] has-focus-visible:shadow-[0_0_0_1px_var(--bento-glow-color),0_10px_40px_-10px_var(--bento-glow-color)]",
      },
    },
    defaultVariants: { variant: "card", size: "sm", hover: "none" },
  },
);

type BentoCva = VariantProps<typeof bentoItemVariants>;
export type BentoItemVariant = NonNullable<BentoCva["variant"]>;
export type BentoItemSize = NonNullable<BentoCva["size"]>;
export type BentoItemHover = NonNullable<BentoCva["hover"]>;

/** Span per breakpoint from `md` (`3` = md and up, or `{ md: 2, xl: 3 }`). */
export type BentoSpan = number | Partial<Record<Exclude<GridBreakpoint, "base" | "sm">, number>>;

const SPAN_BREAKPOINTS = GRID_BREAKPOINTS.filter(
  (bp): bp is "md" | "lg" | "xl" => bp === "md" || bp === "lg" || bp === "xl",
);

/** `--bento-col-span-md|lg|xl` (each inheriting the smaller), or nothing when unset / invalid. */
function spanVars(kind: "col" | "row", span: BentoSpan | undefined) {
  if (span === undefined) return null;
  const map = typeof span === "number" ? { md: span } : span;
  const vars: Record<string, string> = {};
  let current: number | undefined;
  for (const bp of SPAN_BREAKPOINTS) {
    const next = clampInteger(map[bp], 1, MAX_GRID_COLUMNS);
    if (next !== undefined) current = next;
    if (current !== undefined) vars[`--bento-${kind}-span-${bp}`] = String(current);
  }
  return Object.keys(vars).length > 0 ? vars : null;
}

const COL_SPAN_CLASSES: Record<"md" | "lg" | "xl", string> = {
  md: "md:col-span-(--bento-col-span-md)",
  lg: "lg:col-span-(--bento-col-span-lg)",
  xl: "xl:col-span-(--bento-col-span-xl)",
};
const ROW_SPAN_CLASSES: Record<"md" | "lg" | "xl", string> = {
  md: "md:row-span-(--bento-row-span-md)",
  lg: "lg:row-span-(--bento-row-span-lg)",
  xl: "xl:row-span-(--bento-row-span-xl)",
};

export type BentoItemProps = React.ComponentProps<"div"> & {
  /** Surface: `card` (default), `muted`, or `plain` (bring your own, e.g. a Card). */
  variant?: BentoItemVariant | null;
  /** Span preset: `sm` 1×1, `wide` 2×1, `tall` 1×2, `lg` 2×2, `full` whole row. Default `sm`. */
  size?: BentoItemSize | null;
  /** Column span per breakpoint (1–12), overriding `size`. Keep it ≤ the grid's `columns`. */
  colSpan?: BentoSpan;
  /** Row span per breakpoint (1–12), overriding `size`. */
  rowSpan?: BentoSpan;
  /**
   * `lift` (rises, transform only; no lift with reduced motion) or `glow` (primary glow from
   * `--bento-glow-color`). Also shown while something inside has keyboard focus. Default `none`.
   */
  hover?: BentoItemHover | null;
};

/**
 * One bento tile; accepts any content. Spans apply from `md` up. Hover effects also show while
 * anything inside has keyboard focus (`:has(:focus-visible)`); inner controls keep their own
 * focus rings. On touch, nothing depends on hover.
 *
 * CSS variables: `--bento-item-padding` (default `1.5rem`), `--bento-glow-color` (default primary
 * at 35%), `--bento-col-span-md|lg|xl` / `--bento-row-span-md|lg|xl` (set inline from the props).
 */
export function BentoItem({
  className,
  style,
  variant,
  size,
  colSpan,
  rowSpan,
  hover,
  ...props
}: BentoItemProps) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const cols = spanVars("col", colSpan);
  const rows = spanVars("row", rowSpan);

  return (
    <div
      data-slot="bento-item"
      data-size={size ?? "sm"}
      data-hover={hover ?? "none"}
      data-reduced-motion={dataAttr(reduceMotion)}
      className={cn(
        bentoItemVariants({ variant, size, hover }),
        hover === "lift" &&
          !reduceMotion &&
          "hover:-translate-y-1 has-focus-visible:-translate-y-1",
        cols &&
          SPAN_BREAKPOINTS.filter((bp) => `--bento-col-span-${bp}` in cols).map(
            (bp) => COL_SPAN_CLASSES[bp],
          ),
        rows &&
          SPAN_BREAKPOINTS.filter((bp) => `--bento-row-span-${bp}` in rows).map(
            (bp) => ROW_SPAN_CLASSES[bp],
          ),
        className,
      )}
      style={{
        ...(cols as React.CSSProperties | null),
        ...(rows as React.CSSProperties | null),
        ...style,
      }}
      {...props}
    />
  );
}
