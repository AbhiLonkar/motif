import { useRef, useState } from "react";
import { textMeta, type TextAnimationHandle, type TextTrigger } from "@/registry/ui/text";
import type { RegistryVariant } from "@/registry/types";
import type { SegmentedOption } from "@/playground/components/Segmented";

export function variantMeta(name: string): RegistryVariant {
  const found = textMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`meta.ts has no text variant named "${name}"`);
  return found;
}

export interface TextPreset {
  id: string;
  label: string;
  text: string;
}

/** Edge-case texts every demo offers (the first entry is replaced by the demo's default). */
export const EDGE_PRESETS: readonly TextPreset[] = [
  {
    id: "long",
    label: "Long",
    text: "Motion should explain what changed, guide attention to what matters next, and then get out of the way so the content can do its job on every screen size.",
  },
  { id: "emoji", label: "Emoji", text: "Ship it 🚀👩‍👩‍👧" },
  { id: "arabic", label: "Arabic", text: "مرحبا بالعالم" },
  { id: "cjk", label: "CJK", text: "你好，世界" },
];

export const triggerOptions: readonly SegmentedOption<TextTrigger>[] = [
  { value: "mount", label: "mount" },
  { value: "inView", label: "inView" },
  { value: "hover", label: "hover" },
  { value: "manual", label: "manual" },
];

/** Controls state shared by every text demo: text, trigger, manual play and the replay handle. */
export function useTextDemo(defaultText: string, defaultTrigger: TextTrigger) {
  const [text, setText] = useState(defaultText);
  const [trigger, setTrigger] = useState<TextTrigger>(defaultTrigger);
  const [play, setPlay] = useState(false);
  const handleRef = useRef<TextAnimationHandle>(null);
  const replay = () => handleRef.current?.replay();
  return { defaultText, text, setText, trigger, setTrigger, play, setPlay, handleRef, replay };
}

export type TextDemoState = ReturnType<typeof useTextDemo>;

/**
 * A small accessible-name computation, enough to show what assistive tech reads for a text
 * component: skips aria-hidden subtrees, honours aria-label, concatenates text otherwise.
 */
export function accessibleText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof Element)) return "";
  if (node.getAttribute("aria-hidden") === "true") return "";
  const label = node.getAttribute("aria-label");
  if (label) return label;
  return Array.from(node.childNodes, accessibleText).join("");
}

/** "heading level 2", "paragraph", "text" for the root element's tag. */
export function roleOf(element: Element) {
  const tag = element.tagName.toLowerCase();
  const level = /^h([1-6])$/.exec(tag)?.[1];
  if (level) return `heading level ${level}`;
  if (tag === "p") return "paragraph";
  return "text";
}
