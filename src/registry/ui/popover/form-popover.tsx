import * as React from "react";
import { cn } from "@/lib/utils";
import { useControllableState } from "@/lib/use-controllable-state";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
  popoverButtonClassName,
  type PopoverContentProps,
} from "./popover";

export type RenamePopoverProps = {
  /** Current name (pre-fills the input each time it opens). */
  value: string;
  /**
   * Save the new name. Return / resolve a string to show it as an error and stay open; throw /
   * reject to show a generic error. Resolving with nothing closes the popover.
   */
  onRename: (name: string) => void | string | Promise<void | string>;
  /** Sync validation; return a message to block saving. Default: non-empty after trimming. */
  validate?: (name: string) => string | null | undefined;
  /** Trigger content. Default "Rename". */
  children?: React.ReactNode;
  /** Popover title and input label. Default "Rename". */
  title?: string;
  inputLabel?: string;
  saveLabel?: string;
  cancelLabel?: string;
  maxLength?: number;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerProps?: React.ComponentProps<"button">;
  contentProps?: Omit<PopoverContentProps, "children">;
};

const defaultValidate = (name: string) => (name.trim() ? null : "Enter a name.");

/**
 * Quick rename: a popover form with one input, inline validation (on submit, then live while an
 * error shows), async save with a pending state, Enter to save, Escape to cancel. Focus lands in
 * the input with the text selected, and returns to the trigger on close.
 */
export function RenamePopover({
  value,
  onRename,
  validate = defaultValidate,
  children = "Rename",
  title = "Rename",
  inputLabel = "Name",
  saveLabel = "Save",
  cancelLabel = "Cancel",
  maxLength,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  triggerProps,
  contentProps,
}: RenamePopoverProps) {
  const [open, setOpen] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger {...triggerProps}>{children}</PopoverTrigger>
      <PopoverContent size="sm" {...contentProps}>
        {/* Remounted on every open: fresh draft, error and pending state. */}
        {open ? (
          <RenameForm
            value={value}
            onRename={onRename}
            validate={validate}
            title={title}
            inputLabel={inputLabel}
            saveLabel={saveLabel}
            cancelLabel={cancelLabel}
            maxLength={maxLength}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function RenameForm({
  value,
  onRename,
  validate,
  title,
  inputLabel,
  saveLabel,
  cancelLabel,
  maxLength,
  onDone,
}: Required<
  Pick<
    RenamePopoverProps,
    "value" | "onRename" | "validate" | "title" | "inputLabel" | "saveLabel" | "cancelLabel"
  >
> & { maxLength?: number; onDone: () => void }) {
  const [draft, setDraft] = React.useState(value);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const mounted = React.useRef(true);
  const baseId = React.useId();
  const inputId = `${baseId}-input`;
  const errorId = `${baseId}-error`;

  React.useEffect(() => {
    mounted.current = true;
    // Select the current name so typing replaces it.
    inputRef.current?.select();
    return () => {
      mounted.current = false;
    };
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const message = validate(draft) ?? null;
    if (message) {
      setError(message);
      inputRef.current?.focus();
      return;
    }
    setPending(true);
    try {
      const result = await onRename(draft.trim());
      if (!mounted.current) return;
      if (typeof result === "string" && result) {
        setError(result);
        setPending(false);
        inputRef.current?.focus();
        return;
      }
      onDone();
    } catch {
      if (!mounted.current) return;
      setError("Couldn't save. Try again.");
      setPending(false);
      inputRef.current?.focus();
    }
  };

  return (
    <form noValidate onSubmit={submit} data-slot="rename-popover-form" className="grid gap-3">
      <PopoverTitle>{title}</PopoverTitle>
      <div className="grid gap-1.5">
        <label htmlFor={inputId} className="text-xs font-medium text-muted-foreground">
          {inputLabel}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          value={draft}
          maxLength={maxLength}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          aria-errormessage={error ? errorId : undefined}
          readOnly={pending}
          onChange={(event) => {
            setDraft(event.target.value);
            if (error) setError(validate(event.target.value) ?? null);
          }}
          data-slot="rename-popover-input"
          className="h-9 w-full min-w-0 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
        />
        <p
          id={errorId}
          role="alert"
          data-slot="rename-popover-error"
          className={cn("text-xs text-destructive", !error && "sr-only")}
        >
          {error ?? ""}
        </p>
      </div>
      <div className="flex justify-end gap-2">
        <PopoverClose className="h-8 border-transparent px-2.5">{cancelLabel}</PopoverClose>
        <button
          type="submit"
          aria-busy={pending || undefined}
          aria-disabled={pending || undefined}
          data-slot="rename-popover-save"
          className={cn(
            popoverButtonClassName,
            "h-8 border-transparent bg-primary px-3 text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground aria-disabled:opacity-60",
          )}
        >
          {pending ? "Saving…" : saveLabel}
        </button>
      </div>
    </form>
  );
}
