import * as React from "react";
import { Eye, EyeOff } from "lucide-react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { joinIds, useFieldContext } from "@/lib/use-field";
import { Input, InputAction, InputGroup, type InputProps } from "./input";

/* -------------------------------------------------------------------------------------------------
 * Strength
 * -----------------------------------------------------------------------------------------------*/

export type PasswordStrengthScore = 0 | 1 | 2 | 3 | 4;

export interface PasswordStrength {
  score: PasswordStrengthScore;
  label: string;
}

const STRENGTH_LABELS = ["Very weak", "Weak", "Fair", "Good", "Strong"] as const;

/**
 * A small, dependency-free heuristic (length + character variety, penalising repeats). Good
 * enough for a hint; pass your own function (e.g. zxcvbn) for real policy checks.
 */
export function getPasswordStrength(value: string): PasswordStrength {
  if (value.length === 0) return { score: 0, label: "" };
  let points = 0;
  if (value.length >= 8) points++;
  if (value.length >= 12) points++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) points++;
  if (/\d/.test(value)) points++;
  if (/[^A-Za-z0-9]/.test(value)) points++;
  if (value.length < 8) points = Math.min(points, 1);
  if (/^(.)\1*$/u.test(value)) points = 0;
  const score = Math.min(points, 4) as PasswordStrengthScore;
  return { score, label: STRENGTH_LABELS[score] };
}

function normaliseStrength(result: PasswordStrength): PasswordStrength {
  const raw = Number.isFinite(result.score) ? Math.round(result.score) : 0;
  return { score: Math.min(4, Math.max(0, raw)) as PasswordStrengthScore, label: result.label };
}

const SCORE_COLOR: Record<PasswordStrengthScore, string> = {
  0: "[--password-input-strength-color:var(--color-destructive)]",
  1: "[--password-input-strength-color:var(--color-destructive)]",
  2: "[--password-input-strength-color:var(--color-warning)]",
  3: "[--password-input-strength-color:var(--color-info)]",
  4: "[--password-input-strength-color:var(--color-success)]",
};

/** Screen-reader strength announcement waits until typing pauses. */
const ANNOUNCE_DELAY_MS = 600;

/* -------------------------------------------------------------------------------------------------
 * Value tracking (uncontrolled inputs keep their value in the DOM)
 * -----------------------------------------------------------------------------------------------*/

