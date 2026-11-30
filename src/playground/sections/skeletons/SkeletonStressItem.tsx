import type { CSSProperties } from "react";
import { SkeletonListItem, type SkeletonAnimation } from "@/registry/ui/skeleton";

const STRESS_ANIMATIONS: readonly SkeletonAnimation[] = ["pulse", "shimmer", "wave"];

/**
 * One skeleton preset for the stress-test section (rendered ~200 times). Cycles pulse /
 * shimmer (synced) / wave so every animation path runs; all of them share the single
 * de-duplicated keyframe <style> and no per-element JS animation.
 */
export function SkeletonStressItem({ index }: { index: number }) {
  const animation = STRESS_ANIMATIONS[index % STRESS_ANIMATIONS.length] ?? "pulse";
  return (
    <SkeletonListItem
      animation={animation}
      sync={animation === "shimmer"}
      lines={1 + (index % 2)}
      avatarSize="sm"
      className="py-1.5"
      style={{ "--skeleton-index-offset": index % 6 } as CSSProperties}
    />
  );
}
