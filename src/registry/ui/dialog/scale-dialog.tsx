import { duration, spring } from "@/lib/motion";
import {
  DialogContent,
  defaultDialogAnimation,
  type DialogAnimationContext,
  type DialogContentProps,
} from "./dialog";

/**
 * Grows out of the trigger: starts at the trigger's centre (offset from the viewport centre)
 * at a small scale and springs into place. Falls back to the default animation when the dialog
 * was opened without a DialogTrigger (no origin). Reduced motion = fade.
 */
export function scaleFromTriggerAnimation(context: DialogAnimationContext) {
  const { reduced, origin } = context;
  if (reduced || !origin) return defaultDialogAnimation(context);
  const from = { opacity: 0, scale: 0.2, x: origin.x, y: origin.y };
  return {
    initial: from,
    animate: { opacity: 1, scale: 1, x: 0, y: 0 },
    exit: { ...from, transition: { duration: duration.fast } },
    transition: spring.snappy,
  };
}

export type ScaleDialogContentProps = Omit<DialogContentProps, "animation">;

/** DialogContent that scales out of (and back into) its trigger. */
export function ScaleDialogContent(props: ScaleDialogContentProps) {
  return (
    <DialogContent
      data-variant="scale-from-trigger"
      animation={scaleFromTriggerAnimation}
      {...props}
    />
  );
}
