import * as React from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MotionConfig } from "motion/react";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import {
  Carousel,
  CarouselContent,
  CarouselCounter,
  CarouselDots,
  CarouselImage,
  CarouselItem,
  CarouselNext,
  CarouselPlayPause,
  CarouselPrevious,
  type CarouselApi,
  type CarouselProps,
} from "./carousel";
import { Marquee } from "./marquee";
import { SwipeCards } from "./swipe-cards";
import { BasicCarousel } from "./basic-carousel";

type TestProps = Partial<CarouselProps> & { count?: number; playPause?: boolean };

function TestCarousel({ count = 3, playPause = false, ...props }: TestProps) {
  return (
    <Carousel aria-label="Featured" {...(props as CarouselProps)}>
      <CarouselContent>
        {Array.from({ length: count }, (_, i) => (
          <CarouselItem key={i}>
            <a href={`#s${i}`}>Slide link {i + 1}</a>
          </CarouselItem>
        ))}
      </CarouselContent>
      <CarouselPrevious />
      <CarouselNext />
      <CarouselDots />
      <CarouselCounter />
      {playPause && <CarouselPlayPause />}
    </Carousel>
  );
}

const slides = () => screen.getAllByRole("group", { name: /of \d+$/ });
const activeIndex = () => slides().findIndex((s) => s.getAttribute("data-state") === "active");
const track = (container: HTMLElement) =>
  must(container.querySelector<HTMLElement>("[data-slot=carousel-content]"));

describe("Carousel ARIA", () => {
  it("renders the APG region and slide roles", () => {
    render(<TestCarousel />);
    const region = screen.getByRole("region", { name: "Featured" });
    expect(region).toHaveAttribute("aria-roledescription", "carousel");
    const items = slides();
    expect(items).toHaveLength(3);
    items.forEach((item, i) => {
      expect(item).toHaveAttribute("aria-roledescription", "slide");
      expect(item).toHaveAccessibleName(`${i + 1} of 3`);
    });
  });

  it("makes offscreen slides inert so Tab only reaches the current slide", async () => {
    const user = userEvent.setup();
    const { container } = render(<TestCarousel />);
    const [first, second, third] = slides();
    expect(first).not.toHaveAttribute("inert");
    expect(second).toHaveAttribute("inert");
    expect(third).toHaveAttribute("inert");
    await user.click(screen.getByRole("button", { name: "Next slide" }));
    expect(slides()[1]).not.toHaveAttribute("inert");
    expect(slides()[0]).toHaveAttribute("inert");
    // The track is focusable (one stop) for arrow keys.
    expect(track(container)).toHaveAttribute("tabindex", "0");
  });

  it("is a polite live region unless autoplay is rotating", () => {
    const { container, unmount } = render(<TestCarousel />);
    expect(track(container)).toHaveAttribute("aria-live", "polite");
    unmount();
    const auto = render(<TestCarousel autoplay playPause />);
    expect(track(auto.container)).toHaveAttribute("aria-live", "off");
  });

  it("labels controls and links them to the track", () => {
    const { container } = render(<TestCarousel />);
    const id = track(container).id;
    for (const name of ["Previous slide", "Next slide"]) {
      expect(screen.getByRole("button", { name })).toHaveAttribute("aria-controls", id);
    }
    const dots = within(screen.getByRole("group", { name: "Choose slide" })).getAllByRole("button");
    expect(dots).toHaveLength(3);
    expect(dots[0]).toHaveAttribute("aria-current", "true");
  });

  it("has no axe violations", async () => {
    const { container } = render(<TestCarousel autoplay playPause />);
    await expectNoAxeViolations(container);
  });
});

