import type { RegistryItemMeta } from "@/registry/types";

const base = ["utils", "pagination/default"];

export const meta = {
  name: "pagination",
  title: "Pagination",
  description:
    "Headless usePagination plus numbered, simple, compact, animated, dots and load-more pagination, with link mode, page size, jump-to-page, range label and cursor mode.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Pagination",
      description:
        "Numbered pagination in a <nav>: aria-current page, labelled prev/next, hidden ellipses, link or button mode, loading without layout shift, compact below sm. Includes PageSizeSelect, JumpToPage, RangeLabel and CursorPagination.",
      file: "pagination.tsx",
      dependencies: ["react", "class-variance-authority", "motion", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "pagination/use-pagination",
      ],
      cssVars: [],
      slots: [
        { name: "list", dataSlot: "pagination-list", description: "The <ul> of controls" },
        { name: "item", dataSlot: "pagination-item", description: "Each <li>" },
        { name: "page", dataSlot: "pagination-page", description: "Page control" },
        { name: "ellipsis", dataSlot: "pagination-ellipsis", description: "Hidden-pages marker" },
        { name: "prev", dataSlot: "pagination-prev", description: "Previous control" },
        { name: "next", dataSlot: "pagination-next", description: "Next control" },
        { name: "first", dataSlot: "pagination-first", description: "First-page control" },
        { name: "last", dataSlot: "pagination-last", description: "Last-page control" },
        { name: "compact", dataSlot: "pagination-compact", description: "Compact (mobile) view" },
        { name: "indicator", dataSlot: "pagination-indicator", description: "Loading line" },
      ],
    },
    {
      name: "use-pagination",
      title: "usePagination",
      description:
        "Pure, headless pagination model (typed items with disabled flags, stable item count) plus pageForPageSize and getItemRange.",
      file: "use-pagination.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "simple",
      title: "Simple",
      description:
        "Previous / “Page 3 of 20” / Next with text labels; the label announces changes.",
      file: "simple-pagination.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [...base, "pagination/use-pagination"],
    },
    {
      name: "compact",
      title: "Compact",
      description: "Mobile-first: icon arrows around a native page select (“3 / 20”).",
      file: "compact-pagination.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [...base, "pagination/use-pagination"],
    },
    {
      name: "animated",
      title: "Animated",
      description:
        "Numbered pagination with a highlight that slides between pages (per-instance shared layout).",
      file: "animated-pagination.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: [...base, "motion-tokens", "pagination/use-pagination"],
      cssVars: [
        {
          name: "--pagination-highlight",
          default: "var(--color-primary)",
          description: "Sliding highlight colour",
        },
      ],
    },
    {
      name: "dots",
      title: "Dots",
      description:
        "Generic dot indicators (count, active, onSelect) for carousels: accessible as tabs or buttons.",
      file: "dots-pagination.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "compose", "use-controllable-state", "use-roving-focus"],
      cssVars: [
        { name: "--dots-size", default: "0.5rem", description: "Dot diameter" },
        { name: "--dots-color", default: "var(--color-primary)", description: "Active dot" },
        {
          name: "--dots-inactive",
          default: "var(--color-muted-foreground)",
          description: "Inactive dot (at 40%)",
        },
      ],
      slots: [{ name: "dot", dataSlot: "dots-pagination-dot", description: "Each dot button" }],
    },
    {
      name: "load-more",
      title: "Load more",
      description:
        "“Load more” button with progress (“Showing 40 of 523”); pairs with InfiniteGrid.",
      file: "load-more-pagination.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: ["utils", "compose"],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
