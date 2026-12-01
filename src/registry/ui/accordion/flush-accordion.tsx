import * as React from "react";
import { cn } from "@/lib/utils";
import { AccordionTrigger, type AccordionTriggerProps } from "./accordion";

/**
 * Minimal trigger with a plus that morphs into a minus when open (the vertical bar rotates
 * and fades; transform / opacity only, instant with reduced motion). Pair with an
 * `AccordionItem` (its default bottom border is the only chrome).
 *
 * CSS variable: `--accordion-icon-size` (default 0.875rem).
 */
export function FlushAccordionTrigger({
  className,
  ...props
}: Omit<AccordionTriggerProps, "icon">) {
  return (
    <AccordionTrigger
      className={cn(
        "py-5 text-base [--accordion-icon-size:0.875rem] hover:no-underline",
        className,
      )}
      icon={
        <span
          aria-hidden
          data-slot="flush-accordion-icon"
          className="relative size-(--accordion-icon-size) shrink-0 text-muted-foreground"
        >
          <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-current" />
          <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-current transition-[rotate,opacity] duration-motion-base ease-motion-out group-data-[state=open]:rotate-90 group-data-[state=open]:opacity-0 motion-reduce:transition-none" />
        </span>
      }
      {...props}
    />
  );
}
