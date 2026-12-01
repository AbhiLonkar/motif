import { useState } from "react";
import { Cloud, Lock, Zap } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  AnimatedAccordionContent,
  AnimatedAccordionTrigger,
  BorderedAccordion,
  BorderedAccordionItem,
  FaqAccordion,
  FlushAccordionTrigger,
  IconAccordionTrigger,
  StepperAccordion,
  accordionMeta,
  type AccordionHeadingLevel,
  type StepStatus,
} from "@/registry/ui/accordion";
import { Button } from "@/registry/ui/button";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { SectionHeader } from "./SectionHeader";

function variantMeta(name: string): RegistryVariant {
  const found = accordionMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`accordion meta has no variant "${name}"`);
  return found;
}

type Mode = "single" | "multiple";
const modeOptions: readonly SegmentedOption<Mode>[] = [
  { value: "single", label: "single" },
  { value: "multiple", label: "multiple" },
];
type Level = "2" | "3" | "4";
const levelOptions: readonly SegmentedOption<Level>[] = [
  { value: "2", label: "h2" },
  { value: "3", label: "h3" },
  { value: "4", label: "h4" },
];

const QA = [
  ["Is it accessible?", "Yes. It follows the WAI-ARIA APG Accordion pattern."],
  ["Is it animated?", "Yes, with a grid-rows transition that handles any content height."],
  ["Can I nest them?", "Yes; nested accordions are independent."],
] as const;

