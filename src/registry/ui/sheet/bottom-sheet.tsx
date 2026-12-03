import { SheetContent, type SheetContentProps } from "./sheet";

export type BottomSheetContentProps = Omit<SheetContentProps, "side">;

const DEFAULT_SNAP_POINTS: readonly number[] = [0.25, 0.5, 0.9];

/**
 * A mobile bottom sheet with snap points (default 25% / 50% / 90% of the viewport, opening at
 * 50%). Drag the handle, the header, or the content while it is scrolled to the top; a flick
 * moves between points, dragging below the lowest one dismisses. The handle is a keyboard
 * slider (↑ / ↓, Home / End) announcing the height ("Half height").
 */
export function BottomSheetContent({
  snapPoints = DEFAULT_SNAP_POINTS,
  defaultSnapPoint = 0.5,
  ...props
}: BottomSheetContentProps) {
  return (
    <SheetContent
      side="bottom"
      snapPoints={snapPoints}
      defaultSnapPoint={defaultSnapPoint}
      {...props}
    />
  );
}
