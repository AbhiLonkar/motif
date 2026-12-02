import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { PlaygroundSettingsProvider } from "@/playground/lib/settings";
import { BASE_LATENCY_MS } from "@/playground/lib/mock";
import { WizardExample } from "./WizardExample";
import { FILTER_DEBOUNCE_MS, FiltersExample } from "./FiltersExample";
import { DEFAULT_FILTERS, filterProducts, PRODUCTS } from "./mock-server";

const wrapper = PlaygroundSettingsProvider;

/* =================================================================================================
 * Wizard
 * ===============================================================================================*/

const tab = (name: RegExp) => screen.getByRole("tab", { name });

describe("WizardExample", () => {
  it("has no axe violations", async () => {
    const { container } = render(<WizardExample />, { wrapper });
    await expectNoAxeViolations(container);
  });

  it("blocks Next on an invalid step, shows errors and focuses the first invalid field", async () => {
    const user = userEvent.setup();
    render(<WizardExample />, { wrapper });
    expect(tab(/Plan/)).toHaveAttribute("aria-disabled", "true");
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Enter your name.")).toBeInTheDocument();
    expect(screen.getByText("Enter your email.")).toBeInTheDocument();
    expect(tab(/Account/)).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("textbox", { name: /Full name/ })).toHaveFocus();
    // Only this step's fields were validated: the plan step was never touched.
    expect(screen.queryByText("Choose a plan.")).not.toBeInTheDocument();
  });

  it("keeps values across Back / Next, reviews them and submits", { timeout: 20000 }, async () => {
    const user = userEvent.setup();
    render(<WizardExample />, { wrapper });

    await user.type(screen.getByRole("textbox", { name: /Full name/ }), "Ada Lovelace");
    await user.type(screen.getByRole("textbox", { name: /Email/ }), "ada@example.com");
    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(tab(/Plan/)).toHaveAttribute("aria-selected", "true"));

    // Plan step: blocked until a plan and a country are chosen.
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Choose a plan.")).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: /Pro/ }));
    await user.selectOptions(screen.getByRole("combobox", { name: /Country/ }), "CA");
    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(tab(/Preferences/)).toHaveAttribute("aria-selected", "true"));

    // Back twice: earlier values are still there.
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("radio", { name: /Pro/ })).toBeChecked();
    expect(screen.getByRole("combobox", { name: /Country/ })).toHaveValue("CA");
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("textbox", { name: /Full name/ })).toHaveValue("Ada Lovelace");

    // Visited steps are reachable from the stepper.
    await user.click(tab(/Preferences/));
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Accept the terms to continue.")).toBeInTheDocument();
    await user.click(screen.getByRole("switch", { name: /newsletter/ }));
    await user.click(screen.getByRole("checkbox", { name: /terms/ }));
    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => expect(tab(/Review/)).toHaveAttribute("aria-selected", "true"));

    const review = screen.getByRole("tabpanel", { name: /Review/ });
    expect(within(review).getByText("Ada Lovelace")).toBeInTheDocument();
    expect(within(review).getByText("ada@example.com")).toBeInTheDocument();
    expect(within(review).getByText("Pro")).toBeInTheDocument();
    expect(within(review).getByText("Canada")).toBeInTheDocument();
    expect(within(review).getByText("Yes")).toBeInTheDocument();

    // Edit jumps back to the step.
    await user.click(within(review).getByRole("button", { name: "Edit plan" }));
    expect(tab(/Plan/)).toHaveAttribute("aria-selected", "true");
    await user.click(tab(/Review/));

    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText("Account created", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText(/Welcome, Ada Lovelace/)).toBeInTheDocument();
  });

  it("Enter in a field goes to the next step instead of submitting", async () => {
    const user = userEvent.setup();
    render(<WizardExample />, { wrapper });
    await user.type(screen.getByRole("textbox", { name: /Full name/ }), "Ada");
    await user.type(screen.getByRole("textbox", { name: /Email/ }), "ada@example.com{Enter}");
    await waitFor(() => expect(tab(/Plan/)).toHaveAttribute("aria-selected", "true"));
    expect(screen.queryByText("Account created")).not.toBeInTheDocument();
  });
});

/* =================================================================================================
 * Filters
 * ===============================================================================================*/

const SETTLE_MS = FILTER_DEBOUNCE_MS + BASE_LATENCY_MS;

