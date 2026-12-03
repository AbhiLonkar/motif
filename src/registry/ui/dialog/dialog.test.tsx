import * as React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useForm as useRhfForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import { getOpenLayerCount } from "@/lib/floating";
import { getScrollLockCount } from "@/lib/overlay";
import { Field, FieldError, FieldLabel } from "@/registry/ui/field/field";
import { Input } from "@/registry/ui/input/input";
import { Form, FormField, FormMessage, FormSubmitButton } from "@/registry/ui/form/form";
import { useForm } from "@/registry/ui/form/use-form";
import { required } from "@/registry/ui/form/validators";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  useDialog,
  type DialogProps,
} from "./dialog";
import { SlideUpDialogContent } from "./slide-up-dialog";
import { ScaleDialogContent } from "./scale-dialog";
import { SidePanelDialogContent } from "./side-panel-dialog";
import { LightboxDialog } from "./lightbox-dialog";

function Basic(props: DialogProps & { children?: React.ReactNode }) {
  const { children, ...rest } = props;
  return (
    <Dialog {...rest}>
      <DialogTrigger>Open</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit profile</DialogTitle>
          <DialogDescription>Change your public details.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <input aria-label="Name" />
          {children}
        </DialogBody>
        <DialogFooter>
          <DialogClose>Cancel</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const closed = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

describe("Dialog", () => {
  it("wires trigger and content ARIA", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    const trigger = screen.getByRole("button", { name: "Open" });
    expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).not.toHaveAttribute("aria-controls");
    await user.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Edit profile" });
    expect(dialog).toHaveAccessibleDescription("Change your public details.");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute("aria-controls", dialog.id);
    expect(getScrollLockCount()).toBe(1);
    await expectNoAxeViolations(document.body);
  });

  it("focuses the first field, traps focus and returns it to the trigger", async () => {
    const user = userEvent.setup();
    render(<Basic />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByLabelText("Name")).toHaveFocus();
    await user.tab(); // Cancel
    await user.tab(); // ×
    expect(screen.getByRole("button", { name: "Close" })).toHaveFocus();
    await user.tab();
    expect(screen.getByLabelText("Name")).toHaveFocus();
    await user.keyboard("{Escape}");
    await closed();
    expect(screen.getByRole("button", { name: "Open" })).toHaveFocus();
    expect(getScrollLockCount()).toBe(0);
    expect(getOpenLayerCount()).toBe(0);
  });

  it("closes from the × button, DialogClose and an outside press", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Basic onOpenChange={onOpenChange} />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    await closed();
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await closed();
    await user.click(screen.getByRole("button", { name: "Open" }));
    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    if (!(overlay instanceof HTMLElement)) throw new Error("no overlay");
    await user.click(overlay);
    await closed();
    expect(onOpenChange.mock.calls).toEqual([[true], [false], [true], [false], [true], [false]]);
  });

  it("respects per-source dismissible flags", async () => {
    const user = userEvent.setup();
    render(<Basic dismissible={{ escape: false, outsidePress: false }} />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.keyboard("{Escape}");
    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    if (!(overlay instanceof HTMLElement)) throw new Error("no overlay");
    await user.click(overlay);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await closed();
  });

  it("controlled: stays open until the prop changes; uncontrolled defaultOpen", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender } = render(<Basic open onOpenChange={onOpenChange} />);
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    rerender(<Basic open={false} onOpenChange={onOpenChange} />);
    await closed();
    rerender(<Basic defaultOpen key="u" />);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("warns in development when there is no title, and accepts a visually hidden one", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { unmount } = render(
      <Dialog defaultOpen>
        <DialogContent>
          <p>No title</p>
        </DialogContent>
      </Dialog>,
    );
    await waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining("[Dialog]")));
    unmount();
    warn.mockClear();
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle srOnly>Hidden title</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    expect(screen.getByRole("dialog", { name: "Hidden title" })).toBeInTheDocument();
    expect(screen.getByText("Hidden title")).toHaveClass("sr-only");
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("unsaved changes: a sync false keeps it open, an async confirm closes it", async () => {
    const user = userEvent.setup();
    const attempt = vi.fn<(source: string) => boolean>(() => false);
    const { unmount } = render(<Basic onDismissAttempt={attempt} />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.keyboard("{Escape}");
    expect(attempt).toHaveBeenCalledWith("escape");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    unmount();

    let answer: (ok: boolean) => void = () => {};
    const asyncAttempt = vi.fn(() => new Promise<boolean>((resolve) => (answer = resolve)));
    render(<Basic onDismissAttempt={asyncAttempt} />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await act(async () => answer(true));
    await closed();
  });

  it("nested dialogs close one at a time with Escape", async () => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger>Open outer</DialogTrigger>
        <DialogContent>
          <DialogTitle>Outer</DialogTitle>
          <Dialog>
            <DialogTrigger>Open inner</DialogTrigger>
            <DialogContent>
              <DialogTitle>Inner</DialogTitle>
            </DialogContent>
          </Dialog>
        </DialogContent>
      </Dialog>,
    );
    await user.click(screen.getByRole("button", { name: "Open outer" }));
    await user.click(screen.getByRole("button", { name: "Open inner" }));
    expect(screen.getByRole("dialog", { name: "Inner" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Inner" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("dialog", { name: "Outer" })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Open inner" })).toHaveFocus());
    await user.keyboard("{Escape}");
    await closed();
    expect(screen.getByRole("button", { name: "Open outer" })).toHaveFocus();
  });

  it("non-modal: no backdrop, no scroll lock, focus not trapped", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Basic modal={false} />
        <button>Outside</button>
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(screen.getByRole("dialog")).not.toHaveAttribute("aria-modal");
    expect(document.querySelector('[data-slot="dialog-overlay"]')).toBeNull();
    expect(getScrollLockCount()).toBe(0);
    act(() => screen.getByRole("button", { name: "Outside" }).focus());
    expect(screen.getByRole("button", { name: "Outside" })).toHaveFocus();
  });

  it("DialogBody shows a skeleton while loading and an alert with retry on error", async () => {
    const user = userEvent.setup();
    const retry = vi.fn();
    const { rerender } = render(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>Async</DialogTitle>
          <DialogBody status="loading">content</DialogBody>
        </DialogContent>
      </Dialog>,
    );
    expect(document.querySelector('[data-slot="dialog-body"]')).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(screen.queryByText("content")).not.toBeInTheDocument();
    rerender(
      <Dialog defaultOpen>
        <DialogContent>
          <DialogTitle>Async</DialogTitle>
          <DialogBody status="error" errorMessage="Couldn't load." onRetry={retry}>
            content
          </DialogBody>
        </DialogContent>
      </Dialog>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load.");
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalled();
    await expectNoAxeViolations(document.body);
  });
});

