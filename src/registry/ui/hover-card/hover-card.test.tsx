import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { FloatingPanel } from "@/lib/floating";
import {
  HoverCard,
  HoverCardCacheProvider,
  HoverCardContent,
  HoverCardTrigger,
  getSafePolygon,
  isPointInPolygon,
  isPointInSafeArea,
  useHoverCardData,
  type HoverCardProps,
} from "./hover-card";
import { ProfileHoverCard, type HoverCardProfile } from "./profile-hover-card";
import { LinkPreviewHoverCard, domainOf } from "./link-preview-hover-card";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function Basic(props: Partial<HoverCardProps> & { action?: boolean }) {
  const { action, ...rest } = props;
  return (
    <div>
      <HoverCard openDelay={10} closeDelay={40} {...rest}>
        <HoverCardTrigger href="/ada">@ada</HoverCardTrigger>
        <HoverCardContent>
          <p>Ada Lovelace</p>
          {action ? <button>Follow</button> : null}
        </HoverCardContent>
      </HoverCard>
      <a href="/next">Next link</a>
    </div>
  );
}

const hover = (el: Element, pointerType = "mouse", x = 0, y = 0) =>
  fireEvent.pointerOver(el, { pointerType, clientX: x, clientY: y });
const unhover = (el: Element, pointerType = "mouse", x = 0, y = 0) =>
  fireEvent.pointerOut(el, { pointerType, clientX: x, clientY: y });

afterEach(() => {
  vi.restoreAllMocks();
});

/* ------------------------------------------------------------------------------------------------ */

describe("safe polygon geometry", () => {
  const card = { left: 100, top: 200, right: 300, bottom: 300 };

  it("builds a triangle towards the facing edge", () => {
    expect(getSafePolygon({ x: 120, y: 120 }, card)).toEqual([
      { x: 120, y: 120 },
      { x: 100, y: 200 },
      { x: 300, y: 200 },
    ]);
    expect(getSafePolygon({ x: 120, y: 400 }, card)[1]).toEqual({ x: 300, y: 300 });
    expect(getSafePolygon({ x: 50, y: 250 }, card)[1]).toEqual({ x: 100, y: 300 });
    expect(getSafePolygon({ x: 350, y: 250 }, card)[1]).toEqual({ x: 300, y: 200 });
    expect(getSafePolygon({ x: 150, y: 250 }, card)).toEqual([]);
  });

  it("point in polygon", () => {
    const triangle = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
    ];
    expect(isPointInPolygon({ x: 2, y: 2 }, triangle)).toBe(true);
    expect(isPointInPolygon({ x: 8, y: 8 }, triangle)).toBe(false);
    expect(isPointInPolygon({ x: 1, y: 1 }, [])).toBe(false);
  });

  it("diagonal moves towards the card are safe; sideways moves are not", () => {
    const exit = { x: 120, y: 120 };
    expect(isPointInSafeArea({ x: 140, y: 170 }, exit, card)).toBe(true);
    expect(isPointInSafeArea({ x: 250, y: 190 }, exit, card)).toBe(true);
    expect(isPointInSafeArea({ x: 150, y: 250 }, exit, card)).toBe(true); // on the card
    expect(isPointInSafeArea({ x: 400, y: 130 }, exit, card)).toBe(false);
    expect(isPointInSafeArea({ x: 60, y: 160 }, exit, card)).toBe(false);
  });
});

describe("domainOf", () => {
  it("strips www and handles invalid input", () => {
    expect(domainOf("https://www.example.com/a?b")).toBe("example.com");
    expect(domainOf("/relative")).toBe("placeholder.invalid");
  });
});

/* ------------------------------------------------------------------------------------------------ */

