import * as React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import * as v from "valibot";
import { z } from "zod";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { Field, FieldError, FieldLabel } from "@/registry/ui/field/field";
import { Input } from "@/registry/ui/input/input";
import { Form, FormErrorSummary, FormField, FormMessage, FormSubmitButton } from "./form";
import {
  ASYNC_FAILED_MESSAGE,
  ASYNC_TIMEOUT_MESSAGE,
  useForm,
  type FieldRules,
  type UseFormOptions,
  type ValidationMode,
} from "./use-form";
import {
  email,
  matchesField,
  max,
  maxLength,
  min,
  minLength,
  pattern,
  required,
  runValidators,
  validateFormWithSchema,
  type AsyncValidator,
} from "./validators";

type Values = { name: string; email: string };

function TextField({ name, label, ...rules }: FieldRules & { name: string; label: string }) {
  return (
    <FormField name={name} {...rules}>
      <Field>
        <FieldLabel>{label}</FieldLabel>
        <Input />
        <FieldError />
      </Field>
    </FormField>
  );
}

function TestForm({
  mode,
  onSubmit,
  emailRules,
  summary = false,
  options,
}: {
  mode?: ValidationMode;
  onSubmit?: UseFormOptions<Values>["onSubmit"];
  emailRules?: FieldRules;
  summary?: boolean;
  options?: Partial<UseFormOptions<Values>>;
}) {
  const form = useForm<Values>({
    defaultValues: { name: "", email: "" },
    mode,
    onSubmit,
    ...options,
  });
  return (
    <Form form={form}>
      {summary && <FormErrorSummary />}
      <FormMessage />
      <TextField name="name" label="Name" validate={required("Name is required.")} />
      <TextField name="email" label="Email" validate={[required(), email()]} {...emailRules} />
      <FormSubmitButton>Submit</FormSubmitButton>
    </Form>
  );
}

const nameInput = () => screen.getByRole("textbox", { name: "Name" });
const emailInput = () => screen.getByRole("textbox", { name: "Email" });
const submit = () => screen.getByRole("button", { name: "Submit" });

describe("validators", () => {
  it("built-ins", () => {
    expect(required()("  ", {})).toBeTruthy();
    expect(required()([], {})).toBeTruthy();
    expect(required()("x", {})).toBeUndefined();
    expect(minLength(3)("ab", {})).toBeTruthy();
    expect(minLength(3)("", {})).toBeUndefined(); // empty is required()'s job
    expect(maxLength(2)("abc", {})).toBeTruthy();
    expect(pattern(/^\d+$/g)("12", {})).toBeUndefined();
    expect(pattern(/^\d+$/g)("12", {})).toBeUndefined(); // global regex reused safely
    expect(email()("a@b", {})).toBeTruthy();
    expect(email()("a@b.co", {})).toBeUndefined();
    expect(min(5)(3, {})).toBeTruthy();
    expect(max(5)("7", {})).toBeTruthy();
    expect(max(5)("abc", {})).toBeUndefined();
    expect(matchesField("password")("x", { password: "y" })).toBeTruthy();
    expect(matchesField("password")("y", { password: "y" })).toBeUndefined();
    expect(runValidators([required("A"), () => ["B", "C"]], "", {})).toEqual(["A", "B", "C"]);
  });

  it("maps a Standard Schema's issues to fields (Zod + Valibot)", async () => {
    const zodSchema = z.object({
      name: z.string().min(2, "Too short"),
      email: z.string().email("Bad email"),
    });
    expect(await validateFormWithSchema(zodSchema, { name: "a", email: "x" })).toEqual({
      name: ["Too short"],
      email: ["Bad email"],
    });
    const valibotSchema = v.object({ name: v.pipe(v.string(), v.minLength(2, "Too short")) });
    expect(await validateFormWithSchema(valibotSchema, { name: "a" })).toEqual({
      name: ["Too short"],
    });
  });
});

