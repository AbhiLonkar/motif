import type { RegistryCssVar, RegistryItemMeta, RegistrySlot } from "@/registry/types";

/** Every avatar in the family reads these (declared by the base). */
const ringColorVar: RegistryCssVar = {
  name: "--avatar-ring-color",
  default: "var(--color-background) (fallback; not declared)",
  description:
    "Ring around the status dot and grouped avatars. Set it on any ancestor to match the surface, e.g. [--avatar-ring-color:var(--color-card)]",
};

const statusSlot: RegistrySlot = {
  name: "status",
  dataSlot: "avatar-status",
  description: "Presence dot (with screen-reader label)",
};

export const meta = {
  name: "avatar",
  title: "Avatars",
  description:
    "Compound Avatar with real image loading, initials fallback, presence status and an overlapping AvatarGroup, plus animated hover-lift, progress-ring and presence variants.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Avatar",
      description:
        "Avatar, AvatarImage, AvatarFallback, AvatarStatus and AvatarGroup: tracks loading / loaded / error, avoids fallback flashes (cached images, optional delay), derives initials and a stable token colour from the name, five sizes, three shapes, and a group with max, +N overflow and screen-reader names.",
      file: "avatar.tsx",
      dependencies: ["react", "class-variance-authority", "lucide-react"],
      registryDependencies: ["utils", "compose", "use-image-status"],
      cssVars: [
        {
          name: "--avatar-size",
          default: "2.5rem (xs 1.5rem, sm 2rem, md 2.5rem, lg 3rem, xl 4rem)",
          description: "Avatar diameter; initials, status dot and overflow text scale with it",
        },
        ringColorVar,
        {
          name: "--avatar-status-size",
          default: "max(0.5rem, calc(var(--avatar-size) * 0.28))",
          description: "Status dot diameter (set on AvatarStatus)",
        },
        {
          name: "--avatar-status-ring",
          default: "max(1.5px, calc(var(--avatar-size) * 0.05))",
          description: "Width of the ring around the status dot",
        },
        {
          name: "--avatar-status-inset",
          default: "circle 0.1464, rounded 0.08, square 0.04",
          description:
            "Status dot centre, as a fraction of the size from the bottom-right corner (set per shape)",
        },
        {
          name: "--avatar-group-spacing",
          default: "-0.625rem (xs -0.375rem, sm -0.5rem, lg -0.75rem, xl -1rem)",
          description: "Space between grouped avatars; negative overlaps, positive adds a gap",
        },
      ],
      slots: [
        { name: "root", dataSlot: "avatar", description: "Avatar root (data-state)" },
        { name: "image", dataSlot: "avatar-image", description: "AvatarImage, once loaded" },
        {
          name: "fallback",
          dataSlot: "avatar-fallback",
          description: "AvatarFallback: initials, children or icon",
        },
        statusSlot,
        { name: "group", dataSlot: "avatar-group", description: "AvatarGroup root (role=group)" },
        {
          name: "item",
          dataSlot: "avatar-group-item",
          description: "Wrapper around each grouped avatar (classNames.item)",
        },
        {
          name: "overflow",
          dataSlot: "avatar-group-overflow",
          description: "Default +N item with the hidden names (classNames.overflow)",
        },
      ],
    },
    {
      name: "hover-lift-group",
      title: "Hover Lift Group",
      description:
        "An AvatarGroup that lifts and fans out on hover or when focus is inside it; the avatar under the pointer or holding focus rises further and comes to the front.",
      file: "hover-lift-avatar-group.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["motion-tokens", "avatar/default"],
      slots: [
        {
          name: "item",
          dataSlot: "avatar-group-item",
          description: "Animated wrapper around each avatar",
        },
        {
          name: "overflow",
          dataSlot: "avatar-group-overflow",
          description: "Default +N item (from the base)",
        },
      ],
    },
    {
      name: "ring-progress",
      title: "Ring Progress",
      description:
        "A circular progress or story ring around an avatar, with an indeterminate spinning mode, exposed as an accessible progressbar.",
      file: "ring-progress-avatar.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "motion-tokens", "compose"],
      cssVars: [
        {
          name: "--ring-progress-color",
          default: "var(--color-primary)",
          description: "Indicator colour",
        },
        {
          name: "--ring-progress-track",
          default: "var(--color-muted)",
          description: "Track colour",
        },
        { name: "--ring-progress-width", default: "3px", description: "Stroke width" },
        {
          name: "--ring-progress-gap",
          default: "2px",
          description: "Space between the ring and the avatar",
        },
      ],
      slots: [
        {
          name: "ring",
          dataSlot: "ring-progress-avatar-ring",
          description: "The progressbar element holding the SVG",
        },
        { name: "track", dataSlot: "ring-progress-avatar-track", description: "Track circle" },
        {
          name: "indicator",
          dataSlot: "ring-progress-avatar-indicator",
          description: "Progress arc",
        },
      ],
    },
    {
      name: "presence",
      title: "Presence",
      description:
        "An avatar whose status dot pops and pulses once when the status changes, announcing the change politely to screen readers.",
      file: "presence-avatar.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "motion-tokens", "avatar/default"],
      slots: [
        statusSlot,
        {
          name: "pulse",
          dataSlot: "presence-avatar-pulse",
          description: "One-shot ring that pulses out on change",
        },
        {
          name: "announcer",
          dataSlot: "presence-avatar-announcer",
          description: "Visually hidden polite live region, rendered next to the avatar",
        },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
