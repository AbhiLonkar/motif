import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { AlertCircle, RotateCcw, X } from "lucide-react";
import {
  AnimatePresence,
  motion,
  useReducedMotionConfig,
  type TargetAndTransition,
  type Transition,
} from "motion/react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, type SlotClassNames } from "@/lib/compose";
import { duration, ease } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useMediaQuery } from "@/lib/use-media-query";
import { zIndexVar } from "@/lib/floating";
import {
  OverlayDepthProvider,
  OverlayPortal,
  useOverlay,
  useVisualViewportVars,
  type DismissAttemptHandler,
  type FocusTarget,
  type OverlayDismissSource,
  type OverlayDismissible,
  type UseFocusTrapOptions,
} from "@/lib/overlay";

export { type OverlayDismissible, type DismissAttemptHandler } from "@/lib/overlay";

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

/** Where the trigger was when the dialog opened (for scale-from-trigger), and its direction. */
export interface DialogOrigin {
  /** Trigger centre minus viewport centre, px. */
  x: number;
  y: number;
  dir: "ltr" | "rtl";
}

interface DialogContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  modal: boolean;
  dismissible: OverlayDismissible;
  onDismissAttempt?: DismissAttemptHandler;
  contentId: string;
  titleId: string;
  descriptionId: string;
  hasTitle: boolean;
  hasDescription: boolean;
  registerTitle: () => () => void;
  registerDescription: () => () => void;
  trigger: HTMLElement | null;
  setTrigger: (node: HTMLElement | null) => void;
  origin: DialogOrigin | null;
  setOrigin: (origin: DialogOrigin | null) => void;
}

const DialogContext = React.createContext<DialogContextValue | null>(null);

interface DialogContentContextValue {
  requestClose: (source: OverlayDismissSource) => Promise<boolean>;
}
const DialogContentContext = React.createContext<DialogContentContextValue | null>(null);

function useDialogContext(component: string) {
  const ctx = React.useContext(DialogContext);
  if (!ctx) throw new Error(`<${component}> must be used inside <Dialog>.`);
  return ctx;
}

/**
 * Access the surrounding dialog: `close()` closes immediately (use after a successful form
 * submit), `requestClose(source)` goes through `dismissible` / `onDismissAttempt` like the
 * close button does.
 */
export function useDialog() {
  const ctx = useDialogContext("useDialog");
  const content = React.useContext(DialogContentContext);
  const { setOpen } = ctx;
  return {
    open: ctx.open,
    setOpen,
    close: React.useCallback(() => setOpen(false), [setOpen]),
    requestClose: React.useCallback(
      async (source: OverlayDismissSource = "close-button") => {
        if (content) return content.requestClose(source);
        setOpen(false);
        return true;
      },
      [content, setOpen],
    ),
  };
}

/** Counts mounted parts (title / description) so ARIA ids only point at elements that exist. */
function usePartRegistry() {
  const [count, setCount] = React.useState(0);
  const register = React.useCallback(() => {
    setCount((c) => c + 1);
    return () => setCount((c) => c - 1);
  }, []);
  return [count > 0, register] as const;
}

/* -------------------------------------------------------------------------------------------------
 * Dialog (root)
 * -----------------------------------------------------------------------------------------------*/

export interface DialogProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Modal (default): traps focus, hides + inerts the page, locks scroll, shows a backdrop. */
  modal?: boolean;
  /** Which sources may close it (`escape`, `outsidePress`, `closeButton`). Default true. */
  dismissible?: OverlayDismissible;
  /**
   * Intercept closing by Escape / outside press / close button: return `false` or a promise of
   * `false` to stay open (e.g. confirm discarding unsaved changes).
   */
  onDismissAttempt?: DismissAttemptHandler;
  children?: React.ReactNode;
}

/**
 * APG "Dialog (Modal)". Compound: `Dialog`, `DialogTrigger`, `DialogContent`, `DialogHeader`,
 * `DialogTitle`, `DialogDescription`, `DialogBody`, `DialogFooter`, `DialogClose`.
 * Built on `useOverlay` (`@/lib/overlay`): portal, layer stack (Escape closes only the top-most
 * layer), scroll lock, inert background, focus trap with focus return.
 */
