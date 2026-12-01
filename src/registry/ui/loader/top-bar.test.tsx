import { act, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TopBarProvider, useTopBar, type TopBarApi } from "./top-bar";

function Capture({ onApi }: { onApi: (api: TopBarApi) => void }) {
  onApi(useTopBar());
  return null;
}

function setup() {
  let api: TopBarApi | undefined;
  render(
    <TopBarProvider>
      <Capture onApi={(a) => (api = a)} />
    </TopBarProvider>,
  );
  return () => {
    if (!api) throw new Error("api not captured");
    return api;
  };
}

describe("useTopBar reference counting", () => {
  it("stays loading until every start has a matching done", () => {
    vi.useFakeTimers();
    const bar = setup();
    act(() => {
      bar().start();
      bar().start();
    });
    expect(bar().isLoading).toBe(true);
    act(() => bar().done());
    expect(bar().isLoading).toBe(true);
    act(() => bar().done());
    expect(bar().isLoading).toBe(false);
  });

  it("ignores extra done() calls", () => {
    vi.useFakeTimers();
    const bar = setup();
    act(() => bar().done());
    expect(bar().isLoading).toBe(false);
    act(() => {
      bar().start();
      bar().done();
      bar().done(); // extra
      bar().start();
    });
    expect(bar().isLoading).toBe(true);
  });

  it("reset drops all pending work", () => {
    vi.useFakeTimers();
    const bar = setup();
    act(() => {
      bar().start();
      bar().start();
      bar().reset();
    });
    expect(bar().isLoading).toBe(false);
  });

  it("throws outside a provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Capture onApi={() => {}} />)).toThrow(/TopBarProvider/);
  });
});
