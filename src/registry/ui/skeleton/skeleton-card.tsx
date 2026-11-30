import type * as React from "react";
import { cn } from "@/lib/utils";
import {
  Skeleton,
  SkeletonAvatar,
  SkeletonText,
  resolveSkeletonCount,
  type SkeletonAnimation,
} from "./skeleton";

export type SkeletonCardProps = Omit<React.ComponentProps<"div">, "children"> & {
  animation?: SkeletonAnimation;
  sync?: boolean;
  /** Full-bleed media block on top (`--card-media-ratio`, default 16/9). Default true. */
  media?: boolean;
  /** Avatar beside the title. Default false. */
  avatar?: boolean;
  /** Body text lines, 0–6. Default 2. */
  lines?: number;
  /** Footer with two button placeholders. Default true. */
  footer?: boolean;
  /**
   * No card surface (border, background, vertical padding): use it inside a real Card, e.g.
   * `<Card loading skeleton={<SkeletonCard bare />}>`. Default false.
   */
  bare?: boolean;
};

const DEFAULT_LINES = 2;
const MAX_LINES = 6;

// Same spacing variables as Card, read with Card's defaults, so it lines up inside or next to one.
const PAD = "px-[var(--card-padding,1.5rem)]";

/** Wave mode: shift a group's place in the sequence (media 0, title 1, description 2, …). */
function offset(step: number) {
  return { "--skeleton-index-offset": step } as React.CSSProperties;
}

/**
 * Placeholder matching the Card layout: media, header (title + description, optional avatar),
 * body text and a footer. Text rows use real line heights (`text-lg leading-snug` title,
 * `text-sm` description and body), so the skeleton is as tall as the card it stands in for.
 * Decorative (`aria-hidden`); announce loading from a `<Skeleton loading>` wrapper.
 *
 * Reads Card's CSS variables: `--card-padding`, `--card-gap`, `--card-media-ratio`.
 */
export function SkeletonCard({
  animation,
  sync,
  media = true,
  avatar = false,
  lines = DEFAULT_LINES,
  footer = true,
  bare = false,
  className,
  ...props
}: SkeletonCardProps) {
  const count = resolveSkeletonCount(lines, 0, MAX_LINES, DEFAULT_LINES);
  const shared = { animation, sync };

  return (
    <div
      aria-hidden
      data-slot="skeleton-card"
      className={cn(
        "flex w-full max-w-full min-w-0 flex-col gap-[var(--card-gap,1.5rem)]",
        !bare &&
          "overflow-hidden rounded-xl border border-border bg-card py-[var(--card-padding,1.5rem)] shadow-xs",
        className,
      )}
      {...props}
    >
      {media && (
        <Skeleton
          {...shared}
          data-slot="skeleton-card-media"
          className="-mt-[var(--card-padding,1.5rem)] aspect-[var(--card-media-ratio,16/9)] w-full rounded-none"
        />
      )}
      <div data-slot="skeleton-card-header" className={cn("flex min-w-0 items-center gap-3", PAD)}>
        {avatar && <SkeletonAvatar {...shared} size="md" />}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <SkeletonText
            {...shared}
            lines={1}
            className="w-2/3 text-lg leading-snug"
            style={offset(1)}
          />
          <SkeletonText {...shared} lines={1} className="w-1/2 text-sm" style={offset(2)} />
        </div>
      </div>
      {count > 0 && (
        <SkeletonText
          {...shared}
          lines={count}
          data-slot="skeleton-card-content"
          className={cn("text-sm", PAD)}
          style={offset(3)}
        />
      )}
      {footer && (
        <div
          data-slot="skeleton-card-footer"
          className={cn("flex min-w-0 gap-2", PAD)}
          style={offset(3 + count)}
        >
          <Skeleton {...shared} className="h-8 w-20" />
          <Skeleton {...shared} className="h-8 w-16" />
        </div>
      )}
    </div>
  );
}
