import type { RegistryItemMeta } from "@/registry/types";

export const meta = {
  name: "input",
  title: "Inputs",
  description:
    "Text-type inputs built on real <input>/<textarea> elements: work uncontrolled (FormData), controlled and with React Hook Form; auto-wired inside Field / FormField.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Input",
      description:
        "Base Input plus InputGroup, InputAddon and InputAction: sizes, invalid / valid / validating states, 16px on mobile, autofill styled with tokens, per-type autocomplete / inputMode defaults, IME-aware helper, unlabelled dev warning.",
      file: "input.tsx",
      dependencies: ["react", "class-variance-authority", "lucide-react", "motion"],
      registryDependencies: ["utils", "compose", "use-merged-refs", "use-field"],
      cssVars: [
        {
          name: "--input-font-size",
          default: "0.875rem",
          description: "Font size from md (16px below md, so iOS doesn't zoom)",
        },
        {
          name: "--input-group-height",
          default: "2.5rem",
          description: "InputGroup height (per size)",
        },
      ],
      slots: [
        { name: "root", dataSlot: "input-root", description: "Wrapper around the <input>" },
        { name: "spinner", dataSlot: "input-spinner", description: "Validating spinner" },
        { name: "group", dataSlot: "input-group", description: "InputGroup box" },
        { name: "addon", dataSlot: "input-addon", description: "Text / icon addon" },
        { name: "action", dataSlot: "input-action", description: "Button inside the group" },
      ],
    },
    {
      name: "textarea",
      title: "Textarea",
      description:
        'Real <textarea> with the Input styles. Autosizes between minRows and maxRows (measured on the element, re-measured on controlled changes, width resize, font load and form reset), or resize="vertical" / "none". Field wiring, invalid / valid / validating states.',
      file: "textarea.tsx",
      dependencies: ["react"],
      registryDependencies: [
        "utils",
        "compose",
        "use-merged-refs",
        "use-resize-observer",
        "use-field",
        "input/default",
      ],
      slots: [
        { name: "root", dataSlot: "textarea-root", description: "Wrapper around the <textarea>" },
        { name: "spinner", dataSlot: "input-spinner", description: "Validating spinner" },
      ],
    },
    {
      name: "password",
      title: "Password input",
      description:
        "Show / hide toggle (aria-pressed, never submits, keeps caret and focus), Caps Lock warning wired into aria-describedby, optional strength meter with a debounced polite announcement.",
      file: "password-input.tsx",
      dependencies: ["react", "lucide-react", "motion"],
      registryDependencies: [
        "utils",
        "compose",
        "use-controllable-state",
        "use-merged-refs",
        "use-field",
        "input/default",
      ],
      cssVars: [
        {
          name: "--password-input-strength-color",
          default: "var(--color-destructive) … var(--color-success) (per score)",
          description: "Strength bar colour",
        },
      ],
      slots: [
        { name: "root", dataSlot: "password-input", description: "Outer wrapper" },
        { name: "input", dataSlot: "input", description: "The <input>" },
        { name: "toggle", dataSlot: "password-input-toggle", description: "Show / hide button" },
        {
          name: "capsLock",
          dataSlot: "password-input-caps-lock",
          description: "Caps Lock warning",
        },
        { name: "strength", dataSlot: "password-input-strength", description: "Meter row" },
        { name: "meter", dataSlot: "password-input-meter", description: "Strength bars" },
        {
          name: "strengthLabel",
          dataSlot: "password-input-strength-label",
          description: "Visible strength label",
        },
      ],
    },
    {
      name: "search",
      title: "Search input",
      description:
        'type="search" with icon, clear button, Escape to clear then blur, debounced onSearch that waits for IME composition, loading spinner + aria-busy, opt-in / or ⌘K shortcut with a kbd hint.',
      file: "search-input.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: ["utils", "compose", "use-merged-refs", "use-field", "input/default"],
      slots: [
        { name: "root", dataSlot: "search-input", description: "Field box (InputGroup)" },
        { name: "input", dataSlot: "input", description: "The <input>" },
        { name: "icon", dataSlot: "search-input-icon", description: "Leading search icon" },
        { name: "clear", dataSlot: "search-input-clear", description: "Clear button" },
        { name: "spinner", dataSlot: "input-spinner", description: "Loading spinner" },
        { name: "shortcut", dataSlot: "search-input-shortcut", description: "<kbd> hint" },
      ],
    },
    {
      name: "floating-label",
      title: "Floating label",
      description:
        "Label rests inside and floats onto the border when focused or filled. Pure CSS (:has, :placeholder-shown, :autofill), so default values, autofill and SSR are correct. RTL-aware; translate + scale only.",
      file: "floating-label-input.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "compose", "use-field", "input/default"],
      cssVars: [
        {
          name: "--floating-label-input-height",
          default: "2.5rem (per size)",
          description: "Input height used to place the floated label",
        },
        {
          name: "--floating-label-input-inset",
          default: "0.75rem (per size)",
          description: "Label inline-start inset",
        },
        {
          name: "--floating-label-input-scale",
          default: "0.8",
          description: "Scale of the floated label",
        },
      ],
      slots: [
        { name: "root", dataSlot: "floating-label-input", description: "Wrapper" },
        { name: "label", dataSlot: "floating-label-input-label", description: "The <label>" },
        { name: "spinner", dataSlot: "input-spinner", description: "Validating spinner" },
      ],
    },
    {
      name: "animated-border",
      title: "Animated border",
      description:
        "A gradient beam travels around the border while focused (rotating conic gradient, transform only, only mounted while focused). Static ring with reduced motion; destructive when invalid.",
      file: "animated-border-input.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "compose", "motion-tokens", "input/default"],
      cssVars: [
        { name: "--animated-border-input-width", default: "2px", description: "Frame thickness" },
        {
          name: "--animated-border-input-color",
          default: "var(--color-primary)",
          description: "Beam / ring colour",
        },
      ],
      slots: [
        { name: "root", dataSlot: "animated-border-input", description: "Wrapper / frame" },
        {
          name: "track",
          dataSlot: "animated-border-input-track",
          description: "Static frame fill",
        },
        { name: "beam", dataSlot: "animated-border-input-beam", description: "Rotating gradient" },
        { name: "spinner", dataSlot: "input-spinner", description: "Validating spinner" },
      ],
    },
    {
      name: "underline",
      title: "Underline",
      description:
        "Minimal bottom border with a focus line that grows from the centre or the inline start (scale-x only, RTL-aware).",
      file: "underline-input.tsx",
      dependencies: ["motion"],
      registryDependencies: ["utils", "compose", "input/default"],
      cssVars: [
        {
          name: "--underline-input-color",
          default: "var(--color-primary)",
          description: "Focus line colour",
        },
        { name: "--underline-input-thickness", default: "2px", description: "Focus line height" },
      ],
      slots: [
        { name: "root", dataSlot: "underline-input", description: "Wrapper" },
        { name: "line", dataSlot: "underline-input-line", description: "Focus line" },
        { name: "spinner", dataSlot: "input-spinner", description: "Validating spinner" },
      ],
    },
    {
      name: "counter",
      title: "Character counter",
      description:
        "Input or Textarea (multiline) with a count and a progress ring from 80%. Announces only when crossing 80% and the limit; over the limit turns invalid unless enforce blocks typing.",
      file: "counter-input.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [
        "utils",
        "compose",
        "use-merged-refs",
        "use-field",
        "input/default",
        "input/textarea",
      ],
      cssVars: [
        { name: "--counter-input-ring-size", default: "1rem", description: "Progress ring size" },
      ],
      slots: [
        { name: "root", dataSlot: "counter-input", description: "Wrapper" },
        { name: "footer", dataSlot: "counter-input-footer", description: "Ring + count row" },
        { name: "ring", dataSlot: "counter-input-ring", description: "Progress ring (SVG)" },
        { name: "count", dataSlot: "counter-input-count", description: "Count text" },
        { name: "spinner", dataSlot: "input-spinner", description: "Validating spinner" },
      ],
    },
    {
      name: "copy",
      title: "Copy input",
      description:
        'Read-only value with a copy button: icon swap + polite "Copied" for 2s; when the Clipboard API fails it selects the text and shows "Press Ctrl+C to copy". Never throws.',
      file: "copy-input.tsx",
      dependencies: ["react", "lucide-react", "motion"],
      registryDependencies: [
        "utils",
        "compose",
        "motion-tokens",
        "use-merged-refs",
        "use-field",
        "input/default",
      ],
      slots: [
        { name: "root", dataSlot: "copy-input", description: "Wrapper (data-state)" },
        { name: "input", dataSlot: "input", description: "The read-only <input>" },
        { name: "button", dataSlot: "copy-input-button", description: "Copy button" },
        { name: "status", dataSlot: "copy-input-status", description: "Status / fallback text" },
      ],
    },
    {
      name: "number",
      title: "Number input",
      description:
        'Text input with role="spinbutton" and a number | null value (empty is not 0). Locale-aware parsing and formatting ("1.234,5" in de-DE), currency / percent / unit on blur, min / max / step / precision, arrow / PageUp / Home / End keys, press-and-hold − / + buttons, opt-in wheel while focused, IME-aware.',
      file: "number-input.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "use-controllable-state",
        "use-merged-refs",
        "input/default",
      ],
      cssVars: [
        {
          name: "--number-input-button-size",
          default: "2rem",
          description: "Size of the − / + buttons",
        },
      ],
      slots: [
        { name: "root", dataSlot: "number-input", description: "Field box (InputGroup)" },
        { name: "input", dataSlot: "input", description: "The <input role=spinbutton>" },
        { name: "decrement", dataSlot: "number-input-decrement", description: "− button" },
        { name: "increment", dataSlot: "number-input-increment", description: "+ button" },
      ],
    },
    {
      name: "otp",
      title: "OTP input",
      description:
        'One-time code as N slots driven by ONE real input (autocomplete="one-time-code"), so SMS autofill, paste and screen readers just work. Numeric or alphanumeric, overwrite on filled slots, onComplete once per code, masked mode, error shake (colour only with reduced motion).',
      file: "otp-input.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "use-controllable-state",
        "use-merged-refs",
        "use-field",
        "input/default",
      ],
      cssVars: [
        {
          name: "--otp-slot-size",
          default: "2.5rem (per size)",
          description: "Slot width / height",
        },
        { name: "--otp-gap", default: "0.5rem", description: "Gap between slots" },
      ],
      slots: [
        { name: "root", dataSlot: "otp-input", description: "Wrapper (shakes when invalid)" },
        {
          name: "input",
          dataSlot: "otp-input-control",
          description: "The real (transparent) <input>",
        },
        {
          name: "slot",
          dataSlot: "otp-input-slot",
          description: "One character box (aria-hidden)",
        },
        { name: "caret", dataSlot: "otp-input-caret", description: "Blinking caret" },
        { name: "separator", dataSlot: "otp-input-separator", description: "Group separator" },
      ],
    },
    {
      name: "tags",
      title: "Tags input",
      description:
        "Enter / comma / paste add tags as chips with real remove buttons; Backspace highlights then removes the last tag. Dedupe (optionally case-insensitive), max, per-tag validation with a polite message, add / remove announcements, one hidden input per tag for FormData, IME-safe Enter.",
      file: "tags-input.tsx",
      dependencies: ["react", "motion", "lucide-react"],
      registryDependencies: [
        "utils",
        "motion-tokens",
        "use-controllable-state",
        "use-merged-refs",
        "use-field",
        "input/default",
      ],
      cssVars: [
        {
          name: "--tags-input-min-height",
          default: "2.5rem (per size)",
          description: "Minimum box height",
        },
        { name: "--tags-input-tag-height", default: "1.5rem", description: "Chip height" },
        {
          name: "--tags-input-tag-radius",
          default: "calc(var(--radius) * 2)",
          description: "Chip corner radius",
        },
      ],
      slots: [
        { name: "root", dataSlot: "tags-input", description: "Field box" },
        { name: "list", dataSlot: "tags-input-list", description: "<ul> of chips" },
        { name: "tag", dataSlot: "tags-input-tag", description: "One chip (<li>)" },
        { name: "remove", dataSlot: "tags-input-remove", description: "Chip remove button" },
        { name: "input", dataSlot: "tags-input-control", description: "The text <input>" },
        { name: "message", dataSlot: "tags-input-message", description: "Error / max message" },
        {
          name: "status",
          dataSlot: "tags-input-status",
          description: "Visually hidden live region",
        },
      ],
    },
    {
      name: "masked",
      title: "Masked input",
      description:
        "Pattern masks (9 digit, a letter, * alphanumeric) with presets for phone, card, date and time. Caret stays put when typing, deleting or pasting in the middle; onValueChange(raw, formatted); name submits the formatted value, rawName adds the raw one; IME-aware.",
      file: "masked-input.tsx",
      dependencies: ["react"],
      registryDependencies: ["use-controllable-state", "use-merged-refs", "input/default"],
      slots: [
        { name: "root", dataSlot: "input-root", description: "Wrapper around the <input>" },
        { name: "input", dataSlot: "input", description: "The <input>" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