export function Dialog({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  modal = true,
  dismissible = true,
  onDismissAttempt,
  children,
}: DialogProps) {
  const [open, setOpen] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const baseId = React.useId();
  const [hasTitle, registerTitle] = usePartRegistry();
  const [hasDescription, registerDescription] = usePartRegistry();
  const [trigger, setTrigger] = React.useState<HTMLElement | null>(null);
  const [origin, setOrigin] = React.useState<DialogOrigin | null>(null);

  const value = React.useMemo<DialogContextValue>(
    () => ({
      open,
      setOpen,
      modal,
      dismissible,
      onDismissAttempt,
      contentId: `${baseId}-content`,
      titleId: `${baseId}-title`,
      descriptionId: `${baseId}-description`,
      hasTitle,
      hasDescription,
      registerTitle,
      registerDescription,
      trigger,
      setTrigger,
      origin,
      setOrigin,
    }),
    [
      open,
      setOpen,
      modal,
      dismissible,
      onDismissAttempt,
      baseId,
      hasTitle,
      hasDescription,
      registerTitle,
      registerDescription,
      trigger,
      origin,
    ],
  );
  return <DialogContext value={value}>{children}</DialogContext>;
}

/* -------------------------------------------------------------------------------------------------
 * Shared button styles (inlined: no cross-family imports)
 * -----------------------------------------------------------------------------------------------*/