describe("validation modes", () => {
  it("default (onBlurThenChange): nothing while typing the first time; on blur; then live", async () => {
    const user = userEvent.setup();
    render(<TestForm />);
    await user.type(emailInput(), "not-an-email");
    expect(emailInput()).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    await user.tab();
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    expect(emailInput()).toHaveAttribute("aria-invalid", "true");
    // Fixing it clears the error as you type.
    await user.clear(emailInput());
    await user.type(emailInput(), "a@b.co");
    await waitFor(() => expect(emailInput()).not.toHaveAttribute("aria-invalid"));
  }, 15_000);

  it("a valid blur then invalid typing shows nothing until the next blur", async () => {
    const user = userEvent.setup();
    render(<TestForm />);
    await user.type(emailInput(), "a@b.co");
    await user.tab();
    await user.clear(emailInput());
    await user.type(emailInput(), "zz");
    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
  });

  it("onChange shows errors immediately", async () => {
    const user = userEvent.setup();
    render(<TestForm mode="onChange" />);
    await user.type(emailInput(), "x");
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
  });

  it("onBlur doesn't re-validate while typing", async () => {
    const user = userEvent.setup();
    render(<TestForm mode="onBlur" />);
    await user.type(emailInput(), "x");
    await user.tab();
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
    await user.type(emailInput(), "@b.co");
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
  });

  it("onSubmit waits for the first submit", async () => {
    const user = userEvent.setup();
    render(<TestForm mode="onSubmit" />);
    await user.type(emailInput(), "x");
    await user.tab();
    expect(screen.queryByText("Enter a valid email address.")).toBeNull();
    await user.click(submit());
    expect(await screen.findByText("Enter a valid email address.")).toBeInTheDocument();
  });
});

describe("async validation", () => {
  it("debounces, shows validating, aborts the previous request and ignores stale results", async () => {
    const user = userEvent.setup();
    const signals: AbortSignal[] = [];
    const calls: string[] = [];
    const isTaken: AsyncValidator = (value, { signal }) => {
      signals.push(signal);
      calls.push(String(value));
      // Older requests resolve LATER than newer ones (worst case for races).
      const delay = String(value) === "slow@x.co" ? 600 : 10;
      return new Promise((resolve) =>
        setTimeout(() => resolve(String(value) === "slow@x.co" ? "Stale!" : undefined), delay),
      );
    };
    render(
      <TestForm mode="onChange" emailRules={{ validateAsync: isTaken, asyncDebounceMs: 200 }} />,
    );
    await user.type(emailInput(), "slow@x.co");
    // Debounced: one call for the whole burst, after the user paused.
    await waitFor(() => expect(calls.at(-1)).toBe("slow@x.co"));
    expect(calls.length).toBeLessThanOrEqual(2);
    expect(emailInput()).toHaveAttribute("aria-busy", "true");
    // Change before it resolves: the old request is aborted and its result ignored.
    const slowIndex = calls.lastIndexOf("slow@x.co");
    await user.type(emailInput(), "m");
    const staleSignal = signals[slowIndex];
    await waitFor(() => expect(staleSignal?.aborted).toBe(true));
    await waitFor(() => expect(emailInput()).not.toHaveAttribute("aria-busy"));
    await new Promise((r) => setTimeout(r, 700));
    expect(screen.queryByText("Stale!")).toBeNull();
  });

  it("shows async errors", async () => {
    const user = userEvent.setup();
    const taken: AsyncValidator = async (value) =>
      value === "taken@x.co" ? "Already registered." : undefined;
    render(<TestForm emailRules={{ validateAsync: taken, asyncDebounceMs: 10 }} />);
    await user.type(emailInput(), "taken@x.co");
    await user.tab();
    expect(await screen.findByText("Already registered.")).toBeInTheDocument();
    expect(emailInput()).toHaveAttribute("aria-invalid", "true");
  });

  it("a timeout shows a non-blocking notice (field stays valid)", async () => {
    const user = userEvent.setup();
    const never: AsyncValidator = () => new Promise(() => {});
    render(<TestForm emailRules={{ validateAsync: never, asyncTimeoutMs: 40 }} />);
    await user.type(emailInput(), "a@b.co");
    await user.tab();
    expect(await screen.findByText(ASYNC_TIMEOUT_MESSAGE)).toBeInTheDocument();
    expect(emailInput()).not.toHaveAttribute("aria-invalid");
  });

  it("a network failure is a notice, or an error with asyncErrorBlocks", async () => {
    const user = userEvent.setup();
    const failing: AsyncValidator = () => Promise.reject(new TypeError("Failed to fetch"));
    const { unmount } = render(<TestForm emailRules={{ validateAsync: failing }} />);
    await user.type(emailInput(), "a@b.co");
    await user.tab();
    expect(await screen.findByText(ASYNC_FAILED_MESSAGE)).toBeInTheDocument();
    expect(emailInput()).not.toHaveAttribute("aria-invalid");
    unmount();
    render(<TestForm emailRules={{ validateAsync: failing, asyncErrorBlocks: true }} />);
    await user.type(emailInput(), "a@b.co");
    await user.tab();
    await waitFor(() => expect(emailInput()).toHaveAttribute("aria-invalid", "true"));
  });
});

