import type { RegistryItemMeta, RegistrySlot } from "@/registry/types";

const blockSlot: RegistrySlot = {
  name: "block",
  dataSlot: "skeleton",
  description: "Every skeleton block (aria-hidden, data-skeleton-animation)",
};

const presetDeps = ["utils", "skeleton/default"];

export const meta = {
  name: "skeleton",
  title: "Skeletons",
  description:
    "Loading placeholders that animate with one shared, de-duplicated set of CSS keyframes (pulse, shimmer, wave, or synced shimmer), a loading wrapper that reserves the content's size and crossfades without layout shift, shapes, and presets for cards, list items, tables and forms.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Skeleton",
      description:
        "Skeleton block (pulse / shimmer / wave / none, viewport-synced shimmer, static with reduced motion) and wrapper mode: loading={bool} renders the children invisibly and inert to reserve their size, overlays a skeleton, sets aria-busy, announces “Loading {label}” once, and crossfades to the content. Includes SkeletonText (real line heights via 1lh / em), SkeletonCircle, SkeletonRect, SkeletonAvatar and SkeletonProvider.",
      file: "skeleton.tsx",
      dependencies: ["react", "class-variance-authority", "motion"],
      registryDependencies: ["utils", "compose"],
      cssVars: [
        {
          name: "--skeleton-base",
          default:
            "color-mix(in oklab, var(--color-foreground) 8%, var(--color-muted)) (fallback; not declared)",
          description: "Block colour. Read with a fallback, so it can be set on any ancestor",
        },
        {
          name: "--skeleton-highlight",
          default: "background at 65% (light) / foreground at 9% (dark) (fallback; not declared)",
          description: "Shimmer band colour",
        },
        {
          name: "--skeleton-radius",
          default: "max(0px, calc(var(--radius) - 2px)) = rounded-md (fallback; not declared)",
          description: "Corner radius of blocks (shapes such as circles override it)",
        },
        {
          name: "--skeleton-speed",
          default: "calc(var(--motion-duration-slow) * 4) = 1.6s (fallback; not declared)",
          description: "Duration of one pulse / wave / shimmer loop (synced shimmer: twice this)",
        },
        {
          name: "--skeleton-stagger",
          default: "var(--motion-duration-fast) (fallback; not declared)",
          description: "Wave mode: delay per index step",
        },
        {
          name: "--skeleton-index-offset",
          default: "0 (fallback; not declared)",
          description: "Wave mode: shifts every block inside a container later in the sequence",
        },
        {
          name: "--skeleton-line-height",
          default: "1lh (fallback; not declared)",
          description: "SkeletonText row height; 1lh matches the inherited line-height",
        },
        {
          name: "--skeleton-text-height",
          default: "0.7em (fallback; not declared)",
          description: "SkeletonText bar height, relative to the inherited font size",
        },
        {
          name: "--skeleton-last-line-width",
          default: "60% (the lastLineWidth prop, set inline)",
          description: "SkeletonText width of the last line",
        },
        { name: "--skeleton-size", default: "2.5rem", description: "SkeletonCircle diameter" },
        { name: "--skeleton-width", default: "100%", description: "SkeletonRect width" },
        { name: "--skeleton-height", default: "8rem", description: "SkeletonRect height" },
        {
          name: "--avatar-size",
          default: "2.5rem (xs 1.5rem, sm 2rem, md 2.5rem, lg 3rem, xl 4rem)",
          description: "SkeletonAvatar size, same scale and variable as Avatar",
        },
      ],
      slots: [
        blockSlot,
        {
          name: "wrapper",
          dataSlot: "skeleton-wrapper",
          description: "Wrapper-mode root (aria-busy, data-state loading | loaded)",
        },
        {
          name: "content",
          dataSlot: "skeleton-content",
          description: "The children: invisible and inert while loading (classNames.content)",
        },
        {
          name: "overlay",
          dataSlot: "skeleton-overlay",
          description: "Skeleton layer over the content (classNames.overlay)",
        },
        {
          name: "status",
          dataSlot: "skeleton-status",
          description: "The single sr-only polite live region (classNames.status)",
        },
        { name: "text", dataSlot: "skeleton-text", description: "SkeletonText root" },
        {
          name: "line",
          dataSlot: "skeleton-text-line",
          description: "One SkeletonText row (one line box tall)",
        },
      ],
    },
    {
      name: "card",
      title: "Skeleton Card",
      description:
        "Matches the Card layout: full-bleed media, title + description (optional avatar), body lines and a footer, with real line heights. Reads --card-padding / --card-gap / --card-media-ratio; `bare` drops the surface for use inside <Card loading skeleton>.",
      file: "skeleton-card.tsx",
      dependencies: ["react"],
      registryDependencies: presetDeps,
      slots: [
        blockSlot,
        { name: "root", dataSlot: "skeleton-card", description: "Preset root (aria-hidden)" },
        { name: "media", dataSlot: "skeleton-card-media", description: "Media block" },
        { name: "header", dataSlot: "skeleton-card-header", description: "Avatar + title lines" },
        { name: "content", dataSlot: "skeleton-card-content", description: "Body text lines" },
        { name: "footer", dataSlot: "skeleton-card-footer", description: "Button placeholders" },
      ],
    },
    {
      name: "list-item",
      title: "Skeleton List Item",
      description:
        "A list row: avatar (Avatar sizes and shapes), a text-sm title and text-xs secondary lines, optional trailing action.",
      file: "skeleton-list-item.tsx",
      dependencies: ["react"],
      registryDependencies: presetDeps,
      slots: [
        blockSlot,
        { name: "root", dataSlot: "skeleton-list-item", description: "Preset root (aria-hidden)" },
      ],
    },
    {
      name: "table",
      title: "Skeleton Table",
      description:
        "Header row plus rows x columns of ragged cells on a CSS grid; px-4 py-3 text-sm cells match a table with the same padding. Rows and columns are clamped (1–50, 1–12).",
      file: "skeleton-table.tsx",
      dependencies: ["react"],
      registryDependencies: presetDeps,
      cssVars: [
        {
          name: "--skeleton-table-columns",
          default: "the columns prop (set inline)",
          description: "Grid column count",
        },
      ],
      slots: [
        blockSlot,
        { name: "root", dataSlot: "skeleton-table", description: "Preset root (aria-hidden)" },
        { name: "header", dataSlot: "skeleton-table-header", description: "Header row" },
        { name: "row", dataSlot: "skeleton-table-row", description: "Each body row" },
      ],
    },
    {
      name: "form",
      title: "Skeleton Form",
      description: "Stacked label + input pairs (h-10 inputs) and a submit button placeholder.",
      file: "skeleton-form.tsx",
      dependencies: ["react"],
      registryDependencies: presetDeps,
      slots: [
        blockSlot,
        { name: "root", dataSlot: "skeleton-form", description: "Preset root (aria-hidden)" },
        { name: "field", dataSlot: "skeleton-form-field", description: "One label + input pair" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
