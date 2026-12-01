import * as React from "react";
import { cn } from "@/lib/utils";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  type AccordionHeadingLevel,
} from "./accordion";

export interface FaqItem {
  question: string;
  answer: React.ReactNode;
  /** Plain-text answer for JSON-LD. Default: `answer` when it is a string. */
  answerText?: string;
  /** Item value / deep-link id. Default: a slug of the question. */
  value?: string;
}

export type FaqAccordionProps = Omit<React.ComponentProps<"div">, "defaultValue"> & {
  items: readonly FaqItem[];
  /** Emit FAQPage JSON-LD (schema.org) for search engines. Default false. */
  jsonLd?: boolean;
  /** Allow several answers open at once. Default false (one at a time, collapsible). */
  multiple?: boolean;
  headingLevel?: AccordionHeadingLevel;
  /** Open the item whose value matches location.hash on mount. */
  deepLink?: boolean;
};

export function slugify(text: string) {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 64) || "question"
  );
}

/** JSON for a <script>: escape "<" so answer text can never close the script tag. */
function safeJson(value: unknown) {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/**
 * FAQ preset: renders an accordion from an array of `{ question, answer }` and can emit
 * FAQPage JSON-LD. Only items with a plain-text answer (string `answer` or `answerText`) are
 * included in the structured data.
 */
export function FaqAccordion({
  items,
  jsonLd = false,
  multiple = false,
  headingLevel = 3,
  deepLink = false,
  className,
  ...props
}: FaqAccordionProps) {
  const entries = items.map((item, index) => ({
    ...item,
    value: item.value ?? `${slugify(item.question)}-${index + 1}`,
  }));

  const structured = jsonLd
    ? {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: entries.flatMap((item) => {
          const text = item.answerText ?? (typeof item.answer === "string" ? item.answer : null);
          return text
            ? [
                {
                  "@type": "Question",
                  name: item.question,
                  acceptedAnswer: { "@type": "Answer", text },
                },
              ]
            : [];
        }),
      }
    : null;

  const body = entries.map((item) => (
    <AccordionItem key={item.value} value={item.value}>
      <AccordionTrigger>{item.question}</AccordionTrigger>
      <AccordionContent className="text-muted-foreground">{item.answer}</AccordionContent>
    </AccordionItem>
  ));

  return (
    <div data-slot="faq-accordion" className={cn("w-full", className)} {...props}>
      {multiple ? (
        <Accordion type="multiple" headingLevel={headingLevel} deepLink={deepLink}>
          {body}
        </Accordion>
      ) : (
        <Accordion type="single" collapsible headingLevel={headingLevel} deepLink={deepLink}>
          {body}
        </Accordion>
      )}
      {structured && (
        <script
          type="application/ld+json"
          data-slot="faq-accordion-jsonld"
          dangerouslySetInnerHTML={{ __html: safeJson(structured) }}
        />
      )}
    </div>
  );
}
