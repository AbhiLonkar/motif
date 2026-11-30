import type { RegistryItemMeta, RegistrySlot } from "@/registry/types";

const base = ["utils", "compose"];
const animated = ["utils", "button/default"];

/** Slots every button in the family gets from ButtonContent. */
const contentSlots: RegistrySlot[] = [
  { name: "content", dataSlot: "button-content", description: "Label + left/right icons" },
  { name: "spinner", dataSlot: "button-spinner", description: "Loading spinner overlay" },
];

export const meta = {
  name: "button",
  title: "Buttons",
  description:
    "A base Button with variants, sizes, loading and icon slots, plus animated variants built on the same styling.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Button",
      description:
        "The base button: six visual variants, four sizes, loading state with stable width and screen-reader text, and left/right icon slots.",
      file: "button.tsx",
      dependencies: ["react", "class-variance-authority", "lucide-react"],
      registryDependencies: base,
      slots: contentSlots,
    },
    {
      name: "async",
      title: "Async",
      description:
        "Runs a promise from onClick through idle, pending, success and error states, with a stable width, an animated result icon, auto reset and screen-reader announcements.",
      file: "async-button.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: [...animated, "motion-tokens"],
      slots: [
        {
          name: "content",
          dataSlot: "async-button-label",
          description: "Grid holding the stacked labels for each state",
        },
        {
          name: "spinner",
          dataSlot: "button-spinner",
          description: "Pending spinner (centred overlay, or inline when pendingLabel is set)",
        },
        {
          name: "icon",
          dataSlot: "async-button-icon",
          description: "Wrapper around the success and error icons",
        },
        {
          name: "status",
          dataSlot: "async-button-status",
          description: "Visually hidden polite live region, rendered next to the button",
        },
      ],
    },
    {
      name: "shimmer",
      title: "Shimmer",
      description:
        "A soft band of light sweeps across the button on hover or keyboard focus, or on a loop.",
      file: "shimmer-button.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...animated, "motion-tokens"],
      cssVars: [
        {
          name: "--shimmer-color",
          default: "primary-foreground at 35% (light) / foreground at 45% (dark)",
          description: "Highlight colour of the sweep band",
        },
        { name: "--shimmer-width", default: "50%", description: "Width of the sweep band" },
      ],
      slots: [
        ...contentSlots,
        { name: "sweep", dataSlot: "shimmer-button-sweep", description: "The moving highlight" },
      ],
    },
    {
      name: "magnetic",
      title: "Magnetic",
      description:
        "The button drifts toward the cursor while it is over it, with the label following a little further, then springs back.",
      file: "magnetic-button.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...animated, "motion-tokens"],
      slots: [
        {
          name: "label",
          dataSlot: "magnetic-button-label",
          description: "Parallax wrapper around the content",
        },
        ...contentSlots,
      ],
    },
    {
      name: "neubrutalism",
      title: "Neubrutalism",
      description:
        "Thick border and a hard offset shadow in the foreground colour; lifts on hover and presses flat onto its shadow.",
      file: "neubrutalism-button.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: animated,
      cssVars: [
        {
          name: "--brutal-offset",
          default: "4px",
          description: "Shadow offset; hover lifts by half, press travels the full offset",
        },
        {
          name: "--brutal-shadow",
          default: "var(--color-foreground)",
          description: "Hard shadow colour",
        },
      ],
      slots: contentSlots,
    },
    {
      name: "ripple",
      title: "Ripple",
      description:
        "Material-style ripples expand from the exact press point; rapid presses overlap. Keyboard presses ripple from the centre.",
      file: "ripple-button.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...animated, "motion-tokens"],
      cssVars: [
        { name: "--ripple-color", default: "currentColor", description: "Ripple colour" },
        { name: "--ripple-opacity", default: "0.25", description: "Peak ripple opacity (0–1)" },
      ],
      slots: [
        {
          name: "ripples",
          dataSlot: "ripple-button-ripples",
          description: "Clipping container behind the content",
        },
        { name: "ripple", dataSlot: "ripple-button-ripple", description: "Each ripple element" },
        ...contentSlots,
      ],
    },
    {
      name: "border-beam",
      title: "Border Beam",
      description: "A beam of primary light travels continuously around the button's border.",
      file: "border-beam-button.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...animated, "motion-tokens"],
      cssVars: [
        {
          name: "--beam-color",
          default: "var(--color-primary)",
          description: "Leading colour of the beam (also tints the static border)",
        },
        {
          name: "--beam-color-to",
          default: "var(--color-accent-foreground)",
          description: "Trailing colour of the beam",
        },
        {
          name: "--beam-width",
          default: "1px",
          description: "Border thickness; the inner surface is inset by it",
        },
      ],
      slots: [
        ...contentSlots,
        {
          name: "beam",
          dataSlot: "border-beam-button-beam",
          description: "Border light (travelling beam, or static tint when inert / reduced motion)",
        },
        {
          name: "surface",
          dataSlot: "border-beam-button-surface",
          description: "Button face inside the border",
        },
      ],
    },
    {
      name: "press",
      title: "Press",
      description:
        "Tactile spring scale-down with a shrinking shadow on press, for pointer and keyboard alike.",
      file: "press-button.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...animated, "motion-tokens"],
      cssVars: [
        {
          name: "--press-shadow-color",
          default: "var(--color-foreground)",
          description: "Colour of the resting (10%) and pressed (5%) shadow",
        },
      ],
      slots: contentSlots,
    },
    {
      name: "slide-icon",
      title: "Slide Icon",
      description:
        "On hover or focus the label shifts aside and an arrow slides in, without changing the button's width.",
      file: "slide-icon-button.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: animated,
      cssVars: [
        {
          name: "--slide-icon-shift",
          default: "calc((icon + gap) / 2), per size (md: 0.75rem)",
          description: "How far the label is nudged right at rest",
        },
      ],
      slots: [
        {
          name: "label",
          dataSlot: "slide-icon-button-label",
          description: "Left icon + children",
        },
        { name: "icon", dataSlot: "slide-icon-button-icon", description: "The sliding icon" },
        ...contentSlots,
      ],
    },
    {
      name: "glow",
      title: "Glow",
      description:
        "A soft primary-tinted glow sits behind the button and intensifies on hover or focus.",
      file: "glow-button.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: animated,
      cssVars: [
        { name: "--glow-color", default: "var(--color-primary)", description: "Halo colour" },
        {
          name: "--glow-spread",
          default: "0.25rem",
          description: "How far the halo extends past the edge",
        },
        { name: "--glow-blur", default: "16px", description: "Halo blur radius" },
      ],
      slots: [
        ...contentSlots,
        { name: "glow", dataSlot: "glow-button-glow", description: "Blurred halo behind" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
