import { describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expectNoAxeViolations } from "@/test/axe";
import { LineChart } from "./line-chart";
import type { ChartConfig } from "@/lib/chart-core";

const config = {
  visits: { label: "Visits" },
  signups: { label: "Sign-ups" },
} satisfies ChartConfig;

const daily = [
  { date: "2026-03-01", visits: 120, signups: 12 },
  { date: "2026-03-02", visits: 150, signups: null },
  { date: "2026-03-03", visits: 90, signups: 9 },
  { date: "2026-03-04", visits: 200, signups: 20 },
];

const size = { width: 640, height: 320 };

describe("LineChart", () => {
  it("detects a time axis and labels points at day precision in UTC", async () => {
    const user = userEvent.setup();
    render(<LineChart title="Traffic" locale="en-US" config={config} data={daily} categoryKey="date" initialSize={size} animation="none" />);
    const surface = screen.getByRole("application", { name: "Traffic" });
    act(() => surface.focus());
    await user.keyboard("{End}");
    await vi.waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/^Wed, Mar 4, 2026: Visits 200; Sign-ups 20$/));
  });

  it("draws one path per visible series and has no axe violations", async () => {
    const { container } = render(<LineChart title="Traffic" config={config} data={daily} categoryKey="date" initialSize={size} animation="none" />);
    expect(container.querySelectorAll(".recharts-line")).toHaveLength(2);
    await expectNoAxeViolations(container);
  });

  it("renders a brush with two sliders", () => {
    render(<LineChart title="Traffic" config={config} data={daily} categoryKey="date" initialSize={size} animation="none" brush />);
    expect(screen.getAllByRole("slider")).toHaveLength(2);
  });
});
