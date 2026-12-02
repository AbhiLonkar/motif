import * as React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { Field, FieldDescription, FieldLabel } from "@/registry/ui/field";
import { Switch, IconSwitch, IOSSwitch, LabelledSwitch, SpringSwitch } from "./index";

const control = (value: unknown, setValue = vi.fn()) => ({
  name: "notify",
  value,
  setValue,
  onBlur: vi.fn(),
  ref: vi.fn(),
});

function deferred() {
  let resolve!: () => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("Switch semantics", () => {
  it("is a checkbox input with role=switch and a label", async () => {
    const { container } = render(<Switch label="Wi-Fi" description="Connect automatically" />);
    const sw = screen.getByRole("switch", { name: "Wi-Fi" });
    expect(sw.tagName).toBe("INPUT");
    expect(sw).toHaveAttribute("type", "checkbox");
    expect(sw).not.toBeChecked();
    expect(sw).toHaveAccessibleDescription("Connect automatically");
    await expectNoAxeViolations(container);
  });

  it("toggles with click, label click, Space; fires onCheckedChange with the new value", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(<Switch label="Wi-Fi" onCheckedChange={onCheckedChange} />);
    const sw = screen.getByRole("switch");
    await user.click(sw);
    expect(sw).toBeChecked();
    await user.click(screen.getByText("Wi-Fi"));
    expect(sw).not.toBeChecked();
    sw.focus();
    await user.keyboard(" ");
    expect(sw).toBeChecked();
    expect(onCheckedChange.mock.calls.map((c) => c[0])).toEqual([true, false, true]);
  });

  it("exposes state attributes on the root", async () => {
    const user = userEvent.setup();
    render(<Switch label="A" />);
    const root = document.querySelector("[data-slot='switch']");
    expect(root).toHaveAttribute("data-state", "unchecked");
    await user.click(screen.getByRole("switch"));
    expect(root).toHaveAttribute("data-state", "checked");
    expect(root).toHaveAttribute("data-checked");
  });

  it("supports label on the start side and sizes", () => {
    render(<Switch label="A" labelPosition="start" size="lg" />);
    expect(document.querySelector("[data-slot='switch']")).toHaveAttribute(
      "data-label-position",
      "start",
    );
  });
});

describe("Switch controlled / uncontrolled", () => {
  it("uncontrolled honours defaultChecked", () => {
    render(<Switch label="A" defaultChecked />);
    expect(screen.getByRole("switch")).toBeChecked();
  });

  it("controlled does not change until the prop does", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    const { rerender } = render(
      <Switch label="A" checked={false} onCheckedChange={onCheckedChange} />,
    );
    await user.click(screen.getByRole("switch"));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole("switch")).not.toBeChecked();
    rerender(<Switch label="A" checked onCheckedChange={onCheckedChange} />);
    expect(screen.getByRole("switch")).toBeChecked();
  });
});

