import * as React from "react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, type SlotClassNames } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";
import {
  TooltipPanel,
  TooltipProvider,
  useTooltip,
  type TooltipController,
  type TooltipPanelProps,
  type TooltipProviderProps,
  type UseTooltipOptions,
} from "@/lib/tooltip";

export { TooltipProvider, type TooltipProviderProps };

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

export type TooltipMode = "description" | "label";

interface TooltipContextValue {
  tooltip: TooltipController;
  mode: TooltipMode;
  label: string | undefined;
  contentId: string;
  descriptionId: string;
}

const TooltipContext = React.createContext<TooltipContextValue | null>(null);

function useTooltipContext(part: string) {
  const ctx = React.useContext(TooltipContext);
  if (!ctx) throw new Error(`<${part}> must be used inside <Tooltip>.`);
  return ctx;
}

/* -------------------------------------------------------------------------------------------------
 * Tooltip (root)
 * -----------------------------------------------------------------------------------------------*/

export type TooltipProps = UseTooltipOptions & {
  children?: React.ReactNode;
} & (
    | {
        /**
         * "description" (default): the tooltip adds to the trigger's own name via
         * `aria-describedby` (e.g. "Save" + "Saves a draft (Ctrl+S)").
         */
        mode?: "description";
        label?: never;
      }
    | {
        /**
         * "label": the tooltip text IS the trigger's name (icon-only buttons). The trigger gets
         * `aria-label={label}` and the visible tooltip is `aria-hidden`, so it is read once.
         */
        mode: "label";
        label: string;
      }
  );

/**
 * APG Tooltip + WCAG 1.4.13. Opens on hover (after the provider's delay) and on keyboard focus;
 * stays while the trigger or the tooltip is hovered or the trigger is focused (the pointer can
 * move onto it); closes on blur, pointer leave (after a short grace), activation and Escape (the
 * tooltip only: it is the top-most layer). No tooltip on tap (opt-in `longPress`). Tooltips are
 * supplementary: never put essential information or interactive content in one.
 */
export function Tooltip({ children, mode = "description", label, ...options }: TooltipProps) {
  const tooltip = useTooltip(options);
  const baseId = React.useId();
  const value = React.useMemo<TooltipContextValue>(
    () => ({
      tooltip,
      mode,
      label,
      contentId: `${baseId}-content`,
      descriptionId: `${baseId}-description`,
    }),
    [tooltip, mode, label, baseId],
  );
  return <TooltipContext.Provider value={value}>{children}</TooltipContext.Provider>;
}

/* -------------------------------------------------------------------------------------------------
 * Trigger
 * -----------------------------------------------------------------------------------------------*/

type TriggerHandlerName = keyof TooltipController["triggerHandlers"];
type AnyHandler = (event: React.SyntheticEvent) => void;

export type UseTooltipTriggerProps<E extends HTMLElement> = Partial<
  Pick<React.DOMAttributes<E>, TriggerHandlerName>
> & {
  ref?: React.Ref<E>;
  "aria-describedby"?: string;
  "aria-label"?: string;
};

/**
 * Props for a custom trigger element (link, input…): ref, hover / focus handlers, ARIA and
 * `data-state`. Handlers you pass are composed (yours run first; `preventDefault()` opts out).
 */
export function useTooltipTrigger<E extends HTMLElement = HTMLElement>(
  props: UseTooltipTriggerProps<E> = {},
) {
  const ctx = useTooltipContext("TooltipTrigger");
  const { tooltip, mode, label, descriptionId } = ctx;
  const ref = useMergedRefs<E>(props.ref, tooltip.setAnchor);
  // Every handler takes a React synthetic event (or nothing), so widen both sides to one type.
  const theirs = props as Partial<Record<TriggerHandlerName, AnyHandler>>;
  const ours = tooltip.triggerHandlers as Record<TriggerHandlerName, AnyHandler>;
  const compose = (key: TriggerHandlerName) => composeEventHandlers(theirs[key], ours[key]);
  return {
    ref,
    "data-state": tooltip.open ? (tooltip.instant ? "instant-open" : "delayed-open") : "closed",
    "aria-describedby":
      mode === "description"
        ? [props["aria-describedby"], descriptionId].filter(Boolean).join(" ")
        : props["aria-describedby"],
    "aria-label": mode === "label" ? (props["aria-label"] ?? label) : props["aria-label"],
    onPointerEnter: compose("onPointerEnter"),
    onPointerLeave: compose("onPointerLeave"),
    onPointerDown: compose("onPointerDown"),
    onPointerUp: compose("onPointerUp"),
    onPointerCancel: compose("onPointerCancel"),
    onFocus: compose("onFocus"),
    onBlur: compose("onBlur"),
  };
}

