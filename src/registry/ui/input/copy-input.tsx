import * as React from "react";
import { Check, Copy } from "lucide-react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, type SlotClassNames } from "@/lib/compose";
import { duration, ease } from "@/lib/motion";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useFieldContext } from "@/lib/use-field";
import { Input, InputAction, InputGroup, type InputProps } from "./input";

export type CopyStatus = "idle" | "copied" | "error";

type CopySlot = "root" | "input" | "button" | "status";

export type CopyInputProps = Omit<
  InputProps,
  "value" | "defaultValue" | "onChange" | "readOnly" | "classNames"
> & {
  /** The text shown and copied. */
  value: string;
  /** Button name. Default "Copy". */
  copyLabel?: string;
  /** Status announced after a successful copy. Default "Copied". */
  copiedLabel?: string;
  /** Shown when the Clipboard API is unavailable or refuses. Default "Press Ctrl+C to copy" (⌘C on Apple). */
  fallbackMessage?: string;
  onCopied?: (value: string) => void;
  onCopyError?: (error: unknown) => void;
  /** Select the whole value when the input gets focus. Default true. */
  selectOnFocus?: boolean;
  /** `className` targets the field box (InputGroup); these target the other parts. */
  classNames?: SlotClassNames<CopySlot>;
};

/** How long the "Copied" state stays before resetting. */
const COPIED_RESET_MS = 2000;
/** The manual-copy hint stays a little longer (it asks the user to act). */
const ERROR_RESET_MS = 4000;

const noopSubscribe = () => () => {};
function useIsApple() {
  return React.useSyncExternalStore(
    noopSubscribe,
    () => /Mac|iPhone|iPad|iPod/.test(navigator.userAgent),
    () => false,
  );
}

/**
 * Read-only value with a copy button (API keys, share links, install commands). Uses
 * `navigator.clipboard.writeText`; on success the icon swaps to a check and "Copied" is
 * announced politely for ~2s (timer cleared on repeat / unmount). If the Clipboard API is
 * missing or refuses (insecure context, permissions), the text is selected and a "Press Ctrl+C
 * to copy" hint is shown instead. Never throws.
 *
 * `data-state="idle|copied|error"` on the root for styling.
 */
export function CopyInput({
  value,
  copyLabel = "Copy",
  copiedLabel = "Copied",
  fallbackMessage,
  onCopied,
  onCopyError,
  selectOnFocus = true,
  size,
  className,
  classNames,
  ref,
  onFocus,
  ...rest
}: CopyInputProps) {
  const reduceMotion = useReducedMotionConfig();
  const isApple = useIsApple();
  const field = useFieldContext();
  const [status, setStatus] = React.useState<CopyStatus>("idle");
  const localRef = React.useRef<HTMLInputElement>(null);
  const mergedRef = useMergedRefs<HTMLInputElement>(localRef, ref);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const run = React.useRef(0);

  // Unmount: drop pending timers and ignore in-flight clipboard results.
  React.useEffect(
    () => () => {
      clearTimeout(timer.current);
      run.current++;
    },
    [],
  );

  const settle = (next: CopyStatus) => {
    clearTimeout(timer.current);
    setStatus(next);
    timer.current = setTimeout(
      () => setStatus("idle"),
      next === "copied" ? COPIED_RESET_MS : ERROR_RESET_MS,
    );
  };

  const copy = async () => {
    const id = ++run.current;
    const text = localRef.current?.value ?? value;
    try {
      if (typeof navigator === "undefined" || !("clipboard" in navigator)) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(text);
      if (id !== run.current) return;
      settle("copied");
      onCopied?.(text);
    } catch (error) {
      if (id !== run.current) return;
      const input = localRef.current;
      if (input) {
        input.focus();
        input.select();
      }
      settle("error");
      onCopyError?.(error);
    }
  };

  const message =
    status === "copied"
      ? copiedLabel
      : status === "error"
        ? (fallbackMessage ?? `Press ${isApple ? "⌘C" : "Ctrl+C"} to copy`)
        : "";

  const iconMotion = reduceMotion
    ? { initial: false as const, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, scale: 0.5 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.5 },
      };

  return (
    <div
      data-slot="copy-input"
      data-state={status}
      className={cn("grid w-full min-w-0 gap-1.5", classNames?.root)}
    >
      <InputGroup size={size} className={className}>
        <Input
          ref={mergedRef}
          size={size}
          spellCheck={false}
          {...rest}
          value={value}
          readOnly
          className={cn("truncate", classNames?.input)}
          onFocus={composeEventHandlers(onFocus, (event) => {
            if (selectOnFocus) event.currentTarget.select();
          })}
        />
        <InputAction
          aria-label={copyLabel}
          data-slot="copy-input-button"
          data-state={status}
          disabled={rest.disabled ?? field?.disabled}
          className={cn("relative", classNames?.button)}
          onClick={() => void copy()}
        >
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={status === "copied" ? "check" : "copy"}
              className="flex items-center justify-center"
              transition={{ duration: duration.fast, ease: ease.out }}
              {...iconMotion}
            >
              {status === "copied" ? (
                <Check aria-hidden className="text-foreground" />
              ) : (
                <Copy aria-hidden />
              )}
            </motion.span>
          </AnimatePresence>
        </InputAction>
      </InputGroup>
      <p
        role="status"
        data-slot="copy-input-status"
        className={cn(
          "text-xs text-muted-foreground empty:hidden",
          status === "error" && "text-foreground",
          classNames?.status,
        )}
      >
        {message}
      </p>
    </div>
  );
}
