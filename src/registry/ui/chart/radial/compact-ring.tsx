import { RadialProgress, type RadialProgressProps } from "./radial";

export type CompactRingProps = Omit<RadialProgressProps, "labelPosition" | "size">;

/**
 * A small ring with its value beside it, for table cells and dense lists: 1.25rem, a thick
 * ring, the label at the inline end, and no mount animation (a virtualized table mounts rows
 * as you scroll, and every row springing in would be noise). Not focusable; the value is the
 * ring's `aria-valuetext`.
 */
export function CompactRing({ showValue = true, thickness = 16, animateOnMount = false, className, ...props }: CompactRingProps) {
  return (
    <RadialProgress
      size="xs"
      labelPosition="end"
      showValue={showValue}
      thickness={thickness}
      animateOnMount={animateOnMount}
      className={className}
      {...props}
    />
  );
}
