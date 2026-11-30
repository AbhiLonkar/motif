import { cn } from "@/lib/utils";
import { LoaderStatus, type LoaderProps, type SlotClassNames } from "./loader";

export type SpinnerLoaderSlot = "track" | "arc";

export type SpinnerLoaderProps = LoaderProps & {
  /** Class names for the faint full `track` ring and the spinning `arc`. */
  classNames?: SlotClassNames<SpinnerLoaderSlot>;
};

/** One turn every 0.8 cycles of `--loader-speed`. */
const SPIN = "animate-[motif-loader-spin_calc(var(--loader-speed,1s)*0.8)_linear_infinite]";

/**
 * Classic ring spinner: a faint track with a quarter arc spinning on top. Reduced motion: the
 * arc stops and the ring fades in and out slowly.
 *
 * CSS variables: `--loader-size` (diameter), `--loader-speed` (cycle),
 * `--loader-thickness` (ring width, default a tenth of the size, at least 2px).
 */
export function SpinnerLoader({ className, classNames, ...props }: SpinnerLoaderProps) {
  return (
    <LoaderStatus
      variant="spinner"
      className={cn(
        "size-(--loader-size) [--loader-thickness:max(2px,calc(var(--loader-size)/10))]",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        data-slot="spinner-loader-track"
        className={cn(
          "absolute inset-0 rounded-full border-(length:--loader-thickness) border-current opacity-20",
          classNames?.track,
        )}
      />
      <span
        aria-hidden
        data-slot="spinner-loader-arc"
        data-loader-anim=""
        className={cn(
          "absolute inset-0 rounded-full border-(length:--loader-thickness) border-transparent border-t-current",
          SPIN,
          classNames?.arc,
        )}
      />
    </LoaderStatus>
  );
}
