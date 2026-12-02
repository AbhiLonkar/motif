import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  FloatingPanel,
  getOpenLayerCount,
  getTransformOrigin,
  parsePlacement,
  resolvePlacement,
  zIndexVar,
} from "./floating";

function Demo({
  onOuter,
  onInner,
  container,
  focusOut,
}: {
  onOuter?: (reason: string) => void;
  onInner?: (reason: string) => void;
  container?: HTMLElement | null;
  focusOut?: boolean;
}) {
  const [outer, setOuter] = React.useState(true);
  const [inner, setInner] = React.useState(true);
  const [trigger, setTrigger] = React.useState<HTMLButtonElement | null>(null);
  const [innerTrigger, setInnerTrigger] = React.useState<HTMLButtonElement | null>(null);
  return (
    <div>
      <button ref={setTrigger} onClick={() => setOuter((v) => !v)}>
        trigger
      </button>
      <button>elsewhere</button>
      <FloatingPanel
        open={outer}
        anchor={trigger}
        container={container}
        focusOutDismiss={focusOut}
        onOpenChange={(open, reason) => {
          onOuter?.(reason);
          setOuter(open);
        }}
        data-testid="outer"
      >
        <button ref={setInnerTrigger}>inner trigger</button>
        <FloatingPanel
          open={inner}
          anchor={innerTrigger}
          layer="tooltip"
          onOpenChange={(open, reason) => {
            onInner?.(reason);
            setInner(open);
          }}
          data-testid="inner"
        >
          inner panel
        </FloatingPanel>
        <span>outer content</span>
      </FloatingPanel>
    </div>
  );
}

describe("placement helpers", () => {
  it("resolves logical sides for RTL", () => {
    expect(resolvePlacement("start", "center", "ltr")).toBe("left");
    expect(resolvePlacement("start", "center", "rtl")).toBe("right");
    expect(resolvePlacement("bottom", "end", "ltr")).toBe("bottom-end");
    expect(resolvePlacement("top", "center", "ltr")).toBe("top");
  });
  it("parses placements and derives the transform origin from the actual side", () => {
    expect(parsePlacement("top-start")).toEqual({ side: "top", align: "start" });
    expect(parsePlacement("left")).toEqual({ side: "left", align: "center" });
    expect(getTransformOrigin("top", "start", "ltr")).toBe("left bottom");
    expect(getTransformOrigin("bottom", "end", "rtl")).toBe("left top");
    expect(getTransformOrigin("right", "center", "ltr")).toBe("left center");
  });
  it("uses a token with a literal fallback for z-index", () => {
    expect(zIndexVar("popover")).toBe("var(--z-popover, 1200)");
  });
});

describe("FloatingPanel layer stack", () => {
  it("portals to document.body by default and into a custom container", () => {
    const { unmount } = render(<Demo />);
    expect(screen.getByTestId("outer").parentElement).toBe(document.body);
    unmount();
    const host = document.createElement("div");
    document.body.appendChild(host);
    render(<Demo container={host} />);
    expect(host).toContainElement(screen.getByTestId("outer"));
    host.remove();
  });

  it("Escape closes only the top-most layer, one at a time", async () => {
    const user = userEvent.setup();
    const outer = vi.fn();
    const inner = vi.fn();
    render(<Demo onOuter={outer} onInner={inner} />);
    expect(getOpenLayerCount()).toBe(2);
    await user.keyboard("{Escape}");
    expect(inner).toHaveBeenCalledWith("escape");
    expect(outer).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByTestId("inner")).not.toBeInTheDocument());
    expect(screen.getByTestId("outer")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(outer).toHaveBeenCalledWith("escape");
    await waitFor(() => expect(screen.queryByTestId("outer")).not.toBeInTheDocument());
    expect(getOpenLayerCount()).toBe(0);
  });

  it("an outside press closes every layer it is outside of; inside the parent closes the child only", async () => {
    const user = userEvent.setup();
    const outer = vi.fn();
    const inner = vi.fn();
    render(<Demo onOuter={outer} onInner={inner} />);
    await user.click(screen.getByText("outer content"));
    expect(inner).toHaveBeenCalledWith("outside-press");
    expect(outer).not.toHaveBeenCalled();
    await user.click(screen.getByText("elsewhere"));
    expect(outer).toHaveBeenCalledWith("outside-press");
  });

  it("a press on the trigger is not an outside press", async () => {
    const user = userEvent.setup();
    const outer = vi.fn();
    render(<Demo onOuter={outer} />);
    await user.keyboard("{Escape}");
    await user.click(screen.getByText("trigger"));
    expect(outer).not.toHaveBeenCalledWith("outside-press");
  });

  it("returns focus to the trigger when closed by Escape from inside", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByTestId("inner")).not.toBeInTheDocument());
    screen.getByText("inner trigger").focus();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.getByText("trigger")).toHaveFocus());
  });

  it("does not steal focus back after an outside press", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByText("elsewhere"));
    await waitFor(() => expect(screen.queryByTestId("outer")).not.toBeInTheDocument());
    expect(screen.getByText("elsewhere")).toHaveFocus();
  });

  it("closes when focus leaves, only if focusOutDismiss is on", async () => {
    const user = userEvent.setup();
    const outer = vi.fn();
    render(<Demo focusOut onOuter={outer} />);
    screen.getByText("inner trigger").focus();
    screen.getByText("elsewhere").focus();
    expect(outer).toHaveBeenCalledWith("focus-out");
    await user.keyboard("{Escape}");
  });

  it("removes its document listeners when the last layer closes or unmounts", () => {
    const { unmount } = render(<Demo />);
    expect(getOpenLayerCount()).toBe(2);
    unmount();
    expect(getOpenLayerCount()).toBe(0);
  });
});
