import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { accordionTriggerClassName, useAccordionTrigger, type SlotClassNames } from "./accordion";

export type IconAccordionTriggerProps = Omit<
  React.ComponentProps<"button">,
  "children" | "title"
> & {
  icon: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  classNames?: SlotClassNames<"heading" | "icon" | "title" | "description" | "chevron">;
};

/**
 * Trigger with a leading icon, a title and a description. The button's accessible name is the
 * title; the description is attached with aria-describedby (not read as part of the name).
 */
export function IconAccordionTrigger({
  icon,
  title,
  description,
  classNames,
  className,
  onClick,
  ...props
}: IconAccordionTriggerProps) {
  const trigger = useAccordionTrigger();
  const { Heading } = trigger;
  const titleId = `${trigger.item.triggerId}-title`;
  const descriptionId = `${trigger.item.triggerId}-description`;
  return (
    <Heading data-slot="accordion-heading" className={cn("flex", classNames?.heading)}>
      <button
        data-slot="accordion-trigger"
        {...trigger.props}
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        {...props}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) trigger.props.onClick();
        }}
        className={cn(accordionTriggerClassName, "items-start hover:no-underline", className)}
      >
        <span className="flex min-w-0 items-start gap-3">
          <span
            aria-hidden
            data-slot="icon-accordion-icon"
            className={cn(
              "mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground [&_svg]:size-4",
              classNames?.icon,
            )}
          >
            {icon}
          </span>
          <span className="flex min-w-0 flex-col gap-0.5">
            <span id={titleId} className={cn("text-sm font-medium", classNames?.title)}>
              {title}
            </span>
            {description && (
              <span
                id={descriptionId}
                className={cn("text-sm font-normal text-muted-foreground", classNames?.description)}
              >
                {description}
              </span>
            )}
          </span>
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            "mt-1.5 size-4 shrink-0 text-muted-foreground transition-transform duration-motion-base group-data-[state=open]:rotate-180 motion-reduce:transition-none",
            classNames?.chevron,
          )}
        />
      </button>
    </Heading>
  );
}
