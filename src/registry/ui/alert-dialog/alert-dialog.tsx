import * as React from "react";
import { cva } from "class-variance-authority";
import { AlertCircle, LoaderCircle } from "lucide-react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr } from "@/lib/compose";
import { duration, ease } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { zIndexVar } from "@/lib/floating";
import {
  OverlayDepthProvider,
  OverlayPortal,
  useOverlay,
  useVisualViewportVars,
  type FocusTarget,
} from "@/lib/overlay";

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

type ConfirmHandler = () => unknown;

interface AlertDialogContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  contentId: string;
  titleId: string;
  descriptionId: string;
  errorId: string;
  hasTitle: boolean;
  hasDescription: boolean;
  registerTitle: () => () => void;
  registerDescription: () => () => void;
  setTrigger: (node: HTMLElement | null) => void;
  cancelButton: HTMLElement | null;
  setCancelButton: (node: HTMLElement | null) => void;
  pending: boolean;
  error: string | null;
  /** Cancel / Escape allowed right now. */
  canCancel: boolean;
  /** Something (e.g. type-to-confirm) is blocking the action. */
  actionBlocked: boolean;
  setActionBlocked: (blocked: boolean) => void;
  confirm: (handler: ConfirmHandler | undefined) => Promise<void>;
  cancel: () => void;
}

const AlertDialogContext = React.createContext<AlertDialogContextValue | null>(null);

function useAlertDialogContext(component: string) {
  const ctx = React.useContext(AlertDialogContext);
  if (!ctx) throw new Error(`<${component}> must be used inside <AlertDialog>.`);
  return ctx;
}

/** State of the surrounding alert dialog (for custom parts such as a type-to-confirm field). */
export function useAlertDialog() {
  const ctx = useAlertDialogContext("useAlertDialog");
  return {
    open: ctx.open,
    pending: ctx.pending,
    error: ctx.error,
    actionBlocked: ctx.actionBlocked,
    setActionBlocked: ctx.setActionBlocked,
    cancel: ctx.cancel,
  };
}

function usePartRegistry() {
  const [count, setCount] = React.useState(0);
  const register = React.useCallback(() => {
    setCount((c) => c + 1);
    return () => setCount((c) => c - 1);
  }, []);
  return [count > 0, register] as const;
}

function errorText(error: unknown, fallback: string) {
  if (typeof error === "string" && error) return error;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

/* -------------------------------------------------------------------------------------------------
 * Root
 * -----------------------------------------------------------------------------------------------*/

export interface AlertDialogProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * Allow Cancel / Escape while an async confirm is pending (the pending promise is then
   * ignored). Default false: cancel and Escape are disabled until it settles.
   */
  cancelWhilePending?: boolean;
  /** Message when a confirm rejects without a usable message. */
  errorMessage?: string;
  children?: React.ReactNode;
}

/**
 * APG "Alert Dialog": `role="alertdialog"`, never closed by an outside press, Escape = Cancel,
 * initial focus on the least destructive action (Cancel). `AlertDialogAction`'s `onConfirm`
 * may return a promise: the action shows a spinner (`aria-busy`), Cancel / Escape are disabled
 * meanwhile, a rejection shows the error inside, success closes.
 */
export function AlertDialog({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  cancelWhilePending = false,
  errorMessage = "Something went wrong. Try again.",
  children,
}: AlertDialogProps) {
  const [open, setOpenState] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const baseId = React.useId();
  const [hasTitle, registerTitle] = usePartRegistry();
  const [hasDescription, registerDescription] = usePartRegistry();
  const [, setTrigger] = React.useState<HTMLElement | null>(null);
  const [cancelButton, setCancelButton] = React.useState<HTMLElement | null>(null);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [actionBlocked, setActionBlocked] = React.useState(false);
  const runId = React.useRef(0);

  // Ignore any pending confirm after unmount.
  React.useEffect(
    () => () => {
      runId.current += 1;
    },
    [],
  );

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!next) {
        runId.current += 1; // a closed dialog ignores late results
        setPending(false);
      }
      setError(null);
      setOpenState(next);
    },
    [setOpenState],
  );

  const canCancel = !pending || cancelWhilePending;

  const confirm = React.useCallback(
    async (handler: ConfirmHandler | undefined) => {
      if (pending) return;
      const id = ++runId.current;
      setError(null);
      let result: unknown;
      try {
        result = handler?.();
      } catch (thrown) {
        setError(errorText(thrown, errorMessage));
        return;
      }
      if (result instanceof Promise) {
        setPending(true);
        try {
          await result;
        } catch (thrown) {
          if (id !== runId.current) return;
          setPending(false);
          setError(errorText(thrown, errorMessage));
          return;
        }
        if (id !== runId.current) return;
        setPending(false);
      }
      setOpen(false);
    },
    [pending, errorMessage, setOpen],
  );

  const cancel = React.useCallback(() => {
    if (!canCancel) return;
    setOpen(false);
  }, [canCancel, setOpen]);

  const value = React.useMemo<AlertDialogContextValue>(
    () => ({
      open,
      setOpen,
      contentId: `${baseId}-content`,
      titleId: `${baseId}-title`,
      descriptionId: `${baseId}-description`,
      errorId: `${baseId}-error`,
      hasTitle,
      hasDescription,
      registerTitle,
      registerDescription,
      setTrigger,
      cancelButton,
      setCancelButton,
      pending,
      error,
      canCancel,
      actionBlocked,
      setActionBlocked,
      confirm,
      cancel,
    }),
    [
      open,
      setOpen,
      baseId,
      hasTitle,
      hasDescription,
      registerTitle,
      registerDescription,
      cancelButton,
      pending,
      error,
      canCancel,
      actionBlocked,
      confirm,
      cancel,
    ],
  );
  return <AlertDialogContext value={value}>{children}</AlertDialogContext>;
}

