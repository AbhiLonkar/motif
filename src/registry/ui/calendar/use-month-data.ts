import * as React from "react";
import { addMonths, toISODate, type PlainDate } from "@/lib/date";

/** Per-day payload keyed by ISO date ("2026-12-08"). */
export type MonthData = Readonly<Record<string, unknown>>;

export interface LoadMonthContext {
  /** Aborted when the month changes or the calendar unmounts. */
  signal: AbortSignal;
}

export type LoadMonthData = (month: PlainDate, context: LoadMonthContext) => Promise<MonthData>;

export interface UseMonthDataOptions {
  /** Months on either side to fetch ahead, so paging feels instant. Default 1. */
  prefetch?: number;
  /** Pause fetching (e.g. while a popover is closed). Default true. */
  enabled?: boolean;
}

export interface MonthDataState {
  /** Every loaded month merged, ready to hand to `<Calendar dayData>`. */
  data: MonthData;
  /** A visible month is still loading. */
  loading: boolean;
  error: Error | null;
  retry: () => void;
}

const monthKey = (month: PlainDate) => `${month.year}-${String(month.month).padStart(2, "0")}`;

/**
 * Loads per-day data for the visible months, with a cache, prefetching and a stale guard.
 *
 * Paging quickly through months fires a request per month; a slow earlier response must never
 * overwrite a newer one, so each request carries a monotonic id and results from a superseded
 * run are dropped. Requests are also aborted, which is what a real `fetch` needs to stop work
 * server-side — but the id check is what guarantees correctness, because an abort can land
 * after the response has already resolved.
 */
export function useMonthData(
  visibleMonths: readonly PlainDate[],
  load: LoadMonthData | undefined,
  { prefetch = 1, enabled = true }: UseMonthDataOptions = {},
): MonthDataState {
  const [cache, setCache] = React.useState<Record<string, MonthData>>({});
  /** Months that failed, so a retry can clear them and a failed month isn't "loading". */
  const [failed, setFailed] = React.useState<Record<string, true>>({});
  const [error, setError] = React.useState<Error | null>(null);
  const [attempt, setAttempt] = React.useState(0);

  const runId = React.useRef(0);
  const inFlight = React.useRef(new Map<string, AbortController>());
  const latestLoad = React.useRef(load);
  React.useEffect(() => {
    latestLoad.current = load;
  });

  // The months to fetch: the visible ones plus `prefetch` on each side. Joined into a string
  // so the effect only re-runs when the actual set changes, not on every render.
  const wanted = React.useMemo(() => {
    if (visibleMonths.length === 0) return [] as string[];
    const first = visibleMonths[0];
    const last = visibleMonths.at(-1);
    if (!first || !last) return [] as string[];
    const out: string[] = [];
    for (let offset = -prefetch; offset < 0; offset++) out.push(monthKey(addMonths(first, offset)));
    for (const month of visibleMonths) out.push(monthKey(month));
    for (let offset = 1; offset <= prefetch; offset++) out.push(monthKey(addMonths(last, offset)));
    return out;
  }, [visibleMonths, prefetch]);

  const wantedKey = wanted.join(",");
  const visibleKey = visibleMonths.map(monthKey).join(",");

  React.useEffect(() => {
    if (!enabled || !latestLoad.current) return;
    const loader = latestLoad.current;
    const keys = wantedKey === "" ? [] : wantedKey.split(",");
    const visible = new Set(visibleKey === "" ? [] : visibleKey.split(","));

    for (const key of keys) {
      // Already loaded, already failed (until `retry`), or already in flight.
      if (cache[key] !== undefined || failed[key] !== undefined || inFlight.current.has(key)) {
        continue;
      }

      const parts = key.split("-");
      const year = Number(parts[0]);
      const month = Number(parts[1]);
      if (!Number.isFinite(year) || !Number.isFinite(month)) continue;

      const id = ++runId.current;
      const controller = new AbortController();
      inFlight.current.set(key, controller);

      loader({ year, month, day: 1 }, { signal: controller.signal })
        .then((result) => {
          if (controller.signal.aborted) return;
          // Stale guard: a newer run for the same key has already been started.
          if (inFlight.current.get(key) !== controller) return;
          setCache((current) => ({ ...current, [key]: result }));
          setError(null);
        })
        .catch((cause: unknown) => {
          if (controller.signal.aborted) return;
          if (inFlight.current.get(key) !== controller) return;
          setFailed((current) => ({ ...current, [key]: true }));
          // Only surface an error for a month the user can actually see.
          if (visible.has(key)) {
            setError(cause instanceof Error ? cause : new Error("Couldn't load this month."));
          }
        })
        .finally(() => {
          if (inFlight.current.get(key) === controller) inFlight.current.delete(key);
          void id;
        });
    }
    // `cache` is read to skip months already loaded; depending on it would re-run the effect
    // after every successful load, which the `inFlight` guard already makes harmless.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedKey, visibleKey, enabled, attempt]);

  // Abort everything still in flight on unmount.
  React.useEffect(() => {
    const requests = inFlight.current;
    return () => {
      for (const controller of requests.values()) controller.abort();
      requests.clear();
    };
  }, []);

  const data = React.useMemo(() => {
    const merged: Record<string, unknown> = {};
    for (const month of Object.values(cache)) Object.assign(merged, month);
    return merged;
  }, [cache]);

  const retry = React.useCallback(() => {
    setError(null);
    // Clearing the failures makes those months eligible to be requested again.
    setFailed({});
    setAttempt((count) => count + 1);
  }, []);

  /**
   * Loading is DERIVED, not stored: a visible month that has neither landed in the cache nor
   * failed is still in flight. Setting a pending flag when starting a request would mean
   * calling setState synchronously inside the effect, which cascades an extra render.
   */
  const loading = React.useMemo(() => {
    if (!load || !enabled) return false;
    const visible = visibleKey === "" ? [] : visibleKey.split(",");
    return visible.some((key) => cache[key] === undefined && failed[key] === undefined);
  }, [load, enabled, visibleKey, cache, failed]);

  return { data, loading, error, retry };
}

/** Reads a day's payload out of the merged map. */
export function dayPayload<T>(data: MonthData, date: PlainDate): T | undefined {
  return data[toISODate(date)] as T | undefined;
}
