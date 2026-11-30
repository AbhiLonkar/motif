import type * as React from "react";
import { cn } from "@/lib/utils";
import {
  Skeleton,
  SkeletonAvatar,
  SkeletonText,
  resolveSkeletonCount,
  type SkeletonAnimation,
  type SkeletonAvatarShape,
  type SkeletonAvatarSize,
} from "./skeleton";

export type SkeletonListItemProps = Omit<React.ComponentProps<"div">, "children"> & {
  animation?: SkeletonAnimation;
  sync?: boolean;
  /** Leading avatar. Default true. */
  avatar?: boolean;
  /** Avatar size (Avatar scale). Default `"md"`. */
  avatarSize?: SkeletonAvatarSize;
  /** Avatar shape. Default `"circle"`. */
  avatarShape?: SkeletonAvatarShape;
  /** Text lines: a `text-sm` title plus `text-xs` secondary lines, 1–3. Default 2. */
  lines?: number;
  /** Trailing button placeholder. Default false. */
  action?: boolean;
};

const DEFAULT_LINES = 2;
const MAX_LINES = 3;
const SECONDARY_WIDTHS = ["w-1/4 min-w-16", "w-1/3 min-w-20"] as const;

/** Wave mode: shift a group's place in the sequence (avatar 0, title 1, …). */
function offset(step: number) {
  return { "--skeleton-index-offset": step } as React.CSSProperties;
}

/**
 * Placeholder for a list row: avatar, a title line and secondary lines, optional trailing action.
 * Decorative (`aria-hidden`). Wrap it in your own `<li>` inside lists.
 */
export function SkeletonListItem({
  animation,
  sync,
  avatar = true,
  avatarSize = "md",
  avatarShape = "circle",
  lines = DEFAULT_LINES,
  action = false,
  className,
  ...props
}: SkeletonListItemProps) {
  const count = resolveSkeletonCount(lines, 1, MAX_LINES, DEFAULT_LINES);
  const shared = { animation, sync };

  return (
    <div
      aria-hidden
      data-slot="skeleton-list-item"
      className={cn("flex w-full min-w-0 items-center gap-3 py-2.5", className)}
      {...props}
    >
      {avatar && <SkeletonAvatar {...shared} size={avatarSize} shape={avatarShape} />}
      <div className="flex min-w-0 flex-1 flex-col">
        <SkeletonText
          {...shared}
          lines={1}
          className="w-2/5 max-w-48 min-w-24 text-sm"
          style={offset(1)}
        />
        {Array.from({ length: count - 1 }, (_, i) => (
          <SkeletonText
            key={i}
            {...shared}
            lines={1}
            className={cn("text-xs", SECONDARY_WIDTHS[i % SECONDARY_WIDTHS.length])}
            style={offset(2 + i)}
          />
        ))}
      </div>
      {action && <Skeleton {...shared} className="h-8 w-16" style={offset(count + 1)} />}
    </div>
  );
}
