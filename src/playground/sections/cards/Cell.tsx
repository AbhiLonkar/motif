import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Labelled cell for card grids in the playground. */
export function Cell({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <figure className={cn("flex min-w-0 flex-col gap-2", className)}>
      <figcaption className="font-mono text-[11px] text-muted-foreground">{label}</figcaption>
      {children}
    </figure>
  );
}
