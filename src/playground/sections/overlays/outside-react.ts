/**
 * A plain module (no React, no hooks): proves `toast()` works outside components, e.g. from a
 * websocket handler, a fetch wrapper or a timer.
 */
import { toast } from "@/registry/ui/toast";

let timer: ReturnType<typeof setTimeout> | undefined;

/** Fire a toast from a setTimeout callback, `delayMs` from now. Re-scheduling replaces it. */
export function scheduleOutsideReactToast(delayMs = 1500) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    toast.info("Fired from a plain module", {
      id: "outside-react",
      description: `setTimeout(${delayMs}) in outside-react.ts called toast() with no React in sight.`,
    });
  }, delayMs);
}