function BaseDemo() {
  const meta = variantMeta("default");
  const [mode, setMode] = useState<Mode>("single");
  const [collapsible, setCollapsible] = useState(true);
  const [level, setLevel] = useState<Level>("3");
  const [disabled, setDisabled] = useState(false);
  const items = QA.map(([q, a], i) => (
    <AccordionItem key={q} value={`q${i}`} disabled={i === 2 && disabled}>
      <AccordionTrigger>{q}</AccordionTrigger>
      <AccordionContent className="text-muted-foreground">{a}</AccordionContent>
    </AccordionItem>
  ));
  const headingLevel = Number(level) as AccordionHeadingLevel;
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="type" value={mode} options={modeOptions} onChange={setMode} />
          {mode === "single" && (
            <Switch label="collapsible" checked={collapsible} onChange={setCollapsible} />
          )}
          <Segmented label="Heading" value={level} options={levelOptions} onChange={setLevel} />
          <Switch label="Disable item 3" checked={disabled} onChange={setDisabled} />
        </>
      }
      customizeLabel="AccordionItem className (no border) + trigger className + innerClassName"
      customize={
        <Accordion type="multiple" className="w-full max-w-md gap-1">
          {QA.slice(0, 2).map(([q, a]) => (
            <AccordionItem key={q} value={q} className="rounded-md border-none bg-muted px-3">
              <AccordionTrigger className="text-primary">{q}</AccordionTrigger>
              <AccordionContent innerClassName="pb-3 italic">{a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      }
    >
      <div className="mx-auto max-w-xl">
        {mode === "single" ? (
          <Accordion
            key="single"
            type="single"
            collapsible={collapsible}
            defaultValue="q0"
            headingLevel={headingLevel}
          >
            {items}
          </Accordion>
        ) : (
          <Accordion
            key="multiple"
            type="multiple"
            defaultValue={["q0"]}
            headingLevel={headingLevel}
          >
            {items}
          </Accordion>
        )}
      </div>
    </PreviewFrame>
  );
}

function VariantsDemo() {
  return (
    <>
      <PreviewFrame
        title={variantMeta("bordered").title}
        description={variantMeta("bordered").description}
        meta={variantMeta("bordered").file}
        previewClassName="block"
      >
        <BorderedAccordion type="single" collapsible className="mx-auto max-w-xl">
          {QA.map(([q, a]) => (
            <BorderedAccordionItem key={q} value={q}>
              <AccordionTrigger>{q}</AccordionTrigger>
              <AccordionContent className="text-muted-foreground">{a}</AccordionContent>
            </BorderedAccordionItem>
          ))}
        </BorderedAccordion>
      </PreviewFrame>

      <PreviewFrame
        title={variantMeta("flush").title}
        description={variantMeta("flush").description}
        meta={variantMeta("flush").file}
        previewClassName="block"
        customizeLabel="[--accordion-icon-size:1.25rem]"
        customize={
          <Accordion type="single" collapsible className="max-w-md">
            <AccordionItem value="x">
              <FlushAccordionTrigger className="[--accordion-icon-size:1.25rem]">
                Bigger icon
              </FlushAccordionTrigger>
              <AccordionContent>Content</AccordionContent>
            </AccordionItem>
          </Accordion>
        }
      >
        <Accordion type="multiple" className="mx-auto max-w-xl">
          {QA.map(([q, a]) => (
            <AccordionItem key={q} value={q}>
              <FlushAccordionTrigger>{q}</FlushAccordionTrigger>
              <AccordionContent className="text-muted-foreground">{a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </PreviewFrame>

      <PreviewFrame
        title={variantMeta("icons").title}
        description={variantMeta("icons").description}
        meta={variantMeta("icons").file}
        previewClassName="block"
      >
        <Accordion type="single" collapsible className="mx-auto max-w-xl">
          {[
            {
              icon: <Zap />,
              title: "Performance",
              description: "CSS-only collapse, no per-frame JS.",
            },
            {
              icon: <Lock />,
              title: "Security",
              description: "No inline scripts except opt-in JSON-LD.",
            },
            {
              icon: <Cloud />,
              title: "Sync",
              description: "Controlled mode works with any store.",
            },
          ].map((item) => (
            <AccordionItem key={item.title} value={item.title}>
              <IconAccordionTrigger
                icon={item.icon}
                title={item.title}
                description={item.description}
              />
              <AccordionContent className="ps-11 text-muted-foreground">{`${item.title} details.`}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </PreviewFrame>

      <PreviewFrame
        title={variantMeta("animated").title}
        description={variantMeta("animated").description}
        meta={variantMeta("animated").file}
        previewClassName="block"
      >
        <Accordion type="single" collapsible defaultValue="a" className="mx-auto max-w-xl">
          {["a", "b"].map((v) => (
            <AccordionItem key={v} value={v}>
              <AnimatedAccordionTrigger>{`Section ${v.toUpperCase()}`}</AnimatedAccordionTrigger>
              <AnimatedAccordionContent className="text-muted-foreground">
                <p>First line fades in.</p>
                <p>Then the second.</p>
                <p>Then the third.</p>
              </AnimatedAccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </PreviewFrame>
    </>
  );
}

const FAQ = Array.from({ length: 10 }, (_, i) => ({
  question: `Question ${i + 1}: how does feature ${i + 1} work?`,
  answer:
    i === 7
      ? "This closed answer contains the find-in-page test phrase: zebra-quartz-lantern. Press Ctrl+F (Cmd+F) and search for it: the browser opens this item (hidden=until-found, Chromium)."
      : `Answer ${i + 1}. Plain text answers are included in the FAQPage JSON-LD.`,
}));

function FaqDemo() {
  const meta = variantMeta("faq");
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} 10 items. Ctrl+F test: search for "zebra-quartz-lantern" (inside closed item 8). Deep link: add #question-3-how-does-feature-3-work-3 to the URL and reload.`}
      meta={meta.file}
      previewClassName="block"
    >
      <FaqAccordion items={FAQ} jsonLd deepLink className="mx-auto max-w-2xl" />
    </PreviewFrame>
  );
}

function NestedDemo() {
  return (
    <PreviewFrame
      title="Nested"
      description="An accordion inside an accordion: each handles its own arrow keys and state."
      previewClassName="block"
    >
      <Accordion type="multiple" defaultValue={["outer-1"]} className="mx-auto max-w-xl">
        <AccordionItem value="outer-1">
          <AccordionTrigger>Outer section</AccordionTrigger>
          <AccordionContent>
            <Accordion type="single" collapsible headingLevel={4} className="ps-4">
              {["Inner one", "Inner two", "Inner three"].map((t) => (
                <AccordionItem key={t} value={t}>
                  <AccordionTrigger>{t}</AccordionTrigger>
                  <AccordionContent className="text-muted-foreground">{`${t} content.`}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="outer-2">
          <AccordionTrigger>Another outer section</AccordionTrigger>
          <AccordionContent className="text-muted-foreground">Outer content.</AccordionContent>
        </AccordionItem>
      </Accordion>
    </PreviewFrame>
  );
}

function StepperDemo() {
  const meta = variantMeta("stepper");
  const [statuses, setStatuses] = useState<StepStatus[]>([
    "complete",
    "current",
    "upcoming",
    "upcoming",
  ]);
  const [open, setOpen] = useState<string | null>("s1");
  const titles = ["Account", "Profile", "Payment", "Review"];
  const set = (index: number, status: StepStatus) =>
    setStatuses((prev) => prev.map((s, i) => (i === index ? status : s)));
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
    >
      <StepperAccordion
        className="mx-auto max-w-xl"
        value={open}
        onValueChange={setOpen}
        steps={titles.map((title, i) => ({
          value: `s${i}`,
          title,
          description: `Step ${i + 1} description`,
          status: statuses[i],
          content: (
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                onClick={() => {
                  set(i, "complete");
                  if (i + 1 < titles.length) {
                    set(i + 1, "current");
                    setOpen(`s${i + 1}`);
                  }
                }}
              >
                Complete step
              </Button>
              <Button size="sm" variant="outline" onClick={() => set(i, "error")}>
                Mark error
              </Button>
            </div>
          ),
        }))}
      />
    </PreviewFrame>
  );
}

export function AccordionsSection() {
  return (
    <section id="accordions" aria-labelledby="accordions-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="accordions-title"
        title={accordionMeta.title}
        description={accordionMeta.description}
        count={accordionMeta.variants.length}
      />
      <KeyboardMap
        title="Accordion"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/accordion/"
        bindings={[
          { keys: ["Enter", "Space"], action: "Expand / collapse the focused section" },
          { keys: ["Tab"], action: "Next focusable element (every trigger is in the tab order)" },
          { keys: ["↓", "↑"], action: "Next / previous trigger (wraps; skips disabled)" },
          { keys: ["Home", "End"], action: "First / last trigger" },
          { keys: ["Ctrl+F"], action: "Find text in a closed section: it opens (Chromium)" },
        ]}
      />
      <BaseDemo />
      <VariantsDemo />
      <FaqDemo />
      <NestedDemo />
      <StepperDemo />
    </section>
  );
}
