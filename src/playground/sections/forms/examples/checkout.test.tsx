import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { PlaygroundSettingsProvider } from "@/playground/lib/settings";
import { CheckoutExample } from "./CheckoutExample";
import { CheckoutRhfExample } from "./CheckoutRhfExample";
import { TanstackFormExample } from "./TanstackFormExample";
import { CheckoutExampleDemo, CheckoutRhfDemo, TanstackFormDemo } from "./CheckoutExamples";

const wrapper = PlaygroundSettingsProvider;
const slow = { timeout: 4000 };

type User = ReturnType<typeof userEvent.setup>;

async function fillCheckout(user: User, card = "4242424242424242") {
  await user.type(screen.getByRole("textbox", { name: /Email/ }), "ada@example.com");
  await user.type(screen.getByRole("textbox", { name: /Full name/ }), "Ada Lovelace");
  await user.type(screen.getByRole("textbox", { name: /Street address/ }), "1 Analytical Way");
  const region = screen.getByRole("combobox", { name: /State/ });
  // Regions load asynchronously.
  await user.click(region);
  const option = await screen.findByRole("option", { name: "Texas" }, slow);
  await user.click(option);
  await user.click(screen.getByRole("radio", { name: /Express/ }));
  await user.type(screen.getByRole("textbox", { name: /Card number/ }), card);
}

describe("CheckoutExample (Motif useForm)", { timeout: 20000 }, () => {
  it("has no axe violations", async () => {
    const { container } = render(<CheckoutExample />, { wrapper });
    await expectNoAxeViolations(container);
  });

  it("blocks submit and lists errors when empty", async () => {
    const user = userEvent.setup();
    render(<CheckoutExample />, { wrapper });
    await user.click(screen.getByRole("button", { name: "Place order" }));
    const summary = await screen.findByRole("alert");
    expect(within(summary).getByText(/Enter your email/)).toBeInTheDocument();
    expect(within(summary).getByText(/Enter the|Enter your card/)).toBeInTheDocument();
  });

  it("happy path: submits and shows a confirmation", async () => {
    const user = userEvent.setup();
    render(<CheckoutExample />, { wrapper });
    await fillCheckout(user);
    await user.click(screen.getByRole("button", { name: "Place order" }));
    expect(await screen.findByText(/Order placed/, undefined, slow)).toBeInTheDocument();
  });

  it("maps a declined card from the server onto the card field", async () => {
    const user = userEvent.setup();
    render(<CheckoutExample />, { wrapper });
    await fillCheckout(user, "4000000000000002");
    await user.click(screen.getByRole("button", { name: "Place order" }));
    await waitFor(
      () =>
        expect(screen.getByRole("textbox", { name: /Card number/ })).toHaveAttribute(
          "aria-invalid",
          "true",
        ),
      slow,
    );
    expect(screen.getAllByText("Your card was declined. Try another card.").length).toBeGreaterThan(
      0,
    );
    expect(screen.getByText(/Payment failed/)).toBeInTheDocument();
  });

  it("validates the promo code asynchronously and updates the summary", async () => {
    const user = userEvent.setup();
    render(<CheckoutExample />, { wrapper });
    const promo = screen.getByRole("textbox", { name: /Promo code/ });
    await user.type(promo, "EXPIRED");
    await user.tab();
    await waitFor(() => expect(promo).toHaveAttribute("aria-invalid", "true"), slow);
    expect(screen.getByText("This code has expired.")).toBeInTheDocument();
    await user.clear(promo);
    await user.type(promo, "SAVE10");
    await user.tab();
    await waitFor(() => expect(promo).not.toHaveAttribute("aria-invalid", "true"), slow);
    expect(screen.getByText("Discount")).toBeInTheDocument();
  });
});

describe("CheckoutRhfExample (React Hook Form + Zod)", { timeout: 20000 }, () => {
  it("has no axe violations", async () => {
    const { container } = render(<CheckoutRhfExample />, { wrapper });
    await expectNoAxeViolations(container);
  });

  it("shows Zod errors on submit, then submits once fixed", async () => {
    const user = userEvent.setup();
    render(<CheckoutRhfExample />, { wrapper });
    await user.click(screen.getByRole("button", { name: "Place order" }));
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: /Email/ })).toHaveAttribute(
        "aria-invalid",
        "true",
      ),
    );
    expect(screen.getByText("Enter your email.")).toBeInTheDocument();
    expect(screen.getByText("Choose a state or region.")).toBeInTheDocument();
    await fillCheckout(user);
    await user.click(screen.getByRole("checkbox", { name: /Save this address/ }));
    await user.click(screen.getByRole("button", { name: "Place order" }));
    expect(
      await screen.findByText(/Order placed \(React Hook Form\)/, undefined, slow),
    ).toBeInTheDocument();
  });

  it("maps a declined card onto the card field", async () => {
    const user = userEvent.setup();
    render(<CheckoutRhfExample />, { wrapper });
    await fillCheckout(user, "4000000000000002");
    await user.click(screen.getByRole("button", { name: "Place order" }));
    expect(
      await screen.findByText("Your card was declined. Try another card.", undefined, slow),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /Card number/ })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("rejects an expired promo code through the async refinement", async () => {
    const user = userEvent.setup();
    render(<CheckoutRhfExample />, { wrapper });
    await user.type(screen.getByRole("textbox", { name: /Promo code/ }), "EXPIRED");
    await user.tab();
    expect(await screen.findByText("This code has expired.", undefined, slow)).toBeInTheDocument();
  });
});

describe("TanstackFormExample", { timeout: 20000 }, () => {
  it("has no axe violations", async () => {
    const { container } = render(<TanstackFormExample />);
    await expectNoAxeViolations(container);
  });

  it("validates and submits values from every control", async () => {
    const user = userEvent.setup();
    render(<TanstackFormExample />);
    const name = screen.getByRole("textbox", { name: /Workspace name/ });
    await user.type(name, "ab");
    await user.tab();
    expect(await screen.findByText("Use at least 3 characters.")).toBeInTheDocument();
    await user.type(name, "c");
    await user.click(screen.getByRole("combobox", { name: /Plan/ }));
    await user.click(await screen.findByRole("option", { name: "Enterprise" }));
    const seats = screen.getByRole("slider", { name: /Seats/ });
    seats.focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    await user.click(screen.getByRole("switch", { name: /newsletter/ }));
    await user.click(screen.getByRole("button", { name: "Create workspace" }));
    await waitFor(() =>
      expect(screen.getByLabelText("Submitted values")).toHaveTextContent(
        JSON.stringify({ workspace: "abc", plan: "Enterprise", seats: 7, newsletter: false }),
      ),
    );
  });
});

describe("Checkout demo frames", { timeout: 20000 }, () => {
  it("render inside PreviewFrame without axe violations", async () => {
    const { container } = render(
      <div>
        <CheckoutExampleDemo />
        <CheckoutRhfDemo />
        <TanstackFormDemo />
      </div>,
      { wrapper },
    );
    expect(screen.getByRole("form", { name: "Checkout" })).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });
});