describe("Carousel keyboard", () => {
  it("moves with ←/→, Home and End when the track is focused", async () => {
    const user = userEvent.setup();
    const { container } = render(<TestCarousel count={4} />);
    track(container).focus();
    await user.keyboard("{ArrowRight}");
    expect(activeIndex()).toBe(1);
    await user.keyboard("{ArrowRight}");
    expect(activeIndex()).toBe(2);
    await user.keyboard("{ArrowLeft}");
    expect(activeIndex()).toBe(1);
    await user.keyboard("{End}");
    expect(activeIndex()).toBe(3);
    await user.keyboard("{ArrowRight}");
    expect(activeIndex()).toBe(3); // no loop
    await user.keyboard("{Home}");
    expect(activeIndex()).toBe(0);
  });

  it("flips ←/→ in RTL", async () => {
    const user = userEvent.setup();
    const { container } = render(<TestCarousel dir="rtl" />);
    track(container).focus();
    await user.keyboard("{ArrowLeft}");
    expect(activeIndex()).toBe(1);
    await user.keyboard("{ArrowRight}");
    expect(activeIndex()).toBe(0);
  });

  it("uses ↑/↓ when vertical", async () => {
    const user = userEvent.setup();
    const { container } = render(<TestCarousel orientation="vertical" />);
    track(container).focus();
    await user.keyboard("{ArrowDown}");
    expect(activeIndex()).toBe(1);
    await user.keyboard("{ArrowRight}");
    expect(activeIndex()).toBe(1);
    await user.keyboard("{ArrowUp}");
    expect(activeIndex()).toBe(0);
  });

  it("loops when asked", async () => {
    const user = userEvent.setup();
    const { container } = render(<TestCarousel loop />);
    track(container).focus();
    await user.keyboard("{ArrowLeft}");
    expect(activeIndex()).toBe(2);
    await user.keyboard("{ArrowRight}");
    expect(activeIndex()).toBe(0);
  });
});

describe("Carousel buttons", () => {
  it("soft-disables prev at the start and next at the end (focus stays)", async () => {
    const user = userEvent.setup();
    render(<TestCarousel count={2} />);
    const prev = screen.getByRole("button", { name: "Previous slide" });
    const next = screen.getByRole("button", { name: "Next slide" });
    expect(prev).toHaveAttribute("aria-disabled", "true");
    await user.click(next);
    expect(next).toHaveAttribute("aria-disabled", "true");
    expect(next).toHaveFocus();
    await user.click(next);
    expect(activeIndex()).toBe(1);
  });

  it("steps exactly once per click, even when clicking fast", async () => {
    const user = userEvent.setup();
    const onIndexChange = vi.fn();
    render(<TestCarousel count={6} onIndexChange={onIndexChange} />);
    const next = screen.getByRole("button", { name: "Next slide" });
    await user.click(next);
    await user.click(next);
    await user.click(next);
    expect(activeIndex()).toBe(3);
    expect(onIndexChange.mock.calls.map((c) => c[0])).toEqual([1, 2, 3]);
  });

  it("dots jump and the counter follows", async () => {
    const user = userEvent.setup();
    render(<TestCarousel count={5} />);
    await user.click(screen.getByRole("button", { name: "Slide 4 of 5" }));
    expect(activeIndex()).toBe(3);
    expect(screen.getByText("Slide 4 of 5", { selector: ".sr-only" })).toBeInTheDocument();
  });
});

describe("Carousel controlled / uncontrolled", () => {
  it("uncontrolled: defaultIndex + onIndexChange", async () => {
    const user = userEvent.setup();
    const onIndexChange = vi.fn();
    render(<TestCarousel defaultIndex={1} onIndexChange={onIndexChange} />);
    expect(activeIndex()).toBe(1);
    await user.click(screen.getByRole("button", { name: "Next slide" }));
    expect(onIndexChange).toHaveBeenCalledWith(2);
    expect(activeIndex()).toBe(2);
  });

  it("controlled: doesn't move until the prop changes", async () => {
    const user = userEvent.setup();
    const onIndexChange = vi.fn();
    const { rerender } = render(<TestCarousel index={0} onIndexChange={onIndexChange} />);
    await user.click(screen.getByRole("button", { name: "Next slide" }));
    expect(onIndexChange).toHaveBeenCalledWith(1);
    expect(activeIndex()).toBe(0);
    rerender(<TestCarousel index={2} onIndexChange={onIndexChange} />);
    expect(activeIndex()).toBe(2);
  });

  it("clamps an out-of-range index with a dev warning", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<TestCarousel index={9} />);
    expect(activeIndex()).toBe(2);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("out of range"));
  });

  it("exposes an imperative api", () => {
    const api = React.createRef<CarouselApi>();
    render(<TestCarousel apiRef={api} count={4} />);
    expect(api.current?.slideCount).toBe(4);
    act(() => api.current?.scrollTo(2));
    expect(activeIndex()).toBe(2);
    act(() => api.current?.scrollPrev());
    expect(activeIndex()).toBe(1);
  });
});

