import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  type AccordionProps,
} from "./accordion";
import { FaqAccordion } from "./faq-accordion";
import { StepperAccordion } from "./stepper-accordion";

const ITEMS = ["a", "b", "c"] as const;

function Example(props: Partial<AccordionProps> & { count?: number; disabledItem?: string }) {
  const { count, disabledItem, ...rest } = props;
  const values = count ? Array.from({ length: count }, (_, i) => `item-${i}`) : [...ITEMS];
  return (
    <Accordion {...(rest as AccordionProps)}>
      {values.map((value) => (
        <AccordionItem key={value} value={value} disabled={value === disabledItem}>
          <AccordionTrigger>{`Question ${value}`}</AccordionTrigger>
          <AccordionContent>{`Answer ${value}`}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

const trigger = (value: string) => screen.getByRole("button", { name: `Question ${value}` });

describe("Accordion: ARIA", () => {
  it("puts each trigger button inside a heading with aria-expanded / aria-controls", () => {
    render(<Example defaultValue="a" />);
    const heading = screen.getAllByRole("heading", { level: 3 })[0];
    expect(heading).toBeDefined();
    expect(within(heading as HTMLElement).getByRole("button")).toBe(trigger("a"));
    expect(trigger("a")).toHaveAttribute("aria-expanded", "true");
    expect(trigger("b")).toHaveAttribute("aria-expanded", "false");
    const panel = document.getElementById(trigger("a").getAttribute("aria-controls") ?? "");
    expect(panel).toHaveTextContent("Answer a");
    expect(panel).toHaveAttribute("aria-labelledby", trigger("a").id);
  });

  it("uses role=region only when there are 6 or fewer items", () => {
    const { unmount } = render(<Example defaultValue="a" />);
    expect(screen.getAllByRole("region")).toHaveLength(1);
    unmount();
    render(<Example count={7} defaultValue="item-0" />);
    expect(screen.queryAllByRole("region")).toHaveLength(0);
  });

  it("respects headingLevel", () => {
    render(<Example headingLevel={2} />);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3);
  });

  it("has no axe violations", async () => {
    const { container } = render(<Example defaultValue="b" />);
    await expectNoAxeViolations(container);
  });
});

describe("Accordion: single mode", () => {
  it("opens one item at a time", async () => {
    const user = userEvent.setup();
    render(<Example type="single" />);
    await user.click(trigger("a"));
    await user.click(trigger("b"));
    expect(trigger("a")).toHaveAttribute("aria-expanded", "false");
    expect(trigger("b")).toHaveAttribute("aria-expanded", "true");
  });

  it("can't close the open item unless collapsible (trigger is aria-disabled)", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Example type="single" defaultValue="a" />);
    expect(trigger("a")).toHaveAttribute("aria-disabled", "true");
    await user.click(trigger("a"));
    expect(trigger("a")).toHaveAttribute("aria-expanded", "true");
    unmount();

    render(<Example type="single" collapsible defaultValue="a" />);
    expect(trigger("a")).not.toHaveAttribute("aria-disabled");
    await user.click(trigger("a"));
    expect(trigger("a")).toHaveAttribute("aria-expanded", "false");
  });

  it("works controlled with string | null values", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const { rerender } = render(
      <Example type="single" collapsible value="a" onValueChange={onValueChange} />,
    );
    await user.click(trigger("b"));
    expect(onValueChange).toHaveBeenLastCalledWith("b");
    expect(trigger("a")).toHaveAttribute("aria-expanded", "true"); // not updated yet
    rerender(<Example type="single" collapsible value="b" onValueChange={onValueChange} />);
    await user.click(trigger("b"));
    expect(onValueChange).toHaveBeenLastCalledWith(null);
  });
});

describe("Accordion: multiple mode", () => {
  it("opens several items and reports arrays", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Example type="multiple" onValueChange={onValueChange} />);
    await user.click(trigger("a"));
    await user.click(trigger("c"));
    expect(trigger("a")).toHaveAttribute("aria-expanded", "true");
    expect(trigger("c")).toHaveAttribute("aria-expanded", "true");
    expect(onValueChange).toHaveBeenLastCalledWith(["a", "c"]);
    await user.click(trigger("a"));
    expect(onValueChange).toHaveBeenLastCalledWith(["c"]);
  });
});

