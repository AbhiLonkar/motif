import { useCallback, useEffect, useRef, useState } from "react";

export type WidgetStatus = "loading" | "refetching" | "success" | "error";

export interface WidgetQuery<T> {
  status: WidgetStatus;
  /** The latest successful data; kept while refetching and after a failed refetch. */
  data: T | undefined;
  error: Error | undefined;
  retry: () => void;
}

/**
 * One widget's request. A new `key` aborts the request in flight (so a slow answer for the old
 * range can never overwrite the new one) and starts another; the previous data stays on screen
 * as "refetching" until the new answer arrives. Each widget has its own query, so one failure
 * never blanks the others.
 */
export function useWidgetQuery<T>(key: string, load: (signal: AbortSignal) => Promise<T>): WidgetQuery<T> {
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${key}#${attempt}`;
  const [state, setState] = useState<{ key: string; status: "success" | "error"; data?: T; error?: Error }>({ key: "", status: "success" });
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    const controller = new AbortController();
    loadRef.current(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ key: requestKey, status: "success", data });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState((prev) => ({ key: requestKey, status: "error", data: prev.data, error: error instanceof Error ? error : new Error(String(error)) }));
      },
    );
    return () => controller.abort();
  }, [requestKey]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const settled = state.key === requestKey;
  const status: WidgetStatus = settled ? state.status : state.data !== undefined ? "refetching" : "loading";
  return { status, data: state.data, error: settled ? state.error : undefined, retry };
}
