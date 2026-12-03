import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { DialogContent, type DialogAnimationContext, type DialogContentProps } from "./dialog";

/** Slides in from the inline-end edge (left in RTL); reduced motion = fade. */
export function sidePanelAnimation({ reduced, origin }: DialogAnimationContext) {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: duration.fast },
    };
  }
  const from = origin?.dir === "rtl" ? "-100%" : "100%";
  return {
    initial: { x: from },
    animate: { x: 0 },
    exit: { x: from },
    transition: { duration: duration.slow, ease: ease.out },
  };
}

export type SidePanelDialogContentProps = Omit<DialogContentProps, "animation" | "mobile">;

/**
 * A large dialog docked to the inline-end edge at full height (a modal side panel for detail
 * views and long forms). `size` sets its width. On phones it fills the screen.
 */
export function SidePanelDialogContent({
  className,
  classNames,
  size = "lg",
  ...props
}: SidePanelDialogContentProps) {
  return (
    <DialogContent
      data-variant="side-panel"
      animation={sidePanelAnimation}
      size={size}
      classNames={{
        ...classNames,
        positioner: cn("items-stretch justify-end p-0", classNames?.positioner),
      }}
      className={cn(
        "h-(--visual-viewport-height,100dvh) max-h-none rounded-none border-y-0 border-e-0 max-sm:max-w-none",
        className,
      )}
      {...props}
    />
  );
}
