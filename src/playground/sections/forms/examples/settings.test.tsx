import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { PlaygroundSettingsProvider } from "@/playground/lib/settings";
import { SettingsExample } from "./SettingsExample";

const wrapper = PlaygroundSettingsProvider;

describe("SettingsExample", () => {
  it("has no axe violations", async () => {
    const { container } = render(<SettingsExample />, { wrapper });
    await expectNoAxeViolations(container);
  });

  it("tracks dirty state in the notifications tab and discards", async () => {
    const user = userEvent.setup();
    render(<SettingsExample />, { wrapper });
    await user.click(screen.getByRole("tab", { name: /notifications/i }));
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "SMS" }));
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
    expect(screen.getByText("You have unsaved changes.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(screen.getByRole("checkbox", { name: "SMS" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("select-all checks every channel", async () => {
    const user = userEvent.setup();
    render(<SettingsExample />, { wrapper });
    await user.click(screen.getByRole("tab", { name: /notifications/i }));
    await user.click(screen.getByRole("checkbox", { name: "All channels" }));
    for (const name of ["Email", "Push notifications", "SMS", "Weekly digest"]) {
      expect(screen.getByRole("checkbox", { name })).toBeChecked();
    }
  });
});
