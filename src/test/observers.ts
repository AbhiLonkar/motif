/**
 * Controllable IntersectionObserver / ResizeObserver mocks for jsdom.
 * - IntersectionObserver never fires on its own; call `setIntersecting(el, true)` in a test.
 * - ResizeObserver is a no-op unless a test calls `triggerResize(el, width, height)`.
 */

type IOCallback = IntersectionObserverCallback;

class MockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin: string;
  readonly thresholds: ReadonlyArray<number>;
  readonly scrollMargin = "0px";
  readonly targets = new Set<Element>();

  constructor(
    readonly callback: IOCallback,
    options: IntersectionObserverInit = {},
  ) {
    this.rootMargin = options.rootMargin ?? "0px";
    const t = options.threshold ?? 0;
    this.thresholds = Array.isArray(t) ? t : [t];
    intersectionObservers.add(this);
  }
  observe(target: Element) {
    this.targets.add(target);
  }
  unobserve(target: Element) {
    this.targets.delete(target);
  }
  disconnect() {
    this.targets.clear();
    intersectionObservers.delete(this);
  }
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

class MockResizeObserver implements ResizeObserver {
  readonly targets = new Set<Element>();
  constructor(readonly callback: ResizeObserverCallback) {
    resizeObservers.add(this);
  }
  observe(target: Element) {
    this.targets.add(target);
  }
  unobserve(target: Element) {
    this.targets.delete(target);
  }
  disconnect() {
    this.targets.clear();
    resizeObservers.delete(this);
  }
}

const intersectionObservers = new Set<MockIntersectionObserver>();
const resizeObservers = new Set<MockResizeObserver>();

export function installObserverMocks() {
  window.IntersectionObserver = MockIntersectionObserver;
  window.ResizeObserver = MockResizeObserver;
}

export function resetObserverMocks() {
  intersectionObservers.clear();
  resizeObservers.clear();
}

/** Fire an intersection change for every observer watching `target`. */
export function setIntersecting(target: Element, isIntersecting: boolean) {
  const rect = target.getBoundingClientRect();
  for (const observer of [...intersectionObservers]) {
    if (!observer.targets.has(target)) continue;
    const entry = {
      target,
      isIntersecting,
      intersectionRatio: isIntersecting ? 1 : 0,
      boundingClientRect: rect,
      intersectionRect: rect,
      rootBounds: null,
      time: performance.now(),
    } as IntersectionObserverEntry;
    observer.callback([entry], observer);
  }
}

/** Fire a resize for every observer watching `target`. */
export function triggerResize(target: Element, width: number, height: number) {
  for (const observer of [...resizeObservers]) {
    if (!observer.targets.has(target)) continue;
    const entry = {
      target,
      contentRect: { width, height, x: 0, y: 0, top: 0, left: 0, right: width, bottom: height },
      borderBoxSize: [],
      contentBoxSize: [],
      devicePixelContentBoxSize: [],
    } as unknown as ResizeObserverEntry;
    observer.callback([entry], observer);
  }
}

/** Number of live (connected) observers, for leak assertions. */
export function liveObserverCounts() {
  return { intersection: intersectionObservers.size, resize: resizeObservers.size };
}