/* -------------------------------------------------------------------------------------------------
 * Buttons
 * -----------------------------------------------------------------------------------------------*/

export const alertDialogButtonVariants = cva(
  [
    "relative inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md px-4 text-sm font-medium whitespace-nowrap select-none",
    "transition-[color,background-color,border-color,opacity] duration-motion-fast ease-motion-out",
    "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "aria-disabled:cursor-not-allowed aria-disabled:not-data-loading:opacity-50 data-loading:cursor-wait",
    "[&_svg]:size-4 [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive",
        outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export type AlertDialogTriggerProps = React.ComponentProps<"button">;

export function AlertDialogTrigger({ onClick, ref, type, ...props }: AlertDialogTriggerProps) {
  const ctx = useAlertDialogContext("AlertDialogTrigger");
  const merged = useMergedRefs(ref, ctx.setTrigger);
  return (
    <button
      ref={merged}
      type={type ?? "button"}
      aria-haspopup="dialog"
      aria-expanded={ctx.open}
      aria-controls={ctx.open ? ctx.contentId : undefined}
      data-slot="alert-dialog-trigger"
      data-state={ctx.open ? "open" : "closed"}
      onClick={composeEventHandlers(onClick, () => ctx.setOpen(true))}
      {...props}
    />
  );
}

export type AlertDialogCancelProps = React.ComponentProps<"button">;

/** The least destructive action: receives initial focus. Disabled while a confirm is pending. */
export function AlertDialogCancel({
  onClick,
  ref,
  className,
  type,
  ...props
}: AlertDialogCancelProps) {
  const ctx = useAlertDialogContext("AlertDialogCancel");
  const merged = useMergedRefs(ref, ctx.setCancelButton);
  const blocked = !ctx.canCancel;
  return (
    <button
      ref={merged}
      type={type ?? "button"}
      data-slot="alert-dialog-cancel"
      aria-disabled={blocked || undefined}
      data-disabled={dataAttr(blocked)}
      className={cn(alertDialogButtonVariants({ variant: "outline" }), className)}
      onClick={composeEventHandlers(onClick, () => ctx.cancel())}
      {...props}
    />
  );
}

export type AlertDialogActionProps = Omit<React.ComponentProps<"button">, "onClick"> & {
  /** Runs on activation. Return a promise for the pending / error / close-on-success flow. */
  onConfirm?: () => unknown;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  /** "destructive" for irreversible actions. Default "default". */
  variant?: "default" | "destructive";
  /** Accessible text while pending (the label stays visible). Default none. */
  pendingLabel?: string;
};

export function AlertDialogAction({
  onConfirm,
  onClick,
  variant = "default",
  pendingLabel,
  className,
  children,
  type,
  ...props
}: AlertDialogActionProps) {
  const ctx = useAlertDialogContext("AlertDialogAction");
  const inert = ctx.pending || ctx.actionBlocked;
  return (
    <button
      type={type ?? "button"}
      data-slot="alert-dialog-action"
      aria-disabled={inert || undefined}
      aria-busy={ctx.pending || undefined}
      aria-describedby={ctx.error ? ctx.errorId : undefined}
      data-loading={dataAttr(ctx.pending)}
      data-disabled={dataAttr(ctx.actionBlocked)}
      className={cn(alertDialogButtonVariants({ variant }), className)}
      onClick={composeEventHandlers(onClick, (event) => {
        if (inert) {
          event.preventDefault();
          return;
        }
        void ctx.confirm(onConfirm);
      })}
      {...props}
    >
      {ctx.pending ? (
        <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
      ) : null}
      {children}
      {ctx.pending && pendingLabel ? <span className="sr-only">{pendingLabel}</span> : null}
    </button>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content
 * -----------------------------------------------------------------------------------------------*/

type MotionConflicts =
  | "onAnimationStart"
  | "onAnimationEnd"
  | "onDrag"
  | "onDragStart"
  | "onDragEnd"
  | "onDragOver"
  | "onDragEnter"
  | "onDragLeave"
  | "onDrop";

export type AlertDialogContentSlot = "positioner" | "overlay" | "error";

export type AlertDialogContentProps = Omit<React.ComponentProps<"div">, MotionConflicts> & {
  /** Portal target. Default document.body. */
  container?: HTMLElement | null;
  /** Where focus goes on close. Default the trigger. */
  finalFocus?: FocusTarget;
  classNames?: Partial<Record<AlertDialogContentSlot, string>>;
};

export function AlertDialogContent({
  container,
  finalFocus,
  classNames,
  className,
  children,
  ref,
  ...props
}: AlertDialogContentProps) {
  const ctx = useAlertDialogContext("AlertDialogContent");
  const reduced = useReducedMotionConfig() ?? false;
  const [root, setRoot] = React.useState<HTMLDivElement | null>(null);
  const [element, setElement] = React.useState<HTMLDivElement | null>(null);
  const contentRef = useMergedRefs(ref, setElement);
  const { cancelButton, cancel } = ctx;

  useOverlay({
    open: ctx.open,
    // Every dismissal (Escape) means Cancel.
    onClose: cancel,
    element,
    root,
    modal: true,
    dismissible: { outsidePress: false, escape: ctx.canCancel, closeButton: true },
    // Least destructive action first; fall back to the first tabbable.
    initialFocus: () => cancelButton ?? undefined,
    finalFocus,
  });
  useVisualViewportVars(ctx.open, root);

  return (
    <OverlayPortal container={container}>
      <AnimatePresence>
        {ctx.open ? (
          <div
            key="alert-dialog"
            ref={setRoot}
            data-slot="alert-dialog-positioner"
            style={{ zIndex: zIndexVar("modal") }}
            className={cn(
              "fixed inset-0 flex items-center justify-center p-4",
              classNames?.positioner,
            )}
          >
            <motion.div
              data-slot="alert-dialog-overlay"
              aria-hidden="true"
              className={cn(
                "absolute inset-0 bg-foreground/40 dark:bg-background/70",
                classNames?.overlay,
              )}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: duration.fast }}
            />
            <motion.div
              ref={contentRef}
              id={ctx.contentId}
              role="alertdialog"
              aria-modal="true"
              aria-labelledby={ctx.hasTitle ? ctx.titleId : undefined}
              aria-describedby={ctx.hasDescription ? ctx.descriptionId : undefined}
              aria-busy={ctx.pending || undefined}
              tabIndex={-1}
              data-slot="alert-dialog-content"
              data-state={ctx.open ? "open" : "closed"}
              data-pending={dataAttr(ctx.pending)}
              className={cn(
                "[--alert-dialog-padding:1.5rem]",
                "relative grid w-full max-w-md gap-4 rounded-[calc(var(--radius)+4px)] border border-border bg-background p-(--alert-dialog-padding) text-foreground shadow-xl outline-none",
                "max-h-[calc(var(--visual-viewport-height,100dvh)-2rem)] overflow-y-auto",
                className,
              )}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              transition={{ duration: reduced ? duration.fast : duration.base, ease: ease.out }}
              {...props}
            >
              <OverlayDepthProvider>
                {children}
                {ctx.error ? (
                  <p
                    id={ctx.errorId}
                    role="alert"
                    data-slot="alert-dialog-error"
                    className={cn(
                      "flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-foreground",
                      classNames?.error,
                    )}
                  >
                    <AlertCircle
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-destructive"
                    />
                    {ctx.error}
                  </p>
                ) : null}
              </OverlayDepthProvider>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </OverlayPortal>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Layout parts
 * -----------------------------------------------------------------------------------------------*/

export function AlertDialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn("grid gap-1.5 text-start", className)}
      {...props}
    />
  );
}

export function AlertDialogTitle({ className, ...props }: React.ComponentProps<"h2">) {
  const ctx = useAlertDialogContext("AlertDialogTitle");
  const { registerTitle } = ctx;
  React.useEffect(() => registerTitle(), [registerTitle]);
  return (
    <h2
      id={ctx.titleId}
      data-slot="alert-dialog-title"
      className={cn("text-lg leading-tight font-semibold tracking-tight", className)}
      {...props}
    />
  );
}

export function AlertDialogDescription({ className, ...props }: React.ComponentProps<"p">) {
  const ctx = useAlertDialogContext("AlertDialogDescription");
  const { registerDescription } = ctx;
  React.useEffect(() => registerDescription(), [registerDescription]);
  return (
    <p
      id={ctx.descriptionId}
      data-slot="alert-dialog-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export function AlertDialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)}
      {...props}
    />
  );
}
