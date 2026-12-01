import type { RegistryItemMeta, RegistrySlot } from "@/registry/types";

const base = "text/default";

const srSlot: RegistrySlot = {
  name: "sr",
  dataSlot: "text-sr",
  description: "Visually hidden full text read by screen readers (select-none)",
};
const contentSlot: RegistrySlot = {
  name: "content",
  dataSlot: "text-content",
  description: "Visible, aria-hidden layer (inline grid holding reserve copies + animated text)",
};

export const meta = {
  name: "text",
  title: "Texts",
  description:
    "Animated text: split reveals, typewriter, scramble, gradient, rotating words, number ticker, highlight and blur-in. One trigger API (mount / inView / hover / manual), no layout shift, read once by screen readers, and correct in RTL.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "Text plumbing",
      description:
        "Shared internals for every text variant: polymorphic `as` root, useTextAnimation (trigger, once, repeat, delay, onComplete, imperative replay handle, in-view and tab-visibility pausing), the screen-reader copy and the aria-hidden content layer.",
      file: "text.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "motion-tokens", "compose", "use-in-view", "use-merged-refs"],
      slots: [srSlot, contentSlot],
    },
    {
      name: "split-reveal",
      title: "Split Reveal",
      description:
        "Words or characters rise and fade in with a stagger. Words never break across lines, emoji stay whole, and joining scripts such as Arabic animate by word.",
      file: "split-reveal-text.tsx",
      dependencies: ["motion"],
      registryDependencies: ["utils", "motion-tokens", "split-text", base],
      slots: [
        srSlot,
        contentSlot,
        { name: "word", dataSlot: "split-reveal-text-word", description: "One word (nowrap)" },
        {
          name: "char",
          dataSlot: "split-reveal-text-char",
          description: "One character (chars mode)",
        },
      ],
    },
    {
      name: "typewriter",
      title: "Typewriter",
      description:
        "Types a phrase or loops through several (type, pause, delete, next) with a caret. Pauses off screen and in hidden tabs, restarts cleanly when the phrases change, and screen readers get whole phrases.",
      file: "typewriter-text.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "motion-tokens", "split-text", base],
      slots: [
        srSlot,
        contentSlot,
        {
          name: "cursor",
          dataSlot: "typewriter-text-cursor",
          description: "The blinking caret bar",
        },
      ],
    },
    {
      name: "scramble",
      title: "Scramble",
      description:
        "Characters cycle through random glyphs and settle into the text in reading order. Each scrambling character keeps its final width, so nothing jitters. Configurable charset and an optional mono look.",
      file: "scramble-text.tsx",
      dependencies: ["react"],
      registryDependencies: ["utils", "motion-tokens", "split-text", base],
      slots: [
        srSlot,
        contentSlot,
        {
          name: "glyph",
          dataSlot: "scramble-text-glyph",
          description: "A random glyph over a still-scrambling character",
        },
      ],
    },
    {
      name: "gradient",
      title: "Gradient",
      description:
        "A primary-to-accent gradient sweeps through the text along the reading direction, pausing off screen. Falls back to solid colour where background-clip: text is unsupported.",
      file: "gradient-text.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "motion-tokens", base],
      cssVars: [
        {
          name: "--gradient-text-from",
          default: "var(--color-primary)",
          description: "Outer gradient stop and the solid fallback colour",
        },
        {
          name: "--gradient-text-via",
          default: "var(--color-accent-foreground)",
          description: "Middle gradient stop",
        },
      ],
    },
    {
      name: "rotating-words",
      title: "Rotating Words",
      description:
        "A fixed sentence with a rotating slot. The next word slides in while the slot width animates to fit, so the sentence glides instead of jumping. Silent for screen readers unless `announce`.",
      file: "rotating-words-text.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "motion-tokens", base],
      slots: [
        srSlot,
        contentSlot,
        {
          name: "slot",
          dataSlot: "rotating-words-text-slot",
          description: "The width-animating box around the rotating word",
        },
        { name: "word", dataSlot: "rotating-words-text-word", description: "The visible word" },
      ],
    },
    {
      name: "number-ticker",
      title: "Number Ticker",
      description:
        "Counts to a value with Intl.NumberFormat formatting (locale, currency, percent, compact, decimals). Continues from the shown number when the value changes, uses tabular digits, and shows a fallback for invalid input.",
      file: "number-ticker-text.tsx",
      dependencies: ["react", "motion"],
      registryDependencies: ["utils", "motion-tokens", base],
      slots: [srSlot, contentSlot],
    },
    {
      name: "highlight",
      title: "Highlight",
      description:
        "A marker highlight or underline drawn behind a phrase when it scrolls into view. Wraps across lines, starts from the reading direction, and takes its colour from a CSS variable.",
      file: "highlight-text.tsx",
      dependencies: ["react", "class-variance-authority"],
      registryDependencies: ["utils", "motion-tokens", base],
      cssVars: [
        {
          name: "--highlight-color",
          default:
            "marker: color-mix(in oklab, var(--color-primary) 28%, transparent); underline: var(--color-primary)",
          description: "Highlight colour",
        },
        {
          name: "--highlight-height",
          default: "marker: 100%; underline: 0.12em",
          description: "Height of the highlight, measured from the bottom of the line",
        },
        {
          name: "--highlight-inset",
          default: "marker: 0.15em; underline: 0em",
          description: "How far the highlight extends past the text on each side",
        },
      ],
      slots: [
        {
          name: "mark",
          dataSlot: "highlight-text-mark",
          description: "Element carrying the highlight",
        },
      ],
    },
    {
      name: "blur-in",
      title: "Blur In",
      description:
        "Text sharpens word by word from a blur while fading in. Final layout reserved from the start; the filter is removed once done.",
      file: "blur-in-text.tsx",
      dependencies: ["motion"],
      registryDependencies: ["utils", "motion-tokens", "split-text", base],
      slots: [
        srSlot,
        contentSlot,
        { name: "word", dataSlot: "blur-in-text-word", description: "One word (nowrap)" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