/**
 * Filters run on fake timers (debounce + mock latency), so they use fireEvent like the other
 * timer-driven tests in the repo: userEvent's pointer pipeline stalls under fake timers here.
 */
function setupFilters() {
  vi.useFakeTimers();
  const view = render(<FiltersExample />, { wrapper });
  const advance = async (ms: number) => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  };
  const click = (element: HTMLElement) => {
    act(() => {
      fireEvent.click(element);
    });
  };
  /**
   * After a filter change: the debounce, then the request latency. Two steps, because React
   * commits the debounced state (and starts the request timer) only when each act() ends.
   */
  const settle = async () => {
    await advance(FILTER_DEBOUNCE_MS);
    await advance(BASE_LATENCY_MS);
  };
  return { click, advance, settle, ...view };
}

const countFor = (categories: string[]) =>
  filterProducts({ ...DEFAULT_FILTERS, categories }).length;

describe("FiltersExample", () => {
  it("has no axe violations", async () => {
    const { container, advance } = setupFilters();
    await advance(SETTLE_MS);
    vi.useRealTimers();
    await expectNoAxeViolations(container);
  });

  it("loads, then debounces updates", async () => {
    const { click, advance } = setupFilters();
    expect(screen.getByText("Loading results…")).toBeInTheDocument();
    await advance(SETTLE_MS);
    expect(screen.getByText(`${PRODUCTS.length} results`)).toBeInTheDocument();

    click(screen.getByRole("checkbox", { name: "Shoes" }));
    const results = screen.getByRole("region", { name: "Results" });
    // Before the debounce fires: old results stay (dimmed, busy), no request yet.
    expect(results).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText(`${PRODUCTS.length} results`)).toBeInTheDocument();
    await advance(FILTER_DEBOUNCE_MS - 50);
    expect(screen.getByText(`${PRODUCTS.length} results`)).toBeInTheDocument();
    await advance(50);
    expect(screen.getByText("Loading results…")).toBeInTheDocument();
    await advance(BASE_LATENCY_MS);
    expect(screen.getByText(`${countFor(["shoes"])} results`)).toBeInTheDocument();
    expect(results).not.toHaveAttribute("aria-busy");
  });

  it("never shows stale results when filters change while a request is in flight", async () => {
    const { click, advance } = setupFilters();
    await advance(SETTLE_MS);

    click(screen.getByRole("checkbox", { name: "Shoes" }));
    await advance(FILTER_DEBOUNCE_MS); // request A (shoes) starts
    click(screen.getByRole("checkbox", { name: "Bags" }));
    await advance(FILTER_DEBOUNCE_MS); // request B (shoes + bags) starts, A aborted
    // A would have resolved by now: it must not show.
    await advance(BASE_LATENCY_MS - FILTER_DEBOUNCE_MS + 10);
    expect(screen.queryByText(`${countFor(["shoes"])} results`)).not.toBeInTheDocument();
    expect(screen.getByText("Loading results…")).toBeInTheDocument();
    await advance(BASE_LATENCY_MS);
    expect(screen.getByText(`${countFor(["shoes", "bags"])} results`)).toBeInTheDocument();
  });

  it("shows an empty state with a reset action", async () => {
    const { click, advance, settle } = setupFilters();
    await advance(SETTLE_MS);
    // Drag the maximum price down to the minimum: nothing is that cheap.
    const maxThumb = screen.getByRole("slider", { name: /Maximum price/ });
    act(() => {
      maxThumb.focus();
      fireEvent.keyDown(maxThumb, { key: "Home" });
    });
    await settle();
    expect(screen.getByText("No products match these filters.")).toBeInTheDocument();
    expect(screen.getByText("0 results")).toBeInTheDocument();

    const results = screen.getByRole("region", { name: "Results" });
    click(within(results).getByRole("button", { name: "Reset filters" }));
    await settle();
    expect(screen.getByText(`${PRODUCTS.length} results`)).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /Maximum price/ })).toHaveAttribute(
      "aria-valuenow",
      String(DEFAULT_FILTERS.price[1]),
    );
  });

  it("switches between grid and list views", async () => {
    const { click, advance } = setupFilters();
    await advance(SETTLE_MS);
    const list = within(screen.getByRole("region", { name: "Results" })).getByRole("list");
    expect(list).toHaveAttribute("data-view", "grid");
    click(screen.getByRole("radio", { name: "List" }));
    expect(list).toHaveAttribute("data-view", "list");
  });
});
