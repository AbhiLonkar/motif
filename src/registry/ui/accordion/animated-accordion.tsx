import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Collapsible } from "@/lib/collapsible";
import { duration, ease, spring } from "@/lib/motion";
import {
  AccordionTrigger,
  useAccordionContent,
  useAccordionItem,
  type AccordionContentProps,
  type AccordionTriggerProps,
} from "./accordion";

/** Stagger between content children. */
const STAGGER = duration.fast / 3;
const RISE = 6;

/** Trigger whose chevron rotates with a spring (instant with reduced motion). */
export function AnimatedAccordionTrigger(props: Omit<AccordionTriggerProps, "icon">) {
  const item = useAccordionItem("AnimatedAccordionTrigger");
  const reduceMotion = useReducedMotionConfig();
  return (
    <AccordionTrigger
      {...props}
      icon={
        <motion.span
          aria-hidden
          data-slot="animated-accordion-chevron"
          className="inline-flex shrink-0 text-muted-foreground"
          animate={{ rotate: item.open ? 180 : 0 }}
          transition={reduceMotion ? { duration: 0 } : spring.bouncy}
        >
          <ChevronDown className="size-4" />
        </motion.span>
      }
    />
  );
}

/**
 * Panel whose direct children fade / rise in one after another when it opens (transform +
 * opacity). Closing is a single collapse. Reduced motion: no stagger, instant.
 */
export function AnimatedAccordionContent({
  unmountOnClose = false,
  innerClassName,
  className,
  children,
  ...props
}: AccordionContentProps) {
  const content = useAccordionContent();
  const reduceMotion = useReducedMotionConfig();
  const open = content.item.open;
  const items = React.Children.toArray(children);

  return (
    <Collapsible
      data-slot="accordion-content"
      {...content.props}
      unmountOnClose={unmountOnClose}
      className={cn("text-sm", className)}
      {...props}
    >
      <div
        data-slot="accordion-content-inner"
        className={cn("flex flex-col gap-2 pb-4", innerClassName)}
      >
        {items.map((child, index) =>
          reduceMotion ? (
            <div key={index}>{child}</div>
          ) : (
            <motion.div
              key={index}
              data-slot="animated-accordion-item"
              initial={false}
              animate={open ? { opacity: 1, y: 0 } : { opacity: 0, y: -RISE }}
              transition={{
                duration: duration.base,
                ease: ease.out,
                delay: open ? index * STAGGER : 0,
              }}
            >
              {child}
            </motion.div>
          ),
        )}
      </div>
    </Collapsible>
  );
}
