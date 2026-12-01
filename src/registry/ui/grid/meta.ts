import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "grid",
  title: "Grids",
  description:
    "Layout grids for real data: a responsive CSS Grid with optional arrow-key navigation, bento tiles, an order-preserving masonry, a filterable / sortable grid with layout animations, an infinite-loading grid with race-safe requests, and a windowed grid for very large lists.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Grid",
      description:
        "Responsive columns per breakpoint (static classes + one CSS variable per breakpoint) or auto-fill / auto-fit with a minimum item width; no JS measuring. Optional keyboard mode: a list with 2D arrow navigation (roving tabindex, RTL aware, Home / End, Ctrl+Home / End) whose focus survives filtering and reordering. Exports useGridNavigation / useGridItem for custom grids.",
      file: "grid.tsx",
      dependencies: ["react", "class-variance-authority"],
      registryDependencies: ["utils", "compose", "use-merged-refs"],
      cssVars: [
        { name: "--grid-gap", default: "1rem", description: "Gap between items (the gap prop)" },
        {
          name: "--grid-columns",
          default: "var(--grid-columns-<breakpoint>)",
          description: "Resolved column count at the current breakpoint",
        },
        {
          name: "--grid-columns-base",
          default: "1 (then sm 2, lg 3; set inline from columns)",
          description:
            "Per-breakpoint column counts: --grid-columns-base | -sm | -md | -lg | -xl, each inheriting the smaller",
        },
        {
          name: "--grid-min-item-width",
          default: "16rem",
          description: "Auto mode minimum item width (the minItemWidth prop), capped at 100%",
        },
      ],
      slots: [
        { name: "root", dataSlot: "grid", description: "Grid root (role list in keyboard mode)" },
        {
          name: "item",
          dataSlot: "grid-item",
          description: "GridItem (focusable listitem in keyboard mode)",
        },
      ],
    },
    {
      name: "bento",
      title: "Bento Grid",
      description:
        "BentoGrid + BentoItem: span presets (wide, tall, lg, full) or column / row spans per breakpoint from md, one column in source order on mobile, card / muted / plain surfaces, and lift or glow hover effects with keyboard (focus-within) parity; no lift with reduced motion.",
      file: "bento-grid.tsx",
      dependencies: ["react", "class-variance-authority", "motion"],
      registryDependencies: ["utils", "grid/default"],
      cssVars: [
        { name: "--bento-columns", default: "4", description: "Columns from md up" },
        {
          name: "--bento-row-height",
          default: "minmax(10rem,auto)",
          description: "grid-auto-rows track size",
        },
        { name: "--bento-gap", default: "1rem", description: "Gap between tiles" },
        { name: "--bento-item-padding", default: "1.5rem", description: "Tile padding" },
        {
          name: "--bento-glow-color",
          default: "color-mix(in oklab, var(--color-primary) 35%, transparent)",
          description: "Glow hover colour",
        },
        {
          name: "--bento-col-span-md",
          default: "unset (set inline from colSpan)",
          description: "Column span per breakpoint: --bento-col-span-md | -lg | -xl",
        },
        {
          name: "--bento-row-span-md",
          default: "unset (set inline from rowSpan)",
          description: "Row span per breakpoint: --bento-row-span-md | -lg | -xl",
        },
      ],
      slots: [
        { name: "root", dataSlot: "bento-grid", description: "BentoGrid root" },
        { name: "item", dataSlot: "bento-item", description: "Each BentoItem tile" },
      ],
    },
    {
      name: "masonry",
      title: "Masonry Grid",
      description:
        "Balanced shortest-column masonry that keeps DOM, reading and tab order equal to source order (not CSS columns). One ResizeObserver for all items, batched per frame and applied before paint, re-balances on resize and image loads with zero React re-renders; responsive columns or minColumnWidth; RTL mirrored; plain CSS grid without JS.",
      file: "masonry-grid.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "use-merged-refs", "grid/default"],
      cssVars: [
        { name: "--masonry-gap", default: "1rem", description: "Gap between items, both axes" },
        {
          name: "--masonry-columns",
          default: "var(--masonry-columns-<breakpoint>)",
          description: "Resolved column count (written by the engine with minColumnWidth)",
        },
        {
          name: "--masonry-columns-base",
          default: "1 (then sm 2, lg 3; set inline from columns)",
          description:
            "Per-breakpoint column counts: --masonry-columns-base | -sm | -md | -lg | -xl",
        },
      ],
      slots: [
        { name: "root", dataSlot: "masonry-grid", description: "Positioned root (role list)" },
        {
          name: "item",
          dataSlot: "masonry-grid-item",
          description: "Absolutely positioned wrapper (classNames.item)",
        },
        {
          name: "content",
          dataSlot: "masonry-grid-item-content",
          description: "Measured box around each child (classNames.content)",
        },
        {
          name: "sentinel",
          dataSlot: "masonry-grid-sentinel",
          description: "Zero-height width probe observed by the ResizeObserver",
        },
      ],
    },
    {
      name: "filterable",
      title: "Filterable Grid",
      description:
        "Category filter and sort, controlled or uncontrolled (filter / defaultFilter / onFilterChange, sort / defaultSort / onSortChange), with AnimatePresence + layout enter / exit / reorder (off with reduced motion and above a size limit), an empty state, a debounced polite result count, and an accessible toggle-button group that renderControls can replace.",
      file: "filterable-grid.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "use-controllable-state",
        "use-merged-refs",
        "grid/default",
      ],
      slots: [
        {
          name: "root",
          dataSlot: "filterable-grid",
          description: "Root (data-state empty | filled)",
        },
        {
          name: "controls",
          dataSlot: "filterable-grid-controls",
          description: "Built-in control bar",
        },
        {
          name: "filter",
          dataSlot: "filterable-grid-filter",
          description: "role=group of filter toggle buttons",
        },
        {
          name: "filterButton",
          dataSlot: "filterable-grid-filter-button",
          description: "Each toggle button (aria-pressed)",
        },
        { name: "sort", dataSlot: "filterable-grid-sort", description: "Sort label + select" },
        { name: "grid", dataSlot: "grid", description: "The Grid holding the items" },
        { name: "item", dataSlot: "filterable-grid-item", description: "Each animated cell" },
        { name: "empty", dataSlot: "filterable-grid-empty", description: "Empty state" },
        {
          name: "status",
          dataSlot: "filterable-grid-status",
          description: "sr-only polite live region with the result count",
        },
      ],
    },
    {
      name: "infinite",
      title: "Infinite Grid",
      description:
        "Loads more through an IntersectionObserver sentinel and a Load more button; onLoadMore returns a promise and gets an AbortSignal. One request at a time, stale results ignored when resetKey changes, no auto-retry loops; placeholder cells via renderSkeleton, error with retry, end of list, empty state, stable scroll and focus, and a polite “N more items loaded”.",
      file: "infinite-grid.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: ["utils", "grid/default"],
      slots: [
        {
          name: "root",
          dataSlot: "infinite-grid",
          description: "Root (aria-busy; data-state idle | loading | error | end | empty)",
        },
        { name: "grid", dataSlot: "grid", description: "The Grid holding the items" },
        { name: "item", dataSlot: "infinite-grid-item", description: "Each item cell" },
        { name: "skeleton", dataSlot: "infinite-grid-skeleton", description: "Placeholder cell" },
        {
          name: "sentinel",
          dataSlot: "infinite-grid-sentinel",
          description: "IntersectionObserver target",
        },
        { name: "footer", dataSlot: "infinite-grid-footer", description: "Button / error / end" },
        { name: "loadMore", dataSlot: "infinite-grid-load-more", description: "Load more button" },
        { name: "error", dataSlot: "infinite-grid-error", description: "Error message" },
        { name: "end", dataSlot: "infinite-grid-end", description: "End-of-list message" },
        { name: "empty", dataSlot: "infinite-grid-empty", description: "Empty state" },
        {
          name: "status",
          dataSlot: "infinite-grid-status",
          description: "sr-only polite live region",
        },
      ],
    },
    {
      name: "virtual",
      title: "Virtual Grid",
      description:
        "Windowed rows for 10,000+ items: fixed row height, fixed or minItemWidth columns, overscan, state only when the first visible row changes. Full ARIA grid pattern with aria-activedescendant (arrows, Home / End, Ctrl+Home / End, PageUp / PageDown, Enter), RTL aware; the active row is always rendered.",
      file: "virtual-grid.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "use-controllable-state",
        "use-merged-refs",
        "use-resize-observer",
        "grid/default",
      ],
      cssVars: [
        { name: "--virtual-grid-height", default: "28rem", description: "Scroll viewport height" },
      ],
      slots: [
        { name: "root", dataSlot: "virtual-grid", description: "Scroll viewport (role grid)" },
        {
          name: "viewport",
          dataSlot: "virtual-grid-viewport",
          description: "Full-height spacer (classNames.viewport)",
        },
        { name: "row", dataSlot: "virtual-grid-row", description: "Each rendered row (role row)" },
        { name: "cell", dataSlot: "virtual-grid-cell", description: "Each cell (role gridcell)" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