describe("Accordion: keyboard", () => {
  it("toggles with Enter and Space", async () => {
    const user = userEvent.setup();
    render(<Example type="multiple" />);
    await user.tab();
    await user.keyboard("{Enter}");
    expect(trigger("a")).toHaveAttribute("aria-expanded", "true");
    await user.keyboard(" ");
    expect(trigger("a")).toHaveAttribute("aria-expanded", "false");
  });

  it("moves between triggers with arrows / Home / End and skips disabled items", async () => {
    const user = userEvent.setup();
    render(<Example disabledItem="b" />);
    await user.tab();
    expect(trigger("a")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(trigger("c")).toHaveFocus(); // b disabled
    await user.keyboard("{ArrowDown}");
    expect(trigger("a")).toHaveFocus(); // wraps
    await user.keyboard("{End}");
    expect(trigger("c")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(trigger("a")).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(trigger("c")).toHaveFocus();
  });

  it("keeps nested accordions independent", async () => {
    const user = userEvent.setup();
    render(
      <Accordion type="multiple" defaultValue={["outer"]}>
        <AccordionItem value="outer">
          <AccordionTrigger>Outer</AccordionTrigger>
          <AccordionContent>
            <Accordion type="multiple">
              <AccordionItem value="in-1">
                <AccordionTrigger>Inner 1</AccordionTrigger>
                <AccordionContent>x</AccordionContent>
              </AccordionItem>
              <AccordionItem value="in-2">
                <AccordionTrigger>Inner 2</AccordionTrigger>
                <AccordionContent>y</AccordionContent>
              </AccordionItem>
            </Accordion>
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="outer-2">
          <AccordionTrigger>Outer 2</AccordionTrigger>
          <AccordionContent>z</AccordionContent>
        </AccordionItem>
      </Accordion>,
    );
    screen.getByRole("button", { name: "Inner 1" }).focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("button", { name: "Inner 2" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Inner 1" }));
    expect(screen.getByRole("button", { name: "Outer" })).toHaveAttribute("aria-expanded", "true");
  });
});

describe("Accordion: states", () => {
  it("disables every item via the root", () => {
    render(<Example disabled />);
    for (const value of ITEMS) expect(trigger(value)).toBeDisabled();
  });

  it("hides closed content after the close settles", () => {
    vi.useFakeTimers();
    render(<Example type="single" collapsible defaultValue="a" />);
    const panelId = trigger("a").getAttribute("aria-controls") ?? "";
    fireEvent.click(trigger("a"));
    act(() => {
      vi.advanceTimersByTime(700);
    });
    // The aria-controls target is the element that becomes hidden.
    const panel = document.getElementById(panelId);
    expect(panel).toHaveAttribute("data-slot", "collapsible-content");
    expect(panel).toHaveAttribute("hidden");
  });

  it("opens the deep-linked item from location.hash", () => {
    window.location.hash = "#b";
    render(<Example deepLink />);
    expect(trigger("b")).toHaveAttribute("aria-expanded", "true");
  });
});

describe("FaqAccordion", () => {
  it("renders questions and FAQPage JSON-LD", () => {
    const { container } = render(
      <FaqAccordion
        jsonLd
        items={[
          { question: "What is Motif?", answer: "A component library." },
          { question: "Rich answer?", answer: <b>Bold</b>, answerText: "Bold" },
          { question: "No text?", answer: <i>skip</i> },
        ]}
      />,
    );
    expect(screen.getByRole("button", { name: "What is Motif?" })).toBeInTheDocument();
    const script = container.querySelector('script[type="application/ld+json"]');
    const data = JSON.parse(script?.textContent ?? "{}") as { mainEntity: unknown[] };
    expect(data.mainEntity).toHaveLength(2);
  });
});

describe("StepperAccordion", () => {
  it("marks the current step and announces status", () => {
    render(
      <StepperAccordion
        defaultValue="two"
        steps={[
          { value: "one", title: "Account", status: "complete", content: "1" },
          { value: "two", title: "Profile", status: "current", content: "2" },
          { value: "three", title: "Review", status: "error", content: "3" },
        ]}
      />,
    );
    const current = screen.getByRole("button", { name: /Profile.*step 2 of 3, in progress/ });
    expect(current).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("button", { name: /Review.*has errors/ })).toBeInTheDocument();
  });
});
