import { duration, ease } from "@/lib/motion";
import { DialogContent, type DialogAnimationContext, type DialogContentProps } from "./dialog";

/** Slides up from below and fades in; reduced motion = fade. */
export function slideUpAnimation({ reduced }: DialogAnimationContext) {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: duration.fast },
    };
  }
  return {
    initial: { opacity: 0, y: 48 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: 24 },
    transition: { duration: duration.slow, ease: ease.out },
  };
}

export type SlideUpDialogContentProps = Omit<DialogContentProps, "animation">;

/** DialogContent that slides up from below the viewport centre. */
export function SlideUpDialogContent(props: SlideUpDialogContentProps) {
  return <DialogContent data-variant="slide-up" animation={slideUpAnimation} {...props} />;
}
