import type { RegistryItemMeta, RegistrySlot } from "@/registry/types";

const variantDeps = ["sheet/default"];

const baseSlots: RegistrySlot[] = [
  { name: "overlay", dataSlot: "sheet-overlay", description: "Backdrop (modal only)" },
  { name: "positioner", dataSlot: "sheet-positioner", description: "Fixed wrapper on the edge" },
  {
    name: "handle",
    dataSlot: "sheet-handle",
    description: "Bottom-sheet drag handle / snap slider",
  },
  { name: "close", dataSlot: "sheet-close", description: "The close (×) button" },
];

export const meta = {
  name: "sheet",
  title: "Sheet / Drawer",
  description:
    "Edge panels on the overlay foundations: physical or logical sides (start / end flip in RTL), modal (focus trap, inert background, scroll lock) or persistent non-modal, dismissal interception, and bottom sheets with drag-to-dismiss, snap points with a keyboard slider, safe-area insets and on-screen-keyboard sizing.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Sheet",
      description:
        "Sheet, SheetTrigger, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetBody, SheetFooter, SheetClose. role=dialog + aria-modal, aria-labelledby / describedby (dev warning without a title), Escape / outside press close only the top-most layer, focus returns to the trigger. Bottom sheets drag only from the handle / header or from content scrolled to the top.",
      file: "sheet.tsx",
      dependencies: ["react", "class-variance-authority", "lucide-react", "motion"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-drag",
        "floating",
        "overlay",
      ],
      cssVars: [
        {
          name: "--sheet-size",
          default: "per size: sm 20rem, md 24rem, lg 32rem, xl 40rem, full 100vw",
          description: "Width of left / right sheets (capped to the viewport minus 3rem)",
        },
        {
          name: "--sheet-radius",
          default: "calc(var(--radius) * 1.5)",
          description: "Corner radius of top / bottom sheets",
        },
        {
          name: "--sheet-overlay",
          default: "color-mix(in oklab, var(--color-foreground) 40%, transparent)",
          description: "Backdrop colour",
        },
        {
          name: "--sheet-max-height",
          default: "largest snap point × viewport height (set at runtime)",
          description: "Height of a bottom sheet with snap points",
        },
      ],
      slots: [
        ...baseSlots,
        { name: "content", dataSlot: "sheet-content", description: "The dialog panel" },
        { name: "header", dataSlot: "sheet-header", description: "Header" },
        { name: "title", dataSlot: "sheet-title", description: "Title (accessible name)" },
        { name: "description", dataSlot: "sheet-description", description: "Description" },
        { name: "body", dataSlot: "sheet-body", description: "Scrolling body" },
        { name: "footer", dataSlot: "sheet-footer", description: "Footer actions" },
        { name: "trigger", dataSlot: "sheet-trigger", description: "Opening button" },
      ],
    },
    {
      name: "navigation",
      title: "Navigation drawer",
      description:
        "A start-side drawer with a labelled <nav>, aria-current on the current page, closing when a link is followed.",
      file: "navigation-sheet.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "compose", ...variantDeps],
      slots: [
        { name: "nav", dataSlot: "navigation-sheet-nav", description: "The <nav>" },
        { name: "link", dataSlot: "navigation-sheet-link", description: "Each link" },
      ],
    },
    {
      name: "filters",
      title: "Filters sheet",
      description:
        "Header, scrolling body for any filter controls, and Reset + Apply footer; FiltersSheetTrigger shows the active-filter count (announced in its name).",
      file: "filters-sheet.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: ["utils", ...variantDeps],
      slots: [
        { name: "reset", dataSlot: "filters-sheet-reset", description: "Reset button" },
        { name: "apply", dataSlot: "filters-sheet-apply", description: "Apply button" },
        {
          name: "count",
          dataSlot: "filters-sheet-count",
          description: "Active count on the trigger",
        },
      ],
    },
    {
      name: "bottom",
      title: "Bottom sheet with snap points",
      description:
        "Bottom sheet preset with 25% / 50% / 90% snap points: drag or flick between them, drag below the lowest to dismiss; the handle is a keyboard slider with aria-valuetext.",
      file: "bottom-sheet.tsx",
      dependencies: [],
      registryDependencies: variantDeps,
    },
    {
      name: "cart",
      title: "Cart drawer",
      description:
        "Item list with quantity steppers and remove buttons (focus moves to the next item, removals announced), subtotal, checkout, and an empty state.",
      file: "cart-sheet.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: ["utils", "compose", ...variantDeps],
      slots: [
        { name: "list", dataSlot: "cart-sheet-list", description: "Item list" },
        { name: "item", dataSlot: "cart-sheet-item", description: "Each item" },
        { name: "summary", dataSlot: "cart-sheet-summary", description: "Subtotal row" },
        { name: "empty", dataSlot: "cart-sheet-empty", description: "Empty-state message" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
