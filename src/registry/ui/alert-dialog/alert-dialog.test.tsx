import * as React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Trash2 } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { expectNoAxeViolations } from "@/test/axe";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  type AlertDialogProps,
} from "./alert-dialog";
import { AlertDialogConfirmInput, matchesConfirmWord } from "./type-to-confirm";
import { AlertDialogIcon } from "./icon-alert-dialog";
import { ConfirmProvider, useConfirm, type ConfirmOptions } from "./confirm-provider";

function Delete({
  onConfirm,
  confirmWord,
  ...props
}: AlertDialogProps & { onConfirm?: () => unknown; confirmWord?: string }) {
  return (
    <AlertDialog {...props}>
      <AlertDialogTrigger>Delete project</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogIcon>
            <Trash2 />
          </AlertDialogIcon>
          <AlertDialogTitle>Delete “Atlas”?</AlertDialogTitle>
          <AlertDialogDescription>This can’t be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        {confirmWord ? <AlertDialogConfirmInput confirmWord={confirmWord} /> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onConfirm={onConfirm}>
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const closed = () =>
  waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

function deferred() {
  let resolve: () => void = () => {};
  let reject: (error: unknown) => void = () => {};
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("AlertDialog", () => {
  it("is an alertdialog named by its title, focused on Cancel", async () => {
    const user = userEvent.setup();
    render(<Delete />);
    await user.click(screen.getByRole("button", { name: "Delete project" }));
    const dialog = screen.getByRole("alertdialog", { name: "Delete “Atlas”?" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleDescription("This can’t be undone.");
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await expectNoAxeViolations(document.body);
  });

  it("ignores outside presses; Escape cancels and returns focus", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Delete onOpenChange={onOpenChange} />);
    await user.click(screen.getByRole("button", { name: "Delete project" }));
    const overlay = document.querySelector('[data-slot="alert-dialog-overlay"]');
    if (!(overlay instanceof HTMLElement)) throw new Error("no overlay");
    await user.click(overlay);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await closed();
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByRole("button", { name: "Delete project" })).toHaveFocus();
  });

  it("a sync confirm closes immediately", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<Delete onConfirm={onConfirm} />);
    await user.click(screen.getByRole("button", { name: "Delete project" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await closed();
  });

  it("async confirm: pending blocks Cancel / Escape / repeat clicks, error stays open, success closes", async () => {
    const user = userEvent.setup();
    let current = deferred();
    const onConfirm = vi.fn(() => current.promise);
    render(<Delete onConfirm={onConfirm} />);
    await user.click(screen.getByRole("button", { name: "Delete project" }));
    const action = screen.getByRole("button", { name: "Delete" });
    await user.click(action);
    expect(action).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("alertdialog")).toHaveAttribute("aria-busy", "true");
    await user.click(action);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    const cancel = screen.getByRole("button", { name: "Cancel" });
    expect(cancel).toHaveAttribute("aria-disabled", "true");
    await user.click(cancel);
    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    await act(async () => current.reject(new Error("Server said no.")));
    expect(await screen.findByRole("alert")).toHaveTextContent("Server said no.");
    expect(action).not.toHaveAttribute("aria-busy");
    expect(action).toHaveAccessibleDescription("Server said no.");

    current = deferred();
    await user.click(action);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await act(async () => current.resolve());
    await closed();
  });

  it("cancelWhilePending lets Escape cancel and ignores the late result", async () => {
    const user = userEvent.setup();
    const current = deferred();
    const onOpenChange = vi.fn();
    render(
      <Delete cancelWhilePending onConfirm={() => current.promise} onOpenChange={onOpenChange} />,
    );
    await user.click(screen.getByRole("button", { name: "Delete project" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.keyboard("{Escape}");
    await closed();
    await act(async () => current.resolve());
    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
  });

  it("type-to-confirm keeps the action disabled until the word matches", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<Delete confirmWord="atlas" onConfirm={onConfirm} />);
    await user.click(screen.getByRole("button", { name: "Delete project" }));
    const action = screen.getByRole("button", { name: "Delete" });
    expect(action).toHaveAttribute("aria-disabled", "true");
    const input = screen.getByLabelText(/to confirm/);
    await user.type(input, "atl");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("That doesn’t match.")).toBeInTheDocument();
    await user.click(action);
    expect(onConfirm).not.toHaveBeenCalled();
    await user.type(input, "as");
    expect(action).not.toHaveAttribute("aria-disabled");
    await expectNoAxeViolations(document.body);
    await user.click(action);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await closed();
  });

  it("matchesConfirmWord handles spaces, case and empty words", () => {
    expect(matchesConfirmWord(" atlas ", "atlas")).toBe(true);
    expect(matchesConfirmWord("Atlas", "atlas")).toBe(false);
    expect(matchesConfirmWord("Atlas", "atlas", true)).toBe(true);
    expect(matchesConfirmWord("", "")).toBe(false);
  });

  it("controlled: Cancel asks to close; the dialog stays until the prop changes", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Delete open onOpenChange={onOpenChange} />);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });
});

describe("useConfirm", () => {
  function Asker({
    options,
    onResult,
  }: {
    options: ConfirmOptions;
    onResult: (v: boolean) => void;
  }) {
    const confirm = useConfirm();
    return <button onClick={async () => onResult(await confirm(options))}>Ask</button>;
  }

  it("resolves true on confirm and false on cancel / Escape", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    render(
      <ConfirmProvider>
        <Asker options={{ title: "Archive this?", confirmLabel: "Archive" }} onResult={onResult} />
      </ConfirmProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Ask" }));
    expect(screen.getByRole("alertdialog", { name: "Archive this?" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Archive" }));
    await waitFor(() => expect(onResult).toHaveBeenLastCalledWith(true));
    await closed();

    await user.click(screen.getByRole("button", { name: "Ask" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(onResult).toHaveBeenLastCalledWith(false));
    await closed();

    await user.click(screen.getByRole("button", { name: "Ask" }));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(onResult).toHaveBeenLastCalledWith(false));
    expect(onResult).toHaveBeenCalledTimes(3);
  });

  it("runs an async onConfirm with pending / error before resolving", async () => {
    const user = userEvent.setup();
    const onResult = vi.fn();
    const work = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("Nope"))
      .mockResolvedValueOnce(undefined);
    render(
      <ConfirmProvider>
        <Asker
          options={{ title: "Publish?", destructive: true, onConfirm: work }}
          onResult={onResult}
        />
      </ConfirmProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Ask" }));
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Nope");
    expect(onResult).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true));
  });

  it("throws outside a provider", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    function Bad() {
      useConfirm();
      return null;
    }
    expect(() => render(<Bad />)).toThrow(/ConfirmProvider/);
    error.mockRestore();
  });
});
