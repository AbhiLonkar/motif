import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { joinIds, useFieldControl, warnIfUnlabelled } from "@/lib/use-field";

export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

/**
 * Root classes: size variables + colour variables. The track is `--switch-width` ×
 * `--switch-height`; the thumb is the height minus 0.25rem (0.125rem padding each side).
 */
export const switchVariants = cva(
  [
    "group/switch relative inline-flex max-w-full items-start gap-x-3 text-sm",
    "[--switch-off:var(--color-input)] [--switch-on:var(--color-primary)] [--switch-thumb-color:var(--color-background)]",
    "[--switch-thumb:calc(var(--switch-height)-0.25rem)] [--switch-travel:calc(var(--switch-width)-var(--switch-height))]",
  ],
  {
    variants: {
      size: {
        sm: "[--switch-height:1.125rem] [--switch-width:1.875rem]",
        md: "[--switch-height:1.5rem] [--switch-width:2.5rem]",
        lg: "[--switch-height:1.875rem] [--switch-width:3.25rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type SwitchSize = NonNullable<VariantProps<typeof switchVariants>["size"]>;
export type SwitchSlot = "control" | "track" | "thumb" | "text" | "label" | "description" | "error";

export interface SwitchThumbState {
  checked: boolean;
  pending: boolean;
}

function isThenable(value: unknown): value is PromiseLike<unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

/* -------------------------------------------------------------------------------------------------
 * Switch
 * -----------------------------------------------------------------------------------------------*/

export type SwitchProps = Omit<
  React.ComponentProps<"input">,
  "type" | "size" | "checked" | "defaultChecked" | "role"
> & {
  /** Controlled state. */
  checked?: boolean;
  /** Initial state when uncontrolled. */
  defaultChecked?: boolean;
  /**
   * Fires when the user toggles. May return a promise (async mode): the switch toggles
   * optimistically, shows a pending state (spinner in the thumb, `aria-busy`), ignores further
   * clicks until it settles, and on rejection rolls back and shows `errorMessage`.
   * In controlled mode update `checked` when the promise resolves.
   */
  onCheckedChange?: (checked: boolean) => void | Promise<unknown>;
  /** Called when an async `onCheckedChange` rejects (or a sync one throws). */
  onError?: (error: unknown) => void;
  /** Message shown (polite live region) after a failed change. */
  errorMessage?: string | ((error: unknown) => string);
  size?: SwitchSize | null;
  label?: React.ReactNode;
  description?: React.ReactNode;
  /** Which side of the control the label sits on. Default "end". */
  labelPosition?: "start" | "end";
  invalid?: boolean;
  /** Content inside the thumb (icons…). Replaced by the spinner while pending. */
  renderThumb?: (state: SwitchThumbState) => React.ReactNode;
  /** Decorative content inside the track (on / off text…). The track is `aria-hidden`. */
  trackContent?: React.ReactNode;
  /** "css" slides with a transition; "spring" uses a layout spring. Default "css". */
  thumbMotion?: "css" | "spring";
  /** Replace the pending spinner. */
  spinner?: React.ReactNode;
  className?: string;
  classNames?: SlotClassNames<SwitchSlot>;
};

/**
 * A real `<input type="checkbox" role="switch">` laid over a styled track and thumb.
 *
 * Why a checkbox input and not `<button role="switch">`: the native input gives FormData
 * (`name` → `value`, only while on), `<label>` click, and React Hook Form `register()`
 * (name / onChange / onBlur / ref) with no hidden-input workaround. The input is transparent
 * and covers the track, so it is the real hit target and focus target.
 *
 * Async mode: clicks while a change is pending are ignored (not queued): the optimistic state
 * is already what the user asked for, and a second click would race the first request.
 */
export function Switch({
  checked: checkedProp,
  defaultChecked,
  onCheckedChange,
  onError,
  errorMessage = "Couldn't save. Try again.",
  size,
  label,
  description,
  labelPosition = "end",
  invalid: invalidProp,
  renderThumb,
  trackContent,
  thumbMotion = "css",
  spinner,
  className,
  classNames,
  ref,
  onChange,
  onClick,
  ...rest
}: SwitchProps) {
  const reduceMotion = useReducedMotionConfig();
  const autoId = React.useId();
  const descriptionId = `${autoId}-description`;
  const errorId = `${autoId}-error`;
  const inputRef = React.useRef<HTMLInputElement>(null);

  const hasDescription = description !== undefined && description !== null && description !== false;
  const { field, props: fieldProps } = useFieldControl({
    ...rest,
    "aria-describedby": joinIds(rest["aria-describedby"], hasDescription && descriptionId),
  });
  const {
    id: idProp,
    disabled,
    readOnly,
    "aria-disabled": ariaDisabled,
    onFocus,
    onBlur,
    value,
    ...inputProps
  } = fieldProps;
  const id = idProp ?? autoId;

  // Form-state binding (FormField): used only when the consumer controls nothing themselves.
  const bound =
    field?.control && checkedProp === undefined && defaultChecked === undefined && !onChange
      ? field.control
      : null;
  const mergedRef = useMergedRefs<HTMLInputElement>(ref, inputRef, bound?.ref);

  const [stateChecked, setStateChecked] = useControllableState<boolean>({
    value: bound ? Boolean(bound.value) : checkedProp,
    defaultValue: defaultChecked ?? false,
  });
  const [optimistic, setOptimistic] = React.useState<boolean | null>(null);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const mounted = React.useRef(false);
  const runId = React.useRef(0);

  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const hasLabel = label !== undefined && label !== null;
  React.useEffect(() => {
    if (!hasLabel) warnIfUnlabelled(inputRef.current, "Switch");
  }, [hasLabel]);

  const checked = optimistic ?? stateChecked;
  const softDisabled = ariaDisabled === true || ariaDisabled === "true";
  const inert = Boolean(disabled) || softDisabled || Boolean(readOnly) || pending;
  const invalid = Boolean(invalidProp ?? fieldProps["aria-invalid"]) || error !== null;

  const commit = (next: boolean) => {
    if (bound) bound.setValue(next);
    else setStateChecked(next);
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (inert) return;
    const next = event.target.checked;
    setError(null);
    const run = ++runId.current;
    const fail = (reason: unknown) => {
      if (!mounted.current || runId.current !== run) return;
      setOptimistic(null);
      setPending(false);
      setError(typeof errorMessage === "function" ? errorMessage(reason) : errorMessage);
      onError?.(reason);
    };
    let result: void | Promise<unknown>;
    try {
      result = onCheckedChange?.(next);
    } catch (reason) {
      fail(reason);
      return;
    }
    if (isThenable(result)) {
      setOptimistic(next);
      setPending(true);
      result.then(() => {
        if (!mounted.current || runId.current !== run) return;
        commit(next);
        setOptimistic(null);
        setPending(false);
      }, fail);
    } else {
      commit(next);
    }
  };

  const thumbContent = pending
    ? (spinner ?? (
        <Loader2
          aria-hidden="true"
          className={cn("size-[65%] text-muted-foreground", !reduceMotion && "animate-spin")}
        />
      ))
    : renderThumb?.({ checked, pending });

  const thumbClass = cn(
    "pointer-events-none relative ms-[0.125rem] grid size-(--switch-thumb) shrink-0 place-items-center rounded-full bg-(--switch-thumb-color) text-foreground shadow-sm",
    thumbMotion === "css" && [
      "transition-[translate] duration-motion-base ease-motion-out group-data-checked/switch:translate-x-(--switch-travel) rtl:group-data-checked/switch:-translate-x-(--switch-travel)",
      reduceMotion && "transition-none",
    ],
    classNames?.thumb,
  );

  return (
    <div
      data-slot="switch"
      data-state={pending ? "pending" : checked ? "checked" : "unchecked"}
      data-checked={dataAttr(checked)}
      data-pending={dataAttr(pending)}
      data-disabled={dataAttr(Boolean(disabled) || softDisabled)}
      data-readonly={dataAttr(Boolean(readOnly))}
      data-invalid={dataAttr(invalid)}
      data-label-position={labelPosition}
      className={cn(switchVariants({ size }), className)}
    >
      <span
        data-slot="switch-control"
        className={cn("relative inline-flex shrink-0", classNames?.control)}
      >
        <input
          {...inputProps}
          ref={mergedRef}
          id={id}
          type="checkbox"
          role="switch"
          value={value}
          checked={checked}
          disabled={disabled}
          readOnly={readOnly}
          aria-disabled={softDisabled || readOnly || undefined}
          aria-readonly={readOnly || undefined}
          aria-busy={pending || undefined}
          aria-invalid={invalid ? true : undefined}
          aria-errormessage={error !== null ? errorId : inputProps["aria-errormessage"]}
          onFocus={onFocus}
          onBlur={onBlur}
          onClick={onClick}
          onChange={(event) => {
            // Ignored while pending / read-only / soft-disabled. The input is controlled, so
            // React restores the DOM state; focus stays put and nothing flickers.
            if (inert) return;
            composeEventHandlers(onChange, handleChange)(event);
          }}
          className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed aria-disabled:cursor-not-allowed"
        />
        <span
          data-slot="switch-track"
          aria-hidden="true"
          className={cn(
            "relative flex h-(--switch-height) w-(--switch-width) items-center rounded-full bg-(--switch-off) transition-colors duration-motion-fast ease-motion-out",
            "group-data-checked/switch:bg-(--switch-on)",
            thumbMotion === "spring" && "justify-start group-data-checked/switch:justify-end",
            "peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background",
            "peer-aria-invalid:outline-2 peer-aria-invalid:outline-offset-1 peer-aria-invalid:outline-destructive",
            "group-data-disabled/switch:opacity-50",
            reduceMotion && "transition-none",
            classNames?.track,
          )}
        >
          {trackContent ? (
            <span
              data-slot="switch-track-content"
              className="pointer-events-none absolute inset-0 flex items-center text-[0.625rem] leading-none font-medium"
            >
              {trackContent}
            </span>
          ) : null}
          {thumbMotion === "spring" ? (
            <motion.span
              layout
              data-slot="switch-thumb"
              transition={reduceMotion ? { duration: 0 } : spring.bouncy}
              className={thumbClass}
            >
              {thumbContent}
            </motion.span>
          ) : (
            <span data-slot="switch-thumb" className={thumbClass}>
              {thumbContent}
            </span>
          )}
        </span>
      </span>
      <span
        data-slot="switch-text"
        className={cn(
          "flex min-w-0 flex-col gap-0.5",
          labelPosition === "start" && "order-first",
          classNames?.text,
        )}
      >
        {hasLabel ? (
          <label
            htmlFor={id}
            data-slot="switch-label"
            className={cn(
              "cursor-pointer leading-(--switch-height) font-medium group-data-disabled/switch:cursor-not-allowed group-data-disabled/switch:opacity-70",
              classNames?.label,
            )}
          >
            {label}
          </label>
        ) : null}
        {hasDescription ? (
          <span
            id={descriptionId}
            data-slot="switch-description"
            className={cn(
              "text-muted-foreground group-data-disabled/switch:opacity-70",
              classNames?.description,
            )}
          >
            {description}
          </span>
        ) : null}
        {/* Always rendered so assistive tech announces the message when it appears. */}
        <span
          id={errorId}
          role="status"
          aria-live="polite"
          data-slot="switch-error"
          className={cn("text-destructive empty:hidden", classNames?.error)}
        >
          {error}
        </span>
      </span>
    </div>
  );
}
