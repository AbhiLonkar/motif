import * as React from "react";

export interface UseMinimumLoadingOptions {
  /** Don't show anything until loading has lasted this long (ms). Avoids flashes. */
  delay?: number;
  /** Once shown, stay shown at least this long (ms). Avoids flicker. */
  minDuration?: number;
}

const ms = (value: number | undefined) =>
  value !== undefined && Number.isFinite(value) && value > 0 ? value : 0;

/**
 * Turn a raw `loading` flag into "should a loader be visible right now".
 *
 * - Fast loads (< `delay`) never show a loader.
 * - A loader that does appear stays for at least `minDuration`.
 * Timers are cleared on change and unmount.
 *
 * @example
 * const showSpinner = useMinimumLoading(isFetching, { delay: 200, minDuration: 500 });
 */
export function useMinimumLoading(loading: boolean, options: UseMinimumLoadingOptions = {}) {
  const delay = ms(options.delay);
  const minDuration = ms(options.minDuration);
  const [visible, setVisible] = React.useState(loading && delay === 0);
  const shownAt = React.useRef(0);

  // Visible on the first render (no delay): record when it appeared so minDuration applies.
  React.useEffect(() => {
    if (shownAt.current === 0 && visible) shownAt.current = Date.now();
  }, [visible]);

  React.useEffect(() => {
    if (loading && !visible) {
      const timer = setTimeout(() => {
        shownAt.current = Date.now();
        setVisible(true);
      }, delay);
      return () => clearTimeout(timer);
    }
    if (!loading && visible) {
      const remaining = Math.max(0, minDuration - (Date.now() - shownAt.current));
      const timer = setTimeout(() => setVisible(false), remaining);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [loading, visible, delay, minDuration]);

  return visible;
}
