import type { RegistryCssVar, RegistryItemMeta, RegistrySlot } from "@/registry/types";

const variantDeps = ["switch/default"];

/** Variables every switch gets from switchVariants (declared in switch.tsx). */
const baseCssVars: RegistryCssVar[] = [
  {
    name: "--switch-width",
    default: "per size: sm 1.875rem, md 2.5rem, lg 3.25rem",
    description: "Track width",
  },
  {
    name: "--switch-height",
    default: "per size: sm 1.125rem, md 1.5rem, lg 1.875rem",
    description: "Track height (the thumb is this minus 0.25rem)",
  },
  { name: "--switch-on", default: "var(--color-primary)", description: "Track colour while on" },
  { name: "--switch-off", default: "var(--color-input)", description: "Track colour while off" },
  {
    name: "--switch-thumb-color",
    default: "var(--color-background)",
    description: "Thumb colour",
  },
];

export const meta = {
  name: "switch",
  title: "Switch",
  description:
    "A real checkbox input with role=switch over a styled track: FormData, label click and React Hook Form register() work natively. Async mode toggles optimistically with a pending spinner, rolls back with a polite error on failure, and ignores clicks while pending.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Switch",
      description:
        "Sizes, label left / right, description, controlled / uncontrolled, Field + FormField wiring, async optimistic toggle with rollback, soft-disabled and read-only, thumb / track content slots and a CSS or spring thumb.",
      file: "switch.tsx",
      dependencies: ["react", "class-variance-authority", "lucide-react", "motion"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-field",
      ],
      cssVars: baseCssVars,
      slots: [
        { name: "control", dataSlot: "switch-control", description: "Track + input wrapper" },
        { name: "track", dataSlot: "switch-track", description: "The track" },
        { name: "thumb", dataSlot: "switch-thumb", description: "The thumb" },
        {
          name: "text",
          dataSlot: "switch-text",
          description: "Label / description / error column",
        },
        { name: "label", dataSlot: "switch-label", description: "Label" },
        { name: "description", dataSlot: "switch-description", description: "Help text" },
        { name: "error", dataSlot: "switch-error", description: "Failure message (live region)" },
      ] satisfies RegistrySlot[],
    },
    {
      name: "icon",
      title: "Icons in thumb",
      description: "Sun / moon (or any two icons) that cross-fade and rotate inside the thumb.",
      file: "icon-switch.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: variantDeps,
      slots: [
        {
          name: "unchecked",
          dataSlot: "icon-switch-unchecked",
          description: "Icon shown while off",
        },
        { name: "checked", dataSlot: "icon-switch-checked", description: "Icon shown while on" },
      ],
    },
    {
      name: "spring",
      title: "Spring thumb",
      description: "The thumb travels with a bouncy layout spring; instant under reduced motion.",
      file: "spring-switch.tsx",
      dependencies: [],
      registryDependencies: variantDeps,
    },
    {
      name: "ios",
      title: "iOS style",
      description: "Larger green pill with a soft shadow and a thumb that stretches while pressed.",
      file: "ios-switch.tsx",
      dependencies: [],
      registryDependencies: ["utils", ...variantDeps],
    },
    {
      name: "labelled",
      title: "On / off text",
      description:
        "Decorative On / Off text inside the track, translatable through onLabel / offLabel.",
      file: "labelled-switch.tsx",
      dependencies: [],
      registryDependencies: ["utils", ...variantDeps],
      slots: [
        { name: "on", dataSlot: "labelled-switch-on", description: "On text" },
        { name: "off", dataSlot: "labelled-switch-off", description: "Off text" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
