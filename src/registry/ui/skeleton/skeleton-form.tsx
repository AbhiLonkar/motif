import type * as React from "react";
import { cn } from "@/lib/utils";
import { Skeleton, SkeletonText, resolveSkeletonCount, type SkeletonAnimation } from "./skeleton";

export type SkeletonFormProps = Omit<React.ComponentProps<"div">, "children"> & {
  animation?: SkeletonAnimation;
  sync?: boolean;
  /** Label + input pairs, 1–12. Default 3. */
  fields?: number;
  /** Submit button placeholder. Default true. */
  submit?: boolean;
};

const DEFAULT_FIELDS = 3;
const MAX_FIELDS = 12;
const LABEL_WIDTHS = ["w-24", "w-32", "w-20", "w-28"] as const;

function offset(step: number) {
  return { "--skeleton-index-offset": step } as React.CSSProperties;
}

/**
 * Placeholder for a stacked form: `text-sm` labels over `h-10` inputs, then a submit button.
 * Decorative (`aria-hidden`).
 */
export function SkeletonForm({
  animation,
  sync,
  fields = DEFAULT_FIELDS,
  submit = true,
  className,
  ...props
}: SkeletonFormProps) {
  const count = resolveSkeletonCount(fields, 1, MAX_FIELDS, DEFAULT_FIELDS);
  const shared = { animation, sync };

  return (
    <div
      aria-hidden
      data-slot="skeleton-form"
      className={cn("flex w-full min-w-0 flex-col gap-5", className)}
      {...props}
    >
      {Array.from({ length: count }, (_, i) => (
        <div
          key={i}
          data-slot="skeleton-form-field"
          className="flex min-w-0 flex-col gap-2"
          style={offset(i * 2)}
        >
          <SkeletonText
            {...shared}
            lines={1}
            className={cn("max-w-full text-sm", LABEL_WIDTHS[i % LABEL_WIDTHS.length])}
          />
          <Skeleton
            {...shared}
            className="h-10 w-full"
            style={{ "--skeleton-index": 1 } as React.CSSProperties}
          />
        </div>
      ))}
      {submit && <Skeleton {...shared} className="h-10 w-28" style={offset(count * 2)} />}
    </div>
  );
}
