import type { RegistryItemMeta, RegistrySlot } from "@/registry/types";

/** Slots of the base compound parts; every variant renders through Card, so they all apply. */
const baseSlots: RegistrySlot[] = [
  { name: "root", dataSlot: "card", description: "Card root (static, link, checkbox or radio)" },
  { name: "header", dataSlot: "card-header", description: "Title + description (+ action) grid" },
  { name: "title", dataSlot: "card-title", description: "Heading (h3 by default, `level` prop)" },
  { name: "description", dataSlot: "card-description", description: "Muted supporting text" },
  { name: "action", dataSlot: "card-action", description: "Top-right slot in the header" },
  { name: "media", dataSlot: "card-media", description: "Full-bleed image / video container" },
  {
    name: "mediaImage",
    dataSlot: "card-media-image",
    description: "The img / video inside CardMedia (classNames.image)",
  },
  {
    name: "mediaFallback",
    dataSlot: "card-media-fallback",
    description: "Shown when media fails to load (classNames.fallback)",
  },
  {
    name: "body",
    dataSlot: "card-body",
    description: "Groups header/content/footer; the text column in horizontal cards",
  },
  { name: "content", dataSlot: "card-content", description: "Main content area" },
  { name: "footer", dataSlot: "card-footer", description: "Actions row" },
  { name: "link", dataSlot: "card-link", description: "Stretched link covering the card" },
  {
    name: "indicator",
    dataSlot: "card-indicator",
    description: "Checkbox / radio mark for selectable cards",
  },
  { name: "skeleton", dataSlot: "card-skeleton", description: "Loading placeholder layout" },
  { name: "error", dataSlot: "card-error", description: "Error state with optional retry" },
  { name: "empty", dataSlot: "card-empty", description: "Empty state with optional action" },
  { name: "group", dataSlot: "card-group", description: "Radio / checkbox group of cards" },
];

const animated = ["utils", "card/default"];

export const meta = {
  name: "card",
  title: "Cards",
  description:
    "A compound Card (header, media, content, footer, link and selectable modes, loading / error / empty states) plus animated variants built on the same parts.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Card",
      description:
        "Compound card with four visual variants and three sizes, stretched-link and selectable (checkbox / radio group with arrow keys) modes, media with fallback, horizontal layout from md, and built-in loading skeleton, error and empty states.",
      file: "card.tsx",
      dependencies: ["react", "class-variance-authority", "motion", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-image-status",
      ],
      cssVars: [
        {
          name: "--card-padding",
          default: "1.5rem (size sm: 1rem, lg: 2rem)",
          description: "Inner padding of every part; media bleeds past it",
        },
        {
          name: "--card-gap",
          default: "1.5rem (size sm: 1rem)",
          description: "Vertical space between parts",
        },
        { name: "--card-media-ratio", default: "16/9", description: "CardMedia aspect ratio" },
        {
          name: "--card-media-width",
          default: "40%",
          description: "CardMedia width in horizontal orientation (md and up)",
        },
      ],
      slots: baseSlots,
    },
    {
      name: "spotlight",
      title: "Spotlight",
      description:
        "A soft radial highlight follows the pointer across the card and fades out on leave; keyboard focus lights it from the centre. No effect on touch.",
      file: "spotlight-card.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...animated, "motion-tokens"],
      cssVars: [
        {
          name: "--spotlight-color",
          default: "color-mix(in oklab, var(--color-primary) 18%, transparent)",
          description: "Highlight colour",
        },
        { name: "--spotlight-size", default: "20rem", description: "Highlight radius" },
      ],
      slots: [
        ...baseSlots,
        {
          name: "spotlight",
          dataSlot: "spotlight-card-spotlight",
          description: "The radial highlight layer",
        },
      ],
    },
    {
      name: "tilt",
      title: "Tilt",
      description:
        "Tilts in 3D toward the pointer with a spring and settles back on leave. Off on touch devices, with reduced motion, and while disabled.",
      file: "tilt-card.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...animated, "motion-tokens", "use-media-query", "use-merged-refs"],
      cssVars: [
        {
          name: "--tilt-max",
          default: "8deg",
          description: "Maximum rotation (the maxTilt prop sets it inline, clamped 0–30)",
        },
        {
          name: "--tilt-perspective",
          default: "800px",
          description: "Perspective distance; smaller is more dramatic",
        },
      ],
      slots: baseSlots,
    },
    {
      name: "glass",
      title: "Glass",
      description:
        "Frosted translucent surface with backdrop blur, falling back to an opaque surface where backdrop-filter is unsupported.",
      file: "glass-card.tsx",
      dependencies: [],
      registryDependencies: animated,
      cssVars: [
        { name: "--glass-tint", default: "var(--color-card)", description: "Surface colour" },
        {
          name: "--glass-opacity",
          default: "60%",
          description: "Share of tint in the translucent surface",
        },
        { name: "--glass-blur", default: "16px", description: "Backdrop blur radius" },
      ],
      slots: baseSlots,
    },
    {
      name: "gradient-border",
      title: "Gradient Border",
      description:
        "A beam of primary light travels around the border; any radius works and media never covers it. Static gradient with reduced motion or while disabled.",
      file: "gradient-border-card.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...animated, "motion-tokens", "use-merged-refs"],
      cssVars: [
        {
          name: "--gradient-border-color",
          default: "var(--color-primary)",
          description: "Leading colour of the beam",
        },
        {
          name: "--gradient-border-color-to",
          default: "var(--color-accent-foreground)",
          description: "Trailing colour of the beam",
        },
        { name: "--gradient-border-width", default: "1px", description: "Border thickness" },
        {
          name: "--gradient-border-surface",
          default: "var(--color-card)",
          description: "Fill inside the border",
        },
      ],
      slots: baseSlots,
    },
    {
      name: "reveal",
      title: "Reveal",
      description:
        "Extra content slides up over the card on hover and on keyboard focus within; shown in flow by default on touch devices.",
      file: "reveal-card.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: animated,
      slots: [
        ...baseSlots,
        { name: "reveal", dataSlot: "reveal-card-reveal", description: "The sliding panel" },
      ],
    },
    {
      name: "expandable",
      title: "Expandable",
      description:
        "Collapsible region with an animated height, controlled or uncontrolled; the trigger is a real button with aria-expanded and aria-controls.",
      file: "expandable-card.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: [...animated, "motion-tokens", "use-controllable-state"],
      slots: [
        ...baseSlots,
        {
          name: "trigger",
          dataSlot: "expandable-card-trigger",
          description: "Toggle button (ExpandableCardTrigger)",
        },
        { name: "icon", dataSlot: "expandable-card-icon", description: "Rotating chevron" },
        {
          name: "content",
          dataSlot: "expandable-card-content",
          description: "Collapsible region (ExpandableCardContent)",
        },
      ],
    },
    {
      name: "flip",
      title: "Flip",
      description:
        "Front and back faces flip in 3D from a real button; the hidden face is inert, focus follows the flip, and reduced motion crossfades.",
      file: "flip-card.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [...animated, "motion-tokens", "use-controllable-state"],
      cssVars: [
        { name: "--flip-perspective", default: "1200px", description: "Perspective distance" },
      ],
      slots: [
        ...baseSlots,
        { name: "flipRoot", dataSlot: "flip-card", description: "Perspective container" },
        { name: "inner", dataSlot: "flip-card-inner", description: "The rotating layer" },
        { name: "front", dataSlot: "flip-card-front", description: "Front face wrapper" },
        { name: "back", dataSlot: "flip-card-back", description: "Back face wrapper" },
        { name: "trigger", dataSlot: "flip-card-trigger", description: "Flip button" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
