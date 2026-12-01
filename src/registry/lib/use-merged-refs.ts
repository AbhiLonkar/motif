import * as React from "react";

type PossibleRef<T> = React.Ref<T> | undefined;

/**
 * Combine several refs (callback or object) into one callback ref. Uses React 19 ref
 * cleanup, so callback refs that return a cleanup function are honoured.
 */
export function mergeRefs<T>(...refs: PossibleRef<T>[]): React.RefCallback<T> {
  return (node) => {
    const cleanups = refs.map((ref) => {
      if (typeof ref === "function") {
        const cleanup = ref(node);
        return typeof cleanup === "function" ? cleanup : () => ref(null);
      }
      if (ref) {
        ref.current = node;
        return () => {
          ref.current = null;
        };
      }
      return undefined;
    });
    return () => {
      for (const cleanup of cleanups) cleanup?.();
    };
  };
}

/**
 * Memoised `mergeRefs`: use it when a component needs its own ref AND forwards the
 * consumer's `ref` prop to the same element.
 *
 * @example
 * const local = React.useRef<HTMLDivElement>(null);
 * const ref = useMergedRefs(local, props.ref);
 */
export function useMergedRefs<T>(...refs: PossibleRef<T>[]): React.RefCallback<T> {
  // The refs array is the dependency list: a new callback only when a ref identity changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return React.useMemo(() => mergeRefs(...refs), refs);
}
