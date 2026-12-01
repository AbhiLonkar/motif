import * as React from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  accordionTriggerClassName,
  useAccordionTrigger,
  type AccordionHeadingLevel,
} from "./accordion";

export type StepStatus = "upcoming" | "current" | "complete" | "error";

export interface StepperStep {
  value: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  status?: StepStatus;
  disabled?: boolean;
  content: React.ReactNode;
}

export type StepperAccordionProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  steps: readonly StepperStep[];
  /** Controlled open step (one at a time). */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  headingLevel?: AccordionHeadingLevel;
  /** Screen-reader status words. */
  statusLabels?: Partial<Record<StepStatus, string>>;
};

const DEFAULT_STATUS: Record<StepStatus, string> = {
  upcoming: "not started",
  current: "in progress",
  complete: "complete",
  error: "has errors",
};

/**
 * Numbered, stepper-style accordion: one step open at a time (collapsible). Each step shows a
 * number or a status icon; status is announced ("Step 2 of 4, complete") and the current step
 * has `aria-current="step"`.
 */
export function StepperAccordion({
  steps,
  value,
  defaultValue,
  onValueChange,
  headingLevel = 3,
  statusLabels,
  className,
  ...props
}: StepperAccordionProps) {
  const labels = { ...DEFAULT_STATUS, ...statusLabels };
  return (
    <div data-slot="stepper-accordion" className={cn("w-full", className)} {...props}>
      <Accordion
        type="single"
        collapsible
        headingLevel={headingLevel}
        value={value}
        defaultValue={defaultValue}
        onValueChange={onValueChange}
      >
        {steps.map((step, index) => (
          <AccordionItem
            key={step.value}
            value={step.value}
            disabled={step.disabled}
            className="relative border-none ps-12 before:absolute before:start-[calc(1rem-0.5px)] before:top-12 before:bottom-0 before:w-px before:bg-border last:before:hidden"
          >
            <StepTrigger
              step={step}
              number={index + 1}
              total={steps.length}
              statusLabel={labels[step.status ?? "upcoming"]}
            />
            <AccordionContent innerClassName="pb-6 text-muted-foreground">
              {step.content}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}

function StepTrigger({
  step,
  number,
  total,
  statusLabel,
}: {
  step: StepperStep;
  number: number;
  total: number;
  statusLabel: string;
}) {
  const trigger = useAccordionTrigger();
  const { Heading } = trigger;
  const status = step.status ?? "upcoming";
  return (
    <Heading data-slot="accordion-heading" className="flex">
      <button
        data-slot="accordion-trigger"
        data-status={status}
        {...trigger.props}
        aria-current={status === "current" ? "step" : undefined}
        className={cn(accordionTriggerClassName, "items-start hover:no-underline")}
      >
        <span
          aria-hidden
          data-slot="stepper-accordion-marker"
          className={cn(
            "absolute start-0 top-3 inline-flex size-8 items-center justify-center rounded-full border text-sm font-semibold tabular-nums [&_svg]:size-4",
            status === "complete" && "border-success bg-success text-success-foreground",
            status === "error" && "border-destructive bg-destructive text-destructive-foreground",
            status === "current" && "border-primary bg-primary text-primary-foreground",
            status === "upcoming" && "border-border bg-background text-muted-foreground",
          )}
        >
          {status === "complete" ? <Check /> : status === "error" ? <X /> : number}
        </span>
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-sm font-medium">{step.title}</span>
          {step.description && (
            <span className="text-sm font-normal text-muted-foreground">{step.description}</span>
          )}
        </span>
        <span className="sr-only">{`, step ${number} of ${total}, ${statusLabel}`}</span>
      </button>
    </Heading>
  );
}
