import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { must } from "@/test/must";
import { Kbd, KbdGroup } from "./kbd";

describe("Kbd", () => {
  it("formats Mod+K per platform with a spoken label", () => {
    const { container, rerender } = render(<Kbd keys="Mod+K" platform="mac" />);
    const kbd = must(container.querySelector('[data-slot="kbd"]'), "kbd");
    expect(kbd).toHaveAttribute("data-platform", "mac");
    expect(must(kbd.querySelector('[aria-hidden="true"]'), "visual")).toHaveTextContent("⌘K");
    expect(must(kbd.querySelector(".sr-only"), "label")).toHaveTextContent("Command K");

    rerender(<Kbd keys="Mod+K" platform="other" />);
    expect(must(kbd.querySelector('[aria-hidden="true"]'), "visual")).toHaveTextContent("Ctrl+K");
    expect(must(kbd.querySelector(".sr-only"), "label")).toHaveTextContent("Control K");
  });

  it("split renders one cap per key with separators (none on mac)", () => {
    const { container, rerender } = render(<Kbd keys="Mod+Shift+P" platform="other" split />);
    const caps = container.querySelectorAll('[data-slot="kbd-key"]');
    expect([...caps].map((c) => c.textContent)).toEqual(["Ctrl", "Shift", "P"]);
    expect(container.querySelectorAll('[data-slot="kbd-separator"]')).toHaveLength(2);
    expect(screen.getByText("Control Shift P")).toHaveClass("sr-only");

    rerender(<Kbd keys="Mod+Shift+P" platform="mac" split />);
    expect(
      [...container.querySelectorAll('[data-slot="kbd-key"]')].map((c) => c.textContent),
    ).toEqual(["⇧", "⌘", "P"]);
    expect(container.querySelectorAll('[data-slot="kbd-separator"]')).toHaveLength(0);
  });

  it("renders plain children as is and merges className", () => {
    render(<Kbd className="custom">Esc</Kbd>);
    const kbd = screen.getByText("Esc");
    expect(kbd.tagName).toBe("KBD");
    expect(kbd).toHaveClass("custom");
    expect(kbd).toHaveAttribute("data-slot", "kbd");
  });

  it("passes axe", async () => {
    const { container } = render(
      <p>
        Press{" "}
        <KbdGroup>
          <Kbd keys="Mod+K" platform="other" />
          <Kbd keys="Shift+?" platform="mac" split />
          <Kbd>Esc</Kbd>
        </KbdGroup>
      </p>,
    );
    await expectNoAxeViolations(container);
  });
});
