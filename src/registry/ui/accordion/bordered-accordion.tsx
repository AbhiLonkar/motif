import * as React from "react";
import { cn } from "@/lib/utils";
import {
  Accordion,
  AccordionItem,
  type AccordionItemProps,
  type AccordionProps,
} from "./accordion";

/** Accordion with spaced, card-style items. */
export function BorderedAccordion({ className, ...props }: AccordionProps) {
  return <Accordion className={cn("gap-2", className)} {...(props as AccordionProps)} />;
}

/**
 * Card-style item (rounded border, card surface, shadow while open). Use inside
 * BorderedAccordion or any Accordion.
 */
export function BorderedAccordionItem({ className, ...props }: AccordionItemProps) {
  return (
    <AccordionItem
      className={cn(
        "rounded-lg border border-border bg-card px-4 text-card-foreground transition-shadow duration-motion-base data-[state=open]:shadow-sm",
        className,
      )}
      {...props}
    />
  );
}
