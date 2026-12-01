import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ButtonContent,
  buttonVariants,
  getButtonStateProps,
  guardClick,
  isButtonInert,
  type ButtonContentProps,
  type ButtonSize,
  type ButtonSlot,
  type ButtonVariant,
  type SlotClassNames,
} from "./button";

export type SlideIconButtonSlot = ButtonSlot | "label" | "icon";

export type SlideIconButtonProps = React.ComponentProps<"button"> &
  // `rightIcon` is redundant here: the sliding `icon` is the right-hand icon.
  Omit<ButtonContentProps, "rightIcon"> & {
    variant?: ButtonVariant | null;
    /** Icon-only size is not supported: this variant needs a visible label. */
    size?: Exclude<ButtonSize, "icon"> | null;
    /** Icon that slides in on hover / focus. Defaults to an arrow. */
    icon?: React.ReactNode;
    /** Class names for inner elements: `label`, `icon`, `content`, `spinner`. */
    classNames?: SlotClassNames<SlideIconButtonSlot>;
  };

/*
 * The icon always occupies its slot, so the button never changes width.
 * At rest the label is nudged right by half of (icon + gap) so it reads as centred;
 * on hover/focus it slides back and the icon slides in beside it.
 * `--slide-icon-shift` is the nudge; the legacy `--slide` name is still honoured if set.
 */
const shiftBySize = {
  sm: "[--slide-icon-shift:var(--slide,calc((0.875rem+0.375rem)/2))]",
  md: "[--slide-icon-shift:var(--slide,calc((1rem+0.5rem)/2))]",
  lg: "[--slide-icon-shift:var(--slide,calc((1.25rem+0.5rem)/2))]",
} as const;

/**
 * A labelled button whose icon slides in from the left on hover / keyboard focus while the
 * label shifts over to make room, with no width change. No slide while disabled,
 * aria-disabled or loading; with reduced motion the icon is simply visible.
 * Loading hides the label and icon (opacity) behind the spinner, keeping the width.
 *
 * CSS variables:
 * - `--slide-icon-shift` (default per size: `calc((icon + gap) / 2)`, e.g. `0.75rem` at md):
 *   how far the label is nudged right at rest
 *
 * Slots (`classNames`):
 * - `label` → `data-slot="slide-icon-button-label"`: left icon + children
 * - `icon` → `data-slot="slide-icon-button-icon"`: the sliding icon
 * - `content` → `data-slot="button-content"`: wrapper around label + icon
 * - `spinner` → `data-slot="button-spinner"`: loading spinner overlay
 */
export function SlideIconButton({
  className,
  classNames,
  variant,
  size,
  icon,
  loading = false,
  loadingText,
  spinner,
  leftIcon,
  disabled,
  type = "button",
  children,
  onClick,
  "aria-disabled": ariaDisabled,
  ...props
}: SlideIconButtonProps) {
  const reduceMotion = useReducedMotionConfig();
  const inert = isButtonInert({ disabled, loading, "aria-disabled": ariaDisabled });
  const state = getButtonStateProps({ disabled, loading, "aria-disabled": ariaDisabled });
  const active = !inert;

  return (
    <button
      type={type}
      data-slot="button"
      className={cn(
        shiftBySize[size ?? "md"],
        buttonVariants({ variant, size }),
        "group overflow-hidden",
        className,
      )}
      {...state}
      {...props}
      onClick={guardClick(inert, onClick)}
    >
      <ButtonContent
        loading={loading}
        loadingText={loadingText}
        spinner={spinner}
        classNames={classNames}
      >
        <span
          data-slot="slide-icon-button-label"
          className={cn(
            "inline-flex min-w-0 items-center gap-[inherit]",
            "translate-x-(--slide-icon-shift) transition-[translate] duration-motion-base ease-motion-out",
            active && "group-hover:translate-x-0 group-focus-visible:translate-x-0",
            reduceMotion && "translate-x-0 transition-none",
            classNames?.label,
          )}
        >
          {leftIcon}
          {children}
        </span>
        <span
          aria-hidden
          data-slot="slide-icon-button-icon"
          className={cn(
            "inline-flex -translate-x-2 opacity-0 transition-[translate,opacity] duration-motion-base ease-motion-out",
            active && "group-hover:translate-x-0 group-hover:opacity-100",
            active && "group-focus-visible:translate-x-0 group-focus-visible:opacity-100",
            // Reduced motion: the icon is simply visible, no travel.
            reduceMotion && "translate-x-0 opacity-100 transition-none",
            classNames?.icon,
          )}
        >
          {icon ?? <ArrowRight />}
        </span>
      </ButtonContent>
    </button>
  );
}
