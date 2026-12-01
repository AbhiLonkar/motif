/**
 * Vitest setup (jsdom). Test-only: never imported by registry or playground code.
 * Fills in browser APIs jsdom lacks and makes motion animations resolve instantly.
 */
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { MotionGlobalConfig } from "motion/react";
import { afterEach, vi } from "vitest";
import { resetObserverMocks, installObserverMocks } from "./observers";

// Animations complete immediately (motion), so tests assert final states.
MotionGlobalConfig.skipAnimations = true;

// matchMedia: no query matches unless a test overrides window.matchMedia.
if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  });
}

installObserverMocks();

// Layout / pointer APIs jsdom doesn't implement.
Element.prototype.scrollIntoView ??= function scrollIntoView() {};
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};

// requestAnimationFrame: jsdom may lack it; a 16ms timer works with fake timers too.
if (!window.requestAnimationFrame) {
  window.requestAnimationFrame = (callback) =>
    window.setTimeout(() => callback(performance.now()), 16);
  window.cancelAnimationFrame = (id) => window.clearTimeout(id);
}

afterEach(() => {
  cleanup();
  resetObserverMocks();
  vi.useRealTimers();
  window.location.hash = "";
});
