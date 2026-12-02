import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { joinIds, useFieldContext } from "@/lib/use-field";
import { Input, type InputProps } from "./input";
import { Textarea, type TextareaProps } from "./textarea";

type CounterSlot = "root" | "footer" | "ring" | "count" | "spinner";

interface CounterOwnProps {
  /** Character limit (UTF-16 code units, like `maxLength`). */
  limit: number;
  /** Hard-block typing past the limit (`maxLength`). Default false: over-limit text is invalid. */
  enforce?: boolean;
  /** Fraction of the limit where the ring appears and the first announcement fires. Default 0.8. */
  warnAt?: number;
  /** Counter text for screen readers. Default "12 of 100 characters". */
  getLabel?: (count: number, limit: number) => string;
  /** `className` targets the `<input>` / `<textarea>`; these target the other parts. */
  classNames?: SlotClassNames<CounterSlot>;
}

export type CounterInputProps =
  | (CounterOwnProps & Omit<InputProps, "classNames" | "maxLength"> & { multiline?: false })
  | (CounterOwnProps & Omit<TextareaProps, "classNames" | "maxLength"> & { multiline: true });

type AnyChangeEvent = React.FormEvent<HTMLInputElement | HTMLTextAreaElement>;

const RADIUS = 7;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const DEFAULT_LIMIT = 100;

const defaultLabel = (count: number, limit: number) => `${count} of ${limit} characters`;

function announcementFor(zone: number, count: number, limit: number) {
  if (zone === 1) {
    const left = limit - count;
    return `${left} ${left === 1 ? "character" : "characters"} left`;
  }
  if (zone === 2) {
    const over = count - limit;
    return over === 0
      ? "Character limit reached"
      : `${over} ${over === 1 ? "character" : "characters"} over the limit`;
  }
  return "";
}

/**
 * Input (or Textarea with `multiline`) with a live character counter. From `warnAt` (80%) a
 * progress ring appears; past the limit the field turns invalid (typing is only blocked with
 * `enforce`). Screen readers get the count through `aria-describedby` (read on focus) and a
 * polite announcement only when crossing `warnAt` and the limit, never per keystroke.
 *
 * Inside a `<Field>` the counter registers as the Field's counter part.
 *
 * CSS variables: `--counter-input-ring-size` (1rem).
 */
export function CounterInput(props: CounterInputProps) {
  const {
    limit: limitProp,
    enforce = false,
    warnAt: warnAtProp = 0.8,
    getLabel = defaultLabel,
    multiline = false,
    invalid,
    className,
    classNames,
    ref,
    onInput,
    ...rest
  } = props;
  const reduceMotion = useReducedMotionConfig();
  const limit = Number.isFinite(limitProp) && limitProp > 0 ? Math.floor(limitProp) : DEFAULT_LIMIT;
  const warnAt = Number.isFinite(warnAtProp) ? Math.min(1, Math.max(0, warnAtProp)) : 0.8;

  const field = useFieldContext();
  const control = field?.control;
  const { value, defaultValue, onChange } = rest;
  const bound =
    control && value === undefined && onChange === undefined && defaultValue === undefined
      ? control
      : null;
  const [typed, setTyped] = React.useState(() =>
    defaultValue === undefined ? "" : String(defaultValue),
  );
  const syncRef = React.useCallback((node: HTMLInputElement | HTMLTextAreaElement | null) => {
    if (!node) return;
    setTyped(node.value);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onReset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => setTyped(node.value), 0);
    };
    const form = node.form;
    form?.addEventListener("reset", onReset);
    return () => {
      clearTimeout(timer);
      form?.removeEventListener("reset", onReset);
    };
  }, []);
  const mergedRef = useMergedRefs<HTMLInputElement | HTMLTextAreaElement>(
    ref as React.Ref<HTMLInputElement | HTMLTextAreaElement> | undefined,
    syncRef,
  );
  const current =
    value !== undefined
      ? String(value)
      : bound
        ? typeof bound.value === "string"
          ? bound.value
          : ""
        : typed;

  const count = current.length;
  const ratio = count / limit;
  const over = count > limit;
  const zone = ratio >= 1 ? 2 : ratio >= warnAt ? 1 : 0;

  // Announce only when crossing a threshold upwards (derived during render, no effect).
  const [prevZone, setPrevZone] = React.useState(zone);
  const [announcement, setAnnouncement] = React.useState({ text: "", key: 0 });
  if (zone !== prevZone) {
    setPrevZone(zone);
    setAnnouncement((a) => ({
      text: zone > prevZone ? announcementFor(zone, count, limit) : "",
      key: a.key + 1,
    }));
  }

  // Inside a Field the counter is the Field's counter part (its id joins aria-describedby).
  const ownId = React.useId();
  const registerPart = field?.registerPart;
  React.useEffect(() => registerPart?.("counter"), [registerPart]);
  const counterId = field ? field.counterId : `${ownId}-counter`;

  const shared = {
    ...rest,
    ref: mergedRef,
    invalid: invalid || over || undefined,
    maxLength: enforce ? limit : undefined,
    "aria-describedby": field
      ? rest["aria-describedby"]
      : joinIds(rest["aria-describedby"], counterId),
    className,
    classNames: { spinner: classNames?.spinner },
    onInput: composeEventHandlers(
      onInput as ((event: AnyChangeEvent) => void) | undefined,
      (event: AnyChangeEvent) => setTyped(event.currentTarget.value),
    ),
  };

  const progress = Math.min(ratio, 1);
  const showRing = ratio >= warnAt;

  return (
    <div
      data-slot="counter-input"
      data-over={dataAttr(over)}
      className={cn(
        "[--counter-input-ring-size:1rem]",
        "grid w-full min-w-0 gap-1.5",
        classNames?.root,
      )}
    >
      {multiline ? (
        <Textarea {...(shared as unknown as TextareaProps)} />
      ) : (
        <Input {...(shared as unknown as InputProps)} />
      )}
      <div
        data-slot="counter-input-footer"
        className={cn("flex items-center justify-end gap-2", classNames?.footer)}
      >
        <svg
          aria-hidden
          data-slot="counter-input-ring"
          viewBox="0 0 18 18"
          className={cn(
            "size-(--counter-input-ring-size) -rotate-90 rtl:-scale-x-100",
            showRing ? "opacity-100" : "opacity-0",
            reduceMotion
              ? "transition-none"
              : "transition-opacity duration-motion-fast ease-motion-out",
            classNames?.ring,
          )}
        >
          <circle cx="9" cy="9" r={RADIUS} fill="none" strokeWidth="2" className="stroke-border" />
          <circle
            cx="9"
            cy="9"
            r={RADIUS}
            fill="none"
            strokeWidth="2"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
            className={cn(
              over ? "stroke-destructive" : count === limit ? "stroke-warning" : "stroke-primary",
              !reduceMotion &&
                "transition-[stroke-dashoffset] duration-motion-fast ease-motion-out",
            )}
          />
        </svg>
        <p
          id={counterId}
          data-slot="counter-input-count"
          className={cn(
            "text-xs text-muted-foreground tabular-nums data-over:text-destructive",
            classNames?.count,
          )}
          data-over={dataAttr(over)}
        >
          <span aria-hidden>
            {count}/{limit}
          </span>
          <span className="sr-only">{getLabel(count, limit)}</span>
        </p>
        <span className="sr-only" aria-live="polite" aria-atomic>
          {announcement.text && <span key={announcement.key}>{announcement.text}</span>}
        </span>
      </div>
    </div>
  );
}
