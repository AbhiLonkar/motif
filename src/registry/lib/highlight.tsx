import * as React from "react";
import { cn } from "@/lib/utils";
import { mergeRanges, type MatchRange } from "@/lib/filter";

export type HighlightProps = Omit<React.ComponentProps<"span">, "children"> & {
  /** The full text. Always rendered in full, highlighted or not. */
  text: string;
  /** Character ranges to mark, from `containsMatch` / `fuzzyMatch` / `rankItems`. */
  ranges?: readonly MatchRange[] | undefined;
  /** Class for each `<mark>`. */
  markClassName?: string;
};

/**
 * Renders `text` with the matched ranges wrapped in `<mark>`.
 *
 * Accessibility: the text stays one continuous string of real text nodes, so selecting and
 * copying gives the plain label and a screen reader reads it once, as a sentence. Some
 * screen readers announce `<mark>` ("highlight start/end"), which would be noise on every
 * row of a filtered list, so the marks are `aria-hidden`… which would hide their text too.
 * Instead we keep the marks in the accessibility tree but strip their semantics with
 * `role="presentation"`: the text is read normally, without the highlight announcement.
 */
export function Highlight({ text, ranges, className, markClassName, ...rest }: HighlightProps) {
  const safe = React.useMemo(() => {
    const merged = mergeRanges(ranges ?? []);
    // Clamp to the string: ranges computed against a stale label must never slice wrongly.
    return merged
      .map((range) => ({
        start: Math.max(0, Math.min(text.length, range.start)),
        end: Math.max(0, Math.min(text.length, range.end)),
      }))
      .filter((range) => range.end > range.start);
  }, [ranges, text.length]);

  if (safe.length === 0) {
    return (
      <span {...rest} className={className}>
        {text}
      </span>
    );
  }

  const pieces: React.ReactNode[] = [];
  let cursor = 0;
  safe.forEach((range, index) => {
    if (range.start > cursor) pieces.push(text.slice(cursor, range.start));
    pieces.push(
      <mark
        key={index}
        role="presentation"
        data-slot="highlight-mark"
        className={cn(
          "bg-transparent font-semibold text-inherit underline decoration-primary/60 decoration-2 underline-offset-2",
          markClassName,
        )}
      >
        {text.slice(range.start, range.end)}
      </mark>,
    );
    cursor = range.end;
  });
  if (cursor < text.length) pieces.push(text.slice(cursor));

  return (
    <span {...rest} data-slot="highlight" className={className}>
      {pieces}
    </span>
  );
}
