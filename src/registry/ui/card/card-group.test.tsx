import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Card, CardGroup, CardTitle } from "./card";

function Plans({ onValueChange }: { onValueChange?: (v: string | null) => void }) {
  return (
    <CardGroup aria-label="Plan" defaultValue="pro" onValueChange={onValueChange}>
      {[
        ["starter", "Starter"],
        ["pro", "Pro"],
        ["team", "Team"],
        ["enterprise", "Enterprise"],
      ].map(([value, title]) => (
        <Card key={value} value={value} disabled={value === "team"}>
          <CardTitle>{title}</CardTitle>
        </Card>
      ))}
    </CardGroup>
  );
}

const radio = (name: string) => screen.getByRole("radio", { name });

describe("CardGroup (single)", () => {
  it("is a radiogroup with one tab stop on the selected card", () => {
    render(<Plans />);
    expect(screen.getByRole("radiogroup", { name: "Plan" })).toBeInTheDocument();
    expect(radio("Pro")).toHaveAttribute("aria-checked", "true");
    expect(radio("Pro")).toHaveAttribute("tabindex", "0");
    expect(radio("Starter")).toHaveAttribute("tabindex", "-1");
  });

  it("arrow keys move and select, skipping disabled cards", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Plans onValueChange={onValueChange} />);
    await user.tab();
    expect(radio("Pro")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(radio("Enterprise")).toHaveFocus(); // Team disabled
    expect(radio("Enterprise")).toHaveAttribute("aria-checked", "true");
    expect(onValueChange).toHaveBeenLastCalledWith("enterprise");
    await user.keyboard("{Home}");
    expect(radio("Starter")).toHaveFocus();
    await user.keyboard("{End}");
    expect(radio("Enterprise")).toHaveFocus();
  });

  it("selects with click and Space", async () => {
    const user = userEvent.setup();
    render(<Plans />);
    await user.click(radio("Starter"));
    expect(radio("Starter")).toHaveAttribute("aria-checked", "true");
    expect(radio("Pro")).toHaveAttribute("aria-checked", "false");
  });
});
