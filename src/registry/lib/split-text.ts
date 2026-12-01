export interface TextToken {
  /** "word" tokens animate; "space" tokens are rendered as plain whitespace. */
  type: "word" | "space";
  /** The token's text, e.g. "Hello" or " ". */
  text: string;
  /** User-perceived characters (grapheme clusters): "👩‍👩‍👧" or "é" stay one item. */
  chars: string[];
  /** Index among word tokens only (for staggering by word). */
  wordIndex: number;
  /** Index of this token's first char among all word chars (for staggering by char). */
  charIndex: number;
}

type Granularity = "grapheme" | "word";

/** Intl.Segmenter when available (all evergreen browsers), else a reasonable fallback. */
function segment(text: string, granularity: Granularity): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity });
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }
  if (granularity === "grapheme") return Array.from(text); // code points; ZWJ emoji may split
  return text.split(/(\s+)/).filter((part) => part.length > 0);
}

/**
 * Split text for animation while keeping words unbroken across lines.
 *
 * Render each `word` token as an inline-block (or `whitespace-nowrap`) span containing its
 * `chars`, and each `space` token as a plain text node, so the browser only wraps between
 * words. Emoji / combining marks stay intact (grapheme clusters). Punctuation stays attached
 * to its word. CJK text (no spaces) becomes one token per segmenter word, so it still wraps.
 *
 * Accessibility rule (Component Contract): put the full string on the wrapper
 * (`aria-label`, or a visually hidden copy) and mark the split spans `aria-hidden`.
 */
export function splitText(text: string): TextToken[] {
  const tokens: TextToken[] = [];
  let wordIndex = 0;
  let charIndex = 0;
  // Group segmenter words with trailing punctuation into "visual words" separated by spaces.
  let buffer = "";
  const flushWord = () => {
    if (!buffer) return;
    const chars = segment(buffer, "grapheme");
    tokens.push({ type: "word", text: buffer, chars, wordIndex, charIndex });
    wordIndex += 1;
    charIndex += chars.length;
    buffer = "";
  };

  for (const part of segment(text, "word")) {
    if (/^\s+$/.test(part)) {
      flushWord();
      tokens.push({ type: "space", text: part, chars: [part], wordIndex, charIndex });
    } else if (/[　-鿿가-힯豈-﫿]/.test(part)) {
      // CJK: each segmenter word is its own wrap opportunity.
      flushWord();
      buffer = part;
      flushWord();
    } else {
      buffer += part;
    }
  }
  flushWord();
  return tokens;
}

/** Total number of word characters (useful for stagger / duration maths). */
export function countChars(tokens: TextToken[]) {
  return tokens.reduce((n, t) => (t.type === "word" ? n + t.chars.length : n), 0);
}
