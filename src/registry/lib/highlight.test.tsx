import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Highlight } from "./highlight";
import { containsMatch } from "./filter";
import { must } from "@/test/must";
import { expectNoAxeViolations } from "@/test/axe";

describe("Highlight", () => {
  it("renders the plain text when there are no ranges", () => {
    const { container } = render(<Highlight text="Crème Brûlée" />);
    expect(container).toHaveTextContent("Crème Brûlée");
    expect(container.querySelectorAll("mark")).toHaveLength(0);
  });

  it("marks the matched range and keeps the full text readable", () => {
    const match = must(containsMatch("Crème Brûlée", "creme"));
    const { container } = render(<Highlight text="Crème Brûlée" ranges={match.ranges} />);
    const marks = container.querySelectorAll("mark");
    expect(marks).toHaveLength(1);
    expect(must(marks[0]).textContent).toBe("Crème");
    // The full label is still one continuous string, so copying gives the plain text.
    expect(container).toHaveTextContent("Crème Brûlée");
  });

  it("marks several ranges from a multi-word match", () => {
    const match = must(containsMatch("Crème Brûlée", "brulee creme"));
    const { container } = render(<Highlight text="Crème Brûlée" ranges={match.ranges} />);
    const marks = [...container.querySelectorAll("mark")].map((mark) => mark.textContent);
    expect(marks).toEqual(["Crème", "Brûlée"]);
    expect(container).toHaveTextContent("Crème Brûlée");
  });

  it("strips mark semantics so screen readers do not announce every highlight", () => {
    const { container } = render(
      <Highlight text="Crème" ranges={[{ start: 0, end: 5 }]} />,
    );
    expect(must(container.querySelector("mark"))).toHaveAttribute("role", "presentation");
  });

  it("clamps ranges computed against a stale, longer label", () => {
    // The range runs past the end of the text; it must slice safely, not throw or truncate text.
    const { container } = render(<Highlight text="Git" ranges={[{ start: 0, end: 99 }]} />);
    expect(must(container.querySelector("mark")).textContent).toBe("Git");
    expect(container).toHaveTextContent("Git");
  });

  it("drops ranges that are empty or fully out of bounds", () => {
    const { container } = render(
      <Highlight text="Git" ranges={[{ start: 2, end: 2 }, { start: 10, end: 20 }]} />,
    );
    expect(container.querySelectorAll("mark")).toHaveLength(0);
    expect(container).toHaveTextContent("Git");
  });

  it("merges overlapping ranges instead of nesting marks", () => {
    const { container } = render(
      <Highlight text="Gitlab" ranges={[{ start: 0, end: 3 }, { start: 2, end: 5 }]} />,
    );
    const marks = container.querySelectorAll("mark");
    expect(marks).toHaveLength(1);
    expect(must(marks[0]).textContent).toBe("Gitla");
  });

  it("forwards className, markClassName and native span props", () => {
    const { container } = render(
      <Highlight
        text="Git"
        ranges={[{ start: 0, end: 3 }]}
        className="label"
        markClassName="custom-mark"
        data-testid="highlight"
      />,
    );
    const root = screen.getByTestId("highlight");
    expect(root).toHaveClass("label");
    expect(root).toHaveAttribute("data-slot", "highlight");
    const mark = must(container.querySelector("mark"));
    expect(mark).toHaveClass("custom-mark");
    expect(mark).toHaveAttribute("data-slot", "highlight-mark");
  });

  it("has no axe violations", async () => {
    const { container } = render(
      <Highlight text="Crème Brûlée" ranges={[{ start: 0, end: 5 }]} />,
    );
    await expectNoAxeViolations(container);
  });
});
