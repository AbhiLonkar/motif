import * as React from "react";
import { cn } from "@/lib/utils";
import { type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { RovingFocusProvider, useRovingFocus, useRovingFocusItem } from "@/lib/use-roving-focus";

export type DotsPaginationProps = Omit<React.ComponentProps<"div">, "children" | "onSelect"> & {
  /** Number of dots (e.g. slides). Non-integer / negative values are sanitised. */
  count: number;
  /** Controlled active index (0-based). */
  active?: number;
  defaultActive?: number;
  onSelect?: (index: number) => void;
  /**
   * `"tabs"`: a tablist (one tab stop, arrow keys move + select): use when each dot controls a
   * panel (pass `getControlsId`). `"buttons"` (default): plain buttons with `aria-current`.
   */
  mode?: "tabs" | "buttons";
  /** Accessible name per dot. Default "Slide 3 of 5". */
  getLabel?: (index: number, count: number) => string;
  /** Tabs mode: id of the panel each dot controls (sets aria-controls). */
  getControlsId?: (index: number) => string | undefined;
  /** Accessible name of the group. Default "Slides". */
  label?: string;
  classNames?: SlotClassNames<"dot">;
};

function sanitizeCount(count: number) {
  return Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
}

/**
 * Dot indicators for carousels and step lists. Generic: `count`, `active`, `onSelect`.
 * Each dot has a ≥ 24px hit area around a small visual dot.
 *
 * CSS variables: `--dots-size` (default 0.5rem), `--dots-color` (default
 * `var(--color-primary)`), `--dots-inactive` (default `var(--color-muted-foreground)`).
 */
export function DotsPagination({
  count: countProp,
  active: activeProp,
  defaultActive = 0,
  onSelect,
  mode = "buttons",
  getLabel = (i, n) => `Slide ${i + 1} of ${n}`,
  getControlsId,
  label = "Slides",
  classNames,
  className,
  ...props
}: DotsPaginationProps) {
  const count = sanitizeCount(countProp);
  const [activeRaw, setActive] = useControllableState<number>({
    value: activeProp,
    defaultValue: defaultActive,
    onChange: onSelect,
  });
  const active = count === 0 ? -1 : Math.min(Math.max(0, Math.floor(activeRaw) || 0), count - 1);
  const tabs = mode === "tabs";
  const roving = useRovingFocus({
    orientation: "horizontal",
    activeValue: active >= 0 ? String(active) : null,
    onNavigate: (value) => setActive(Number(value)),
  });

  const dots = Array.from({ length: count }, (_, index) => (
    <Dot
      key={index}
      index={index}
      selected={index === active}
      tabs={tabs}
      label={getLabel(index, count)}
      controls={tabs ? getControlsId?.(index) : undefined}
      className={classNames?.dot}
      onSelect={() => setActive(index)}
    />
  ));

  return (
    <div
      data-slot="dots-pagination"
      role={tabs ? "tablist" : "group"}
      aria-label={label}
      className={cn(
        "[--dots-color:var(--color-primary)] [--dots-inactive:var(--color-muted-foreground)] [--dots-size:0.5rem]",
        "inline-flex flex-wrap items-center",
        className,
      )}
      onKeyDown={tabs ? roving.onKeyDown : undefined}
      onBlur={tabs ? roving.onBlur : undefined}
      {...props}
    >
      {tabs ? <RovingFocusProvider value={roving}>{dots}</RovingFocusProvider> : dots}
    </div>
  );
}

interface DotProps {
  index: number;
  selected: boolean;
  tabs: boolean;
  label: string;
  controls?: string;
  className?: string;
  onSelect: () => void;
}

function Dot({ index, selected, tabs, label, controls, className, onSelect }: DotProps) {
  const item = useRovingFocusItem({ value: String(index) });
  return (
    <button
      type="button"
      ref={tabs ? item.ref : undefined}
      data-slot="dots-pagination-dot"
      data-state={selected ? "active" : "inactive"}
      role={tabs ? "tab" : undefined}
      aria-selected={tabs ? selected : undefined}
      aria-current={!tabs && selected ? "true" : undefined}
      aria-controls={controls}
      aria-label={label}
      tabIndex={tabs ? item.tabIndex : undefined}
      onFocus={tabs ? item.onFocus : undefined}
      onClick={onSelect}
      className={cn(
        "group inline-flex size-6 cursor-pointer items-center justify-center rounded-full outline-none",
        "focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-(--dots-size) rounded-full bg-(--dots-inactive)/40 transition-[transform,background-color] duration-motion-fast ease-motion-out",
          "group-hover:bg-(--dots-inactive)/70",
          "group-data-[state=active]:scale-125 group-data-[state=active]:bg-(--dots-color)",
        )}
      />
    </button>
  );
}
