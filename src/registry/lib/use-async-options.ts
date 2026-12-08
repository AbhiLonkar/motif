import * as React from "react";

/**
 * Loading list options from a server as the user types.
 *
 * The guarantees that matter (and that the tests pin down):
 *  - only one request is in flight; the previous one is aborted,
 *  - a late response for an old query is DROPPED, never rendered,
 *  - the state shown always belongs to the query currently in the box.
 *
 * Results are cached per query (LRU + TTL), so backspacing is instant and re-typing a query
 * costs nothing.
 */

export type AsyncOptionsStatus =
  | "idle"
  | "too-short"
  | "loading"
  | "loading-more"
  | "success"
  | "empty"
  | "error";

export interface LoadOptionsContext {
  /** Aborted when the query changes, the list closes or the component unmounts. */
  signal: AbortSignal;
  /** 0 for a fresh query; incremented by `loadMore`. */
  page: number;
}

export interface LoadOptionsResult<T> {
  items: readonly T[];
  /** More pages exist (enables `loadMore` / infinite scroll). */
  hasMore?: boolean;
}

export type LoadOptions<T> = (
  query: string,
  context: LoadOptionsContext,
) => Promise<readonly T[] | LoadOptionsResult<T>>;

export interface UseAsyncOptionsOptions<T> {
  /** Pause while the list is closed: no requests, no aborts mid-flight. Default true. */
  enabled?: boolean;
  /** Quiet period before requesting. Default 300ms. */
  debounceMs?: number;
  /** Below this query length the loader never runs ("too-short"). Default 0. */
  minLength?: number;
  /** Cache results per query. Default true. */
  cache?: boolean;
  /** Max cached queries (LRU). Default 50. */
  cacheSize?: number;
  /** Cache entry lifetime in ms. Default 5 minutes. */
  cacheTtlMs?: number;
  /** Seed/overwrite the first page without a request. */
  initialItems?: readonly T[];
  onError?: (error: unknown) => void;
}

export interface AsyncOptionsState<T> {
  items: readonly T[];
  status: AsyncOptionsStatus;
  error: unknown;
  /** True for the initial load AND for `loadMore`. */
  loading: boolean;
  hasMore: boolean;
  /** The query the current `items` belong to. */
  loadedQuery: string;
  loadMore: () => void;
  retry: () => void;
  /** Drop every cached query (e.g. after creating an item server-side). */
  invalidate: () => void;
}

interface CacheEntry<T> {
  items: readonly T[];
  hasMore: boolean;
  at: number;
}

function normalizeResult<T>(result: readonly T[] | LoadOptionsResult<T>): LoadOptionsResult<T> {
  return Array.isArray(result) ? { items: result, hasMore: false } : (result as LoadOptionsResult<T>);
}

const isAbortError = (error: unknown) =>
  error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");