describe("Carousel edge cases", () => {
  it("renders 0 slides without controls or errors", () => {
    const { container } = render(<TestCarousel count={0} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(track(container)).not.toHaveAttribute("tabindex");
  });

  it("hides controls and autoplay with 1 slide", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { container } = render(<TestCarousel count={1} autoplay />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(slides()[0]).not.toHaveAttribute("inert");
    expect(track(container)).toHaveAttribute("aria-live", "polite");
    expect(warn).not.toHaveBeenCalled();
  });

  it("clamps the index when slides are removed at runtime", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<TestCarousel count={5} />);
    await user.click(screen.getByRole("button", { name: "Slide 5 of 5" }));
    expect(activeIndex()).toBe(4);
    rerender(<TestCarousel count={3} />);
    await act(async () => {});
    expect(slides()).toHaveLength(3);
    expect(activeIndex()).toBe(2);
    expect(slides()[2]).toHaveAccessibleName("3 of 3");
    rerender(<TestCarousel count={6} />);
    expect(activeIndex()).toBe(2);
  });

  it("warns when autoplay has no visible pause control", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(<TestCarousel autoplay />);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("CarouselPlayPause"));
    warn.mockClear();
    render(<TestCarousel autoplay playPause />);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe("Carousel autoplay", () => {
  it("advances, and the button pauses / plays", () => {
    vi.useFakeTimers();
    render(<TestCarousel autoplay={{ interval: 1000 }} playPause loop />);
    act(() => vi.advanceTimersByTime(1200));
    expect(activeIndex()).toBe(1);
    const button = screen.getByRole("button", { name: "Stop automatic slide show" });
    act(() => button.click());
    expect(screen.getByRole("button", { name: "Start automatic slide show" })).toBeVisible();
    act(() => vi.advanceTimersByTime(3000));
    expect(activeIndex()).toBe(1);
  });

  it("stops for good after manual navigation", () => {
    vi.useFakeTimers();
    render(<TestCarousel autoplay={{ interval: 1000 }} playPause loop />);
    act(() => screen.getByRole("button", { name: "Next slide" }).click());
    expect(activeIndex()).toBe(1);
    expect(screen.getByRole("button", { name: "Start automatic slide show" })).toBeVisible();
    act(() => vi.advanceTimersByTime(3000));
    expect(activeIndex()).toBe(1);
  });

  it("never starts under reduced motion", () => {
    vi.useFakeTimers();
    render(
      <MotionConfig reducedMotion="always">
        <TestCarousel autoplay={{ interval: 1000 }} playPause />
      </MotionConfig>,
    );
    act(() => vi.advanceTimersByTime(3000));
    expect(activeIndex()).toBe(0);
    expect(screen.getByRole("button", { name: "Start automatic slide show" })).toBeVisible();
  });
});

describe("CarouselImage", () => {
  it("shows the fallback with the alt text when the src is missing or broken", () => {
    render(
      <Carousel aria-label="Photos">
        <CarouselContent>
          <CarouselItem>
            <CarouselImage alt="A red bike" />
          </CarouselItem>
          <CarouselItem>
            <CarouselImage src="/broken.jpg" alt="A blue car" />
          </CarouselItem>
        </CarouselContent>
      </Carousel>,
    );
    expect(screen.getByRole("img", { name: "A red bike" })).toHaveAttribute(
      "data-slot",
      "carousel-image-fallback",
    );
    const img = must(document.querySelector("img"));
    expect(img).toHaveAttribute("loading", "eager"); // neighbour of the selected slide
    act(() => {
      img.dispatchEvent(new Event("error"));
    });
    expect(screen.getByRole("img", { name: "A blue car" })).toHaveAttribute(
      "data-slot",
      "carousel-image-fallback",
    );
  });
});

describe("BasicCarousel", () => {
  it("composes the parts and passes axe", async () => {
    const { container } = render(
      <BasicCarousel aria-label="Basic">
        <CarouselItem>One</CarouselItem>
        <CarouselItem>Two</CarouselItem>
      </BasicCarousel>,
    );
    expect(screen.getByRole("button", { name: "Next slide" })).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });
});

/* ---------------------------------------------------------------------------------------------- */

const PEOPLE = [
  { id: "a", name: "Ada" },
  { id: "b", name: "Bo" },
];

function Deck(props: { onSwipe?: (d: string, item: { name: string }) => void }) {
  return (
    <SwipeCards
      aria-label="People"
      items={PEOPLE}
      getKey={(p) => p.id}
      getCardLabel={(p) => p.name}
      renderCard={(p) => <div>{p.name}</div>}
      onSwipe={props.onSwipe}
      empty={<p>No more people</p>}
    />
  );
}

describe("SwipeCards", () => {
  it("has button and keyboard equivalents, announces, undoes and shows the empty state", async () => {
    const user = userEvent.setup();
    const onSwipe = vi.fn();
    render(
      <MotionConfig reducedMotion="always">
        <Deck onSwipe={onSwipe} />
      </MotionConfig>,
    );
    expect(screen.getByRole("group", { name: "Ada" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Like" }));
    expect(onSwipe).toHaveBeenCalledWith("right", PEOPLE[0]);
    expect(await screen.findByRole("group", { name: "Bo" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Like: Ada");

    // Keyboard: ← on the focused card.
    screen.getByRole("group", { name: "Bo" }).focus();
    await user.keyboard("{ArrowLeft}");
    expect(await screen.findByText("No more people")).toBeInTheDocument();
    expect(onSwipe).toHaveBeenLastCalledWith("left", PEOPLE[1]);
    expect(screen.getByRole("button", { name: "Undo" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Like" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("group", { name: "Bo" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Undo: Bo");
  });

  it("has no axe violations", async () => {
    const { container } = render(<Deck />);
    await expectNoAxeViolations(container);
  });
});

describe("Marquee", () => {
  it("hides duplicate content from assistive tech and Tab", () => {
    const { container } = render(
      <Marquee>
        <a href="#x">Logo</a>
      </Marquee>,
    );
    const copies = container.querySelectorAll("[data-slot=marquee-content]");
    expect(copies.length).toBeGreaterThanOrEqual(2);
    expect(copies[0]).not.toHaveAttribute("aria-hidden");
    for (const copy of [...copies].slice(1)) {
      expect(copy).toHaveAttribute("aria-hidden", "true");
      expect(copy).toHaveAttribute("inert");
    }
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("stops animating under reduced motion (single static copy)", () => {
    const { container } = render(
      <MotionConfig reducedMotion="always">
        <Marquee>
          <span>Logo</span>
        </Marquee>
      </MotionConfig>,
    );
    expect(container.querySelector("[data-slot=marquee]")).toHaveAttribute("data-reduced-motion");
    expect(container.querySelectorAll("[data-slot=marquee-content]")).toHaveLength(1);
    expect(container.querySelector("[data-slot=marquee-track]")?.className).not.toMatch(
      /animation/,
    );
  });

  it("offers a pause button when asked", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Marquee showControl>
        <span>Logo</span>
      </Marquee>,
    );
    await user.click(screen.getByRole("button", { name: "Pause" }));
    expect(container.querySelector("[data-slot=marquee]")).toHaveAttribute("data-paused");
    expect(screen.getByRole("button", { name: "Play" })).toHaveAttribute("aria-pressed", "true");
  });
});