/** Button styles used by dialog parts and demos (mirrors the Buttons family look). */
export const dialogButtonVariants = cva(
  [
    "inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md px-4 text-sm font-medium whitespace-nowrap select-none",
    "transition-[color,background-color,border-color,opacity] duration-motion-fast ease-motion-out",
    "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-60",
    "[&_svg]:size-4 [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        outline: "border border-input bg-background hover:bg-accent hover:text-accent-foreground",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

/* -------------------------------------------------------------------------------------------------
 * Trigger / Close
 * -----------------------------------------------------------------------------------------------*/

export type DialogTriggerProps = React.ComponentProps<"button">;

/** Opens the dialog. `aria-haspopup="dialog"`, `aria-expanded`, `aria-controls`. */
export function DialogTrigger({ onClick, ref, className, type, ...props }: DialogTriggerProps) {
  const ctx = useDialogContext("DialogTrigger");
  const merged = useMergedRefs(ref, ctx.setTrigger);
  return (
    <button
      ref={merged}
      type={type ?? "button"}
      aria-haspopup="dialog"
      aria-expanded={ctx.open}
      aria-controls={ctx.open ? ctx.contentId : undefined}
      data-slot="dialog-trigger"
      data-state={ctx.open ? "open" : "closed"}
      className={className}
      onClick={composeEventHandlers(onClick, (event) => {
        const node = event.currentTarget;
        const rect = node.getBoundingClientRect();
        ctx.setOrigin({
          x: rect.left + rect.width / 2 - window.innerWidth / 2,
          y: rect.top + rect.height / 2 - window.innerHeight / 2,
          dir: getComputedStyle(node).direction === "rtl" ? "rtl" : "ltr",
        });
        ctx.setOpen(true);
      })}
      {...props}
    />
  );
}

export type DialogCloseProps = React.ComponentProps<"button">;

/** Closes the dialog (through `dismissible.closeButton` and `onDismissAttempt`). */
export function DialogClose({ onClick, className, type, ...props }: DialogCloseProps) {
  const { requestClose } = useDialog();
  return (
    <button
      type={type ?? "button"}
      data-slot="dialog-close"
      className={className}
      onClick={composeEventHandlers(onClick, () => {
        void requestClose("close-button");
      })}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content
 * -----------------------------------------------------------------------------------------------*/

export const dialogContentVariants = cva(
  [
    "[--dialog-padding:1.5rem] [--dialog-radius:calc(var(--radius)+4px)]",
    "pointer-events-auto relative flex w-full min-w-0 flex-col overflow-hidden rounded-(--dialog-radius) border border-border bg-background text-foreground shadow-xl outline-none",
    // Never taller than what's visible (the on-screen keyboard shrinks the visual viewport).
    "max-h-[calc(var(--visual-viewport-height,100dvh)-2rem)]",
  ],
  {
    variants: {
      size: {
        sm: "max-w-sm",
        md: "max-w-lg",
        lg: "max-w-2xl",
        xl: "max-w-4xl",
        full: "h-[calc(var(--visual-viewport-height,100dvh)-2rem)] max-w-none",
      },
      mobile: {
        default: "",
        fullscreen:
          "max-sm:h-(--visual-viewport-height,100dvh) max-sm:max-h-none max-sm:max-w-none max-sm:rounded-none max-sm:border-0",
        sheet:
          "max-sm:max-h-[calc(var(--visual-viewport-height,100dvh)-3rem)] max-sm:max-w-none max-sm:rounded-b-none max-sm:border-b-0 max-sm:pb-[env(safe-area-inset-bottom)]",
      },
    },
    defaultVariants: { size: "md", mobile: "default" },
  },
);

type ContentCva = VariantProps<typeof dialogContentVariants>;
export type DialogSize = NonNullable<ContentCva["size"]>;
export type DialogMobile = NonNullable<ContentCva["mobile"]>;

export type DialogContentSlot = "positioner" | "overlay" | "close";

/** Enter / exit animation for a content variant. */
export interface DialogAnimation {
  initial: TargetAndTransition;
  animate: TargetAndTransition;
  exit: TargetAndTransition;
  transition?: Transition;
}

export interface DialogAnimationContext {
  reduced: boolean;
  origin: DialogOrigin | null;
  /** Below the `sm` breakpoint (the mobile layout is active). */
  small: boolean;
  mobile: DialogMobile;
}

/** Default: fade + slight scale (a slide-up on mobile sheets); reduced motion = fade. */
export function defaultDialogAnimation({ reduced, small, mobile }: DialogAnimationContext) {
  if (reduced) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: duration.fast },
    } satisfies DialogAnimation;
  }
  if (small && mobile === "sheet") {
    return {
      initial: { y: "100%" },
      animate: { y: 0 },
      exit: { y: "100%" },
      transition: { duration: duration.base, ease: ease.out },
    } satisfies DialogAnimation;
  }
  return {
    initial: { opacity: 0, scale: 0.96, y: 8 },
    animate: { opacity: 1, scale: 1, y: 0 },
    exit: { opacity: 0, scale: 0.96, y: 8 },
    transition: { duration: duration.base, ease: ease.out },
  } satisfies DialogAnimation;
}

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

export type DialogContentProps = Omit<React.ComponentProps<"div">, MotionConflicts> & {
  size?: DialogSize | null;
  /** Layout below `sm`: centred (default), full screen, or a bottom sheet. */
  mobile?: DialogMobile | null;
  /** Render the top-end × button. Default true. */
  showCloseButton?: boolean;
  /** Accessible name of the × button. Default "Close". */
  closeLabel?: string;
  /**
   * Initial focus: "first" tabbable (default), "container" (the dialog itself: use for long
   * text), an element / ref, or false.
   */
  initialFocus?: UseFocusTrapOptions["initialFocus"];
  /** Where focus goes on close. Default: the element focused before opening (the trigger). */
  finalFocus?: FocusTarget;
  /** Portal target. Default document.body; null renders in place. */
  container?: HTMLElement | null;
  /** Text direction of the portalled content. Default: the trigger's direction. */
  dir?: "ltr" | "rtl";
  classNames?: SlotClassNames<DialogContentSlot>;
  /** Replace the enter / exit animation (variants use this). */
  animation?: (context: DialogAnimationContext) => DialogAnimation;
};

/** Safe in browsers without a `process` global (Vite) and in Node. */
function isProduction() {
  const env = (globalThis as unknown as { process?: { env?: { NODE_ENV?: string } } }).process?.env;
  return env?.NODE_ENV === "production";
}

export function DialogContent({
  size,
  mobile,
  showCloseButton = true,
  closeLabel = "Close",
  initialFocus,
  finalFocus,
  container,
  dir,
  classNames,
  animation = defaultDialogAnimation,
  className,
  style,
  children,
  ref,
  ...props
}: DialogContentProps) {
  const ctx = useDialogContext("DialogContent");
  const reduced = useReducedMotionConfig() ?? false;
  const small = useMediaQuery("(max-width: 639.98px)");
  const [root, setRoot] = React.useState<HTMLDivElement | null>(null);
  const [element, setElement] = React.useState<HTMLDivElement | null>(null);
  const contentRef = useMergedRefs(ref, setElement);
  const { setOpen, trigger } = ctx;

  const { requestClose } = useOverlay({
    open: ctx.open,
    onClose: () => setOpen(false),
    element,
    root,
    modal: ctx.modal,
    dismissible: ctx.dismissible,
    onDismissAttempt: ctx.onDismissAttempt,
    initialFocus,
    finalFocus,
    // Non-modal: pressing the trigger toggles it instead of counting as an outside press.
    getInsideElements: () => [trigger],
  });
  useVisualViewportVars(ctx.open, root);

  // Dev: a dialog needs an accessible name (warn once per instance).
  const warnedRef = React.useRef(false);
  React.useEffect(() => {
    if (!element || isProduction() || warnedRef.current) return;
    const named =
      element.hasAttribute("aria-label") ||
      (element.getAttribute("aria-labelledby") ?? "") !== "" ||
      element.querySelector('[data-slot="dialog-title"]') !== null;
    if (!named) {
      warnedRef.current = true;
      console.warn(
        "[Dialog] DialogContent has no accessible name. Add a <DialogTitle> (it can be visually hidden with `srOnly`) or aria-label.",
      );
    }
  }, [element]);

  const contentValue = React.useMemo(() => ({ requestClose }), [requestClose]);
  const anim = animation({ reduced, origin: ctx.origin, small, mobile: mobile ?? "default" });
  const resolvedDir = dir ?? ctx.origin?.dir;
  const modal = ctx.modal;
  const mobileLayout = mobile ?? "default";

  return (
    <DialogContentContext value={contentValue}>
      <OverlayPortal container={container}>
        <AnimatePresence>
          {ctx.open ? (
            <div
              key="dialog"
              ref={setRoot}
              dir={resolvedDir}
              data-slot="dialog-positioner"
              style={{ zIndex: zIndexVar(modal ? "modal" : "popover") }}
              className={cn(
                "fixed inset-0 flex items-center justify-center p-4",
                !modal && "pointer-events-none",
                mobileLayout === "fullscreen" && "max-sm:p-0",
                mobileLayout === "sheet" && "max-sm:items-end max-sm:p-0",
                classNames?.positioner,
              )}
            >
              {modal ? (
                <motion.div
                  data-slot="dialog-overlay"
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-0 bg-foreground/40 backdrop-blur-[2px] dark:bg-background/70",
                    classNames?.overlay,
                  )}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduced ? duration.fast : duration.base }}
                />
              ) : null}
              <motion.div
                ref={contentRef}
                id={ctx.contentId}
                role="dialog"
                aria-modal={modal || undefined}
                aria-labelledby={ctx.hasTitle ? ctx.titleId : undefined}
                aria-describedby={ctx.hasDescription ? ctx.descriptionId : undefined}
                tabIndex={-1}
                data-slot="dialog-content"
                data-state={ctx.open ? "open" : "closed"}
                data-size={size ?? "md"}
                data-mobile={mobileLayout}
                className={cn(dialogContentVariants({ size, mobile }), className)}
                style={style}
                initial={anim.initial}
                animate={anim.animate}
                exit={anim.exit}
                transition={anim.transition}
                {...props}
              >
                <OverlayDepthProvider>{children}</OverlayDepthProvider>
                {showCloseButton ? (
                  <button
                    type="button"
                    data-slot="dialog-close-button"
                    aria-label={closeLabel}
                    onClick={() => void requestClose("close-button")}
                    className={cn(
                      "absolute end-3 top-3 inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground",
                      "transition-colors duration-motion-fast hover:bg-accent hover:text-accent-foreground",
                      "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      classNames?.close,
                    )}
                  >
                    <X aria-hidden="true" className="size-4" />
                  </button>
                ) : null}
              </motion.div>
            </div>
          ) : null}
        </AnimatePresence>
      </OverlayPortal>
    </DialogContentContext>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Layout parts
 * -----------------------------------------------------------------------------------------------*/