describe("Switch disabled / read-only", () => {
  it("native disabled blocks activation", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(<Switch label="A" disabled onCheckedChange={onCheckedChange} />);
    await user.click(screen.getByRole("switch"));
    expect(screen.getByRole("switch")).toBeDisabled();
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it("aria-disabled stays focusable and blocks activation", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(<Switch label="A" aria-disabled onCheckedChange={onCheckedChange} />);
    const sw = screen.getByRole("switch");
    await user.click(sw);
    sw.focus();
    expect(sw).toHaveFocus();
    await user.keyboard(" ");
    expect(sw).not.toBeChecked();
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it("readOnly blocks changes", async () => {
    const user = userEvent.setup();
    render(<Switch label="A" readOnly defaultChecked />);
    await user.click(screen.getByRole("switch"));
    expect(screen.getByRole("switch")).toBeChecked();
  });
});

describe("Switch async mode", () => {
  it("toggles optimistically, shows pending, ignores clicks while pending", async () => {
    const user = userEvent.setup();
    const request = deferred();
    const onCheckedChange = vi.fn(() => request.promise);
    render(<Switch label="Autosave" onCheckedChange={onCheckedChange} />);
    const sw = screen.getByRole("switch");
    await user.click(sw);
    expect(sw).toBeChecked();
    expect(sw).toHaveAttribute("aria-busy", "true");
    expect(document.querySelector("[data-slot='switch']")).toHaveAttribute("data-state", "pending");
    await user.click(sw);
    await user.click(sw);
    expect(onCheckedChange).toHaveBeenCalledTimes(1);
    expect(sw).toBeChecked();
    await act(async () => request.resolve());
    expect(sw).not.toHaveAttribute("aria-busy");
    expect(sw).toBeChecked();
    expect(document.querySelector("[data-slot='switch']")).toHaveAttribute("data-state", "checked");
  });

  it("rolls back and announces the error on failure", async () => {
    const user = userEvent.setup();
    const request = deferred();
    const onError = vi.fn();
    const onCheckedChange = vi
      .fn<(next: boolean) => Promise<void>>()
      .mockReturnValueOnce(request.promise)
      .mockReturnValue(new Promise<void>(() => {}));
    render(
      <Switch
        label="Autosave"
        errorMessage="Nope"
        onError={onError}
        onCheckedChange={onCheckedChange}
      />,
    );
    const sw = screen.getByRole("switch");
    await user.click(sw);
    expect(sw).toBeChecked();
    await act(async () => request.reject(new Error("boom")));
    expect(sw).not.toBeChecked();
    expect(onError).toHaveBeenCalled();
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Nope");
    expect(sw).toBeInvalid();
    expect(sw).toHaveAttribute("aria-errormessage", status.id);
    // A new attempt clears the message.
    await user.click(sw);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("a thrown sync handler is also a failure", async () => {
    const user = userEvent.setup();
    render(
      <Switch
        label="A"
        onCheckedChange={() => {
          throw new Error("sync");
        }}
      />,
    );
    await user.click(screen.getByRole("switch"));
    expect(screen.getByRole("switch")).not.toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent("Couldn't save");
  });

  it("controlled: optimistic until settle, parent owns the final value", async () => {
    const user = userEvent.setup();
    const request = deferred();
    function Controlled() {
      const [on, setOn] = React.useState(false);
      return (
        <Switch
          label="A"
          checked={on}
          onCheckedChange={async (next) => {
            await request.promise;
            setOn(next);
          }}
        />
      );
    }
    render(<Controlled />);
    await user.click(screen.getByRole("switch"));
    expect(screen.getByRole("switch")).toBeChecked();
    await act(async () => request.resolve());
    await waitFor(() => expect(screen.getByRole("switch")).toBeChecked());
  });

  it("settling after unmount does not throw or update state", async () => {
    const user = userEvent.setup();
    const request = deferred();
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = render(<Switch label="A" onCheckedChange={() => request.promise} />);
    await user.click(screen.getByRole("switch"));
    unmount();
    await act(async () => request.reject(new Error("late")));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

describe("Switch forms", () => {
  it("submits name=value only while on (uncontrolled FormData)", async () => {
    const user = userEvent.setup();
    let data: FormData | null = null;
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault();
          data = new FormData(event.currentTarget);
        }}
      >
        <Switch label="Notify" name="notify" value="yes" />
        <button>go</button>
      </form>,
    );
    await user.click(screen.getByText("go"));
    expect((data as FormData | null)?.get("notify")).toBeNull();
    await user.click(screen.getByRole("switch"));
    await user.click(screen.getByText("go"));
    expect((data as FormData | null)?.get("notify")).toBe("yes");
  });

  it("works with React Hook Form register()", async () => {
    const user = userEvent.setup();
    const onValid = vi.fn();
    function Demo() {
      const { register, handleSubmit } = useForm<{ notify: boolean }>({
        defaultValues: { notify: false },
      });
      return (
        <form onSubmit={handleSubmit(onValid)}>
          <Switch label="Notify" {...register("notify")} />
          <button>go</button>
        </form>
      );
    }
    render(<Demo />);
    await user.click(screen.getByRole("switch"));
    await user.click(screen.getByText("go"));
    await waitFor(() => expect(onValid).toHaveBeenCalled());
    expect(onValid.mock.calls[0]?.[0]).toEqual({ notify: true });
  });

  it("wires to Field: id, label, description, invalid, required", async () => {
    const { container } = render(
      <Field error="Required to continue" required>
        <FieldLabel>Terms</FieldLabel>
        <Switch />
        <FieldDescription>Accept the terms</FieldDescription>
      </Field>,
    );
    const sw = screen.getByRole("switch", { name: /Terms/ });
    expect(sw).toBeRequired();
    expect(sw).toBeInvalid();
    expect(sw).toHaveAccessibleDescription(/Accept the terms/);
    await expectNoAxeViolations(container);
  });

  it("binds to a Field control (FormField) when nothing else is controlled", async () => {
    const user = userEvent.setup();
    const setValue = vi.fn();
    render(
      <Field control={control(true, setValue)}>
        <FieldLabel>Notify</FieldLabel>
        <Switch />
      </Field>,
    );
    const sw = screen.getByRole("switch");
    expect(sw).toBeChecked();
    expect(sw).toHaveAttribute("name", "notify");
    await user.click(sw);
    expect(setValue).toHaveBeenCalledWith(false);
  });
});

describe("Switch variants", () => {
  it("every variant is a labelled switch and passes axe", async () => {
    const { container } = render(
      <div>
        <IconSwitch label="Dark mode" />
        <SpringSwitch label="Spring" />
        <IOSSwitch label="iOS" />
        <LabelledSwitch label="Labelled" onLabel="Ein" offLabel="Aus" />
      </div>,
    );
    expect(screen.getAllByRole("switch")).toHaveLength(4);
    expect(screen.getByText("Aus")).toBeInTheDocument();
    await expectNoAxeViolations(container);
  });
});
