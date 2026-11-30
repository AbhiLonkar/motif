import { cn } from "@/lib/utils";
import { LoaderStatus, type LoaderProps, type SlotClassNames } from "./loader";

export type OrbitLoaderSlot = "track" | "orbit" | "dot";

export type OrbitLoaderProps = LoaderProps & {
  /** Class names for the faint `track`, each rotating `orbit` layer and each `dot`. */
  classNames?: SlotClassNames<OrbitLoaderSlot>;
};

const ORBIT = "animate-[motif-loader-spin_calc(var(--loader-speed,1s)*1.2)_linear_infinite]";
const ORBIT_REVERSE =
  "animate-[motif-loader-spin_calc(var(--loader-speed,1s)*1.2)_linear_infinite_reverse]";

/**
 * Two dots circling a faint track: a large one on the outer ring and a smaller one on an inner
 * ring, travelling the other way. Only the layers rotate (transform). Reduced motion: the
 * layers stop and the dots fade in and out.
 *
 * CSS variables: `--loader-size` (diameter), `--loader-speed`.
 */
export function OrbitLoader({ className, classNames, ...props }: OrbitLoaderProps) {
  const dot = (extra: string) => (
    <span
      data-slot="orbit-loader-dot"
      className={cn(
        "absolute inset-x-0 top-0 mx-auto -translate-y-1/2 rounded-full bg-current",
        extra,
        classNames?.dot,
      )}
    />
  );

  return (
    <LoaderStatus variant="orbit" className={cn("size-(--loader-size)", className)} {...props}>
      <span
        aria-hidden
        data-slot="orbit-loader-track"
        className={cn(
          "absolute inset-[12%] rounded-full border border-current opacity-20",
          classNames?.track,
        )}
      />
      <span
        aria-hidden
        data-slot="orbit-loader-orbit"
        data-loader-anim=""
        className={cn("absolute inset-[12%]", ORBIT, classNames?.orbit)}
      >
        {dot("size-[calc(var(--loader-size)/4)]")}
      </span>
      <span
        aria-hidden
        data-slot="orbit-loader-orbit"
        data-loader-anim=""
        className={cn("absolute inset-[32%]", ORBIT_REVERSE, classNames?.orbit)}
      >
        {dot("size-[calc(var(--loader-size)/7)] opacity-70")}
      </span>
    </LoaderStatus>
  );
}
