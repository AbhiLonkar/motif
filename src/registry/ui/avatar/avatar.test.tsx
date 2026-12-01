import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "./avatar";

/** Controllable Image: tests decide when (and whether) each URL loads. */
class FakeImage {
  static instances: FakeImage[] = [];
  static cached = new Set<string>();
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  complete = false;
  naturalWidth = 0;
  crossOrigin: string | null = null;
  referrerPolicy = "";
  private _src = "";
  constructor() {
    FakeImage.instances.push(this);
  }
  get src() {
    return this._src;
  }
  set src(value: string) {
    this._src = value;
    if (FakeImage.cached.has(value)) {
      this.complete = true;
      this.naturalWidth = 100;
    }
  }
  /** Fire load for every probe of `src`. */
  static load(src: string) {
    for (const img of FakeImage.instances.filter((i) => i.src === src)) {
      img.complete = true;
      img.naturalWidth = 100;
      img.onload?.();
    }
  }
  static fail(src: string) {
    for (const img of FakeImage.instances.filter((i) => i.src === src)) img.onerror?.();
  }
}

const OriginalImage = window.Image;
beforeEach(() => {
  FakeImage.instances = [];
  FakeImage.cached = new Set();
  window.Image = FakeImage as unknown as typeof window.Image;
});
afterEach(() => {
  window.Image = OriginalImage;
});

function Example({ src }: { src: string | undefined }) {
  return (
    <Avatar name="Ada Lovelace">
      <AvatarImage src={src} alt="Ada" />
      <AvatarFallback name="Ada Lovelace" />
    </Avatar>
  );
}

describe("Avatar image loading", () => {
  it("shows the fallback while loading, then the image", () => {
    render(<Example src="/a.png" />);
    expect(screen.queryByRole("img", { name: "Ada" })).toBeNull();
    expect(screen.getByText("AL")).toBeInTheDocument();
    act(() => FakeImage.load("/a.png"));
    expect(screen.getByRole("img", { name: "Ada" })).toHaveAttribute("src", "/a.png");
  });

  it("never shows a stale image when src changes mid-load", () => {
    const { rerender } = render(<Example src="/old.png" />);
    rerender(<Example src="/new.png" />);
    // The OLD request finishes late: it must be ignored.
    act(() => FakeImage.load("/old.png"));
    expect(screen.queryByRole("img", { name: "Ada" })).toBeNull();
    act(() => FakeImage.load("/new.png"));
    expect(screen.getByRole("img", { name: "Ada" })).toHaveAttribute("src", "/new.png");
  });

  it("shows a cached image immediately with no fallback flash", () => {
    FakeImage.cached.add("/cached.png");
    render(<Example src="/cached.png" />);
    expect(screen.getByRole("img", { name: "Ada" })).toBeInTheDocument();
    expect(screen.queryByText("AL")).toBeNull();
  });

  it("falls back on error", () => {
    render(<Example src="/broken.png" />);
    act(() => FakeImage.fail("/broken.png"));
    expect(screen.queryByRole("img", { name: "Ada" })).toBeNull();
    expect(screen.getByText("AL")).toBeInTheDocument();
  });
});

describe("getInitials", () => {
  it.each([
    ["Ada Lovelace", "AL"],
    ["  Plato  ", "P"],
    ["Jean-Luc Picard", "JP"],
    ["李小龙", "李"],
    ["", ""],
  ])("%s → %s", (name, expected) => {
    expect(getInitials(name)).toBe(expected);
  });

  it("handles null / undefined", () => {
    expect(getInitials(undefined)).toBe("");
    expect(getInitials(null)).toBe("");
  });
});
