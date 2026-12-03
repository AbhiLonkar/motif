import type { RegistryItemMeta } from "@/registry/types";

const variantDeps = ["motion-tokens", "dialog/default"];

export const meta = {
  name: "dialog",
  title: "Dialog",
  description:
    "APG modal dialog on the shared overlay foundations: portal, layer stack (Escape closes one layer at a time), scroll lock without layout shift, inert background, focus trap with focus return, dismissal interception for unsaved changes, sticky header / footer, mobile full-screen or sheet layout, plus slide-up, scale-from-trigger, side-panel and lightbox variants.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Dialog",
      description:
        "Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle (srOnly), DialogDescription, DialogBody (loading / error + retry), DialogFooter, DialogClose, useDialog(). Controlled or uncontrolled, modal or not, sizes sm–full, `mobile` fullscreen / sheet, dismissible flags + onDismissAttempt, initialFocus / finalFocus.",
      file: "dialog.tsx",
      dependencies: ["react", "class-variance-authority", "lucide-react", "motion"],
      registryDependencies: [
        "utils",
        "compose",
        "motion-tokens",
        "use-controllable-state",
        "use-merged-refs",
        "use-media-query",
        "floating",
        "overlay",
      ],
      cssVars: [
        {
          name: "--dialog-padding",
          default: "1.5rem",
          description: "Header / body / footer padding",
        },
        {
          name: "--dialog-radius",
          default: "calc(var(--radius) + 4px)",
          description: "Corner radius",
        },
      ],
      slots: [
        {
          name: "positioner",
          dataSlot: "dialog-positioner",
          description: "Fixed full-screen layout wrapper",
        },
        { name: "overlay", dataSlot: "dialog-overlay", description: "Backdrop (modal only)" },
        { name: "close", dataSlot: "dialog-close-button", description: "Top-end × button" },
      ],
    },
    {
      name: "slide-up",
      title: "Slide up",
      description: "Content slides up from below and fades in. Reduced motion: fade.",
      file: "slide-up-dialog.tsx",
      dependencies: [],
      registryDependencies: variantDeps,
    },
    {
      name: "scale-from-trigger",
      title: "Scale from trigger",
      description:
        "Grows out of the trigger's position with a spring and shrinks back into it on close. Reduced motion: fade.",
      file: "scale-dialog.tsx",
      dependencies: [],
      registryDependencies: variantDeps,
    },
    {
      name: "side-panel",
      title: "Side panel",
      description:
        "A large modal docked to the inline-end edge at full height (left in RTL), for detail views and long forms.",
      file: "side-panel-dialog.tsx",
      dependencies: [],
      registryDependencies: ["utils", ...variantDeps],
    },
    {
      name: "lightbox",
      title: "Image lightbox",
      description:
        "Full-screen image viewer: ←/→ (RTL-aware), Home / End, polite “2 of 5” counter, optional 2× zoom, captions. Navigation is inlined (no Carousel import across families).",
      file: "lightbox-dialog.tsx",
      dependencies: ["react", "lucide-react", "motion"],
      registryDependencies: ["utils", "use-controllable-state", ...variantDeps],
      slots: [
        { name: "stage", dataSlot: "lightbox-stage", description: "Image area" },
        { name: "image", dataSlot: "lightbox-image", description: "The image" },
        {
          name: "controls",
          dataSlot: "lightbox-controls",
          description: "Prev / counter / next / zoom",
        },
        { name: "counter", dataSlot: "lightbox-counter", description: "Polite position counter" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
