import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { ToastContent, Toaster, type ToastRenderApi, type ToasterProps } from "./toast";

export type ToastProgressProps = {
  api: ToastRenderApi;
  /** Text shown while paused. Default "Paused". */
  pausedLabel?: string;
  className?: string;
};

/**
 * Countdown bar driven by the toast's `progress` motion value (no re-render per frame). It
 * visibly stops (and dims, with a "Paused" label) while timers are paused. Decorative:
 * `aria-hidden`, the toast text is what gets announced.
 */
export function ToastProgress({ api, pausedLabel = "Paused", className }: ToastProgressProps) {
  if (!api.timed) return null;
  return (
    <div
      aria-hidden
      data-slot="toast-progress"
      data-paused={api.paused ? "" : undefined}
      className={cn("group/progress mt-2 flex items-center gap-2", className)}
    >
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
        <motion.div
          style={{ scaleX: api.progress }}
          className="h-full origin-left rounded-full bg-primary transition-colors duration-motion-fast group-data-paused/progress:bg-muted-foreground/60 rtl:origin-right"
        />
      </div>
      <span className="w-12 text-end text-[0.6875rem] text-muted-foreground opacity-0 transition-opacity duration-motion-fast group-data-paused/progress:opacity-100">
        {pausedLabel}
      </span>
    </div>
  );
}

export type ProgressToasterProps = Omit<ToasterProps, "renderToast"> & {
  pausedLabel?: string;
};

/**
 * A Toaster whose toasts show a countdown bar. Hover, focus inside the toaster, or switching
 * tabs pauses the countdown visibly; it resumes from the remaining time.
 */
export function ProgressToaster({
  pausedLabel,
  closeButton,
  closeLabel,
  classNames,
  ...props
}: ProgressToasterProps) {
  return (
    <Toaster
      closeButton={closeButton}
      closeLabel={closeLabel}
      classNames={classNames}
      renderToast={(t, api) => (
        <ToastContent
          toast={t}
          api={api}
          closeButton={closeButton}
          closeLabel={closeLabel}
          classNames={classNames}
        >
          <ToastProgress api={api} pausedLabel={pausedLabel} />
        </ToastContent>
      )}
      {...props}
    />
  );
}
