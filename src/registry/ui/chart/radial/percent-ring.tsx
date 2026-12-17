import { RadialProgress, type RadialProgressProps } from "./radial";

export type PercentRingProps = Omit<RadialProgressProps, "min" | "max" | "showValue"> & {
  /** Percent, 0–100 (clamped). Non-finite → indeterminate (or "No data" with `semantics="meter"`). */
  value: number | null | undefined;
};

/**
 * The simple percent ring: a RadialProgress over 0–100 with the percentage in the centre
 * ("42%", locale numerals). `role="progressbar"` unless `semantics="meter"`.
 */
export function PercentRing({ size = "lg", ...props }: PercentRingProps) {
  return <RadialProgress min={0} max={100} showValue size={size} {...props} />;
}
