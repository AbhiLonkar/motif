import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "data-table",
  title: "Data Tables",
  description:
    "A typed data table on TanStack Table: locale-aware sorting with empty values pinned at one end in both directions, piecewise-controllable state, typed column presets that format through Intl, and the four data states (first load, refetch over existing rows, empty vs no-results, error with stale data). The engine is headless, so every element, class, ARIA attribute and key binding is ours.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Data Table",
      description:
        "The table surface: sortable headers (a real button inside each th, aria-sort on the th, Shift+click multi-sort with order indicators, polite announcements), skeleton rows matching the real column count on first load, a progress bar instead of skeletons while refetching, separate 'no data yet' and 'no results match your filters' states, and an error that becomes a banner when rows are already on screen.",
      file: "data-table.tsx",
      dependencies: ["react", "@tanstack/react-table", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "locale",
        "use-merged-refs",
        "data-table/use-data-table",
        "data-table/columns",
        "data-table/table-components",
      ],
      cssVars: [
        {
          name: "--data-table-pinned-bg",
          default: "var(--color-background)",
          description: "Background of pinned (sticky) cells, so scrolled content never shows through",
        },
      ],
      slots: [
        { name: "root", dataSlot: "data-table", description: "Root wrapper (data-status)" },
        {
          name: "progress",
          dataSlot: "data-table-progress",
          description: "Indeterminate bar shown while refetching",
        },
        {
          name: "state",
          dataSlot: "data-table-empty",
          description: "Empty / no-results panel (data-state empty | no-results)",
        },
      ],
    },
    {
      name: "use-data-table",
      title: "useDataTable",
      description:
        "State and engine. Every piece (sorting, pagination, rowSelection, columnFilters, globalFilter) is independently controllable, with onStateChange for the whole object. Pagination resets to page 1 when filters change and clamps when the data shrinks. Empty values are normalised to undefined so the engine can pin them at one end in both sort directions, which a comparator cannot do.",
      file: "use-data-table.ts",
      dependencies: ["react", "@tanstack/react-table"],
      registryDependencies: ["use-controllable-state", "locale"],
    },
    {
      name: "columns",
      title: "Column presets",
      description:
        "Typed presets: text, number, currency, percent, date, date-time, boolean, status, user, tags, link and actions. Each sets the right sorting (chronological for dates, numeric for money, a given lifecycle order for status), alignment and export behaviour. Presets needing another family (Badge, Avatar, DropdownMenu, TimeDisplay) take a render prop rather than importing it, the same way date-picker-core takes a Calendar.",
      file: "columns.tsx",
      dependencies: ["react", "@tanstack/react-table"],
      registryDependencies: ["utils", "data-table/use-data-table"],
      slots: [
        {
          name: "link",
          dataSlot: "data-table-link",
          description: "A real <a> in a link column; `stretch` makes the whole row clickable",
        },
      ],
    },
    {
      name: "table-components",
      title: "Table component contract",
      description:
        "The table primitives DataTable renders with, plus plain semantic defaults so it works standalone. A registry family may not import another, so the `table` family is passed in through this contract rather than imported — the same reason date-picker-core takes a Calendar. Pass the table family's components to gain density, striping, the sticky header and the scroll container.",
      file: "table-components.tsx",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "toolbar",
      title: "Toolbar and pagination",
      description:
        "DataTableToolbar (a labelled group, not role=toolbar: arrow keys already mean something inside its inputs and menus), DataTableSearch (the field updates on every keystroke, only the callback and the polite result count are debounced) and DataTablePagination, which converts TanStack's 0-based page index to the 1-based page the Pagination family expects, in one place.",
      file: "data-table-toolbar.tsx",
      dependencies: ["react", "@tanstack/react-table"],
      registryDependencies: ["utils", "compose", "locale"],
      slots: [
        { name: "toolbar", dataSlot: "data-table-toolbar", description: "The bar above the table" },
        { name: "search", dataSlot: "data-table-search", description: "Global search field" },
        {
          name: "pagination",
          dataSlot: "data-table-pagination",
          description: "Pagination row below the table",
        },
      ],
    },
    {
      name: "column-controls",
      title: "Column controls",
      description:
        "Opt-in per-column header menu (sort, filter, group, pin to start / end, move, autosize, hide; labels follow the reading direction), pointer + keyboard resizing on a role=separator handle (aria-valuenow / min / max, arrows step, Shift steps further, Enter or double-click autosizes, RTL-correct, onChange or onEnd mode) with the body frozen during a drag, header drag-to-reorder with a FLIP animation and drop indicator (none under reduced motion) plus menu moves that announce 'Email moved to position 3 of 8', and DataTableViewOptions (column visibility with search, density, reset; the last visible column cannot be hidden).",
      file: "data-table-column-controls.tsx",
      dependencies: ["react", "motion", "@tanstack/react-table", "lucide-react"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "locale",
        "use-drag",
        "menu",
        "data-table/columns",
        "data-table/use-data-table",
        "data-table/default",
        "data-table/table-components",
      ],
      slots: [
        { name: "headerContent", dataSlot: "data-table-header-content", description: "Header label + controls wrapper" },
        { name: "menuTrigger", dataSlot: "data-table-column-menu-trigger", description: "Column menu button" },
        { name: "menu", dataSlot: "data-table-column-menu", description: "Column menu panel" },
        { name: "resizeHandle", dataSlot: "data-table-resize-handle", description: "role=separator resize handle" },
        { name: "viewOptions", dataSlot: "data-table-view-options", description: "View options trigger" },
      ],
    },
    {
      name: "persistence",
      title: "Column state persistence and saved views",
      description:
        "useDataTablePersistence stores column order, visibility, sizes, pinning and density in localStorage under a versioned key, inside try/catch (private mode, quota), and sanitises what it reads: unknown columns and malformed values are dropped, a version mismatch falls back to defaults. useDataTableSavedViews + DataTableSavedViewsMenu save and apply named views.",
      file: "data-table-persistence.tsx",
      dependencies: ["react", "@tanstack/react-table", "lucide-react"],
      registryDependencies: ["utils", "locale", "menu", "data-table/use-data-table", "data-table/table-components"],
      slots: [{ name: "savedViews", dataSlot: "data-table-saved-views", description: "Saved views trigger" }],
    },
    {
      name: "virtual",
      title: "Virtualization and infinite loading",
      description:
        "useDataTableVirtualizer renders only the visible rows of a real <table> between spacer rows (aria-rowcount / aria-rowindex keep the full size known to assistive tech; striping parity is preserved), measures dynamic row heights, keeps the sticky header and pinned columns, offers scrollToRow(id) and resets to the top when the sort or filters change. useInfiniteRows + useDataTableInfinite fetch cursor pages with dedupe, abort and stale-response protection, and draw loading / error-with-retry / end-of-list rows. Browser find-in-page cannot see rows that are not rendered.",
      file: "data-table-virtual.tsx",
      dependencies: ["react", "@tanstack/react-virtual", "@tanstack/react-table", "lucide-react"],
      registryDependencies: ["utils", "locale", "use-in-view", "data-table/default"],
      slots: [
        { name: "spacer", dataSlot: "data-table-spacer", description: "Spacer row standing in for unrendered rows" },
        { name: "infiniteRow", dataSlot: "data-table-infinite-row", description: "Loading / error / end row" },
      ],
    },
    {
      name: "grid",
      title: "Grid mode",
      description:
        "The APG data grid on the DataTable: role=grid (treegrid for tree data), one tab stop with roving cell focus including headers, the full key map (arrows RTL-aware, Home / End, Ctrl+Home / End, PageUp / Down across virtualized rows, Enter / F2, typing to edit, Escape, Enter / Tab to commit and move), focus remembered by row id + column id across sort, filter, virtualization and data changes, interactive cells entered with Enter and left with Escape, single-cell copy / paste, and editor overlays that close before the edit is cancelled.",
      file: "data-table-grid.tsx",
      dependencies: ["react", "@tanstack/react-table", "lucide-react"],
      registryDependencies: ["utils", "locale", "floating", "data-table/columns", "data-table/use-data-table", "data-table/default"],
      slots: [
        { name: "status", dataSlot: "data-table-grid-status", description: "Polite live region for the grid" },
        { name: "cellEditor", dataSlot: "data-table-cell-editor", description: "Wrapper of the editor inside a cell" },
        { name: "cellError", dataSlot: "data-table-cell-error", description: "In-cell validation message" },
      ],
    },
    {
      name: "editing",
      title: "Cell editing",
      description:
        "useDataTableEditing: built-in native editors (text, number, select, combobox with async options, date, boolean) or your own per type, validation in order (editor coercion, sync validators — the Form family's fit —, Standard Schema, async with abort), cell mode (optimistic value, pending spinner, rollback with an error state and Retry; toast from the callback) or batch mode (dirty cells, sticky Save / Discard bar with count, per-row server errors mapped to cells, undo / redo, an unsaved-changes guard), add / delete rows with confirmation, and read-only rows and cells.",
      file: "data-table-editing.tsx",
      dependencies: ["react", "@tanstack/react-table", "lucide-react"],
      registryDependencies: ["utils", "locale", "data-table/columns", "data-table/grid"],
      slots: [{ name: "batchBar", dataSlot: "data-table-batch-bar", description: "Batch Save / Discard bar" }],
    },
    {
      name: "expansion",
      title: "Expandable rows and tree data",
      description:
        "Expander buttons (aria-expanded, aria-controls, 'Show details for …'), full-width detail rows animated with Collapsible, lazy details with skeleton, error + retry and a per-row cache, expand / collapse all, single-expand, and tree data with depth indentation, aligned leaves and lazily loaded children (useLazyTreeChildren).",
      file: "data-table-expansion.tsx",
      dependencies: ["react", "@tanstack/react-table", "lucide-react"],
      registryDependencies: ["utils", "locale", "collapsible", "data-table/columns", "data-table/use-data-table", "data-table/default"],
      cssVars: [
        {
          name: "--data-table-indent",
          default: "20px",
          description: "Indent per tree level (read with a fallback, so it can be set on any ancestor)",
        },
      ],
      slots: [
        { name: "expander", dataSlot: "data-table-expander", description: "Row expander button" },
        { name: "expandAll", dataSlot: "data-table-expand-all", description: "Expand / collapse all button" },
        { name: "treeCell", dataSlot: "data-table-tree-cell", description: "Indented tree cell content" },
        { name: "detailRow", dataSlot: "data-table-detail-row", description: "Full-width detail row" },
        { name: "detail", dataSlot: "data-table-detail", description: "Detail content" },
      ],
    },
    {
      name: "grouping",
      title: "Grouping and totals",
      description:
        "Group rows by one or more columns (DataTableGroupByMenu, or the header menu): each group row shows the value and count in a real toggle and every column's aggregate (sum, avg, min, max, count, unique count or a function) formatted by the column's own formatter. Footer totals cover the filtered rows or the current page and can stick to the bottom. The server-grouping contract is documented in the file.",
      file: "data-table-grouping.tsx",
      dependencies: ["react", "@tanstack/react-table", "lucide-react"],
      registryDependencies: ["utils", "locale", "menu", "data-table/columns", "data-table/use-data-table", "data-table/default"],
      slots: [
        { name: "groupToggle", dataSlot: "data-table-group-toggle", description: "Group row toggle" },
        { name: "groupCount", dataSlot: "data-table-group-count", description: "Group row count" },
        { name: "aggregate", dataSlot: "data-table-aggregate", description: "An aggregated value on a group row" },
        { name: "totalsRow", dataSlot: "data-table-totals-row", description: "Footer totals row" },
        { name: "total", dataSlot: "data-table-total", description: "A footer total cell" },
        { name: "groupBy", dataSlot: "data-table-group-by", description: "Group-by menu trigger" },
      ],
    },
    {
      name: "cards",
      title: "Mobile card layout",
      description:
        "Below a breakpoint the table becomes a list of cards (ul / li with a heading, selection checkbox, actions, a stretched link and an expandable detail), placed by each column's mobile meta. DataTableCardControls swaps header sorting for a Sort-by select and moves filters into a bottom sheet; a sticky bulk bar appears while rows are selected; rows edit in a sheet form with the grid's validation. All table state survives the breakpoint.",
      file: "data-table-cards.tsx",
      dependencies: ["react", "@tanstack/react-table", "lucide-react"],
      registryDependencies: [
        "utils",
        "locale",
        "use-media-query",
        "collapsible",
        "overlay",
        "data-table/columns",
        "data-table/use-data-table",
        "data-table/default",
      ],
      slots: [
        { name: "cards", dataSlot: "data-table-cards", description: "The card list" },
        { name: "card", dataSlot: "data-table-card", description: "One card" },
        { name: "cardLink", dataSlot: "data-table-card-link", description: "Stretched card link" },
        { name: "sheet", dataSlot: "data-table-sheet", description: "Bottom sheet (filters, edit form)" },
        { name: "controls", dataSlot: "data-table-card-controls", description: "Sort-by and Filters controls" },
        { name: "bulkBar", dataSlot: "data-table-card-bulk-bar", description: "Sticky bulk-action bar" },
      ],
    },
  ],
} satisfies RegistryItemMeta;
export default meta;