/* ------------------------------------------------------------------------------------------------ */

type Values = { name: string };

function MotifFormDialog({ save }: { save: (values: Values) => Promise<void> }) {
  return (
    <Dialog>
      <DialogTrigger>Rename</DialogTrigger>
      <DialogContent>
        <DialogTitle>Rename</DialogTitle>
        <MotifFormBody save={save} />
      </DialogContent>
    </Dialog>
  );
}

function MotifFormBody({ save }: { save: (values: Values) => Promise<void> }) {
  const { close } = useDialog();
  const form = useForm<Values>({
    defaultValues: { name: "" },
    onSubmit: async (values) => {
      await save(values); // throws → stays open, error shown
      close();
    },
  });
  return (
    <Form form={form}>
      <DialogBody>
        <FormField name="name" validate={required("Enter a name.")}>
          <Field>
            <FieldLabel>Name</FieldLabel>
            <Input />
            <FieldError />
          </Field>
        </FormField>
        <FormMessage />
      </DialogBody>
      <DialogFooter>
        <FormSubmitButton>Save</FormSubmitButton>
      </DialogFooter>
    </Form>
  );
}

describe("Dialog with forms", () => {
  it("Motif useForm: stays open while pending and on error, closes on success", async () => {
    const user = userEvent.setup();
    let finish: (error?: unknown) => void = () => {};
    const save = vi.fn(
      () =>
        new Promise<void>((resolve, reject) => {
          finish = (error) => (error ? reject(error) : resolve());
        }),
    );
    render(<MotifFormDialog save={save} />);
    await user.click(screen.getByRole("button", { name: "Rename" }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Name/), "Ada");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ name: "Ada" }));
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("aria-busy", "true");
    await act(async () => finish({ formError: "Server unavailable." }));
    expect(await screen.findByText("Server unavailable.")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save" }));
    await act(async () => finish());
    await closed();
  });

  it("React Hook Form: dirty form asks before dismissing, closes after a successful submit", async () => {
    const user = userEvent.setup();
    const confirmDiscard = vi.fn(() => false);
    function RhfDialog() {
      const [open, setOpen] = React.useState(false);
      const { register, handleSubmit, formState, reset } = useRhfForm({
        defaultValues: { title: "" },
      });
      // Read during render: RHF only tracks formState fields that render reads.
      const { isDirty } = formState;
      return (
        <Dialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) reset();
          }}
          onDismissAttempt={() => (isDirty ? confirmDiscard() : true)}
        >
          <DialogTrigger>New</DialogTrigger>
          <DialogContent>
            <DialogTitle>New item</DialogTitle>
            <form
              onSubmit={handleSubmit(async () => {
                await Promise.resolve();
                setOpen(false);
              })}
            >
              <DialogBody>
                <label>
                  Title <input {...register("title")} />
                </label>
              </DialogBody>
              <DialogFooter>
                <button type="submit">Create</button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      );
    }
    render(<RhfDialog />);
    await user.click(screen.getByRole("button", { name: "New" }));
    await user.type(screen.getByLabelText("Title"), "Draft");
    await user.keyboard("{Escape}");
    expect(confirmDiscard).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create" }));
    await closed();
  });
});