export type TooltipTriggerProps = React.ComponentProps<"button"> & {
  classNames?: SlotClassNames<"wrapper">;
};

/**
 * A `<button>` trigger. When `disabled`, a disabled button can't receive hover or focus, so it is
 * wrapped in a focusable `<span tabIndex={0}>` that carries the tooltip (and the description);
 * the button keeps `disabled` + `aria-disabled`.
 */
export function TooltipTrigger({
  className,
  classNames,
  disabled,
  type = "button",
  ref,
  onPointerEnter,
  onPointerLeave,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onFocus,
  onBlur,
  "aria-describedby": describedBy,
  "aria-label": ariaLabel,
  ...props
}: TooltipTriggerProps) {
  const handlers: UseTooltipTriggerProps<HTMLButtonElement> = {
    onPointerEnter,
    onPointerLeave,
    onPointerDown,
    onPointerUp,
    onPointerCancel,
    onFocus,
    onBlur,
  };
  const ctx = useTooltipContext("TooltipTrigger");

  const buttonTrigger = useTooltipTrigger<HTMLButtonElement>({
    ...(disabled ? {} : handlers),
    ref: disabled ? undefined : ref,
    "aria-describedby": describedBy,
    "aria-label": ariaLabel,
  });
  const wrapperTrigger = useTooltipTrigger<HTMLSpanElement>({
    "aria-describedby": undefined,
  });

  if (disabled) {
    return (
      <span
        {...wrapperTrigger}
        aria-label={undefined}
        aria-describedby={
          ctx.mode === "description" ? wrapperTrigger["aria-describedby"] : undefined
        }
        tabIndex={0}
        data-slot="tooltip-trigger-wrapper"
        data-disabled=""
        className={cn(
          "inline-flex rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          classNames?.wrapper,
        )}
      >
        <button
          type={type}
          ref={ref}
          disabled
          aria-disabled
          aria-label={buttonTrigger["aria-label"]}
          data-slot="tooltip-trigger"
          className={cn("pointer-events-none", className)}
          {...props}
        />
      </span>
    );
  }

  const { "data-state": state, ...triggerProps } = buttonTrigger;
  return (
    <button
      type={type}
      data-slot="tooltip-trigger"
      data-state={state}
      className={className}
      {...props}
      {...triggerProps}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content
 * -----------------------------------------------------------------------------------------------*/

/** `arrow` styles the floating panel's arrow element (data-slot="floating-arrow"). */
export type TooltipContentSlot = "content" | "arrow" | "description";

export type TooltipContentProps = Omit<TooltipPanelProps, "tooltip" | "children"> & {
  children?: React.ReactNode;
  classNames?: SlotClassNames<TooltipContentSlot>;
};

/**
 * The tooltip surface (role="tooltip"), positioned with the floating panel (collision-aware,
 * `side` default "top", optional `arrow`). Wraps text up to `--tooltip-max-width`. In
 * description mode a hidden copy (`data-slot="tooltip-description"`) is always rendered for
 * `aria-describedby`, so the description is available the moment focus lands.
 */
export function TooltipContent({
  children,
  className,
  classNames,
  arrow,
  arrowClassName,
  ...props
}: TooltipContentProps) {
  const ctx = useTooltipContext("TooltipContent");
  const { tooltip, mode, label, contentId, descriptionId } = ctx;
  const text = children ?? label;
  return (
    <>
      {mode === "description" ? (
        <span
          id={descriptionId}
          hidden
          data-slot="tooltip-description"
          className={classNames?.description}
        >
          {text}
        </span>
      ) : null}
      <TooltipPanel
        tooltip={tooltip}
        arrow={arrow}
        arrowClassName={cn("bg-(--tooltip-bg)", classNames?.arrow, arrowClassName)}
        className={cn(
          "[--tooltip-bg:var(--color-foreground)] [--tooltip-max-width:16rem]",
          className,
        )}
        {...props}
      >
        <div
          id={contentId}
          role="tooltip"
          aria-hidden={mode === "label" ? true : undefined}
          data-slot="tooltip-content"
          data-state={tooltip.open ? "open" : "closed"}
          className={cn(
            "w-max max-w-(--tooltip-max-width) rounded-md bg-(--tooltip-bg) px-2.5 py-1.5 text-xs leading-snug font-medium text-pretty break-words text-background shadow-md",
            classNames?.content,
          )}
        >
          {text}
        </div>
      </TooltipPanel>
    </>
  );
}
