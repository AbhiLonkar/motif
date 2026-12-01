import { cn } from "@/lib/utils";
import { LoaderStatus, type LoaderProps, type SlotClassNames } from "./loader";

export type DotsLoaderSlot = "dot";

export type DotsLoaderProps = LoaderProps & {
  /** Class name for each of the three dots. */
  classNames?: SlotClassNames<DotsLoaderSlot>;
};

const BOUNCE =
  "animate-[motif-loader-bounce_calc(var(--loader-speed,1s)*1.2)_var(--motion-ease-in-out,ease-in-out)_infinite]";

/** Negative delays: every dot is already mid-cycle on mount, staggered by 0.16 cycles. */
const DOT_DELAYS = ["-0.32", "-0.16", "0"] as const;

/**
 * Three dots bouncing in sequence (they also brighten at the top). Reduced motion: the dots
 * stay in place and fade in sequence.
 *
 * CSS variables: `--loader-size` (height; each dot is a quarter of it), `--loader-speed`.
 */
export function DotsLoader({ className, classNames, ...props }: DotsLoaderProps) {
  return (
    <LoaderStatus
      variant="dots"
      className={cn("h-(--loader-size) gap-[calc(var(--loader-size)/6)]", className)}
      {...props}
    >
      {DOT_DELAYS.map((delay) => (
        <span
          key={delay}
          aria-hidden
          data-slot="dots-loader-dot"
          data-loader-anim=""
          className={cn(
            "size-[calc(var(--loader-size)/4)] rounded-full bg-current",
            BOUNCE,
            classNames?.dot,
          )}
          style={{ animationDelay: `calc(var(--loader-speed, 1s) * ${delay})` }}
        />
      ))}
    </LoaderStatus>
  );
}
