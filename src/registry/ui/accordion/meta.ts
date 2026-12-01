import type { RegistryItemMeta } from "@/registry/types";

const variant = ["utils", "accordion/default"];

export const meta = {
  name: "accordion",
  title: "Accordions",
  description:
    "APG Accordion: heading + button triggers, single/multiple/collapsible, find-in-page aware panels, deep linking, plus bordered, flush, icon, FAQ, stepper and animated variants.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Accordion",
      description:
        "Accordion, AccordionItem, AccordionTrigger, AccordionContent: aria-expanded/controls, region role when ≤ 6 items, ↑/↓/Home/End, hidden=until-found panels, deepLink.",
      file: "accordion.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [
        "utils",
        "collapsible",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
      ],
      slots: [
        { name: "item", dataSlot: "accordion-item", description: "Each item" },
        {
          name: "heading",
          dataSlot: "accordion-heading",
          description: "Heading around the trigger",
        },
        { name: "trigger", dataSlot: "accordion-trigger", description: "The button" },
        { name: "icon", dataSlot: "accordion-icon", description: "Chevron" },
        { name: "content", dataSlot: "accordion-content", description: "Collapsible panel" },
        { name: "inner", dataSlot: "accordion-content-inner", description: "Padding wrapper" },
      ],
    },
    {
      name: "bordered",
      title: "Bordered",
      description: "Separate card-style items with spacing.",
      file: "bordered-accordion.tsx",
      dependencies: ["react"],
      registryDependencies: variant,
    },
    {
      name: "flush",
      title: "Flush",
      description: "Minimal items with a plus icon that morphs into a minus.",
      file: "flush-accordion.tsx",
      dependencies: ["react"],
      registryDependencies: variant,
      cssVars: [
        { name: "--accordion-icon-size", default: "0.875rem", description: "Plus/minus size" },
      ],
      slots: [{ name: "icon", dataSlot: "flush-accordion-icon", description: "Plus/minus icon" }],
    },
    {
      name: "icons",
      title: "With icons",
      description: "Triggers with a leading icon, title and description (aria-describedby).",
      file: "icon-accordion.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: variant,
      slots: [{ name: "icon", dataSlot: "icon-accordion-icon", description: "Leading icon" }],
    },
    {
      name: "faq",
      title: "FAQ",
      description: "Accordion from an array of questions, with optional FAQPage JSON-LD.",
      file: "faq-accordion.tsx",
      dependencies: ["react"],
      registryDependencies: variant,
      slots: [
        { name: "jsonld", dataSlot: "faq-accordion-jsonld", description: "Structured-data script" },
      ],
    },
    {
      name: "stepper",
      title: "Stepper",
      description:
        "Numbered steps with complete / error / current status, one open at a time, aria-current=step.",
      file: "stepper-accordion.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: variant,
      slots: [
        {
          name: "marker",
          dataSlot: "stepper-accordion-marker",
          description: "Number / status marker",
        },
      ],
    },
    {
      name: "animated",
      title: "Animated",
      description: "Spring chevron and staggered content reveal (instant with reduced motion).",
      file: "animated-accordion.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: [...variant, "collapsible", "motion-tokens"],
      slots: [
        {
          name: "chevron",
          dataSlot: "animated-accordion-chevron",
          description: "Rotating chevron",
        },
        { name: "item", dataSlot: "animated-accordion-item", description: "Each staggered child" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
