import type { RegistryCssVar, RegistryItemMeta, RegistrySlot } from "@/registry/types";

const opacityVar = (value = "1"): RegistryCssVar => ({
  name: "--bg-opacity",
  default: value,
  description: "Layer opacity (prop `opacity`, 0–1)",
});

const speedVar: RegistryCssVar = {
  name: "--bg-speed",
  default: "1",
  description:
    "Animation speed multiplier (prop `speed`, 0.05–10); loop durations derive from --motion-duration-slow divided by it",
};

const densityVar = (description: string): RegistryCssVar => ({
  name: "--bg-density",
  default: "1",
  description: `Density multiplier (prop \`density\`, 0.1–5): ${description}`,
});

const sizeVar = (value: string, description: string): RegistryCssVar => ({
  name: "--bg-size",
  default: value,
  description: `${description} (prop \`size\`: number = px, or any CSS length)`,
});

const rootSlot: RegistrySlot = {
  name: "root",
  dataSlot: "background",
  description:
    "Layer root (`data-variant`, `data-state` running | paused, `data-paused`, `data-reduced-motion`, `data-pointer` while a tracked pointer is inside)",
};

/** Every variant renders BackgroundLayer from the base file. */
const base = ["utils", "background/default"];

export const meta = {
  name: "background",
  title: "Backgrounds",
  description:
    "Decorative layers that sit behind content: dot and line grids, an aurora gradient mesh, film grain, canvas particles, sweeping beams, a pointer spotlight and an animated retro grid with click ripples. Never take input or cover content, colours come from tokens, density / speed / opacity / size are props and CSS variables, optional fade masks keep text readable, and every animation pauses offscreen and turns static with reduced motion.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "BackgroundLayer",
      description:
        "Shared base: an aria-hidden, pointer-events-none, isolated layer (absolute inset-0 at -z-10, or fixed) with the --bg-* variables, fade masks (radial / edges / top / bottom), visibility + reduced-motion state (useBackgroundState), shared-pointer CSS variables (useLayerPointer) and the family keyframes in one de-duplicated style tag.",
      file: "background.tsx",
      dependencies: ["react", "class-variance-authority", "motion"],
      registryDependencies: [
        "utils",
        "compose",
        "use-in-view",
        "use-merged-refs",
        "use-animation-frame",
        "use-pointer",
      ],
      cssVars: [
        opacityVar(),
        speedVar,
        densityVar("read by each variant"),
        {
          name: "--bg-pointer-x",
          default: "unset (written by useLayerPointer)",
          description: "Pointer x in px from the layer's left edge, while tracked",
        },
        {
          name: "--bg-pointer-y",
          default: "unset (written by useLayerPointer)",
          description: "Pointer y in px from the layer's top edge, while tracked",
        },
      ],
      slots: [rootSlot],
    },
    {
      name: "dot-grid",
      title: "Dot Grid",
      description:
        "CSS dot pattern (radial-gradient tile), radial fade by default. Optional `glow` lights the dots near a fine pointer via CSS variables (no re-renders); no glow on touch or with reduced motion.",
      file: "dot-grid-background.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "use-media-query", "background/default"],
      cssVars: [
        {
          name: "--dot-grid-color",
          default: "color-mix(in oklab, var(--color-muted-foreground) 35%, transparent)",
          description: "Dot colour",
        },
        { name: "--dot-grid-dot-size", default: "1px", description: "Dot radius" },
        {
          name: "--dot-grid-glow-color",
          default: "var(--color-primary)",
          description: "Colour of the dots lit by the pointer",
        },
        { name: "--dot-grid-glow-size", default: "10rem", description: "Glow radius" },
        sizeVar("24px", "Dot spacing at density 1"),
        densityVar("divides the spacing"),
        opacityVar(),
      ],
      slots: [
        rootSlot,
        { name: "dots", dataSlot: "dot-grid-background-dots", description: "The dot pattern" },
        {
          name: "glow",
          dataSlot: "dot-grid-background-glow",
          description: "Masked bright dots around the pointer (rendered only when `glow` applies)",
        },
      ],
    },
    {
      name: "line-grid",
      title: "Line Grid",
      description:
        "CSS grid lines (two linear-gradient tiles), radial fade by default. `floor` tilts the grid into a static perspective floor fading toward the horizon.",
      file: "line-grid-background.tsx",
      dependencies: ["react"],
      registryDependencies: base,
      cssVars: [
        { name: "--line-grid-color", default: "var(--color-border)", description: "Line colour" },
        { name: "--line-grid-width", default: "1px", description: "Line thickness" },
        { name: "--line-grid-angle", default: "62deg", description: "Floor tilt (floor mode)" },
        {
          name: "--line-grid-perspective",
          default: "420px",
          description: "Perspective distance (floor mode)",
        },
        sizeVar("40px", "Cell size at density 1"),
        densityVar("divides the cell size"),
        opacityVar(),
      ],
      slots: [
        rootSlot,
        { name: "grid", dataSlot: "line-grid-background-grid", description: "The line pattern" },
        {
          name: "floor",
          dataSlot: "line-grid-background-floor",
          description: "Perspective wrapper with the horizon mask (floor mode)",
        },
      ],
    },
    {
      name: "aurora",
      title: "Aurora",
      description:
        "Gradient mesh: four soft blobs with a static blur drifting on transform-only CSS keyframes. Pauses offscreen; reduced motion shows the blobs still.",
      file: "aurora-background.tsx",
      dependencies: ["react"],
      registryDependencies: base,
      cssVars: [
        { name: "--aurora-color-1", default: "var(--color-primary)", description: "Blob colour 1" },
        {
          name: "--aurora-color-2",
          default: "var(--color-accent-foreground)",
          description: "Blob colour 2",
        },
        { name: "--aurora-color-3", default: "var(--color-info)", description: "Blob colour 3" },
        {
          name: "--aurora-blob-size",
          default: "60%",
          description: "Largest blob width (relative to the layer width)",
        },
        { name: "--aurora-blur", default: "40px", description: "Static blur radius" },
        densityVar("scales every blob"),
        speedVar,
        opacityVar("0.3"),
      ],
      slots: [
        rootSlot,
        { name: "blob", dataSlot: "aurora-background-blob", description: "Each drifting blob" },
      ],
    },
    {
      name: "noise",
      title: "Noise",
      description:
        "Static film grain: a tiny inline feTurbulence tile used as a mask over a token colour, with opacity and an optional blend mode. No animation, nothing to pause.",
      file: "noise-background.tsx",
      dependencies: ["react"],
      registryDependencies: base,
      cssVars: [
        {
          name: "--noise-color",
          default: "var(--color-foreground)",
          description: "Grain colour",
        },
        sizeVar("160px", "Texture tile size at density 1"),
        densityVar("divides the tile size (finer grain)"),
        opacityVar("0.07"),
      ],
      slots: [
        rootSlot,
        { name: "grain", dataSlot: "noise-background-grain", description: "The masked grain fill" },
      ],
    },
    {
      name: "particles",
      title: "Particles",
      description:
        "Canvas particles (useCanvas: DPR-capped, self-pausing) with optional distance-capped links and pointer repulsion on fine pointers. Count scales with area and density, drops on small layers and is capped by `max`. Static frame with reduced motion; CSS dot fallback before mount.",
      file: "particles-background.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "use-canvas",
        "use-pointer",
        "use-media-query",
        "background/default",
      ],
      cssVars: [
        {
          name: "--particles-color",
          default: "var(--color-primary)",
          description: "Particle and link colour (read at runtime, follows theme changes)",
        },
        { name: "--particles-size", default: "1.6", description: "Base particle radius (px)" },
        {
          name: "--particles-link-distance",
          default: "110",
          description: "Max link distance in px (the `linkDistance` prop wins)",
        },
        densityVar("particle count multiplier"),
        speedVar,
        opacityVar("0.7"),
      ],
      slots: [
        rootSlot,
        { name: "canvas", dataSlot: "particles-background-canvas", description: "The canvas" },
        {
          name: "fallback",
          dataSlot: "particles-background-fallback",
          description: "Static CSS dots shown until the canvas has drawn",
        },
      ],
    },
    {
      name: "beams",
      title: "Beams",
      description:
        "Light beams sweeping diagonally (transform-only CSS keyframes across a size container), staggered, mirrored in RTL. Pauses offscreen; reduced motion leaves them still and spread out.",
      file: "beams-background.tsx",
      dependencies: ["react"],
      registryDependencies: base,
      cssVars: [
        {
          name: "--beams-color",
          default: "color-mix(in oklab, var(--color-primary) 35%, transparent)",
          description: "Beam colour",
        },
        { name: "--beams-angle", default: "-25deg", description: "Beam tilt" },
        sizeVar("7rem", "Beam width"),
        densityVar("sets the default beam count (5 × density)"),
        speedVar,
        opacityVar("0.8"),
      ],
      slots: [
        rootSlot,
        { name: "track", dataSlot: "beams-background-track", description: "Rotated beam track" },
        { name: "beam", dataSlot: "beams-background-beam", description: "Each beam" },
      ],
    },
    {
      name: "spotlight",
      title: "Spotlight",
      description:
        "A large radial highlight following a fine pointer within the parent (shared pointer → CSS variables, rect cached until scroll / resize, zero re-renders), gliding back to centre on leave. Idle CSS drift on touch; static and centred with reduced motion.",
      file: "spotlight-background.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "use-media-query", "background/default"],
      cssVars: [
        {
          name: "--spotlight-color",
          default: "color-mix(in oklab, var(--color-primary) 22%, transparent)",
          description: "Highlight colour",
        },
        sizeVar("22rem", "Light radius"),
        speedVar,
        opacityVar(),
      ],
      slots: [
        rootSlot,
        {
          name: "anchor",
          dataSlot: "spotlight-background-anchor",
          description: "Zero-size element positioned at the pointer (or centre)",
        },
        { name: "light", dataSlot: "spotlight-background-light", description: "The radial light" },
      ],
    },
    {
      name: "retro-grid",
      title: "Retro Grid",
      description:
        "Animated perspective grid scrolling toward the viewer (one-cell transform loop), with optional `ripple`: pooled rings (max 4) from pointerdown on the parent element via the Web Animations API. Pauses offscreen; reduced motion shows a still grid and no ripples.",
      file: "retro-grid-background.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "motion-tokens", "background/default"],
      cssVars: [
        {
          name: "--retro-grid-color",
          default: "color-mix(in oklab, var(--color-primary) 45%, transparent)",
          description: "Line colour",
        },
        { name: "--retro-grid-line-width", default: "1px", description: "Line thickness" },
        { name: "--retro-grid-angle", default: "70deg", description: "Floor tilt" },
        {
          name: "--retro-grid-perspective",
          default: "360px",
          description: "Perspective distance",
        },
        {
          name: "--retro-grid-ripple-color",
          default: "var(--color-primary)",
          description: "Ripple ring colour",
        },
        sizeVar("56px", "Cell size at density 1"),
        densityVar("divides the cell size"),
        speedVar,
        opacityVar(),
      ],
      slots: [
        rootSlot,
        {
          name: "floor",
          dataSlot: "retro-grid-background-floor",
          description: "Perspective wrapper with the horizon mask",
        },
        {
          name: "grid",
          dataSlot: "retro-grid-background-grid",
          description: "The scrolling line sheet",
        },
        {
          name: "ripple",
          dataSlot: "retro-grid-background-ripple",
          description: "Each pooled ripple ring (rendered only when `ripple` applies)",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
