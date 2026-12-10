import { useIsTouch, useMediaQuery } from "@/lib/use-media-query";

/**
 * Decides whether to show the platform's own date picker instead of the segmented field.
 *
 * **Why offer the native input at all.** The segmented field works on phones — its segments are
 * contentEditable with `inputMode="numeric"`, so the numeric keypad opens — but the OS picker
 * still wins for some flows: it is the control users already know, it needs no typing, and it
 * costs nothing in bundle size. What it gives up is styling, per-segment arrows,
 * `isDateUnavailable`, presets and any calendar customisation, which is why it is **opt-in** and
 * not the library's default.
 *
 * **Why a hook rather than a component.** The two branches render different families (a plain
 * `<DateField native>` versus the whole picker), and a registry component may not import another
 * family. The decision is the only part worth sharing, so that is what this exports.
 *
 * ```tsx
 * const native = useNativeDatePreferred();
 * return native
 *   ? <DateField native name="due" aria-label="Due date" />
 *   : <DatePicker>…</DatePicker>;
 * ```
 */
export function useNativeDatePreferred(override?: boolean): boolean {
  // A coarse pointer OR a phone-sized viewport: both signal a device whose OS picker is the
  // familiar control. Width alone is wrong — a narrow desktop window still has a mouse and a
  // keyboard, where the segmented field is better.
  const isTouch = useIsTouch();
  const isSmall = useMediaQuery("(max-width: 639px)");
  if (override !== undefined) return override;
  return isTouch || isSmall;
}
