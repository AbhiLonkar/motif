import type { RegistryCssVar, RegistryItemMeta, RegistrySlot } from "@/registry/types";

/** Cursor variants: built on usePointerCursor / PointerRoot / PointerPosition from the base. */
const cursorDeps = ["utils", "pointer/default"];

const sizeVar: RegistryCssVar = {
  name: "--pointer-size",
  default: "2rem (size sm: 1.25rem, lg: 3rem)",
  description: "Base size of the pointer; each variant derives its parts from it",
};

const colorVar: RegistryCssVar = {
  name: "--pointer-color",
  default: "var(--color-foreground)",
  description: "Pointer colour",
};

const zVar: RegistryCssVar = {
  name: "--pointer-z",
  default: "100",
  description: "z-index of the fixed pointer layer",
};

const rootSlot: RegistrySlot = {
  name: "root",
  dataSlot: "pointer",
  description:
    "Fixed, aria-hidden, inert pointer root (`data-scope`, `data-reduced-motion`; `data-visible`, `data-hover`, `data-native` toggled without React renders)",
};

const positionSlot: RegistrySlot = {
  name: "position",
  dataSlot: "pointer-position",
  description: "translate3d wrapper that moves a part to the pointer (no React renders)",
};

export const meta = {
  name: "pointer",
  title: "Pointers",
  description:
    "Custom cursors (dot + ring, blend, trail, label, follower) scoped to a PointerArea or global through a PointerProvider, plus a magnetic wrapper and a spotlight reveal. One shared pointer listener and motion values: zero React renders per move. Never on touch, never blocks clicks, selection or focus rings, hides while the keyboard moves focus, form fields keep their native cursor, and reduced motion removes all lag.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "PointerArea / PointerProvider",
      description:
        "Shared plumbing: PointerArea (scoped, default) and PointerProvider (global, one per page with a development warning), opt-in hideNative scoped to the area (form fields keep their cursor), usePointerCursor (shared usePointer, show / hide with fade, interactive and form-field detection as data attributes, keyboard-focus hiding, spring lag removed under reduced motion), PointerRoot and PointerPosition.",
      file: "pointer.tsx",
      dependencies: ["react", "class-variance-authority", "motion"],
      registryDependencies: [
        "utils",
        "compose",
        "motion-tokens",
        "use-media-query",
        "use-merged-refs",
        "use-pointer",
      ],
      cssVars: [sizeVar, colorVar, zVar],
      slots: [
        { name: "area", dataSlot: "pointer-area", description: "Scoped area wrapper" },
        {
          name: "provider",
          dataSlot: "pointer-provider",
          description: "Global scope wrapper (display: contents)",
        },
        rootSlot,
        positionSlot,
      ],
    },
    {
      name: "dot-ring",
      title: "Dot + Ring",
      description:
        "A dot exactly at the pointer and a ring on a spring that grows over interactive elements. Both fade over form fields so the text cursor shows.",
      file: "dot-ring-pointer.tsx",
      dependencies: [],
      registryDependencies: cursorDeps,
      cssVars: [
        sizeVar,
        colorVar,
        {
          name: "--pointer-hover-scale",
          default: "1.75",
          description: "Ring scale over interactive elements",
        },
        { name: "--dot-ring-dot-size", default: "0.375rem", description: "Dot diameter" },
      ],
      slots: [
        rootSlot,
        positionSlot,
        { name: "ring", dataSlot: "dot-ring-pointer-ring", description: "The lagging ring" },
        { name: "dot", dataSlot: "dot-ring-pointer-dot", description: "The exact dot" },
      ],
    },
    {
      name: "blend",
      title: "Blend",
      description:
        "A large circle with mix-blend-mode: difference that inverts what is under it (text and focus rings stay visible). Grows over interactive elements, shrinks over form fields.",
      file: "blend-pointer.tsx",
      dependencies: [],
      registryDependencies: cursorDeps,
      cssVars: [
        sizeVar,
        {
          ...colorVar,
          default: "oklch(from var(--color-foreground) 0.98 0.02 h)",
          description:
            "Circle colour; difference blending needs a near-white source to invert in both themes",
        },
        {
          name: "--pointer-hover-scale",
          default: "1.5",
          description: "Scale over interactive elements",
        },
      ],
      slots: [
        rootSlot,
        positionSlot,
        {
          name: "circle",
          dataSlot: "blend-pointer-circle",
          description: "The blended circle (2 × --pointer-size)",
        },
      ],
    },
    {
      name: "trail",
      title: "Trail",
      description:
        "A fading trail of pooled points (2–24, default 12) moved on the shared frame loop with no allocations per frame; the loop stops once the trail catches up. Reduced motion: a single exact dot.",
      file: "trail-pointer.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "use-animation-frame", "pointer/default"],
      cssVars: [
        sizeVar,
        colorVar,
        {
          name: "--trail-pointer-dot-size",
          default: "calc(var(--pointer-size) * 0.4)",
          description: "Head diameter (the tail shrinks to 30%)",
        },
      ],
      slots: [rootSlot, { name: "dot", dataSlot: "trail-pointer-dot", description: "Each point" }],
    },
    {
      name: "label",
      title: "Label",
      description:
        'A dot that morphs into a pill showing the hovered element\'s data-cursor-label ("View", "Drag"). State changes only when the label text changes; the pill sits beside the pointer and flips in RTL.',
      file: "label-pointer.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "motion-tokens", "pointer/default"],
      cssVars: [
        sizeVar,
        {
          name: "--label-pointer-foreground",
          default: "var(--color-background)",
          description: "Pill text colour (pair it with --pointer-color)",
        },
      ],
      slots: [
        rootSlot,
        positionSlot,
        { name: "dot", dataSlot: "label-pointer-dot", description: "Idle dot" },
        { name: "label", dataSlot: "label-pointer-label", description: "The label pill" },
      ],
    },
    {
      name: "magnetic",
      title: "Magnetic Area",
      description:
        "MagneticArea pulls any child (e.g. a Button) toward the pointer and springs back on leave. Measures from the resting position; no pull on touch, with reduced motion, while disabled or over a disabled child.",
      file: "magnetic-pointer.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "compose", "motion-tokens", "use-media-query"],
      slots: [{ name: "root", dataSlot: "magnetic-area", description: "The moving wrapper" }],
    },
    {
      name: "spotlight-reveal",
      title: "Spotlight Reveal",
      description:
        "Reveals an alternate layer inside a circle that follows the pointer (CSS mask). A Reveal toggle (aria-pressed) exposes the whole layer for keyboard and touch users; the peek itself is aria-hidden and inert.",
      file: "spotlight-reveal-pointer.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: [
        "utils",
        "compose",
        "motion-tokens",
        "use-controllable-state",
        "use-media-query",
      ],
      cssVars: [
        { name: "--spotlight-reveal-size", default: "6rem", description: "Spotlight radius" },
        {
          name: "--spotlight-reveal-softness",
          default: "1.5rem",
          description: "Width of the soft edge",
        },
      ],
      slots: [
        {
          name: "root",
          dataSlot: "spotlight-reveal",
          description: "Container (`data-state` = revealed | hidden)",
        },
        { name: "base", dataSlot: "spotlight-reveal-base", description: "The visible content" },
        {
          name: "layer",
          dataSlot: "spotlight-reveal-layer",
          description: "The alternate content (masked)",
        },
        {
          name: "toggle",
          dataSlot: "spotlight-reveal-toggle",
          description: "The Reveal toggle button",
        },
      ],
    },
    {
      name: "follower",
      title: "Follower",
      description:
        "Any ReactNode (emoji, icon) follows the pointer with spring physics and leans into the movement. Reduced motion: exact, no lean.",
      file: "follower-pointer.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: cursorDeps,
      cssVars: [sizeVar, colorVar],
      slots: [
        rootSlot,
        positionSlot,
        {
          name: "content",
          dataSlot: "follower-pointer-content",
          description: "The following content",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