describe("HoverCard: opening and closing", () => {
  it("opens after the open delay on hover and closes after the close delay", async () => {
    const onOpenChange = vi.fn();
    render(<Basic openDelay={60} onOpenChange={onOpenChange} />);
    const trigger = screen.getByRole("link", { name: "@ada" });
    hover(trigger);
    await sleep(20);
    expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Ada Lovelace")).toBeInTheDocument());
    expect(onOpenChange).toHaveBeenLastCalledWith(true);
    expect(trigger).toHaveAttribute("data-state", "open");
    unhover(trigger);
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument());
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("leaving before the open delay cancels opening", async () => {
    render(<Basic openDelay={40} />);
    const trigger = screen.getByRole("link", { name: "@ada" });
    hover(trigger);
    await sleep(10);
    unhover(trigger);
    await sleep(80);
    expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument();
  });

  it("hovering the card keeps it open (hoverable)", async () => {
    render(<Basic />);
    const trigger = screen.getByRole("link", { name: "@ada" });
    hover(trigger);
    await screen.findByText("Ada Lovelace");
    unhover(trigger);
    const panel = screen.getByText("Ada Lovelace").closest("[data-slot=floating-panel]");
    if (!panel) throw new Error("panel");
    hover(panel);
    await sleep(100);
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    unhover(panel);
    await waitFor(() => expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument());
  });

  it("does not open for touch by default; openOnTouch opts in", async () => {
    const { unmount } = render(<Basic />);
    hover(screen.getByRole("link", { name: "@ada" }), "touch");
    await sleep(60);
    expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument();
    unmount();
    render(<Basic openOnTouch />);
    hover(screen.getByRole("link", { name: "@ada" }), "touch");
    await screen.findByText("Ada Lovelace");
  });

  it("never opens while disabled", async () => {
    render(<Basic disabled />);
    hover(screen.getByRole("link", { name: "@ada" }));
    await sleep(60);
    expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument();
  });

  it("controlled: follows the prop", () => {
    const { rerender } = render(<Basic open={false} />);
    expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument();
    rerender(<Basic open />);
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
  });
});

describe("HoverCard: safe triangle", () => {
  it("moving diagonally towards the card keeps it open; moving away closes it", async () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      const box = (left: number, top: number, right: number, bottom: number) =>
        ({
          left,
          top,
          right,
          bottom,
          x: left,
          y: top,
          width: right - left,
          height: bottom - top,
        }) as DOMRect;
      if (this.dataset.slot === "floating-panel") return box(100, 200, 300, 300);
      if (this.dataset.slot === "hover-card-trigger") return box(100, 100, 150, 120);
      return box(0, 0, 0, 0);
    });
    render(<Basic closeDelay={60} />);
    const trigger = screen.getByRole("link", { name: "@ada" });
    hover(trigger, "mouse", 120, 110);
    await screen.findByText("Ada Lovelace");
    unhover(trigger, "mouse", 120, 120);
    // Travel slowly (longer than closeDelay in total) through the triangle.
    for (const [x, y] of [
      [125, 140],
      [130, 160],
      [135, 180],
      [140, 195],
    ] as const) {
      await sleep(40);
      fireEvent.pointerMove(window, { clientX: x, clientY: y, pointerType: "mouse" });
    }
    await sleep(30);
    fireEvent.pointerMove(window, { clientX: 150, clientY: 250, pointerType: "mouse" }); // on card
    await sleep(120);
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();

    // Back to the trigger, then away sideways: closes.
    fireEvent.pointerMove(window, { clientX: 120, clientY: 110, pointerType: "mouse" });
    hover(trigger, "mouse", 120, 110);
    unhover(trigger, "mouse", 150, 110);
    fireEvent.pointerMove(window, { clientX: 400, clientY: 110, pointerType: "mouse" });
    await waitFor(() => expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument());
  });
});

describe("HoverCard: keyboard", () => {
  it("opens on keyboard focus, Tab moves into the card, then past the trigger", async () => {
    const user = userEvent.setup();
    render(<Basic action />);
    await user.tab();
    expect(screen.getByRole("link", { name: "@ada" })).toHaveFocus();
    await screen.findByText("Ada Lovelace");
    await user.tab();
    expect(screen.getByRole("button", { name: "Follow" })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("link", { name: "Next link" })).toHaveFocus();
    await waitFor(() => expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument());
  });

  it("Escape from inside the card returns focus to the trigger and doesn't reopen", async () => {
    const user = userEvent.setup();
    render(<Basic action />);
    await user.tab();
    await screen.findByText("Ada Lovelace");
    await user.tab();
    expect(screen.getByRole("button", { name: "Follow" })).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument());
    expect(screen.getByRole("link", { name: "@ada" })).toHaveFocus();
    await sleep(60);
    expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument();
  });

  it("closes on blur", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.tab();
    await screen.findByText("Ada Lovelace");
    await user.tab();
    expect(screen.getByRole("link", { name: "Next link" })).toHaveFocus();
    await waitFor(() => expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument());
  });

  it("Escape closes only the card, not a parent layer", async () => {
    const user = userEvent.setup();
    function Parent() {
      const [open, setOpen] = React.useState(true);
      const [anchor, setAnchor] = React.useState<HTMLButtonElement | null>(null);
      return (
        <>
          <button ref={setAnchor}>Parent trigger</button>
          <FloatingPanel open={open} anchor={anchor} onOpenChange={setOpen}>
            <p>Parent panel</p>
            <Basic />
          </FloatingPanel>
        </>
      );
    }
    render(<Parent />);
    await user.tab();
    await user.tab();
    expect(screen.getByRole("link", { name: "@ada" })).toHaveFocus();
    await screen.findByText("Ada Lovelace");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByText("Ada Lovelace")).not.toBeInTheDocument());
    expect(screen.getByText("Parent panel")).toBeInTheDocument();
  });
});

/* ------------------------------------------------------------------------------------------------ */

