import type { RegistryItemMeta } from "@/registry/types";

/**
 * Shared library items. Each variant is installable on its own and is imported by
 * components as "@/lib/<file name without extension>" (e.g. "@/lib/use-merged-refs").
 * Components reference them in registryDependencies by `name` (e.g. "use-merged-refs").
 */
export const meta = {
  name: "lib",
  title: "Shared library",
  description: "Utilities and hooks shared by registry components.",
  category: "lib",
  variants: [
    {
      name: "utils",
      title: "cn()",
      description: "Merge class names, resolving Tailwind conflicts (clsx + tailwind-merge).",
      file: "utils.ts",
      dependencies: ["clsx", "tailwind-merge"],
      registryDependencies: [],
    },
    {
      name: "motion-tokens",
      title: "Motion tokens",
      description: "Durations, easings and spring presets mirroring the --motion-* CSS variables.",
      file: "motion.ts",
      dependencies: ["motion"],
      registryDependencies: [],
    },
    {
      name: "compose",
      title: "Compose helpers",
      description:
        "composeEventHandlers (consumer first, preventDefault opts out), SlotClassNames type, dataAttr().",
      file: "compose.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-controllable-state",
      title: "useControllableState",
      description: "State that works controlled (value + onChange) or uncontrolled (defaultValue).",
      file: "use-controllable-state.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-merged-refs",
      title: "useMergedRefs",
      description: "Combine the consumer's ref with internal refs (React 19 ref cleanup aware).",
      file: "use-merged-refs.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-media-query",
      title: "useMediaQuery",
      description: "Subscribe to a media query; includes useCanHover() for touch detection.",
      file: "use-media-query.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-in-view",
      title: "useInView",
      description: "IntersectionObserver hook (threshold, rootMargin, once); SSR-safe, cleans up.",
      file: "use-in-view.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "split-text",
      title: "splitText",
      description:
        "Split text into words + grapheme characters for animation; words never break across lines.",
      file: "split-text.ts",
      dependencies: [],
      registryDependencies: [],
    },
    {
      name: "use-minimum-loading",
      title: "useMinimumLoading",
      description:
        "Delay showing a loader (avoid flashes) and keep it for a minimum duration (avoid flicker).",
      file: "use-minimum-loading.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
    {
      name: "use-image-status",
      title: "useImageStatus",
      description:
        "Track image loading (loading / loaded / error) with cached-image and src-race handling.",
      file: "use-image-status.ts",
      dependencies: ["react"],
      registryDependencies: [],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