export function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn(
        "flex shrink-0 flex-col gap-1.5 p-(--dialog-padding) pe-12 pb-3 text-start",
        className,
      )}
      {...props}
    />
  );
}

export type DialogTitleProps = React.ComponentProps<"h2"> & {
  /** Visually hidden but still the dialog's accessible name. */
  srOnly?: boolean;
};

export function DialogTitle({ srOnly = false, className, ...props }: DialogTitleProps) {
  const ctx = useDialogContext("DialogTitle");
  const { registerTitle } = ctx;
  React.useEffect(() => registerTitle(), [registerTitle]);
  return (
    <h2
      id={ctx.titleId}
      data-slot="dialog-title"
      className={cn(
        "text-lg leading-tight font-semibold tracking-tight",
        srOnly && "sr-only",
        className,
      )}
      {...props}
    />
  );
}

export function DialogDescription({ className, ...props }: React.ComponentProps<"p">) {
  const ctx = useDialogContext("DialogDescription");
  const { registerDescription } = ctx;
  React.useEffect(() => registerDescription(), [registerDescription]);
  return (
    <p
      id={ctx.descriptionId}
      data-slot="dialog-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export type DialogBodyStatus = "idle" | "loading" | "error";

export type DialogBodyProps = React.ComponentProps<"div"> & {
  /** Async content: "loading" shows skeleton rows, "error" shows the message + retry. */
  status?: DialogBodyStatus;
  /** Number of skeleton rows while loading. Default 3. */
  skeletonRows?: number;
  loadingLabel?: string;
  errorMessage?: React.ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
};

/**
 * The scrolling region between the (fixed) header and footer. With `status`, it doubles as the
 * async-content shell: skeleton rows while loading, an alert + Retry on error.
 */
export function DialogBody({
  status = "idle",
  skeletonRows = 3,
  loadingLabel = "Loading…",
  errorMessage = "Something went wrong.",
  onRetry,
  retryLabel = "Try again",
  className,
  children,
  ...props
}: DialogBodyProps) {
  const rows = Number.isFinite(skeletonRows)
    ? Math.min(Math.max(1, Math.round(skeletonRows)), 12)
    : 3;
  return (
    <div
      data-slot="dialog-body"
      data-state={status}
      aria-busy={status === "loading" || undefined}
      className={cn("min-h-0 flex-1 overflow-y-auto px-(--dialog-padding) py-2", className)}
      {...props}
    >
      {status === "loading" ? (
        <div data-slot="dialog-skeleton" className="grid gap-3 py-1">
          <span className="sr-only">{loadingLabel}</span>
          {Array.from({ length: rows }, (_, i) => (
            <div
              key={i}
              aria-hidden="true"
              className={cn(
                "h-4 rounded bg-muted motion-safe:animate-pulse",
                i === rows - 1 ? "w-3/5" : "w-full",
              )}
            />
          ))}
        </div>
      ) : status === "error" ? (
        <div
          data-slot="dialog-error"
          role="alert"
          className="flex flex-col items-start gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm"
        >
          <p className="flex items-center gap-2 text-foreground">
            <AlertCircle aria-hidden="true" className="size-4 shrink-0 text-destructive" />
            {errorMessage}
          </p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className={cn(dialogButtonVariants({ variant: "outline" }), "h-8 px-3")}
            >
              <RotateCcw aria-hidden="true" />
              {retryLabel}
            </button>
          ) : null}
        </div>
      ) : (
        children
      )}
    </div>
  );
}

export function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex shrink-0 flex-col-reverse gap-2 p-(--dialog-padding) pt-3 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}
