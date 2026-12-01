import type * as React from "react";

/** Per-slot class names: `classNames={{ header: "…", media: "…" }}`. */
export type SlotClassNames<S extends string> = Partial<Record<S, string>>;

/**
 * Runs the consumer's handler first; the component's own behaviour runs only if the
 * consumer didn't call `event.preventDefault()`. Lets users opt out of built-in effects.
 */
export function composeEventHandlers<E extends React.SyntheticEvent>(
  theirs: ((event: E) => void) | undefined,
  ours: (event: E) => void,
) {
  return (event: E) => {
    theirs?.(event);
    if (!event.defaultPrevented) ours(event);
  };
}

/**
 * Boolean data attribute: present (empty string) when true, absent when false, so
 * Tailwind `data-selected:` / CSS `[data-selected]` selectors work.
 */
export function dataAttr(condition: boolean | undefined) {
  return condition ? "" : undefined;
}
