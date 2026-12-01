import {
  BarsLoader,
  CircularProgress,
  DotsLoader,
  OrbitLoader,
  ProgressBar,
  PulseRingLoader,
  SpinnerLoader,
} from "@/registry/ui/loader";

const VARIANT_COUNT = 7;

/**
 * One loader for the stress test, cycling through the CSS-animated variants by index
 * (render 50+ of these to check that the page keeps one keyframes tag and stays smooth).
 */
export function LoaderStressItem({ index }: { index: number }) {
  const safe = Number.isFinite(index) ? Math.abs(Math.trunc(index)) : 0;
  const label = `Loading item ${safe + 1}`;
  switch (safe % VARIANT_COUNT) {
    case 0:
      return <SpinnerLoader label={label} />;
    case 1:
      return <DotsLoader label={label} />;
    case 2:
      return <BarsLoader label={label} />;
    case 3:
      return <OrbitLoader label={label} />;
    case 4:
      return <PulseRingLoader label={label} />;
    case 5:
      return <ProgressBar label={label} className="w-16" />;
    default:
      return <CircularProgress label={label} size="sm" />;
  }
}
