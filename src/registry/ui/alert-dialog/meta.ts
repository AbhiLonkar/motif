import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "alert-dialog",
  title: "Alert dialog",
  description:
    "APG alert dialog: role=alertdialog, never dismissed by an outside press, Escape = Cancel, initial focus on the least destructive action, async confirm with pending / error / close-on-success, type-to-confirm for destructive actions, icon badges and an imperative confirm() via ConfirmProvider.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Alert dialog",
      description:
        "AlertDialog, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction (onConfirm may return a promise), useAlertDialog(). Cancel / Escape disabled while pending unless cancelWhilePending.",
      file: "alert-dialog.tsx",
      dependencies: ["react", "class-variance-authority", "lucide-react", "motion"],
      registryDependencies: [
        "utils",
        "compose",
        "motion-tokens",
        "use-controllable-state",
        "use-merged-refs",
        "floating",
        "overlay",
      ],
      cssVars: [
        {
          name: "--alert-dialog-padding",
          default: "1.5rem",
          description: "Content padding",
        },
      ],
      slots: [
        {
          name: "positioner",
          dataSlot: "alert-dialog-positioner",
          description: "Fixed full-screen layout wrapper",
        },
        { name: "overlay", dataSlot: "alert-dialog-overlay", description: "Backdrop" },
        { name: "error", dataSlot: "alert-dialog-error", description: "Confirm failure message" },
      ],
    },
    {
      name: "type-to-confirm",
      title: "Type to confirm",
      description:
        "AlertDialogConfirmInput: the Action stays aria-disabled until the user types the confirmation word (e.g. the project name); polite mismatch message; Enter can't submit early.",
      file: "type-to-confirm.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "alert-dialog/default"],
    },
    {
      name: "icon",
      title: "With icon",
      description:
        "AlertDialogIcon: a decorative tone badge (destructive, warning, info, success, neutral) for an icon or illustration.",
      file: "icon-alert-dialog.tsx",
      dependencies: ["react", "class-variance-authority"],
      registryDependencies: ["utils"],
      cssVars: [
        { name: "--alert-dialog-icon-size", default: "3rem", description: "Badge diameter" },
      ],
      slots: [{ name: "icon", dataSlot: "alert-dialog-icon", description: "Icon badge" }],
    },
    {
      name: "confirm",
      title: "Imperative confirm()",
      description:
        "ConfirmProvider + useConfirm(): `await confirm({ title, description, destructive })` resolves true / false without managing state; queued, optional async onConfirm.",
      file: "confirm-provider.tsx",
      dependencies: ["react"],
      registryDependencies: ["alert-dialog/default"],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
