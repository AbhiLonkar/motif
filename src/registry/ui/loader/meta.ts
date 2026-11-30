import type { RegistryCssVar, RegistryItemMeta, RegistrySlot } from "@/registry/types";

/** Variants built on LoaderStatus from the base file. */
const simple = ["utils", "loader/default"];

const sizeVar: RegistryCssVar = {
  name: "--loader-size",
  default: "1.5rem (size sm: 1rem, lg: 2.5rem)",
  description: "Overall size; every part scales with it",
};

const speedVar: RegistryCssVar = {
  name: "--loader-speed",
  default: "calc(var(--motion-duration-slow) * 2.5) = 1s (speed slow: 1.6s, fast: 0.6s)",
  description: "Length of one base animation cycle; each variant scales it",
};

const rootSlot: RegistrySlot = {
  name: "root",
  dataSlot: "loader",
  description: "Loader root (`data-variant`, `data-state`, `data-reduced-motion`)",
};

/** Slots every LoaderStatus-based variant renders. */
const statusSlots: RegistrySlot[] = [
  rootSlot,
  { name: "label", dataSlot: "loader-label", description: "Visually hidden status text" },
];

export const meta = {
  name: "loader",
  title: "Loaders",
  description:
    "CSS-animated loaders (spinner, dots, bars, orbit, pulse ring), determinate and indeterminate progress, a page-level top bar with a start / done API, and a container overlay. All honour delay and minimum duration, reduced motion and RTL, and inherit the text colour.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "LoaderStatus",
      description:
        "Shared base: a polite role=status root with a hidden label, sm / md / lg size and speed CSS variables, delay + minDuration via useLoaderPresence, the family keyframes in one de-duplicated style tag, and the reduced-motion fade.",
      file: "loader.tsx",
      dependencies: ["react", "class-variance-authority", "motion"],
      registryDependencies: ["utils", "compose", "use-minimum-loading"],
      cssVars: [sizeVar, speedVar],
      slots: statusSlots,
    },
    {
      name: "spinner",
      title: "Spinner",
      description:
        "A quarter arc spinning on a faint ring. Reduced motion stops the spin and fades the ring instead.",
      file: "spinner-loader.tsx",
      dependencies: [],
      registryDependencies: simple,
      cssVars: [
        sizeVar,
        speedVar,
        {
          name: "--loader-thickness",
          default: "max(2px, calc(var(--loader-size) / 10))",
          description: "Ring width",
        },
      ],
      slots: [
        ...statusSlots,
        { name: "track", dataSlot: "spinner-loader-track", description: "Faint full ring" },
        { name: "arc", dataSlot: "spinner-loader-arc", description: "The spinning arc" },
      ],
    },
    {
      name: "dots",
      title: "Dots",
      description:
        "Three dots bouncing and brightening in sequence. Reduced motion keeps them in place and fades them in turn.",
      file: "dots-loader.tsx",
      dependencies: [],
      registryDependencies: simple,
      cssVars: [sizeVar, speedVar],
      slots: [
        ...statusSlots,
        { name: "dot", dataSlot: "dots-loader-dot", description: "Each dot" },
      ],
    },
    {
      name: "bars",
      title: "Bars",
      description:
        "Four equalizer bars scaling vertically out of step. Reduced motion keeps them full height and fades them in turn.",
      file: "bars-loader.tsx",
      dependencies: [],
      registryDependencies: simple,
      cssVars: [sizeVar, speedVar],
      slots: [
        ...statusSlots,
        { name: "bar", dataSlot: "bars-loader-bar", description: "Each bar" },
      ],
    },
    {
      name: "orbit",
      title: "Orbit",
      description:
        "Two dots circling a faint track in opposite directions. Reduced motion stops them and fades them instead.",
      file: "orbit-loader.tsx",
      dependencies: [],
      registryDependencies: simple,
      cssVars: [sizeVar, speedVar],
      slots: [
        ...statusSlots,
        { name: "track", dataSlot: "orbit-loader-track", description: "Faint circular track" },
        { name: "orbit", dataSlot: "orbit-loader-orbit", description: "Each rotating layer" },
        { name: "dot", dataSlot: "orbit-loader-dot", description: "Each orbiting dot" },
      ],
    },
    {
      name: "pulse-ring",
      title: "Pulse Ring",
      description:
        "Radar-style rings expanding from a centre dot and fading out. Reduced motion keeps the rings still and fades them slowly.",
      file: "pulse-ring-loader.tsx",
      dependencies: [],
      registryDependencies: simple,
      cssVars: [sizeVar, speedVar],
      slots: [
        ...statusSlots,
        { name: "ring", dataSlot: "pulse-ring-loader-ring", description: "Each expanding ring" },
        { name: "dot", dataSlot: "pulse-ring-loader-dot", description: "Centre dot" },
      ],
    },
    {
      name: "progress-bar",
      title: "Progress Bar",
      description:
        "Linear progress: determinate (role=progressbar with aria-valuenow, values clamped, NaN treated as unknown) filling from the inline start, or an indeterminate sweep reversed in RTL.",
      file: "progress-bar.tsx",
      dependencies: ["react", "class-variance-authority", "motion"],
      registryDependencies: ["utils", "loader/default"],
      cssVars: [
        {
          name: "--progress-bar-height",
          default: "0.5rem (size sm: 0.25rem, lg: 0.75rem)",
          description: "Track height",
        },
        {
          name: "--progress-bar-value",
          default: "set inline from `value` (0–100)",
          description: "Drives the indicator offset",
        },
        speedVar,
      ],
      slots: [
        rootSlot,
        {
          name: "indicator",
          dataSlot: "progress-bar-indicator",
          description: "The filled / sweeping part (the root is the track)",
        },
      ],
    },
    {
      name: "circular-progress",
      title: "Circular Progress",
      description:
        "Ring progress: determinate arc from 12 o'clock with an optional centre label, or an indeterminate rotating arc. Counter-clockwise in RTL.",
      file: "circular-progress.tsx",
      dependencies: ["react", "class-variance-authority", "motion"],
      registryDependencies: ["utils", "loader/default"],
      cssVars: [{ ...sizeVar, default: "3rem (size sm: 2rem, lg: 4.5rem)" }, speedVar],
      slots: [
        rootSlot,
        { name: "svg", dataSlot: "circular-progress-svg", description: "The ring SVG" },
        { name: "track", dataSlot: "circular-progress-track", description: "Faint full circle" },
        {
          name: "indicator",
          dataSlot: "circular-progress-indicator",
          description: "The progress arc",
        },
        { name: "label", dataSlot: "circular-progress-label", description: "Centre label" },
      ],
    },
    {
      name: "top-bar",
      title: "Top Bar",
      description:
        "Page-level loading bar: TopBarProvider + useTopBar() with start / done / reset. Overlapping work is reference counted, progress trickles, the last done fills to 100% and fades. Fixed to the viewport or scoped to a container.",
      file: "top-bar.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "compose", "motion-tokens"],
      cssVars: [
        {
          name: "--top-bar-color",
          default: "var(--color-primary)",
          description: "Bar colour",
        },
        { name: "--top-bar-height", default: "3px", description: "Bar thickness" },
      ],
      slots: [
        { name: "root", dataSlot: "top-bar", description: "Bar container (`data-state` = phase)" },
        { name: "indicator", dataSlot: "top-bar-indicator", description: "The growing bar" },
      ],
    },
    {
      name: "loading-overlay",
      title: "Loading Overlay",
      description:
        "Covers one container while busy: aria-busy, blocks the pointer, makes the content inert, moves focus to its status region when focus was inside and restores it afterwards.",
      file: "loading-overlay.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "loader/default", "loader/spinner"],
      cssVars: [
        { name: "--loading-overlay-blur", default: "2px", description: "Backdrop blur radius" },
      ],
      slots: [
        { name: "root", dataSlot: "loading-overlay", description: "Relative container" },
        { name: "content", dataSlot: "loading-overlay-content", description: "Wraps children" },
        {
          name: "backdrop",
          dataSlot: "loading-overlay-backdrop",
          description: "The covering layer",
        },
        {
          name: "status",
          dataSlot: "loading-overlay-status",
          description: "Focusable live region with indicator + label",
        },
        { name: "label", dataSlot: "loading-overlay-label", description: "Visible label text" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
