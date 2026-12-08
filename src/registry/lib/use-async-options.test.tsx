import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  useAsyncOptions,
  type LoadOptions,
  type LoadOptionsContext,
  type UseAsyncOptionsOptions,
} from "./use-async-options";
import { must } from "@/test/must";

/** A promise we resolve by hand, so a test can settle requests out of order. */
function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (reason?: unknown) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Records every call's query, page and signal, so aborts can be asserted. */
function recordingLoader<T>(impl: (query: string, context: LoadOptionsContext) => Promise<T[]>) {
  const calls: { query: string; page: number; signal: AbortSignal }[] = [];
  const load: LoadOptions<T> = (query, context) => {
    calls.push({ query, page: context.page, signal: context.signal });
    return impl(query, context);
  };
  return { load, calls };
}

function renderAsyncOptions<T>(
  load: LoadOptions<T> | undefined,
  query: string,
  options?: UseAsyncOptionsOptions<T>,
) {
  return renderHook(
    (props: { query: string }) => useAsyncOptions(load, props.query, options),
    { initialProps: { query } },
  );
}

/** Flush microtasks so awaited loader promises settle, without advancing fake timers. */
async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

describe("useAsyncOptions", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe("debounce", () => {
    it("does not call the loader before debounceMs", () => {
      const { calls, load } = recordingLoader(async () => ["x"]);
      renderAsyncOptions(load, "ab", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(299));
      expect(calls).toHaveLength(0);
    });

    it("calls the loader once after debounceMs", async () => {
      const { calls, load } = recordingLoader(async () => ["x"]);
      const { result } = renderAsyncOptions(load, "ab", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));
      expect(calls).toHaveLength(1);
      expect(must(calls[0]).query).toBe("ab");
      expect(must(calls[0]).page).toBe(0);
      await flush();
      expect(result.current.items).toEqual(["x"]);
      expect(result.current.status).toBe("success");
    });

    it("restarts the quiet period on every keystroke", () => {
      const { calls, load } = recordingLoader(async () => ["x"]);
      const { rerender } = renderAsyncOptions(load, "a", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(200));
      rerender({ query: "ab" });
      act(() => void vi.advanceTimersByTime(200));
      rerender({ query: "abc" });
      act(() => void vi.advanceTimersByTime(299));
      expect(calls).toHaveLength(0);
      act(() => void vi.advanceTimersByTime(1));
      expect(calls).toHaveLength(1);
      expect(must(calls[0]).query).toBe("abc");
    });

    it("reports loading while the request is in flight", () => {
      const pending = deferred<string[]>();
      const { load } = recordingLoader(() => pending.promise);
      const { result } = renderAsyncOptions(load, "ab", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));
      expect(result.current.status).toBe("loading");
      expect(result.current.loading).toBe(true);
    });
  });

  describe("aborting and stale results", () => {
    it("aborts the previous request when the query changes", async () => {
      const first = deferred<string[]>();
      const second = deferred<string[]>();
      const promises = [first.promise, second.promise];
      let index = 0;
      const { calls, load } = recordingLoader(() => must(promises[index++]));

      const { rerender } = renderAsyncOptions(load, "a", { debounceMs: 300, cache: false });
      act(() => void vi.advanceTimersByTime(300));
      expect(calls).toHaveLength(1);
      expect(must(calls[0]).signal.aborted).toBe(false);

      rerender({ query: "b" });
      act(() => void vi.advanceTimersByTime(300));
      expect(calls).toHaveLength(2);
      // The earlier request's signal is aborted, so a real fetch would be cancelled.
      expect(must(calls[0]).signal.aborted).toBe(true);
      expect(must(calls[1]).signal.aborted).toBe(false);

      second.resolve(["b-result"]);
      first.resolve(["a-result"]);
      await flush();
    });

    it("drops a stale response that arrives AFTER a newer one", async () => {
      const first = deferred<string[]>();
      const second = deferred<string[]>();
      const promises = [first.promise, second.promise];
      let index = 0;
      const { calls, load } = recordingLoader(() => must(promises[index++]));

      const { result, rerender } = renderAsyncOptions(load, "a", {
        debounceMs: 300,
        cache: false,
      });
      act(() => void vi.advanceTimersByTime(300));
      rerender({ query: "b" });
      act(() => void vi.advanceTimersByTime(300));
      expect(calls).toHaveLength(2);

      // Deliberately out of order: request #2 settles first, then the older request #1.
      second.resolve(["from-b"]);
      await flush();
      expect(result.current.items).toEqual(["from-b"]);

      first.resolve(["from-a"]);
      await flush();
      // The late response for the old query must never overwrite the current one.
      expect(result.current.items).toEqual(["from-b"]);
      expect(result.current.loadedQuery).toBe("b");
    });

    it("aborts the in-flight request on unmount", () => {
      const pending = deferred<string[]>();
      const { calls, load } = recordingLoader(() => pending.promise);
      const { unmount } = renderAsyncOptions(load, "ab", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));
      expect(must(calls[0]).signal.aborted).toBe(false);
      unmount();
      expect(must(calls[0]).signal.aborted).toBe(true);
    });

    it("aborts and stops requesting when disabled", () => {
      const pending = deferred<string[]>();
      const { calls, load } = recordingLoader(() => pending.promise);
      const { rerender } = renderHook(
        ({ enabled }: { enabled: boolean }) =>
          useAsyncOptions(load, "ab", { debounceMs: 300, enabled }),
        { initialProps: { enabled: true } },
      );
      act(() => void vi.advanceTimersByTime(300));
      expect(calls).toHaveLength(1);
      rerender({ enabled: false });
      expect(must(calls[0]).signal.aborted).toBe(true);
    });

    it("an AbortError rejection does not surface as an error state", async () => {
      const pending = deferred<string[]>();
      const { load } = recordingLoader(() => pending.promise);
      const { result } = renderAsyncOptions(load, "ab", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));

      const abortError = new Error("aborted");
      abortError.name = "AbortError";
      pending.reject(abortError);
      await flush();

      expect(result.current.status).not.toBe("error");
      expect(result.current.error).toBeNull();
    });
  });

  describe("cache", () => {
    it("re-typing a cached query issues no new request and resolves without loading", async () => {
      const { calls, load } = recordingLoader(async (query) => [`${query}-item`]);
      const { result, rerender } = renderAsyncOptions(load, "a", { debounceMs: 300 });

      act(() => void vi.advanceTimersByTime(300));
      await flush();
      expect(result.current.items).toEqual(["a-item"]);

      rerender({ query: "b" });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      expect(result.current.items).toEqual(["b-item"]);
      expect(calls).toHaveLength(2);

      // Back to "a": served from cache, so no third call and no loading state.
      rerender({ query: "a" });
      expect(calls).toHaveLength(2);
      expect(result.current.items).toEqual(["a-item"]);
      expect(result.current.status).toBe("success");
      expect(result.current.loading).toBe(false);

      // Even after the debounce window, still no new request.
      act(() => void vi.advanceTimersByTime(300));
      expect(calls).toHaveLength(2);
    });

    it("invalidate drops the cache so the query is fetched again", async () => {
      const { calls, load } = recordingLoader(async (query) => [`${query}-item`]);
      const { result, rerender } = renderAsyncOptions(load, "a", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      rerender({ query: "b" });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      expect(calls).toHaveLength(2);

      act(() => result.current.invalidate());
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      expect(calls).toHaveLength(3);
    });

    it("cache: false always refetches", async () => {
      const { calls, load } = recordingLoader(async (query) => [`${query}-item`]);
      const { rerender } = renderAsyncOptions(load, "a", { debounceMs: 300, cache: false });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      rerender({ query: "b" });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      rerender({ query: "a" });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      expect(calls).toHaveLength(3);
    });
  });

  describe("minLength", () => {
    it("reports 'too-short' below the threshold and never calls the loader", () => {
      const { calls, load } = recordingLoader(async () => ["x"]);
      const { result } = renderAsyncOptions(load, "ab", { debounceMs: 300, minLength: 3 });
      expect(result.current.status).toBe("too-short");
      act(() => void vi.advanceTimersByTime(1000));
      expect(calls).toHaveLength(0);
      expect(result.current.items).toEqual([]);
    });

    it("loads once the query reaches the threshold", async () => {
      const { calls, load } = recordingLoader(async () => ["x"]);
      const { result, rerender } = renderAsyncOptions(load, "ab", {
        debounceMs: 300,
        minLength: 3,
      });
      rerender({ query: "abc" });
      act(() => void vi.advanceTimersByTime(300));
      expect(calls).toHaveLength(1);
      await flush();
      expect(result.current.status).toBe("success");
    });

    it("falling back below the threshold clears the items", async () => {
      const { load } = recordingLoader(async () => ["x"]);
      const { result, rerender } = renderAsyncOptions(load, "abc", {
        debounceMs: 300,
        minLength: 3,
      });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      expect(result.current.items).toEqual(["x"]);
      rerender({ query: "ab" });
      expect(result.current.status).toBe("too-short");
      expect(result.current.items).toEqual([]);
    });
  });

  describe("pagination", () => {
    it("loadMore appends the next page and requests page 1", async () => {
      const { calls, load } = recordingLoader(async (_query, context) =>
        context.page === 0 ? ["a1", "a2"] : ["b1", "b2"],
      );
      const paged: LoadOptions<string> = async (query, context) => {
        // The recording loader is typed for either result shape; this one always returns rows.
        const items = (await load(query, context)) as readonly string[];
        return { items, hasMore: context.page === 0 };
      };

      const { result } = renderAsyncOptions(paged, "q", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      expect(result.current.items).toEqual(["a1", "a2"]);
      expect(result.current.hasMore).toBe(true);

      act(() => result.current.loadMore());
      await flush();
      expect(must(calls[1]).page).toBe(1);
      expect(result.current.items).toEqual(["a1", "a2", "b1", "b2"]);
      expect(result.current.hasMore).toBe(false);
    });

    it("loadMore does nothing when there is no next page", async () => {
      const { calls, load } = recordingLoader(async () => ["only"]);
      const { result } = renderAsyncOptions(load, "q", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      expect(result.current.hasMore).toBe(false);
      act(() => result.current.loadMore());
      expect(calls).toHaveLength(1);
    });

    it("reports 'loading-more' while appending", async () => {
      const page1 = deferred<{ items: string[]; hasMore: boolean }>();
      const paged: LoadOptions<string> = (_query, context) =>
        context.page === 0
          ? Promise.resolve({ items: ["a1"], hasMore: true })
          : page1.promise;

      const { result } = renderAsyncOptions(paged, "q", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));
      await flush();

      act(() => result.current.loadMore());
      expect(result.current.status).toBe("loading-more");
      expect(result.current.loading).toBe(true);
      // The existing page stays visible while the next one loads.
      expect(result.current.items).toEqual(["a1"]);

      page1.resolve({ items: ["b1"], hasMore: false });
      await flush();
      expect(result.current.items).toEqual(["a1", "b1"]);
    });
  });

  describe("error and retry", () => {
    it("a rejecting loader produces status 'error' with the error", async () => {
      const failure = new Error("boom");
      const onError = vi.fn();
      const { load } = recordingLoader(async () => {
        throw failure;
      });
      const { result } = renderAsyncOptions(load, "q", { debounceMs: 300, onError });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      expect(result.current.status).toBe("error");
      expect(result.current.error).toBe(failure);
      expect(onError).toHaveBeenCalledWith(failure);
    });

    it("retry re-runs the loader and can then succeed", async () => {
      const failure = new Error("boom");
      let shouldFail = true;
      const { calls, load } = recordingLoader(async () => {
        if (shouldFail) throw failure;
        return ["recovered"];
      });

      const { result } = renderAsyncOptions(load, "q", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      expect(result.current.status).toBe("error");
      expect(calls).toHaveLength(1);

      shouldFail = false;
      act(() => result.current.retry());
      act(() => void vi.advanceTimersByTime(300));
      await flush();

      expect(calls).toHaveLength(2);
      expect(result.current.status).toBe("success");
      expect(result.current.items).toEqual(["recovered"]);
      expect(result.current.error).toBeNull();
    });
  });

  describe("states and options", () => {
    it("reports 'empty' when the loader returns nothing", async () => {
      const { load } = recordingLoader(async () => []);
      const { result } = renderAsyncOptions(load, "q", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      expect(result.current.status).toBe("empty");
      expect(result.current.items).toEqual([]);
    });

    it("starts 'idle' for an empty query, then loads the default list", async () => {
      // With minLength 0 an empty query is a legitimate request (the default/popular list),
      // so the loader IS called with "" once the debounce elapses.
      const { calls, load } = recordingLoader(async () => ["x"]);
      const { result } = renderAsyncOptions(load, "", { debounceMs: 300 });
      expect(result.current.status).toBe("idle");
      expect(calls).toHaveLength(0);

      act(() => void vi.advanceTimersByTime(300));
      expect(calls).toHaveLength(1);
      expect(must(calls[0]).query).toBe("");
      await flush();
      expect(result.current.items).toEqual(["x"]);
    });

    it("never calls the loader for an empty query when minLength is set", () => {
      const { calls, load } = recordingLoader(async () => ["x"]);
      const { result } = renderAsyncOptions(load, "", { debounceMs: 300, minLength: 1 });
      expect(result.current.status).toBe("too-short");
      act(() => void vi.advanceTimersByTime(1000));
      expect(calls).toHaveLength(0);
    });

    it("seeds from initialItems without a request", () => {
      const { calls, load } = recordingLoader(async () => ["x"]);
      const { result } = renderAsyncOptions(load, "", {
        debounceMs: 300,
        initialItems: ["seed"],
      });
      expect(result.current.items).toEqual(["seed"]);
      expect(result.current.status).toBe("success");
      expect(calls).toHaveLength(0);
    });

    it("does nothing without a loader", () => {
      const { result } = renderAsyncOptions(undefined, "q", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));
      expect(result.current.status).toBe("idle");
      expect(result.current.items).toEqual([]);
    });

    it("trims the query before loading", async () => {
      const { calls, load } = recordingLoader(async () => ["x"]);
      const { result } = renderAsyncOptions(load, "  ab  ", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));
      expect(must(calls[0]).query).toBe("ab");
      await flush();
      expect(result.current.loadedQuery).toBe("ab");
    });

    it("accepts a bare array as well as a LoadOptionsResult", async () => {
      const { load } = recordingLoader(async () => ["x", "y"]);
      const { result } = renderAsyncOptions(load, "q", { debounceMs: 300 });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      expect(result.current.items).toEqual(["x", "y"]);
      expect(result.current.hasMore).toBe(false);
    });

    it("settles on the final query when typing quickly", async () => {
      const { calls, load } = recordingLoader(async (query) => [`${query}!`]);
      const { result, rerender } = renderAsyncOptions(load, "a", { debounceMs: 300 });
      rerender({ query: "ab" });
      rerender({ query: "abc" });
      act(() => void vi.advanceTimersByTime(300));
      await flush();
      // Only the last query was ever requested, and its items are what render.
      expect(calls.map((call) => call.query)).toEqual(["abc"]);
      expect(result.current.items).toEqual(["abc!"]);
    });
  });
});
