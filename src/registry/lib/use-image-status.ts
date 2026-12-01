import * as React from "react";

export type ImageStatus = "idle" | "loading" | "loaded" | "error";

export interface UseImageStatusOptions {
  crossOrigin?: React.ImgHTMLAttributes<HTMLImageElement>["crossOrigin"];
  referrerPolicy?: React.ImgHTMLAttributes<HTMLImageElement>["referrerPolicy"];
}

/** A cached image is already decoded when created, so we can report "loaded" instantly. */
function probe(src: string, options: UseImageStatusOptions) {
  const image = new window.Image();
  if (options.crossOrigin !== undefined) image.crossOrigin = options.crossOrigin;
  if (options.referrerPolicy !== undefined) image.referrerPolicy = options.referrerPolicy;
  image.src = src;
  return image;
}

function initialStatus(src: string | undefined, options: UseImageStatusOptions): ImageStatus {
  if (!src) return "error";
  if (typeof window === "undefined") return "loading";
  const image = probe(src, options);
  return image.complete && image.naturalWidth > 0 ? "loaded" : "loading";
}

/**
 * Track whether an image URL loads, independently of rendering it.
 *
 * - `idle` is never returned for a non-empty src; a missing / empty src is `"error"`.
 * - Cached images report `"loaded"` on the first render, so there is no fallback flash.
 * - When `src` changes mid-load, the old request's result is ignored (no stale image).
 *
 * Render the real `<img>` only when status is `"loaded"`, and a fallback otherwise.
 */
export function useImageStatus(src: string | undefined, options: UseImageStatusOptions = {}) {
  const { crossOrigin, referrerPolicy } = options;
  const [state, setState] = React.useState(() => ({
    src,
    status: initialStatus(src, { crossOrigin, referrerPolicy }),
  }));

  // src changed: derive the new initial status during render (no effect, no stale frame).
  let current = state;
  if (state.src !== src) {
    current = { src, status: initialStatus(src, { crossOrigin, referrerPolicy }) };
    setState(current);
  }

  React.useEffect(() => {
    if (!src || current.status !== "loading") return;
    let active = true;
    const image = probe(src, { crossOrigin, referrerPolicy });
    const settle = (status: ImageStatus) => () => {
      // Ignore results for a src we no longer show, or after unmount.
      if (active) setState((prev) => (prev.src === src ? { src, status } : prev));
    };
    image.onload = settle("loaded");
    image.onerror = settle("error");
    return () => {
      active = false;
      image.onload = null;
      image.onerror = null;
    };
  }, [src, current.status, crossOrigin, referrerPolicy]);

  return current.status;
}
