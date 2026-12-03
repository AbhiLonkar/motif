import * as React from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
  type PopoverContentProps,
} from "./popover";

/** How long "Copied" stays before resetting, ms. */
const COPIED_RESET = 2000;

type CopyState = "idle" | "copied" | "error";

export type SharePopoverProps = {
  /** The link to share. */
  url: string;
  title?: string;
  description?: React.ReactNode;
  /** Visible label for the link field. Default "Link". */
  inputLabel?: string;
  copyLabel?: string;
  copiedLabel?: string;
  /** Shown when the Clipboard API is unavailable or refuses. */
  fallbackMessage?: string;
  onCopied?: (url: string) => void;
  /** Trigger content. Default "Share". */
  children?: React.ReactNode;
  /** Extra content under the link (share targets, permissions…). */
  footer?: React.ReactNode;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  triggerProps?: React.ComponentProps<"button">;
  contentProps?: Omit<PopoverContentProps, "children">;
};

/**
 * Share popover: a read-only link field with an inline copy button. Copying uses
 * `navigator.clipboard.writeText`; success swaps the icon and announces "Copied" politely, then
 * resets (timer cleared on repeat / close / unmount). If the clipboard is unavailable the link
 * is selected and a "Press Ctrl+C" hint is announced instead. Never throws.
 */
export function SharePopover({
  url,
  title = "Share",
  description,
  inputLabel = "Link",
  copyLabel = "Copy link",
  copiedLabel = "Copied",
  fallbackMessage,
  onCopied,
  children = "Share",
  footer,
  open,
  defaultOpen,
  onOpenChange,
  triggerProps,
  contentProps,
}: SharePopoverProps) {
  return (
    <Popover open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      <PopoverTrigger {...triggerProps}>{children}</PopoverTrigger>
      <PopoverContent size="lg" {...contentProps}>
        <div className="grid gap-3">
          <div className="grid gap-1">
            <PopoverTitle>{title}</PopoverTitle>
            {description ? <PopoverDescription>{description}</PopoverDescription> : null}
          </div>
          <CopyField
            url={url}
            inputLabel={inputLabel}
            copyLabel={copyLabel}
            copiedLabel={copiedLabel}
            fallbackMessage={fallbackMessage}
            onCopied={onCopied}
          />
          {footer}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function CopyField({
  url,
  inputLabel,
  copyLabel,
  copiedLabel,
  fallbackMessage,
  onCopied,
}: {
  url: string;
  inputLabel: string;
  copyLabel: string;
  copiedLabel: string;
  fallbackMessage?: string;
  onCopied?: (url: string) => void;
}) {
  const [state, setState] = React.useState<CopyState>("idle");
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const timer = React.useRef(0);
  const run = React.useRef(0);
  const inputId = React.useId();

  React.useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      run.current += 1;
    },
    [],
  );

  const isMac =
    typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
  const hint = fallbackMessage ?? `Press ${isMac ? "⌘" : "Ctrl"}+C to copy`;

  const copy = async () => {
    const id = ++run.current;
    window.clearTimeout(timer.current);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(url);
      if (id !== run.current) return;
      setState("copied");
      onCopied?.(url);
      timer.current = window.setTimeout(() => setState("idle"), COPIED_RESET);
    } catch {
      if (id !== run.current) return;
      inputRef.current?.focus();
      inputRef.current?.select();
      setState("error");
    }
  };

  return (
    <div data-slot="share-popover-field" data-state={state} className="grid gap-1.5">
      <label htmlFor={inputId} className="text-xs font-medium text-muted-foreground">
        {inputLabel}
      </label>
      <div className="flex min-w-0 gap-2">
        <input
          ref={inputRef}
          id={inputId}
          value={url}
          readOnly
          onFocus={(event) => event.currentTarget.select()}
          data-slot="share-popover-input"
          className="h-9 min-w-0 flex-1 rounded-md border border-input bg-muted/40 px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <button
          type="button"
          onClick={copy}
          data-slot="share-popover-copy"
          data-state={state}
          className={cn(
            "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors duration-motion-fast ease-motion-out outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            "[&_svg]:size-4",
          )}
        >
          {state === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
          {/* Stable name: the result is announced by the live region, not by renaming. */}
          <span>{copyLabel}</span>
        </button>
      </div>
      <p
        role="status"
        aria-live="polite"
        data-slot="share-popover-status"
        className={cn("min-h-4 text-xs text-muted-foreground", state === "idle" && "sr-only")}
      >
        {state === "copied" ? copiedLabel : state === "error" ? hint : ""}
      </p>
    </div>
  );
}
