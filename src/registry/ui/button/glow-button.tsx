import * as React from "react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import {
  ButtonContent,
  buttonVariants,
  getButtonStateProps,
  guardClick,
  type ButtonContentProps,
  type ButtonSizeProps,
  type ButtonSlot,
  type SlotClassNames,
} from "./button";

export type GlowButtonProps = React.ComponentProps<"button"> &
  ButtonSizeProps &
  ButtonContentProps & {
    /** Class names for inner elements: `content`, `spinner` and `glow` (the blurred halo). */
    classNames?: SlotClassNames<ButtonSlot | "glow">;
  };

/**
 * Primary button with a soft halo that intensifies on hover / keyboard focus. The halo is
 * hidden while disabled, aria-disabled or loading; reduced motion keeps it static.
 *
 * CSS variables (override with a className like `[--glow-color:var(--color-destructive)]` or `style`):
 * - `--glow-color`: halo colour (default `var(--color-primary)`).
 * - `--glow-spread`: how far the halo extends past the button edge (default `0.25rem`).
 * - `--glow-blur`: halo blur radius (default `16px`, same as `blur-lg`).
 *
 * Slots (`classNames` / `data-slot`): `content` (button-content), `spinner` (button-spinner),
 * `glow` (glow-button-glow).
 */
export function GlowButton({
  className,
  classNames,
  size,
  loading = false,
  loadingText,
  spinner,
  leftIcon,
  rightIcon,
  disabled,
  type = "button",
  children,
  onClick,
  "aria-disabled": ariaDisabled,
  ...props
}: GlowButtonProps) {
  const reduceMotion = useReducedMotionConfig();
  const state = getButtonStateProps({ disabled, loading, "aria-disabled": ariaDisabled });
  const inert = Boolean(state["data-disabled"]);

  return (
    <button
      type={type}
      data-slot="button"
      className={cn(
        buttonVariants({ variant: null, size }),
        "[--glow-blur:16px] [--glow-color:var(--color-primary)] [--glow-spread:0.25rem]",
        "group isolate bg-primary text-primary-foreground",
        // A thin inner highlight keeps the face crisp against its own glow.
        "shadow-[inset_0_1px_0_0_color-mix(in_oklab,var(--color-primary-foreground)_20%,transparent)]",
        className,
      )}
      {...state}
      {...props}
      onClick={guardClick(inert, onClick)}
    >
      {/* Glow layer: only opacity and scale animate. */}
      <span
        aria-hidden
        data-slot="glow-button-glow"
        className={cn(
          "pointer-events-none absolute -inset-(--glow-spread) -z-10 rounded-[inherit] bg-(--glow-color)/50 opacity-50 blur-(--glow-blur) dark:bg-(--glow-color)/60",
          "transition-[opacity,scale] duration-motion-slow ease-motion-out",
          inert
            ? "opacity-0"
            : "group-hover:scale-110 group-hover:opacity-100 group-focus-visible:scale-110 group-focus-visible:opacity-100",
          reduceMotion && "transition-none group-hover:scale-100 group-focus-visible:scale-100",
          classNames?.glow,
        )}
      />
      <ButtonContent
        loading={loading}
        loadingText={loadingText}
        spinner={spinner}
        leftIcon={leftIcon}
        rightIcon={rightIcon}
        classNames={classNames}
      >
        {children}
      </ButtonContent>
    </button>
  );
}