export function useAsyncOptions<T>(
  loadOptions: LoadOptions<T> | undefined,
  query: string,
  {
    enabled = true,
    debounceMs = 300,
    minLength = 0,
    cache = true,
    cacheSize = 50,
    cacheTtlMs = 5 * 60 * 1000,
    initialItems,
    onError,
  }: UseAsyncOptionsOptions<T> = {},
): AsyncOptionsState<T> {
  const trimmed = query.trim();
  const tooShort = trimmed.length < minLength;

  const [state, setState] = React.useState<{
    items: readonly T[];
    status: AsyncOptionsStatus;
    error: unknown;
    hasMore: boolean;
    loadedQuery: string;
  }>(() => ({
    items: initialItems ?? [],
    status: initialItems && initialItems.length > 0 ? "success" : "idle",
    error: null,
    hasMore: false,
    loadedQuery: "",
  }));

  // One monotonic id per request: a response whose id is not the latest is stale and ignored.
  const runId = React.useRef(0);
  const controller = React.useRef<AbortController | null>(null);
  const pageRef = React.useRef(0);
  const [cacheStore] = React.useState(() => new Map<string, CacheEntry<T>>());
  const [attempt, setAttempt] = React.useState(0);

  const latest = React.useRef({ loadOptions, onError, cache, cacheSize, cacheTtlMs });
  React.useEffect(() => {
    latest.current = { loadOptions, onError, cache, cacheSize, cacheTtlMs };
  });

  const readCache = React.useCallback(
    (key: string): CacheEntry<T> | undefined => {
      const { cache: on, cacheTtlMs: ttl } = latest.current;
      if (!on) return undefined;
      const entry = cacheStore.get(key);
      if (!entry) return undefined;
      if (Date.now() - entry.at > ttl) {
        cacheStore.delete(key);
        return undefined;
      }
      // Refresh LRU position.
      cacheStore.delete(key);
      cacheStore.set(key, entry);
      return entry;
    },
    [cacheStore],
  );

  const writeCache = React.useCallback(
    (key: string, entry: CacheEntry<T>) => {
      const { cache: on, cacheSize: size } = latest.current;
      if (!on) return;
      cacheStore.delete(key);
      cacheStore.set(key, entry);
      while (cacheStore.size > Math.max(1, size)) {
        const oldest = cacheStore.keys().next();
        if (oldest.done) break;
        cacheStore.delete(oldest.value);
      }
    },
    [cacheStore],
  );

  // The one place a request is started. `page > 0` appends (loadMore).
  const run = React.useCallback(
    (key: string, page: number) => {
      const load = latest.current.loadOptions;
      if (!load) return;
      controller.current?.abort();
      const ac = new AbortController();
      controller.current = ac;
      const id = ++runId.current;
      pageRef.current = page;

      setState((previous) => ({
        ...previous,
        status: page > 0 ? "loading-more" : "loading",
        error: null,
        items: page > 0 ? previous.items : [],
      }));

      void (async () => {
        try {
          const result = normalizeResult(await load(key, { signal: ac.signal, page }));
          // Stale guard: a slower earlier request must never overwrite a newer one.
          if (id !== runId.current) return;
          const items = page > 0 ? [...state.items, ...result.items] : [...result.items];
          const hasMore = result.hasMore ?? false;
          writeCache(key, { items, hasMore, at: Date.now() });
          setState({
            items,
            status: items.length === 0 ? "empty" : "success",
            error: null,
            hasMore,
            loadedQuery: key,
          });
        } catch (error) {
          if (id !== runId.current || isAbortError(error) || ac.signal.aborted) return;
          latest.current.onError?.(error);
          setState((previous) => ({
            ...previous,
            status: "error",
            error,
            loadedQuery: key,
          }));
        }
      })();
    },
    // `state.items` is read for appending; reading it through the setter instead would make
    // loadMore's append awkward. The callback is only invoked from effects/handlers.
    [writeCache, state.items],
  );

  // Debounced load whenever the effective query changes.
  React.useEffect(() => {
    if (!loadOptions || !enabled) return;
    if (tooShort) {
      runId.current++;
      controller.current?.abort();
      controller.current = null;
      setState({
        items: [],
        status: trimmed.length === 0 && minLength === 0 ? "idle" : "too-short",
        error: null,
        hasMore: false,
        loadedQuery: trimmed,
      });
      return;
    }

    const cached = readCache(trimmed);
    if (cached && attempt === 0) {
      runId.current++;
      controller.current?.abort();
      controller.current = null;
      setState({
        items: cached.items,
        status: cached.items.length === 0 ? "empty" : "success",
        error: null,
        hasMore: cached.hasMore,
        loadedQuery: trimmed,
      });
      return;
    }

    const timer = window.setTimeout(() => run(trimmed, 0), debounceMs);
    return () => window.clearTimeout(timer);
    // `run` changes with state.items by design; depending on it would re-fire the request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trimmed, enabled, tooShort, debounceMs, minLength, loadOptions, attempt, readCache]);

  // Abort in flight work when the list closes or the component unmounts.
  React.useEffect(() => {
    if (enabled) return;
    runId.current++;
    controller.current?.abort();
    controller.current = null;
  }, [enabled]);

  React.useEffect(() => {
    return () => {
      // Bumping the run id on unmount is the point: any response still in flight is stale and
      // must be ignored. These refs hold a counter and an AbortController, not a DOM node, so
      // the "copy the ref into the effect" advice does not apply.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      runId.current++;
      controller.current?.abort();
    };
  }, []);

  const loadMore = React.useCallback(() => {
    if (!state.hasMore || state.status === "loading" || state.status === "loading-more") return;
    run(state.loadedQuery, pageRef.current + 1);
  }, [run, state.hasMore, state.status, state.loadedQuery]);

  const retry = React.useCallback(() => {
    cacheStore.delete(trimmed);
    setAttempt((n) => n + 1);
  }, [cacheStore, trimmed]);

  const invalidate = React.useCallback(() => {
    cacheStore.clear();
    setAttempt((n) => n + 1);
  }, [cacheStore]);

  return {
    items: state.items,
    status: state.status,
    error: state.error,
    loading: state.status === "loading" || state.status === "loading-more",
    hasMore: state.hasMore,
    loadedQuery: state.loadedQuery,
    loadMore,
    retry,
    invalidate,
  };
}
