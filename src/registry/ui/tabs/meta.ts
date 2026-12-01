import type { RegistryItemMeta } from "@/registry/types";

const variant = ["utils", "use-merged-refs", "tabs/default"];

const baseSlots = [
  { name: "list", dataSlot: "tabs-list", description: "The tablist" },
  { name: "scroller", dataSlot: "tabs-scroller", description: "Wrapper with scroll buttons" },
  { name: "scrollButton", dataSlot: "tabs-scroll-button", description: "Overflow scroll buttons" },
];

export const meta = {
  name: "tabs",
  title: "Tabs",
  description:
    "APG Tabs: roving focus, automatic or manual activation, lazy / kept panels, overflow scrolling, plus underline, pill, vertical, closable, badge and animated-content variants.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Tabs",
      description:
        "Tabs, TabsList, TabsTrigger, TabsContent: tablist/tab/tabpanel ARIA, arrow keys (RTL-aware), Home/End, disabled skip, lazy panels with keepMounted/forceMount, scrolling list with fade edges.",
      file: "tabs.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-roving-focus",
      ],
      slots: [
        ...baseSlots,
        { name: "trigger", dataSlot: "tabs-trigger", description: "Each tab" },
        { name: "content", dataSlot: "tabs-content", description: "Each tabpanel" },
      ],
    },
    {
      name: "underline",
      title: "Underline",
      description:
        "Animated sliding underline; it lives inside the active tab so it follows resizes and font loading.",
      file: "underline-tabs.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...variant, "motion-tokens"],
      cssVars: [
        {
          name: "--tabs-indicator",
          default: "var(--color-primary)",
          description: "Underline colour",
        },
        { name: "--tabs-indicator-size", default: "2px", description: "Underline thickness" },
      ],
      slots: [
        { name: "indicator", dataSlot: "underline-tabs-indicator", description: "The underline" },
      ],
    },
    {
      name: "pill",
      title: "Pill / segmented",
      description: "Segmented control: a background pill slides to the active tab.",
      file: "pill-tabs.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...variant, "motion-tokens"],
      cssVars: [
        { name: "--tabs-pill", default: "var(--color-background)", description: "Pill colour" },
      ],
      slots: [{ name: "pill", dataSlot: "pill-tabs-pill", description: "The moving pill" }],
    },
    {
      name: "vertical",
      title: "Vertical",
      description:
        "Settings-page sidebar from md up; below md a horizontal scrollable tablist (orientation and arrow keys follow the layout).",
      file: "vertical-tabs.tsx",
      dependencies: ["react"],
      registryDependencies: [...variant, "use-media-query"],
    },
    {
      name: "closable",
      title: "Closable / addable",
      description:
        "Browser-style tabs: Delete closes the focused tab, async/cancelable onClose, add button, sensible focus after closing.",
      file: "closable-tabs.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: ["utils", "compose", "use-controllable-state", "tabs/default"],
      slots: [
        { name: "tab", dataSlot: "closable-tabs-item", description: "Tab + close button wrapper" },
        { name: "close", dataSlot: "closable-tabs-close", description: "Close button (mouse)" },
        { name: "add", dataSlot: "closable-tabs-add", description: "Add button" },
      ],
    },
    {
      name: "badges",
      title: "With badges",
      description:
        "Tab with a count badge; the count is part of the accessible name (“Inbox, 5 unread”).",
      file: "badge-tabs.tsx",
      dependencies: ["react"],
      registryDependencies: variant,
      slots: [{ name: "badge", dataSlot: "badge-tabs-badge", description: "The count badge" }],
    },
    {
      name: "animated-content",
      title: "Animated content",
      description:
        "Panels slide and fade in from the direction of travel through the tabs (instant with reduced motion).",
      file: "animated-content-tabs.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...variant, "motion-tokens"],
      slots: [
        {
          name: "inner",
          dataSlot: "animated-tabs-content-inner",
          description: "Animated wrapper inside the panel",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
