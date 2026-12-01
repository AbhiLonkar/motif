import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { CarouselItem } from "./carousel";
import { MultiItemCarousel } from "./multi-item-carousel";
import { ThumbnailCarousel } from "./thumbnail-carousel";
import { FadeCarousel } from "./fade-carousel";
import { CoverflowCarousel, CoverflowCarouselItem } from "./coverflow-carousel";
import { AutoplayProgressCarousel } from "./autoplay-progress-carousel";

const items = (n: number) =>
  Array.from({ length: n }, (_, i) => <CarouselItem key={i}>Slide {i + 1}</CarouselItem>);
const active = () =>
  screen
    .getAllByRole("group", { name: /of \d+$/ })
    .findIndex((s) => s.getAttribute("data-state") === "active");

describe("carousel variants", () => {
  it("multi-item: header controls, axe", async () => {
    const { container } = render(
      <MultiItemCarousel aria-label="Rail" title="Picks">
        {items(6)}
      </MultiItemCarousel>,
    );
    expect(screen.getByText("Picks")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next slide" })).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });

  it("thumbnails: thumbs are labelled buttons synced with the slide", async () => {
    const user = userEvent.setup();
    const images = [1, 2, 3].map((i) => ({ src: `/img-${i}.jpg`, alt: `Photo ${i}` }));
    const { container } = render(<ThumbnailCarousel aria-label="Gallery" images={images} />);
    const thumb = screen.getByRole("button", { name: "Show image 3: Photo 3" });
    await user.click(thumb);
    expect(active()).toBe(2);
    expect(thumb).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: "Show image 1: Photo 1" })).not.toHaveAttribute(
      "aria-current",
    );
    await expectNoAxeViolations(container);
  });

  it("fade: transform engine, loops, only the active slide is reachable", async () => {
    const user = userEvent.setup();
    const { container } = render(<FadeCarousel aria-label="Fade">{items(3)}</FadeCarousel>);
    expect(container.querySelector("[data-slot=carousel]")).toHaveAttribute(
      "data-engine",
      "transform",
    );
    await user.click(screen.getByRole("button", { name: "Previous slide" }));
    expect(active()).toBe(2);
    const slides = screen.getAllByRole("group", { name: /of 3$/ });
    expect(slides.filter((s) => !s.hasAttribute("inert"))).toHaveLength(1);
    await expectNoAxeViolations(container);
  });

  it("coverflow: offsets wrap around when looping", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <CoverflowCarousel aria-label="Covers">
        {[0, 1, 2, 3].map((i) => (
          <CoverflowCarouselItem key={i}>Cover {i}</CoverflowCarouselItem>
        ))}
      </CoverflowCarousel>,
    );
    const offsets = () =>
      [...container.querySelectorAll<HTMLElement>("[data-slot=carousel-item]")].map((el) =>
        el.style.getPropertyValue("--slide-offset"),
      );
    expect(offsets()).toEqual(["0", "1", "2", "-1"]);
    await user.click(screen.getByRole("button", { name: "Next slide" }));
    expect(offsets()).toEqual(["-1", "0", "1", "2"]);
    await expectNoAxeViolations(container);
  });

  it("autoplay-progress: segments jump, play / pause is always present", async () => {
    vi.useFakeTimers();
    const { container } = render(
      <AutoplayProgressCarousel aria-label="Hero" autoplay={{ interval: 1000 }}>
        {items(3)}
      </AutoplayProgressCarousel>,
    );
    expect(screen.getByRole("button", { name: "Stop automatic slide show" })).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1100));
    expect(active()).toBe(1);
    act(() => screen.getByRole("button", { name: "Slide 3 of 3" }).click());
    expect(active()).toBe(2);
    expect(screen.getByRole("button", { name: "Start automatic slide show" })).toBeInTheDocument();
    vi.useRealTimers();
    await expectNoAxeViolations(container);
  });
});
