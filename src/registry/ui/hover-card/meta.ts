import type { RegistryItemMeta } from "@/registry/types";

const variantDeps = ["utils", "compose", "hover-card/default"];

export const meta = {
  name: "hover-card",
  title: "Hover card",
  description:
    "A rich, supplementary preview on hover and keyboard focus of a link: open / close delays, a safe triangle so diagonal pointer moves toward the card don't close it, Esc closes only the card, no touch by default, async loading with skeleton, cache and stale-load protection.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Hover card",
      description:
        "HoverCard, HoverCardTrigger (a link that still navigates), HoverCardContent (FloatingPanel: flip, shift, arrow), HoverCardStatus (skeleton / error + retry), useHoverCardData (load on open, cache by key, abort + ignore stale) and HoverCardCacheProvider. Not focus-trapped: Tab from the trigger moves into interactive card content, then on past the trigger. The card isn't announced (supplementary); the link keeps its own name.",
      file: "hover-card.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "floating",
        "use-pointer",
        "overlay",
        "safe-area",
      ],
      cssVars: [
        { name: "--hover-card-width", default: "18rem", description: "Card width" },
        { name: "--hover-card-padding", default: "1rem", description: "Card padding" },
      ],
      slots: [
        { name: "trigger", dataSlot: "hover-card-trigger", description: "The link" },
        { name: "content", dataSlot: "hover-card-content", description: "The card" },
        { name: "status", dataSlot: "hover-card-status", description: "Skeleton / error block" },
        { name: "panel", dataSlot: "floating-panel", description: "Positioned wrapper" },
      ],
    },
    {
      name: "profile",
      title: "Profile card",
      description:
        "Username link with avatar (initials fallback), name, handle, bio, stats and an optional action; static `profile` or async `loadProfile`.",
      file: "profile-hover-card.tsx",
      dependencies: ["react"],
      registryDependencies: variantDeps,
      slots: [
        { name: "avatar", dataSlot: "profile-hover-card-avatar", description: "Avatar" },
        { name: "name", dataSlot: "profile-hover-card-name", description: "Display name" },
        { name: "handle", dataSlot: "profile-hover-card-handle", description: "Handle" },
        { name: "bio", dataSlot: "profile-hover-card-bio", description: "Bio" },
        { name: "stats", dataSlot: "profile-hover-card-stats", description: "Stats list" },
      ],
    },
    {
      name: "link-preview",
      title: "Link preview",
      description:
        "Inline link with a page preview: image, domain, title and description; static `preview` or async `loadPreview`.",
      file: "link-preview-hover-card.tsx",
      dependencies: ["react"],
      registryDependencies: variantDeps,
      slots: [
        { name: "image", dataSlot: "link-preview-hover-card-image", description: "Preview image" },
        { name: "domain", dataSlot: "link-preview-hover-card-domain", description: "Domain" },
        { name: "title", dataSlot: "link-preview-hover-card-title", description: "Title" },
        {
          name: "description",
          dataSlot: "link-preview-hover-card-description",
          description: "Description",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
