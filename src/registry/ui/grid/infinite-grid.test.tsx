import { useState } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { setIntersecting } from "@/test/observers";
import { InfiniteGrid, type InfiniteGridLoadContext } from "./infinite-grid";

interface Row {
  id: number;
}

function deferred() {
  let resolve: () => void = () => {};
  let reject: (e: unknown) => void = () => {};
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function Harness({
  onLoadMore,
  resetKey,
  autoLoad = false,
}: {
  onLoadMore: (ctx: InfiniteGridLoadContext, append: (n: number) => void) => Promise<unknown>;
  resetKey?: string;
  autoLoad?: boolean;
}) {
  const [items, setItems] = useState<Row[]>([{ id: 0 }]);
  const append = (n: number) =>
    setItems((prev) => [
      ...prev,
      ...Array.from({ length: n }, (_, i) => ({ id: prev.length + i })),
    ]);
  return (
    <InfiniteGrid
      aria-label="Rows"
      items={items}
      hasMore
      resetKey={resetKey}
      autoLoad={autoLoad}
      onLoadMore={(ctx) => onLoadMore(ctx, append)}
      renderItem={(item) => <div>{`Row ${item.id}`}</div>}
    />
  );
}

describe("InfiniteGrid", () => {
  it("never calls onLoadMore again while a request is in flight", async () => {
    const user = userEvent.setup();
    const pending = deferred();
    const onLoadMore = vi.fn(() => pending.promise);
    render(<Harness onLoadMore={onLoadMore} />);
    const button = screen.getByRole("button", { name: /load more/i });
    await user.click(button);
    await user.click(screen.getByRole("button", { name: /load/i }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    await act(async () => {
      pending.resolve();
      await pending.promise;
    });
  });

  it("deduplicates sentinel intersections while loading", async () => {
    const pending = deferred();
    const onLoadMore = vi.fn(() => pending.promise);
    const { container } = render(<Harness onLoadMore={onLoadMore} autoLoad />);
    const sentinel = container.querySelector("[data-slot=infinite-grid-sentinel]");
    expect(sentinel).not.toBeNull();
    act(() => setIntersecting(sentinel as Element, true));
    act(() => setIntersecting(sentinel as Element, false));
    act(() => setIntersecting(sentinel as Element, true));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    await act(async () => {
      pending.resolve();
      await pending.promise;
    });
  });

  it("aborts and ignores a stale request when resetKey changes", async () => {
    const user = userEvent.setup();
    const first = deferred();
    let firstSignal: AbortSignal | undefined;
    const onLoadMore = vi.fn((ctx: InfiniteGridLoadContext, append: (n: number) => void) => {
      if (!firstSignal) {
        firstSignal = ctx.signal;
        return first.promise.then(() => {
          // A well-behaved loader checks the signal before appending.
          if (!ctx.signal.aborted) append(5);
        });
      }
      return Promise.resolve();
    });
    const { rerender } = render(<Harness onLoadMore={onLoadMore} resetKey="q1" />);
    await user.click(screen.getByRole("button", { name: /load more/i }));
    rerender(<Harness onLoadMore={onLoadMore} resetKey="q2" />);
    expect(firstSignal?.aborted).toBe(true);
    await act(async () => {
      first.resolve();
      await first.promise;
    });
    expect(screen.queryByText("Row 5")).toBeNull();
  });

  it("shows an error with retry and recovers", async () => {
    const user = userEvent.setup();
    let attempt = 0;
    const onLoadMore = vi.fn((_: InfiniteGridLoadContext, append: (n: number) => void) => {
      attempt += 1;
      if (attempt === 1) return Promise.reject(new Error("boom"));
      append(2);
      return Promise.resolve(2);
    });
    render(<Harness onLoadMore={onLoadMore} />);
    await user.click(screen.getByRole("button", { name: /load more/i }));
    const retry = await screen.findByRole("button", { name: /try again/i });
    await user.click(retry);
    expect(await screen.findByText("Row 2")).toBeInTheDocument();
  });
});