const ADA: HoverCardProfile = {
  name: "Ada Lovelace",
  handle: "@ada",
  bio: "Analyst.",
  stats: [{ label: "Followers", value: "1.2k" }],
};

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (reason: unknown) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("useHoverCardData", () => {
  it("shows a skeleton, then data; a cache hit renders at once without refetching", async () => {
    const loader = vi.fn(async () => ADA);
    function Card({ open }: { open: boolean }) {
      return (
        <HoverCardCacheProvider>
          <ProfileHoverCard href="/ada" open={open} loadProfile={loader}>
            @ada
          </ProfileHoverCard>
        </HoverCardCacheProvider>
      );
    }
    const { rerender } = render(<Card open />);
    expect(document.querySelector("[aria-busy=true]")).toBeInTheDocument();
    expect(await screen.findByText("Analyst.")).toBeInTheDocument();
    rerender(<Card open={false} />);
    await waitFor(() => expect(screen.queryByText("Analyst.")).not.toBeInTheDocument());
    rerender(<Card open />);
    expect(screen.getByText("Analyst.")).toBeInTheDocument();
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("ignores stale results when the key changes and aborts the old request", async () => {
    const requests = new Map<string, ReturnType<typeof deferred<string>>>();
    const signals = new Map<string, AbortSignal>();
    const loader = (key: string, signal: AbortSignal) => {
      const d = deferred<string>();
      requests.set(key, d);
      signals.set(key, signal);
      return d.promise;
    };
    function Probe({ id }: { id: string }) {
      const result = useHoverCardData(id, loader);
      return <p>{result.status === "success" ? `data:${result.data ?? ""}` : result.status}</p>;
    }
    const { rerender } = render(<Probe id="a" />);
    rerender(<Probe id="b" />);
    expect(signals.get("a")?.aborted).toBe(true);
    await act(async () => requests.get("a")?.resolve("A"));
    expect(screen.getByText("loading")).toBeInTheDocument();
    await act(async () => requests.get("b")?.resolve("B"));
    expect(screen.getByText("data:B")).toBeInTheDocument();
  });

  it("closing mid-request aborts it and ignores the late result", async () => {
    const d = deferred<HoverCardProfile>();
    let signal: AbortSignal | null = null;
    const loader = vi.fn((_key: string, s: AbortSignal) => {
      signal = s;
      return d.promise;
    });
    const { rerender } = render(
      <ProfileHoverCard href="/ada" open loadProfile={loader}>
        @ada
      </ProfileHoverCard>,
    );
    rerender(
      <ProfileHoverCard href="/ada" open={false} loadProfile={loader}>
        @ada
      </ProfileHoverCard>,
    );
    await waitFor(() => expect((signal as AbortSignal | null)?.aborted).toBe(true));
    await act(async () => d.resolve(ADA));
    expect(screen.queryByText("Analyst.")).not.toBeInTheDocument();
  });

  it("shows an error with Retry", async () => {
    const user = userEvent.setup();
    const loader = vi
      .fn<(key: string, signal: AbortSignal) => Promise<HoverCardProfile>>()
      .mockRejectedValueOnce(new Error("nope"))
      .mockResolvedValueOnce(ADA);
    render(
      <ProfileHoverCard href="/ada" open loadProfile={loader}>
        @ada
      </ProfileHoverCard>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load this profile.");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Analyst.")).toBeInTheDocument();
    expect(loader).toHaveBeenCalledTimes(2);
  });
});

describe("variants + axe", () => {
  it("profile card", async () => {
    const { baseElement } = render(
      <ProfileHoverCard href="/ada" open profile={ADA}>
        @ada
      </ProfileHoverCard>,
    );
    expect(screen.getByRole("link", { name: "@ada" })).toHaveAttribute("href", "/ada");
    expect(screen.getByText("Ada Lovelace")).toBeInTheDocument();
    expect(document.querySelector("[data-slot=profile-hover-card-avatar]")).toHaveTextContent("AL");
    await expectNoAxeViolations(baseElement);
  });

  it("link preview", async () => {
    const { baseElement } = render(
      <p>
        Read{" "}
        <LinkPreviewHoverCard
          href="https://www.example.com/post"
          open
          preview={{ title: "A post", description: "About things." }}
        >
          the post
        </LinkPreviewHoverCard>
      </p>,
    );
    expect(screen.getByText("example.com")).toBeInTheDocument();
    expect(screen.getByText("A post")).toBeInTheDocument();
    await expectNoAxeViolations(baseElement);
  });

  it("loading and error states", async () => {
    const never = () => new Promise<HoverCardProfile>(() => {});
    const { baseElement, unmount } = render(
      <ProfileHoverCard href="/a" open loadProfile={never}>
        @a
      </ProfileHoverCard>,
    );
    await expectNoAxeViolations(baseElement);
    unmount();
    const failing = () => Promise.reject(new Error("x"));
    const second = render(
      <ProfileHoverCard href="/b" open loadProfile={failing}>
        @b
      </ProfileHoverCard>,
    );
    await screen.findByRole("alert");
    await expectNoAxeViolations(second.baseElement);
  });
});