/* ------------------------------------------------------------------------------------------------ */

describe("Dialog variants", () => {
  it.each([
    ["slide-up", SlideUpDialogContent],
    ["scale-from-trigger", ScaleDialogContent],
    ["side-panel", SidePanelDialogContent],
  ] as const)("%s opens, is named and passes axe", async (variant, Content) => {
    const user = userEvent.setup();
    render(
      <Dialog>
        <DialogTrigger>Open {variant}</DialogTrigger>
        <Content>
          <DialogTitle>{variant} title</DialogTitle>
          <DialogBody>Body</DialogBody>
        </Content>
      </Dialog>,
    );
    await user.click(screen.getByRole("button", { name: `Open ${variant}` }));
    const dialog = screen.getByRole("dialog", { name: `${variant} title` });
    expect(dialog).toHaveAttribute("data-variant", variant);
    await expectNoAxeViolations(document.body);
    await user.keyboard("{Escape}");
    await closed();
  });

  it("lightbox: arrows navigate (RTL flips), counter announces, zoom toggles, Escape closes", async () => {
    const user = userEvent.setup();
    const images = [
      { src: "a.png", alt: "Alpha" },
      { src: "b.png", alt: "Beta", caption: "Second" },
      { src: "c.png", alt: "Gamma" },
    ];
    const onIndexChange = vi.fn();
    render(
      <LightboxDialog images={images} onIndexChange={onIndexChange}>
        <DialogTrigger>View photos</DialogTrigger>
      </LightboxDialog>,
    );
    await user.click(screen.getByRole("button", { name: "View photos" }));
    const dialog = screen.getByRole("dialog", { name: "Image viewer" });
    expect(dialog).toHaveFocus();
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
    await user.keyboard("{ArrowRight}");
    expect(onIndexChange).toHaveBeenLastCalledWith(1);
    expect(await screen.findByText("2 of 3")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Beta" })).toBeInTheDocument();
    await user.keyboard("{End}");
    expect(await screen.findByText("3 of 3")).toBeInTheDocument();
    await user.keyboard("{ArrowRight}"); // loops
    expect(await screen.findByText("1 of 3")).toBeInTheDocument();
    const zoom = screen.getByRole("button", { name: "Zoom" });
    await user.click(zoom);
    expect(zoom).toHaveAttribute("aria-pressed", "true");
    await expectNoAxeViolations(document.body);

    // RTL: ArrowLeft moves forward.
    dialog.setAttribute("dir", "rtl");
    dialog.focus();
    await user.keyboard("{ArrowLeft}");
    expect(await screen.findByText("2 of 3")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    await closed();
    expect(screen.getByRole("button", { name: "View photos" })).toHaveFocus();
  });
});