function useTrackedValue({
  value,
  defaultValue,
  onChange,
}: Pick<InputProps, "value" | "defaultValue" | "onChange">) {
  const field = useFieldContext();
  const control = field?.control;
  const bound =
    control && value === undefined && onChange === undefined && defaultValue === undefined
      ? control
      : null;
  const [typed, setTyped] = React.useState(() =>
    defaultValue === undefined ? "" : String(defaultValue),
  );
  // Read the DOM after the consumer's ref ran (React Hook Form writes default values there),
  // and again after a form reset.
  const syncRef = React.useCallback((node: HTMLInputElement | null) => {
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
  const current =
    value !== undefined
      ? String(value)
      : bound
        ? typeof bound.value === "string"
          ? bound.value
          : ""
        : typed;
  return { current, setTyped, syncRef, field } as const;
}

/* -------------------------------------------------------------------------------------------------
 * PasswordInput
 * -----------------------------------------------------------------------------------------------*/

type PasswordSlot =
  "root" | "input" | "toggle" | "capsLock" | "strength" | "meter" | "strengthLabel";

export type PasswordInputProps = Omit<InputProps, "type" | "classNames"> & {
  /** Show the password (controlled). */
  visible?: boolean;
  defaultVisible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
  /**
   * Strength meter: `true` uses `getPasswordStrength`, or pass your own scorer. The bar is
   * decorative; screen readers hear the label once typing pauses. Pair with
   * `autoComplete="new-password"`.
   */
  strength?: boolean | ((value: string) => PasswordStrength);
  /** Default "Show password" / "Hide password". */
  showLabel?: string;
  hideLabel?: string;
  /** Caps Lock warning text. Default "Caps Lock is on". `null` disables the warning. */
  capsLockMessage?: React.ReactNode;
  /** `className` targets the field box (InputGroup); these target the other parts. */
  classNames?: SlotClassNames<PasswordSlot>;
};

/**
 * Password field: show / hide toggle (a real `type="button"` with `aria-pressed`, keeps the
 * caret, selection and focus where they were), a Caps Lock warning referenced by the input's
 * `aria-describedby`, and an optional strength meter. Every other prop (including `ref`,
 * `name`, `onChange`, `onBlur` from React Hook Form's `register()`) goes to the real `<input>`.
 */
export function PasswordInput({
  visible: visibleProp,
  defaultVisible = false,
  onVisibleChange,
  strength,
  showLabel = "Show password",
  hideLabel = "Hide password",
  capsLockMessage = "Caps Lock is on",
  size,
  className,
  classNames,
  ref,
  onKeyDown,
  onKeyUp,
  onBlur,
  onInput,
  ...rest
}: PasswordInputProps) {
  const reduceMotion = useReducedMotionConfig();
  const [visible, setVisible] = useControllableState({
    value: visibleProp,
    defaultValue: defaultVisible,
    onChange: onVisibleChange,
  });
  const { current, setTyped, syncRef, field } = useTrackedValue(rest);
  const localRef = React.useRef<HTMLInputElement>(null);
  const mergedRef = useMergedRefs<HTMLInputElement>(localRef, ref, syncRef);
  const selection = React.useRef<{ start: number | null; end: number | null } | null>(null);
  const [capsLock, setCapsLock] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");
  const announceTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const baseId = React.useId();
  const capsId = `${baseId}-caps-lock`;
  const disabled = rest.disabled ?? field?.disabled ?? false;

  const scorer =
    strength === true ? getPasswordStrength : typeof strength === "function" ? strength : null;
  const result = scorer ? normaliseStrength(scorer(current)) : null;

  React.useEffect(() => () => clearTimeout(announceTimer.current), []);

  // Restore the caret / selection after the type swap (browsers may reset it).
  React.useLayoutEffect(() => {
    const saved = selection.current;
    const input = localRef.current;
    selection.current = null;
    if (!saved || !input || document.activeElement !== input) return;
    if (saved.start !== null && saved.end !== null) input.setSelectionRange(saved.start, saved.end);
  }, [visible]);

  const toggle = () => {
    const input = localRef.current;
    if (input) selection.current = { start: input.selectionStart, end: input.selectionEnd };
    setVisible(!visible);
  };

  const readCapsLock = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (capsLockMessage !== null) setCapsLock(event.getModifierState("CapsLock"));
  };

  const showCaps = capsLock && capsLockMessage !== null;

  return (
    <div data-slot="password-input" className={cn("grid w-full min-w-0 gap-1.5", classNames?.root)}>
      <InputGroup size={size} className={className}>
        <Input
          ref={mergedRef}
          size={size}
          autoComplete="current-password"
          spellCheck={false}
          autoCapitalize="none"
          autoCorrect="off"
          {...rest}
          type={visible ? "text" : "password"}
          className={classNames?.input}
          aria-describedby={joinIds(rest["aria-describedby"], showCaps && capsId)}
          onKeyDown={composeEventHandlers(onKeyDown, readCapsLock)}
          onKeyUp={composeEventHandlers(onKeyUp, readCapsLock)}
          onBlur={composeEventHandlers(onBlur, () => setCapsLock(false))}
          onInput={composeEventHandlers(onInput, (event) => {
            const next = event.currentTarget.value;
            setTyped(next);
            if (!scorer) return;
            clearTimeout(announceTimer.current);
            announceTimer.current = setTimeout(() => {
              const { label } = normaliseStrength(scorer(next));
              setAnnouncement(label ? `Password strength: ${label}` : "");
            }, ANNOUNCE_DELAY_MS);
          })}
        />
        <InputAction
          data-slot="password-input-toggle"
          aria-label={visible ? hideLabel : showLabel}
          aria-pressed={visible}
          disabled={disabled}
          className={classNames?.toggle}
          // Keep focus (and the caret) in the input when toggling with a pointer.
          onMouseDown={(event) => {
            if (document.activeElement === localRef.current) event.preventDefault();
          }}
          onClick={toggle}
        >
          {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
        </InputAction>
      </InputGroup>

      {capsLockMessage !== null && (
        <div
          data-slot="password-input-caps-lock-region"
          aria-live="polite"
          className="empty:hidden"
        >
          {showCaps && (
            <p
              id={capsId}
              data-slot="password-input-caps-lock"
              className={cn("text-xs font-medium text-foreground", classNames?.capsLock)}
            >
              {capsLockMessage}
            </p>
          )}
        </div>
      )}

      {result && (
        <div
          data-slot="password-input-strength"
          data-score={result.score}
          className={cn("flex items-center gap-3", SCORE_COLOR[result.score], classNames?.strength)}
        >
          <div
            aria-hidden
            data-slot="password-input-meter"
            className={cn("grid flex-1 grid-cols-4 gap-1", classNames?.meter)}
          >
            {[1, 2, 3, 4].map((step) => (
              <span key={step} className="h-1 overflow-hidden rounded-full bg-muted">
                <span
                  className={cn(
                    "block h-full origin-left bg-(--password-input-strength-color) rtl:origin-right",
                    reduceMotion
                      ? "transition-none"
                      : "transition-[scale] duration-motion-base ease-motion-out",
                    current.length > 0 && result.score >= step ? "scale-x-100" : "scale-x-0",
                  )}
                />
              </span>
            ))}
          </div>
          <span
            aria-hidden
            data-slot="password-input-strength-label"
            className={cn(
              "min-w-16 text-end text-xs text-muted-foreground",
              classNames?.strengthLabel,
            )}
          >
            {current.length > 0 ? result.label : ""}
          </span>
          <span className="sr-only" aria-live="polite" aria-atomic>
            {announcement}
          </span>
        </div>
      )}
    </div>
  );
}
