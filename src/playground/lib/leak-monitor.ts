/**
 * Playground-only instrumentation (never imported by registry code). Patches browser globals
 * at startup to count what is currently alive, so mounting / unmounting sections repeatedly
 * reveals leaks:
 * - event listeners on window and document (add minus remove, per type)
 * - pending requestAnimationFrame callbacks (a running loop shows a steady 1–2)
 * - ResizeObserver / IntersectionObserver / MutationObserver instances observing ≥ 1 target
 */

export interface LeakStats {
  listeners: number;
  listenersByType: Record<string, number>;
  pendingFrames: number;
  resizeObservers: number;
  intersectionObservers: number;
  mutationObservers: number;
}

const listenerCounts = new Map<string, number>();
const pendingFrames = new Set<number>();
const liveObservers = {
  ResizeObserver: new Set<object>(),
  IntersectionObserver: new Set<object>(),
  MutationObserver: new Set<object>(),
};

let installed = false;

function patchListeners(target: Window | Document, label: string) {
  const add = target.addEventListener.bind(target);
  const remove = target.removeEventListener.bind(target);
  // Track identity so duplicate adds / unknown removes don't skew the count.
  const registered = new Map<string, Set<EventListenerOrEventListenerObject>>();
  const key = (type: string, options?: boolean | EventListenerOptions) => {
    const capture = typeof options === "boolean" ? options : Boolean(options?.capture);
    return `${label}:${type}${capture ? ":capture" : ""}`;
  };

  target.addEventListener = (
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | AddEventListenerOptions,
  ) => {
    if (listener) {
      const k = key(type, options);
      const set = registered.get(k) ?? new Set();
      if (!set.has(listener)) {
        set.add(listener);
        registered.set(k, set);
        listenerCounts.set(k, (listenerCounts.get(k) ?? 0) + 1);
      }
    }
    add(type, listener, options);
  };
  target.removeEventListener = (
    type: string,
    listener: EventListenerOrEventListenerObject | null,
    options?: boolean | EventListenerOptions,
  ) => {
    if (listener) {
      const k = key(type, options);
      const set = registered.get(k);
      if (set?.delete(listener)) listenerCounts.set(k, (listenerCounts.get(k) ?? 1) - 1);
    }
    remove(type, listener, options);
  };
}

function patchFrames() {
  const request = window.requestAnimationFrame.bind(window);
  const cancel = window.cancelAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback: FrameRequestCallback) => {
    const id = request((time) => {
      pendingFrames.delete(id);
      callback(time);
    });
    pendingFrames.add(id);
    return id;
  };
  window.cancelAnimationFrame = (id: number) => {
    pendingFrames.delete(id);
    cancel(id);
  };
}

function patchObserver(name: keyof typeof liveObservers) {
  const Original = window[name];
  if (typeof Original !== "function") return;
  const live = liveObservers[name];
  const targets = new WeakMap<object, Set<Element | Node>>();

  const proto = Original.prototype as {
    observe: (target: Element & Node, options?: unknown) => void;
    unobserve?: (target: Element) => void;
    disconnect: () => void;
  };
  const observe = proto.observe;
  const unobserve = proto.unobserve;
  const disconnect = proto.disconnect;

  proto.observe = function (this: object, target: Element & Node, options?: unknown) {
    const set = targets.get(this) ?? new Set();
    set.add(target);
    targets.set(this, set);
    live.add(this);
    observe.call(this, target, options);
  };
  if (unobserve) {
    proto.unobserve = function (this: object, target: Element) {
      const set = targets.get(this);
      set?.delete(target);
      if (!set || set.size === 0) live.delete(this);
      unobserve.call(this, target);
    };
  }
  proto.disconnect = function (this: object) {
    targets.delete(this);
    live.delete(this);
    disconnect.call(this);
  };
}

/** Install once, before the app renders (see main.tsx). */
export function installLeakMonitor() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  patchListeners(window, "window");
  patchListeners(document, "document");
  patchFrames();
  patchObserver("ResizeObserver");
  patchObserver("IntersectionObserver");
  patchObserver("MutationObserver");
}

export function getLeakStats(): LeakStats {
  const listenersByType: Record<string, number> = {};
  let listeners = 0;
  for (const [type, count] of listenerCounts) {
    if (count <= 0) continue;
    listenersByType[type] = count;
    listeners += count;
  }
  return {
    listeners,
    listenersByType,
    pendingFrames: pendingFrames.size,
    resizeObservers: liveObservers.ResizeObserver.size,
    intersectionObservers: liveObservers.IntersectionObserver.size,
    mutationObservers: liveObservers.MutationObserver.size,
  };
}
