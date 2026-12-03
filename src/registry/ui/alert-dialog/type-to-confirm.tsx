import * as React from "react";
import { cn } from "@/lib/utils";
import { useAlertDialog } from "./alert-dialog";

export type AlertDialogConfirmInputProps = Omit<
  React.ComponentProps<"input">,
  "value" | "defaultValue" | "onChange"
> & {
  /** The word the user must type (e.g. the project name). */
  confirmWord: string;
  /** Compare case-insensitively. Default false (exact match, surrounding spaces ignored). */
  ignoreCase?: boolean;
  /** Label. Default: “Type <word> to confirm”. */
  label?: React.ReactNode;
  /** Shown (politely) after the user typed something that doesn't match. */
  mismatchMessage?: React.ReactNode;
  onMatchChange?: (matches: boolean) => void;
};

/** Whether `value` matches `word` (trimmed; optionally case-insensitive; empty never matches). */
export function matchesConfirmWord(value: string, word: string, ignoreCase = false) {
  const normalise = (text: string) => (ignoreCase ? text.trim().toLowerCase() : text.trim());
  return normalise(word) !== "" && normalise(value) === normalise(word);
}

/**
 * Type-to-confirm for destructive alert dialogs: the dialog's Action stays disabled
 * (`aria-disabled`) until the input matches `confirmWord`. Labelled input with a polite
 * mismatch message once the user has typed.
 */
export function AlertDialogConfirmInput({
  confirmWord,
  ignoreCase = false,
  label,
  mismatchMessage = "That doesn’t match.",
  onMatchChange,
  className,
  id,
  onKeyDown,
  ...props
}: AlertDialogConfirmInputProps) {
  const { setActionBlocked, pending } = useAlertDialog();
  const autoId = React.useId();
  const inputId = id ?? `${autoId}-input`;
  const messageId = `${autoId}-message`;
  const [value, setValue] = React.useState("");
  const matches = matchesConfirmWord(value, confirmWord, ignoreCase);
  const showMismatch = value !== "" && !matches;

  // Block the Action while not matching; release on unmount.
  React.useEffect(() => {
    setActionBlocked(!matches);
    onMatchChange?.(matches);
  }, [matches, setActionBlocked, onMatchChange]);
  React.useEffect(() => () => setActionBlocked(false), [setActionBlocked]);

  return (
    <div data-slot="alert-dialog-confirm" className="grid gap-1.5">
      <label htmlFor={inputId} className="text-sm text-foreground">
        {label ?? (
          <>
            Type <strong className="font-semibold select-all">{confirmWord}</strong> to confirm
          </>
        )}
      </label>
      <input
        id={inputId}
        value={value}
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        readOnly={pending}
        aria-invalid={showMismatch || undefined}
        aria-describedby={showMismatch ? messageId : undefined}
        data-slot="alert-dialog-confirm-input"
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          // Enter must not submit an enclosing form before the word matches.
          if (event.key === "Enter" && !matches) event.preventDefault();
        }}
        className={cn(
          "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base text-foreground md:text-sm",
          "outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "aria-invalid:border-destructive aria-invalid:focus-visible:ring-destructive",
          className,
        )}
        {...props}
      />
      <p id={messageId} aria-live="polite" className="min-h-5 text-sm text-destructive">
        {showMismatch ? mismatchMessage : null}
      </p>
    </div>
  );
}
