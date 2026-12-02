import * as React from "react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useResizeObserver } from "@/lib/use-resize-observer";
import { useFieldControl, warnIfUnlabelled } from "@/lib/use-field";
import { InputSpinner, inputVariants, type InputSize } from "./input";

export type TextareaResize = "none" | "vertical" | "auto";

export type TextareaProps = React.ComponentProps<"textarea"> & {
  /** Default "md". */
  size?: InputSize | null;
  /** Invalid state (also from the surrounding Field). */
  invalid?: boolean;
  /** Success state (also from the surrounding Field). */
  valid?: boolean;
  /** Async validation running: spinner + `aria-busy` (also from the Field). */
  validating?: boolean;
  /**
   * `"auto"` (default): grows with its content between `minRows` and `maxRows`.
   * `"vertical"`: the user drags the handle. `"none"`: fixed `rows`.
   */
  resize?: TextareaResize;
  /** Autosize minimum height in rows. Default 2. */
  minRows?: number;
  /** Autosize maximum height in rows (then it scrolls). Default: unlimited. */
  maxRows?: number;
  /** Class names for `root` (the wrapper) and `spinner`. `className` goes on the `<textarea>`. */
  classNames?: SlotClassNames<"root" | "spinner">;
};

const PADDING_Y: Record<InputSize, string> = { sm: "py-1.5", md: "py-2", lg: "py-2.5" };
const MAX_ROWS = 1000;

function toRows(value: number | undefined, fallback: number) {
  if (value === undefined || !Number.isFinite(value) || value < 1) return fallback;
  return Math.min(Math.floor(value), MAX_ROWS);
}

function px(value: string) {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Size a textarea to its content, measured on the element itself (no clone): the height is
 * collapsed, `scrollHeight` read, and the clamped pixel height written back in the same task,
 * so the browser never paints the intermediate state.
 */
export function autosizeTextarea(
  element: HTMLTextAreaElement,
  minRows: number,
  maxRows: number | undefined,
) {
  const style = window.getComputedStyle(element);
  const fontSize = px(style.fontSize) || 16;
  const lineHeightValue = parseFloat(style.lineHeight);
  // "normal" (NaN) ≈ 1.2–1.5em depending on the font; 1.5 errs on the roomy side.
  const lineHeight = Number.isFinite(lineHeightValue) ? lineHeightValue : fontSize * 1.5;
  const padding = px(style.paddingTop) + px(style.paddingBottom);
  const border = px(style.borderTopWidth) + px(style.borderBottomWidth);
  const borderBox = style.boxSizing === "border-box";
  const chrome = borderBox ? padding + border : 0;
  const min = minRows * lineHeight + chrome;
  const max = maxRows === undefined ? Infinity : Math.max(min, maxRows * lineHeight + chrome);

  element.style.height = "0px";
  // scrollHeight includes padding but not border.
  const content = element.scrollHeight + (borderBox ? border : -padding);
  const next = Math.min(Math.max(content, min), max);
  element.style.height = `${next}px`;
  element.style.overflowY = content > max ? "auto" : "hidden";
}

/**
 * Multi-line text input. A real `<textarea>` (the `ref` points at it): works uncontrolled in a
 * `<form>`, controlled, and with React Hook Form `register()` / Controller. Auto-wired inside a
 * `<Field>`, bound to form state inside a `<FormField>` when it has no own value / onChange.
 *
 * Autosize (`resize="auto"`, the default) re-measures on typing, on controlled / form-state
 * value changes, on width changes (ResizeObserver, no React state), after web fonts load, and
 * after a form reset. Programmatic `element.value = …` writes on an uncontrolled textarea can't
 * be observed; dispatch an `input` event after them.
 */
export function Textarea({
  size,
  invalid,
  valid,
  validating,
  resize = "auto",
  minRows: minRowsProp,
  maxRows: maxRowsProp,
  rows,
  className,
  classNames,
  style,
  ref,
  value,
  onChange,
  onInput,
  ...rest
}: TextareaProps) {
  const { field, props } = useFieldControl({
    ...rest,
    "aria-invalid": rest["aria-invalid"] ?? (invalid ? true : undefined),
  });
  const control = field?.control;
  const bound =
    control && value === undefined && onChange === undefined && rest.defaultValue === undefined
      ? control
      : null;
  const isValidating = validating ?? field?.validating ?? false;
  const isValid = valid ?? field?.valid ?? false;
  const autosize = resize === "auto";
  const minRows = toRows(minRowsProp, 2);
  const maxRows =
    maxRowsProp === undefined ? undefined : Math.max(minRows, toRows(maxRowsProp, minRows));
  const currentValue = bound ? bound.value : value;

  const localRef = React.useRef<HTMLTextAreaElement>(null);
  const lastWidth = React.useRef(-1);
  const { ref: observeRef } = useResizeObserver<HTMLTextAreaElement>(({ width }, element) => {
    // Only width changes re-wrap text; our own height writes must not loop.
    if (!autosize || width === lastWidth.current) return;
    lastWidth.current = width;
    autosizeTextarea(element, minRows, maxRows);
  });
  const mergedRef = useMergedRefs<HTMLTextAreaElement>(localRef, ref, bound?.ref, observeRef);

  React.useEffect(() => {
    warnIfUnlabelled(localRef.current, "Textarea");
  }, []);

  // Controlled / form-state / prop changes: measure before paint.
  React.useLayoutEffect(() => {
    const element = localRef.current;
    if (!element) return;
    if (autosize) autosizeTextarea(element, minRows, maxRows);
    else {
      element.style.height = "";
      element.style.overflowY = "";
    }
  }, [autosize, minRows, maxRows, currentValue]);

  // Web fonts change line metrics; form reset restores default values without input events.
  React.useEffect(() => {
    const element = localRef.current;
    if (!autosize || !element) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      if (active) autosizeTextarea(element, minRows, maxRows);
    };
    const onReset = () => {
      clearTimeout(timer);
      timer = setTimeout(run, 0);
    };
    const form = element.form;
    form?.addEventListener("reset", onReset);
    const fonts = "fonts" in document ? document.fonts : undefined;
    void fonts?.ready.then(run);
    fonts?.addEventListener("loadingdone", run);
    return () => {
      active = false;
      clearTimeout(timer);
      form?.removeEventListener("reset", onReset);
      fonts?.removeEventListener("loadingdone", run);
    };
  }, [autosize, minRows, maxRows]);

  return (
    <span
      data-slot="textarea-root"
      className={cn("relative flex w-full min-w-0", classNames?.root)}
    >
      <textarea
        ref={mergedRef}
        data-slot="textarea"
        data-valid={dataAttr(isValid)}
        data-validating={dataAttr(isValidating)}
        data-resize={resize}
        aria-busy={isValidating || undefined}
        rows={rows ?? minRows}
        style={style}
        className={cn(
          inputVariants({ size }),
          "h-auto min-h-0",
          PADDING_Y[size ?? "md"],
          resize === "vertical" ? "resize-y" : "resize-none",
          autosize && "overflow-hidden",
          isValidating && "pe-9",
          className,
        )}
        {...props}
        onInput={composeEventHandlers(onInput, (event) => {
          if (autosize) autosizeTextarea(event.currentTarget, minRows, maxRows);
        })}
        {...(bound
          ? {
              value: typeof bound.value === "string" ? bound.value : "",
              onChange: (event: React.ChangeEvent<HTMLTextAreaElement>) =>
                bound.setValue(event.target.value),
            }
          : { value, onChange })}
      />
      {isValidating && <InputSpinner className={cn("top-2.5", classNames?.spinner)} />}
    </span>
  );
}
