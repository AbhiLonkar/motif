import type { RegistryItemMeta } from "@/registry/types";

const base = ["utils", "compose", "carousel/default"];

export const meta = {
  name: "carousel",
  title: "Carousel",
  description:
    "APG carousel with a scroll-snap engine (native touch) and a transform engine (fade, coverflow) behind one compound API, plus swipe cards and a marquee.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Carousel",
      description:
        "Compound carousel: Carousel, CarouselContent, CarouselItem, CarouselPrevious / Next, CarouselDots, CarouselPlayPause, CarouselCounter, CarouselImage, useCarousel and an apiRef. Region + slide roles, inert offscreen slides, live region off while autoplaying, RTL, responsive slides per view, loop, mouse drag.",
      file: "carousel.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-resize-observer",
        "use-autoplay",
        "use-drag",
      ],
      cssVars: [
        { name: "--carousel-gap", default: "1rem", description: "Space between slides" },
        {
          name: "--carousel-peek",
          default: "0px",
          description: "Width reserved for the next slide to peek in",
        },
        {
          name: "--carousel-height",
          default: "20rem",
          description: "Track height (vertical orientation)",
        },
        {
          name: "--carousel-per-view",
          default: "1",
          description: "Slides per view (set per breakpoint from slidesPerView)",
        },
        {
          name: "--carousel-drag",
          default: "0px",
          description: "Live drag offset (transform engine), for variant transforms",
        },
        { name: "--dots-size", default: "0.5rem", description: "Dot diameter" },
        { name: "--dots-color", default: "var(--color-primary)", description: "Active dot" },
        {
          name: "--dots-inactive",
          default: "var(--color-muted-foreground)",
          description: "Inactive dot (at 40%)",
        },
      ],
      slots: [
        { name: "content", dataSlot: "carousel-content", description: "The track" },
        { name: "item", dataSlot: "carousel-item", description: "Each slide" },
        { name: "previous", dataSlot: "carousel-previous", description: "Previous button" },
        { name: "next", dataSlot: "carousel-next", description: "Next button" },
        { name: "dots", dataSlot: "carousel-dots", description: "Dot group" },
        { name: "dot", dataSlot: "carousel-dot", description: "Each dot (classNames.dot)" },
        { name: "playPause", dataSlot: "carousel-play-pause", description: "Autoplay control" },
        { name: "counter", dataSlot: "carousel-counter", description: "“3 / 10”" },
        { name: "image", dataSlot: "carousel-image", description: "Slide image wrapper" },
        {
          name: "fallback",
          dataSlot: "carousel-image-fallback",
          description: "Broken-image fallback",
        },
      ],
    },
    {
      name: "basic",
      title: "Basic",
      description: "One slide at a time, arrows over the slide, dots below (+ play / pause).",
      file: "basic-carousel.tsx",
      dependencies: [],
      registryDependencies: base,
      slots: [
        { name: "viewport", dataSlot: "basic-carousel-viewport", description: "Track wrapper" },
        { name: "controls", dataSlot: "basic-carousel-controls", description: "Dots row" },
      ],
    },
    {
      name: "multi-item",
      title: "Multi-item rail",
      description:
        "Product rail: 1 + peek on phones, 2 from sm, 3 from lg; page-wise arrows in the header; mouse drag.",
      file: "multi-item-carousel.tsx",
      dependencies: ["react"],
      registryDependencies: base,
      slots: [
        { name: "header", dataSlot: "multi-item-carousel-header", description: "Header row" },
        { name: "title", dataSlot: "multi-item-carousel-title", description: "Title" },
        { name: "controls", dataSlot: "multi-item-carousel-controls", description: "Arrows" },
      ],
    },
    {
      name: "thumbnails",
      title: "Thumbnail gallery",
      description:
        "Main image carousel synced with a scrollable strip of labelled thumbnail buttons; the active thumb scrolls into view.",
      file: "thumbnail-carousel.tsx",
      dependencies: ["react"],
      registryDependencies: base,
      slots: [
        { name: "main", dataSlot: "thumbnail-carousel-main", description: "Main carousel" },
        { name: "strip", dataSlot: "thumbnail-carousel-strip", description: "Thumbnail strip" },
        { name: "thumb", dataSlot: "thumbnail-carousel-thumb", description: "Thumbnail button" },
      ],
    },
    {
      name: "fade",
      title: "Fade",
      description: "Crossfade between stacked slides (transform engine); swipe / drag; loops.",
      file: "fade-carousel.tsx",
      dependencies: ["motion"],
      registryDependencies: base,
      cssVars: [
        {
          name: "--fade-duration",
          default: "var(--motion-duration-slow)",
          description: "Crossfade length",
        },
      ],
      slots: [
        { name: "viewport", dataSlot: "fade-carousel-viewport", description: "Track wrapper" },
        { name: "controls", dataSlot: "fade-carousel-controls", description: "Dots row" },
      ],
    },
    {
      name: "coverflow",
      title: "Coverflow",
      description:
        "3D coverflow: the centre slide faces you, neighbours are angled. Becomes a plain slider with reduced motion.",
      file: "coverflow-carousel.tsx",
      dependencies: ["react"],
      registryDependencies: base,
      cssVars: [
        { name: "--coverflow-spacing", default: "55%", description: "Distance per step" },
        { name: "--coverflow-rotate", default: "40deg", description: "Neighbour angle" },
        { name: "--coverflow-perspective", default: "1000px", description: "3D perspective" },
      ],
      slots: [
        {
          name: "viewport",
          dataSlot: "coverflow-carousel-viewport",
          description: "Track wrapper",
        },
        {
          name: "controls",
          dataSlot: "coverflow-carousel-controls",
          description: "Arrows row",
        },
        { name: "face", dataSlot: "coverflow-carousel-face", description: "Transformed face" },
      ],
    },
    {
      name: "swipe-cards",
      title: "Swipe cards",
      description:
        "Card stack to dismiss left / right with onSwipe(direction, item); keyboard and visible buttons as equivalents, undo, announcements and an empty state.",
      file: "swipe-cards.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: ["utils", "motion-tokens", "compose", "use-drag", "use-merged-refs"],
      slots: [
        { name: "stack", dataSlot: "swipe-cards-stack", description: "The stack" },
        { name: "card", dataSlot: "swipe-cards-card", description: "Each card" },
        { name: "actions", dataSlot: "swipe-cards-actions", description: "Button row" },
        { name: "action", dataSlot: "swipe-cards-action", description: "Each button" },
        { name: "empty", dataSlot: "swipe-cards-empty", description: "Empty state" },
        { name: "status", dataSlot: "swipe-cards-status", description: "Live region" },
      ],
    },
    {
      name: "autoplay-progress",
      title: "Autoplay progress",
      description:
        "Hero carousel with autoplay, a progress segment per slide driven by a motion value, and play / pause.",
      file: "autoplay-progress-carousel.tsx",
      dependencies: ["motion"],
      registryDependencies: base,
      slots: [
        {
          name: "controls",
          dataSlot: "autoplay-progress-carousel-controls",
          description: "Progress + play bar",
        },
        {
          name: "segment",
          dataSlot: "autoplay-progress-carousel-segment",
          description: "Progress segment button",
        },
      ],
    },
    {
      name: "marquee",
      title: "Marquee",
      description:
        "Infinite CSS ticker for any item widths: repeats are aria-hidden + inert, no jump at the loop point, pauses on hover / focus, static under reduced motion.",
      file: "marquee.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: ["utils", "compose", "use-controllable-state", "use-resize-observer"],
      cssVars: [
        { name: "--marquee-gap", default: "2rem", description: "Space between items" },
        {
          name: "--marquee-duration",
          default: "20s",
          description: "Loop duration (computed from speed once measured)",
        },
      ],
      slots: [
        { name: "track", dataSlot: "marquee-track", description: "Moving track" },
        { name: "content", dataSlot: "marquee-content", description: "Each copy" },
        { name: "control", dataSlot: "marquee-control", description: "Pause button" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
