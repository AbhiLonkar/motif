import { cn } from "@/lib/utils";
import { LoaderStatus, type LoaderProps, type SlotClassNames } from "./loader";

export type BarsLoaderSlot = "bar";

export type BarsLoaderProps = LoaderProps & {
  /** Class name for each of the four bars. */
  classNames?: SlotClassNames<BarsLoaderSlot>;
};

const EQUALIZE =
  "animate-[motif-loader-bars_var(--loader-speed,1s)_var(--motion-ease-in-out,ease-in-out)_infinite]";

/** Out-of-order delays (in cycles) so the bars read as an equalizer rather than a wave. */
const BAR_DELAYS = ["-0.45", "-0.15", "-0.6", "-0.3"] as const;

/**
 * Four equalizer bars growing and shrinking vertically (`scaleY`). Reduced motion: the bars
 * keep their full height and fade in turn.
 *
 * CSS variables: `--loader-size` (height; bar width and gap scale with it), `--loader-speed`.
 */
export function BarsLoader({ className, classNames, ...props }: BarsLoaderProps) {
  return (
    <LoaderStatus
      variant="bars"
      className={cn("h-(--loader-size) gap-[calc(var(--loader-size)/10)]", className)}
      {...props}
    >
      {BAR_DELAYS.map((delay) => (
        <span
          key={delay}
          aria-hidden
          data-slot="bars-loader-bar"
          data-loader-anim=""
          className={cn(
            "h-full w-[calc(var(--loader-size)/7)] origin-center rounded-full bg-current",
            EQUALIZE,
            classNames?.bar,
          )}
          style={{ animationDelay: `calc(var(--loader-speed, 1s) * ${delay})` }}
        />
      ))}
    </LoaderStatus>
  );
}
