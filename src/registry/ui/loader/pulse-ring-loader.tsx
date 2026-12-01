import { cn } from "@/lib/utils";
import { LoaderStatus, type LoaderProps, type SlotClassNames } from "./loader";

export type PulseRingLoaderSlot = "ring" | "dot";

export type PulseRingLoaderProps = LoaderProps & {
  /** Class names for each expanding `ring` and the centre `dot`. */
  classNames?: SlotClassNames<PulseRingLoaderSlot>;
};

const PING =
  "animate-[motif-loader-ping_calc(var(--loader-speed,1s)*1.6)_var(--motion-ease-out,ease-out)_infinite]";

/** Second ring runs half a cycle behind the first. */
const RING_DELAYS = ["0", "-0.8"] as const;

/**
 * Radar-style pulse: two rings expand from a centre dot and fade out (scale + opacity).
 * Reduced motion: the rings stay put and fade in and out slowly.
 *
 * CSS variables: `--loader-size` (outer diameter), `--loader-speed`.
 */
export function PulseRingLoader({ className, classNames, ...props }: PulseRingLoaderProps) {
  return (
    <LoaderStatus variant="pulse-ring" className={cn("size-(--loader-size)", className)} {...props}>
      {RING_DELAYS.map((delay) => (
        <span
          key={delay}
          aria-hidden
          data-slot="pulse-ring-loader-ring"
          data-loader-anim=""
          className={cn(
            "absolute inset-0 rounded-full border-[length:max(1.5px,calc(var(--loader-size)/14))] border-current",
            PING,
            classNames?.ring,
          )}
          style={{ animationDelay: `calc(var(--loader-speed, 1s) * ${delay})` }}
        />
      ))}
      <span
        aria-hidden
        data-slot="pulse-ring-loader-dot"
        className={cn("absolute inset-[34%] rounded-full bg-current", classNames?.dot)}
      />
    </LoaderStatus>
  );
}
