import type { RegistryCssVar, RegistryItemMeta, RegistrySlot } from "@/registry/types";

const variantDeps = ["utils", "slider/default"];

/** Variables every slider gets from sliderVariants (declared in slider.tsx). */
const baseCssVars: RegistryCssVar[] = [
  {
    name: "--slider-thumb",
    default: "per size: sm 1rem, md 1.25rem, lg 1.5rem",
    description: "Thumb diameter",
  },
  {
    name: "--slider-track",
    default: "per size: sm 0.25rem, md 0.375rem, lg 0.5rem",
    description: "Track thickness",
  },
  {
    name: "--slider-range-color",
    default: "var(--color-primary)",
    description: "Filled range and thumb border colour",
  },
  {
    name: "--slider-track-color",
    default: "var(--color-muted)",
    description: "Unfilled track colour",
  },
  {
    name: "--slider-thumb-color",
    default: "var(--color-background)",
    description: "Thumb fill",
  },
  { name: "--slider-length", default: "12rem", description: "Height of a vertical slider" },
];

const baseSlots: RegistrySlot[] = [
  { name: "control", dataSlot: "slider-control", description: "Pointer surface (the track area)" },
  { name: "track", dataSlot: "slider-track", description: "Unfilled track" },
  { name: "range", dataSlot: "slider-range", description: "Filled part" },
  { name: "thumb", dataSlot: "slider-thumb", description: "Each thumb (role=slider)" },
  { name: "tooltip", dataSlot: "slider-tooltip", description: "Value tooltip in each thumb" },
  { name: "mark", dataSlot: "slider-mark", description: "Tick mark" },
  { name: "mark-label", dataSlot: "slider-mark-label", description: "Tick label" },
];

export const meta = {
  name: "slider",
  title: "Slider",
  description:
    "APG slider with one or many thumbs: min / max / step, thumbs that cannot cross, vertical, RTL and inverted, aria-valuetext, marks, a value tooltip, hidden inputs for FormData, and no React renders while dragging (DOM writes, one onValueChange per frame, commit on release).",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Slider",
      description:
        "Single value or range (number[]), keyboard (arrows, PageUp / PageDown, Home / End, RTL-aware), track click jumps the nearest thumb, pointer capture drag with correct touch-action, onValueChange batched per frame and onValueCommit on release, marks, tooltip, controlled / uncontrolled, Field and FormField wiring, one hidden input per thumb.",
      file: "slider.tsx",
      dependencies: ["react", "class-variance-authority"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-animation-frame",
        "use-field",
      ],
      cssVars: baseCssVars,
      slots: baseSlots,
    },
    {
      name: "price-range",
      title: "Price range",
      description:
        "A two-thumb slider with minimum / maximum inputs synced both ways (type and press Enter or blur; drag updates the inputs). Currency formatted with Intl.",
      file: "price-range-slider.tsx",
      dependencies: ["react"],
      registryDependencies: variantDeps,
      slots: [
        {
          name: "input",
          dataSlot: "price-range-slider-input",
          description: "Minimum / maximum input",
        },
      ],
    },
    {
      name: "stepped",
      title: "Stepped",
      description:
        "Named stops (Low / Medium / High): the value is the stop index, labels sit under the track and are read as aria-valuetext.",
      file: "stepped-slider.tsx",
      dependencies: ["react"],
      registryDependencies: ["slider/default"],
    },
    {
      name: "volume",
      title: "Volume",
      description:
        "Single thumb with a speaker icon that follows the level (muted / low / high) and a loud icon at the end.",
      file: "volume-slider.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: variantDeps,
    },
    {
      name: "spring",
      title: "Spring thumb",
      description:
        "The thumb grows with a bouncy spring while held (transform only); no scaling under reduced motion.",
      file: "spring-slider.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...variantDeps, "motion-tokens"],
      slots: [
        {
          name: "thumb",
          dataSlot: "spring-slider-thumb",
          description: "The scaling visual inside the thumb",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
