import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "toast",
  title: "Toast",
  description:
    "Imperative toasts (toast(), success / error / loading, promise, update, dismiss, custom) rendered by one <Toaster />: collapsed stack that expands on hover / focus, queue beyond the visible limit, timers that pause on hover, focus and hidden tabs and resume with the remaining time, swipe to dismiss, a hotkey-reachable region, polite vs assertive announcements, and toasts that never steal focus.",
  category: "ui",
  variants: [
    {
      name: "store",
      title: "Toast store",
      description:
        "The module-level store behind toast(): usable outside React (plain modules, timers), SSR-safe, dedupe / update by id, promise toasts, capped at 100 entries. subscribeToasts / getToasts for useSyncExternalStore.",
      file: "toast-store.ts",
      dependencies: ["react", "motion"],
      registryDependencies: [],
    },
    {
      name: "default",
      title: "Toaster (stacked)",
      description:
        "Toaster + ToastContent / ToastIcon. Positions top / bottom × start / center / end (logical, RTL-aware; full width with safe-area insets below sm), visibleToasts + queue, expand, gap, duration, hotkey (F8) to focus the region, Escape dismisses the focused toast and focus moves to the next one or back where you were, toasterId for scoped toasters (e.g. inside a dialog), renderToast for custom looks.",
      file: "toast.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "compose",
        "use-drag",
        "floating",
        "overlay",
        "use-hotkeys",
        "toast/store",
      ],
      cssVars: [
        { name: "--toast-width", default: "22rem", description: "Toaster width (sm and up)" },
        {
          name: "--toast-offset",
          default: "1rem",
          description: "Distance from the viewport edge (plus safe-area insets)",
        },
        { name: "--toast-padding", default: "1rem", description: "Padding of the default toast" },
      ],
      slots: [
        { name: "region", dataSlot: "toaster", description: "The labelled region (portalled)" },
        { name: "list", dataSlot: "toast-list", description: "The <ol> of toasts" },
        { name: "toast", dataSlot: "toast", description: "One focusable toast <li>" },
        { name: "content", dataSlot: "toast-content", description: "The default toast card" },
        { name: "icon", dataSlot: "toast-icon", description: "Type icon / spinner" },
        { name: "title", dataSlot: "toast-title", description: "Title" },
        {
          name: "description",
          dataSlot: "toast-description",
          description: "Description (clamped, Show more)",
        },
        { name: "actions", dataSlot: "toast-actions", description: "Action / cancel buttons" },
        { name: "close", dataSlot: "toast-close", description: "Close button" },
      ],
    },
    {
      name: "pill",
      title: "Pill toaster",
      description:
        "PillToaster / PillToast: minimal single-line pills (icon, title, one action), top-center by default. The description is announced but not shown.",
      file: "pill-toaster.tsx",
      dependencies: ["lucide-react"],
      registryDependencies: ["utils", "toast/default"],
      cssVars: [
        { name: "--pill-toast-height", default: "2.75rem", description: "Minimum pill height" },
      ],
      slots: [{ name: "pill", dataSlot: "pill-toast", description: "The pill" }],
    },
    {
      name: "progress",
      title: "Progress toaster",
      description:
        "ProgressToaster / ToastProgress: a countdown bar on the toast's progress motion value (no per-frame renders) that visibly stops and dims with a \"Paused\" label while hovered, focused or in a hidden tab, and resumes from the remaining time.",
      file: "progress-toaster.tsx",
      dependencies: ["motion"],
      registryDependencies: ["utils", "toast/default"],
      slots: [{ name: "progress", dataSlot: "toast-progress", description: "Countdown bar" }],
    },
    {
      name: "undo",
      title: "Undo toast",
      description:
        "toastUndo(message, { onUndo, onCommit }) runs exactly one of them; useUndoableList(items, { message, onCommit }) does an optimistic delete that Undo restores at its original position, and restores with an error toast if the commit fails.",
      file: "undo-toast.tsx",
      dependencies: ["react"],
      registryDependencies: ["toast/store"],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