describe("Standard Schema in fields and forms", () => {
  it("field-level Zod schema", async () => {
    const user = userEvent.setup();
    render(
      <TestForm emailRules={{ validate: undefined, schema: z.string().email("Zod says no") }} />,
    );
    await user.type(emailInput(), "nope");
    await user.tab();
    expect(await screen.findByText("Zod says no")).toBeInTheDocument();
  });

  it("form-level Valibot schema", async () => {
    const user = userEvent.setup();
    const schema = v.object({
      name: v.pipe(v.string(), v.minLength(3, "At least 3 letters")),
      email: v.string(),
    });
    const onSubmit = vi.fn();
    render(<TestForm options={{ schema }} onSubmit={onSubmit} />);
    await user.type(nameInput(), "Al");
    await user.type(emailInput(), "a@b.co");
    await user.click(submit());
    expect(await screen.findByText("At least 3 letters")).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe("submit", () => {
  it("focuses the first invalid field and fills the summary with links", async () => {
    const user = userEvent.setup();
    render(<TestForm summary />);
    await user.click(submit());
    await waitFor(() => expect(nameInput()).toHaveFocus());
    const summary = screen.getByRole("alert");
    expect(summary).toHaveTextContent("There are 2 problems");
    const link = screen.getByRole("link", { name: "Email: This field is required." });
    await user.click(link);
    expect(emailInput()).toHaveFocus();
  });

  it("prevents double submit and passes values + FormData", async () => {
    const user = userEvent.setup();
    let resolve: () => void = () => {};
    const onSubmit = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    render(<TestForm onSubmit={onSubmit} />);
    await user.type(nameInput(), "Ada");
    await user.type(emailInput(), "ada@x.co");
    await user.click(submit());
    await waitFor(() => expect(submit()).toHaveAttribute("aria-busy", "true"));
    await user.click(submit());
    await user.click(submit());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]?.[0]).toEqual({ name: "Ada", email: "ada@x.co" });
    await act(async () => resolve());
    await waitFor(() => expect(submit()).not.toHaveAttribute("aria-busy"));
  });

  it("maps returned and thrown server errors", async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockResolvedValueOnce({
        fieldErrors: { email: "Email already in use." },
        formError: "Fix the errors.",
      })
      .mockRejectedValueOnce(new Error("Server down"));
    render(<TestForm onSubmit={onSubmit} />);
    await user.type(nameInput(), "Ada");
    await user.type(emailInput(), "ada@x.co");
    await user.click(submit());
    expect(await screen.findByText("Email already in use.")).toBeInTheDocument();
    expect(screen.getByText("Fix the errors.")).toBeInTheDocument();
    await user.click(submit());
    expect(await screen.findByText("Server down")).toBeInTheDocument();
  });

  it("re-validates dependent fields (confirm password)", async () => {
    const user = userEvent.setup();
    function Passwords() {
      const form = useForm({ defaultValues: { password: "", confirm: "" } });
      return (
        <Form form={form}>
          <TextField name="password" label="Password" />
          <TextField
            name="confirm"
            label="Confirm"
            validate={matchesField("password", "Doesn't match.")}
            deps={["password"]}
          />
        </Form>
      );
    }
    render(<Passwords />);
    await user.type(screen.getByRole("textbox", { name: "Password" }), "abc");
    await user.type(screen.getByRole("textbox", { name: "Confirm" }), "abd");
    await user.tab();
    expect(await screen.findByText("Doesn't match.")).toBeInTheDocument();
    await user.click(screen.getByRole("textbox", { name: "Password" }));
    await user.clear(screen.getByRole("textbox", { name: "Password" }));
    await user.type(screen.getByRole("textbox", { name: "Password" }), "abd");
    await waitFor(() => expect(screen.queryByText("Doesn't match.")).toBeNull());
  });
});

describe("re-render isolation", () => {
  it("typing in one field doesn't re-render the other", async () => {
    const user = userEvent.setup();
    const renders: Record<string, number> = { name: 0, email: 0 };
    const count = (id: string) => () => {
      renders[id] = (renders[id] ?? 0) + 1;
    };
    function Isolated() {
      const form = useForm({ defaultValues: { name: "", email: "" } });
      return (
        <Form form={form}>
          <React.Profiler id="name" onRender={count("name")}>
            <TextField name="name" label="Name" />
          </React.Profiler>
          <React.Profiler id="email" onRender={count("email")}>
            <TextField name="email" label="Email" />
          </React.Profiler>
        </Form>
      );
    }
    render(<Isolated />);
    await act(async () => {});
    const before = { ...renders };
    await user.type(nameInput(), "Hello world");
    expect(renders.name).toBeGreaterThan(before.name ?? 0);
    expect(renders.email).toBe(before.email);
  });
});

describe("Form accessibility", () => {
  it("has no axe violations after a failed submit", async () => {
    const user = userEvent.setup();
    const { container } = render(<TestForm summary />);
    await user.click(submit());
    await screen.findByRole("alert");
    await expectNoAxeViolations(container);
  });
});
