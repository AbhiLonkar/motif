import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  [
    "relative inline-flex max-w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap select-none",
    "transition-[color,background-color,border-color,box-shadow,opacity] duration-motion-fast ease-motion-out",
    "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "disabled:pointer-events-none disabled:opacity-50",
    "aria-disabled:cursor-not-allowed aria-disabled:not-data-loading:opacity-50 data-loading:cursor-wait",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground",
        outline:
          "border border-input bg-background shadow-xs hover:border-primary/40 hover:bg-accent hover:text-accent-foreground",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        destructive:
          "bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90 focus-visible:ring-destructive",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-8 gap-1.5 px-3 text-sm [&_svg:not([class*='size-'])]:size-3.5",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-base [&_svg:not([class*='size-'])]:size-5",
        icon: "size-10",
      },
    },
    compoundVariants: [{ variant: "link", size: ["sm", "md", "lg"], className: "h-auto px-0" }],
    defaultVariants: { variant: "default", size: "md" },
  },
);

type CvaProps = VariantProps<typeof buttonVariants>;
export type ButtonVariant = NonNullable<CvaProps["variant"]>;
export type ButtonSize = NonNullable<CvaProps["size"]>;

/**
 * Icon-only buttons have no visible text, so an accessible name is required by the type.
 * Shared by every button in this family.
 */
export type ButtonSizeProps =
  | { size?: Exclude<ButtonSize, "icon"> | null }
  | ({ size: "icon" } & ({ "aria-label": string } | { "aria-labelledby": string }));

/** Inner elements of the base content that can be styled independently. */
export type ButtonSlot = "content" | "spinner";

/** Per-slot class names. Variants extend the slot union with their own parts. */
export type SlotClassNames<S extends string> = Partial<Record<S, string>>;

/** Loading + icon props shared by every button in this family. */
export interface ButtonContentProps {
  /** Shows a spinner, sets aria-busy and blocks clicks while keeping the button's width. */
  loading?: boolean;
  /** Visually hidden text announced with the button's name while loading, e.g. "Saving". */
  loadingText?: string;
  /** Replaces the default spinner. */
  spinner?: React.ReactNode;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export type ButtonProps = React.ComponentProps<"button"> &
  ButtonSizeProps &
  ButtonContentProps & {
    variant?: ButtonVariant | null;
    /** Class names for inner elements: `content` (label + icons) and `spinner`. */
    classNames?: SlotClassNames<ButtonSlot>;
  };

/** True when the button should ignore activation (native disabled, aria-disabled or loading). */
export function isButtonInert(props: {
  disabled?: boolean;
  loading?: boolean;
  "aria-disabled"?: React.AriaAttributes["aria-disabled"];
}) {
  const aria = props["aria-disabled"];
  return Boolean(props.disabled || props.loading || aria === true || aria === "true");
}

/**
 * Disabled / loading attributes every button in the family puts on its root element.
 * Loading keeps focus on the button (no native disabled) but announces it as unavailable.
 */
export function getButtonStateProps({
  disabled,
  loading = false,
  "aria-disabled": ariaDisabled,
}: {
  disabled?: boolean;
  loading?: boolean;
  "aria-disabled"?: React.AriaAttributes["aria-disabled"];
}) {
  const inert = isButtonInert({ disabled, loading, "aria-disabled": ariaDisabled });
  return {
    disabled,
    "aria-disabled": loading ? true : ariaDisabled,
    "aria-busy": loading || undefined,
    "data-loading": loading || undefined,
    "data-disabled": inert || undefined,
  } as const;
}

/**
 * Runs the consumer's handler first; the component's own behaviour runs only if the
 * consumer didn't call `event.preventDefault()`. Lets users opt out of built-in effects.
 */
export function composeEventHandlers<E extends React.SyntheticEvent>(
  theirs: ((event: E) => void) | undefined,
  ours: (event: E) => void,
) {
  return (event: E) => {
    theirs?.(event);
    if (!event.defaultPrevented) ours(event);
  };
}

/** Wraps onClick so it never fires while the button is inert (aria-disabled / loading). */
export function guardClick<E extends React.MouseEvent>(
  inert: boolean,
  onClick: ((event: E) => void) | undefined,
) {
  return (event: E) => {
    if (inert) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  };
}

/**
 * Label + icons + loading overlay. Shared by every button in the family so loading looks
 * and behaves the same everywhere.
 */
export function ButtonContent({
  loading = false,
  loadingText,
  spinner,
  leftIcon,
  rightIcon,
  classNames,
  children,
}: ButtonContentProps & {
  classNames?: SlotClassNames<ButtonSlot>;
  children?: React.ReactNode;
}) {
  return (
    <>
      {/* opacity (not visibility) keeps the label in the accessibility tree and the width stable */}
      <span
        data-slot="button-content"
        className={cn(
          "inline-flex min-w-0 items-center justify-center gap-[inherit]",
          loading && "opacity-0",
          classNames?.content,
        )}
      >
        {leftIcon}
        {children}
        {rightIcon}
      </span>
      {loading && (
        <span
          aria-hidden
          data-slot="button-spinner"
          className={cn("absolute inset-0 flex items-center justify-center", classNames?.spinner)}
        >
          {spinner ?? (
            <LoaderCircle className="animate-spin motion-reduce:[animation-duration:1.6s]" />
          )}
        </span>
      )}
      {loading && loadingText && <span className="sr-only">{`, ${loadingText}`}</span>}
    </>
  );
}

export function Button({
  className,
  classNames,
  variant,
  size,
  loading = false,
  loadingText,
  spinner,
  leftIcon,
  rightIcon,
  children,
  disabled,
  type = "button",
  onClick,
  "aria-disabled": ariaDisabled,
  ...props
}: ButtonProps) {
  const state = getButtonStateProps({ disabled, loading, "aria-disabled": ariaDisabled });

  return (
    <button
      type={type}
      data-slot="button"
      className={cn(buttonVariants({ variant, size }), className)}
      {...state}
      {...props}
      onClick={guardClick(Boolean(state["data-disabled"]), onClick)}
    >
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
