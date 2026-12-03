import * as React from "react";
import { SlidersHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  useSheet,
  type SheetContentProps,
  type SheetTriggerProps,
} from "./sheet";

export type FiltersSheetProps = Omit<SheetContentProps, "title"> & {
  title?: React.ReactNode;
  description?: React.ReactNode;
  /** Apply button text, e.g. "Show 24 results". Default "Apply". */
  applyLabel?: React.ReactNode;
  /** Reset button text. Default "Reset". */
  resetLabel?: React.ReactNode;
  /** Called by Apply, before the sheet closes. */
  onApply?: () => void;
  /** Called by Reset (the sheet stays open). Omit to hide the button. */
  onReset?: () => void;
};

const secondaryButton = cn(
  "inline-flex h-10 items-center justify-center rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground outline-none",
  "transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
);

const primaryButton = cn(
  "inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground outline-none",
  "transition-colors duration-motion-fast ease-motion-out hover:bg-primary/90",
  "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
);

/**
 * A filters panel in a sheet: header, a scrolling body for any filter controls (Slider,
 * CheckboxGroup, Select…), and a footer with Reset + Apply. Apply closes the sheet; Escape and
 * the close button close it too (use `onDismissAttempt` to keep or discard unapplied changes).
 */
export function FiltersSheet({
  title = "Filters",
  description,
  applyLabel = "Apply",
  resetLabel = "Reset",
  onApply,
  onReset,
  side = "end",
  children,
  ...props
}: FiltersSheetProps) {
  const sheet = useSheet();
  return (
    <SheetContent side={side} {...props}>
      <SheetHeader>
        <SheetTitle>{title}</SheetTitle>
        {description ? <SheetDescription>{description}</SheetDescription> : null}
      </SheetHeader>
      <SheetBody className="space-y-6 py-4">{children}</SheetBody>
      <SheetFooter>
        {onReset ? (
          <button
            type="button"
            data-slot="filters-sheet-reset"
            onClick={onReset}
            className={secondaryButton}
          >
            {resetLabel}
          </button>
        ) : null}
        <button
          type="button"
          data-slot="filters-sheet-apply"
          onClick={() => {
            onApply?.();
            sheet.setOpen(false);
          }}
          className={primaryButton}
        >
          {applyLabel}
        </button>
      </SheetFooter>
    </SheetContent>
  );
}

export type FiltersSheetTriggerProps = SheetTriggerProps & {
  /** Number of active filters, shown as a count (and announced as part of the name). */
  activeCount?: number;
  /** Accessible suffix for the count. Default "<n> active". */
  activeLabel?: (count: number) => string;
};

const defaultActiveLabel = (count: number) => `${count} active`;

/** "Filters" button with an icon and an active-filter count. */
export function FiltersSheetTrigger({
  activeCount = 0,
  activeLabel = defaultActiveLabel,
  children = "Filters",
  className,
  ...props
}: FiltersSheetTriggerProps) {
  const count = Number.isFinite(activeCount) && activeCount > 0 ? Math.floor(activeCount) : 0;
  return (
    <SheetTrigger className={cn("gap-2", className)} {...props}>
      <SlidersHorizontal aria-hidden="true" className="size-4" />
      {children}
      {count > 0 ? (
        <>
          <span
            aria-hidden="true"
            data-slot="filters-sheet-count"
            className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums"
          >
            {count}
          </span>
          <span className="sr-only">, {activeLabel(count)}</span>
        </>
      ) : null}
    </SheetTrigger>
  );
}
