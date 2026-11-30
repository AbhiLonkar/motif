import * as React from "react";
import { motion, useIsPresent, useReducedMotionConfig, type MotionProps } from "motion/react";
import { cva, type VariantProps } from "class-variance-authority";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/lib/motion";
import { dataAttr, type SlotClassNames } from "@/lib/compose";

export const badgeVariants = cva(
  [
    // Component CSS variables (sizes set --badge-height / --badge-px below).
    "[--badge-dot-color:currentColor] [--badge-dot-size:0.375rem] [--badge-radius:calc(var(--radius)*2)]",
    "relative inline-flex h-(--badge-height) max-w-full min-w-0 items-center gap-1 rounded-(--badge-radius) border border-transparent px-(--badge-px) align-middle leading-none font-medium whitespace-nowrap select-none",
    "transition-[color,background-color,border-color,box-shadow,opacity] duration-motion-fast ease-motion-out",
    "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "data-disabled:opacity-50",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3",
  ],
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        secondary: "bg-secondary text-secondary-foreground",
        outline: "border-border bg-background text-foreground",
        destructive: "bg-destructive text-destructive-foreground",
        success: "bg-success text-success-foreground",
        warning: "bg-warning text-warning-foreground",
        info: "bg-info text-info-foreground",
      },
      size: {
        sm: "text-[0.6875rem] [--badge-height:1.125rem] [--badge-px:0.375rem] [&_svg:not([class*='size-'])]:size-2.5",
        md: "text-xs [--badge-height:1.375rem] [--badge-px:0.5rem]",
        lg: "gap-1.5 text-sm [--badge-height:1.75rem] [--badge-px:0.75rem] [&_svg:not([class*='size-'])]:size-3.5",
      },
    },
    defaultVariants: { variant: "default", size: "md" },
  },
);

type CvaProps = VariantProps<typeof badgeVariants>;
export type BadgeVariant = NonNullable<CvaProps["variant"]>;
export type BadgeSize = NonNullable<CvaProps["size"]>;

/** Inner parts every badge in the family can render. */
export type BadgeSlot = "icon" | "dot" | "label" | "remove";

// Shared with every family via the "compose" lib item; re-exported so variant files only
// need "./badge".
export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/** Icon, status dot and removal props shared by every badge in this family. */
export interface BadgeContentProps {
  /** Leading icon (decorative icons should carry `aria-hidden`). */
  icon?: React.ReactNode;
  /** Leading status dot in `--badge-dot-color` (default `currentColor`). */
  dot?: boolean;
  /**
   * Renders a real remove `<button>` after the label. Fires on click, Enter / Space, and
   * Delete / Backspace while the button is focused. Never fires while disabled.
   */
  onRemove?: (event: React.SyntheticEvent<HTMLButtonElement>) => void;
  /** Accessible name of the remove button. Default: `Remove <text of children>`. */
  removeLabel?: string;
  /** Ref to the remove button (e.g. to move focus to it). */
  removeRef?: React.Ref<HTMLButtonElement>;
  /** Replaces the default × icon of the remove button. */
  removeIcon?: React.ReactNode;
}

/** Plain text of a React node tree, for default accessible names. */
export function getNodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number" || typeof node === "bigint") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return (node as readonly React.ReactNode[]).map(getNodeText).join("");
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return getNodeText(node.props.children);
  }
  return "";
}

/** State attributes every badge in the family puts on its root element. */
export function getBadgeStateProps({
  disabled = false,
  removable = false,
}: {
  disabled?: boolean;
  removable?: boolean;
}) {
  return {
    "data-disabled": dataAttr(disabled),
    "data-removable": dataAttr(removable),
  } as const;
}

const isRemoveKey = (key: string) => key === "Delete" || key === "Backspace";

/**
 * Dot + icon + label + remove button. Shared by every badge in the family so removal looks
 * and behaves the same everywhere.
 */
export function BadgeContent({
  icon,
  dot = false,
  dotChildren,
  onRemove,
  removeLabel,
  removeRef,
  removeIcon,
  disabled = false,
  classNames,
  children,
}: BadgeContentProps & {
  /** Extra layers rendered inside the dot (e.g. PulseBadge's ping). */
  dotChildren?: React.ReactNode;
  disabled?: boolean;
  classNames?: SlotClassNames<BadgeSlot>;
  children?: React.ReactNode;
}) {
  const text = getNodeText(children).trim();
  const hasLabel = children !== undefined && children !== null && children !== false;

  const remove = (event: React.SyntheticEvent<HTMLButtonElement>) => {
    if (disabled) return;
    onRemove?.(event);
  };

  return (
    <>
      {dot && (
        <span
          aria-hidden
          data-slot="badge-dot"
          className={cn(
            "relative inline-flex size-(--badge-dot-size) shrink-0 rounded-full bg-(--badge-dot-color)",
            classNames?.dot,
          )}
        >
          {dotChildren}
        </span>
      )}
      {icon && (
        <span data-slot="badge-icon" className={cn("inline-flex shrink-0", classNames?.icon)}>
          {icon}
        </span>
      )}
      {hasLabel && (
        <span data-slot="badge-label" className={cn("min-w-0 truncate", classNames?.label)}>
          {children}
        </span>
      )}
      {onRemove && (
        <button
          ref={removeRef}
          type="button"
          data-slot="badge-remove"
          aria-label={removeLabel ?? (text ? `Remove ${text}` : "Remove")}
          disabled={disabled}
          onClick={remove}
          onKeyDown={(event) => {
            if (isRemoveKey(event.key) && !event.repeat) {
              event.preventDefault();
              remove(event);
            }
          }}
          className={cn(
            // Sits in the badge's end padding; the ::after extends the touch target.
            "relative mr-[calc(var(--badge-px)*-0.5)] inline-flex size-[calc(var(--badge-height)-0.375rem)] shrink-0 cursor-pointer items-center justify-center rounded-full",
            "after:absolute after:-inset-1.5 after:content-['']",
            "transition-colors duration-motion-fast ease-motion-out hover:bg-current/15",
            "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
            "disabled:pointer-events-none disabled:cursor-not-allowed",
            classNames?.remove,
          )}
        >
          {removeIcon ?? <X aria-hidden className="size-[0.875em]" />}
        </button>
      )}
    </>
  );
}

/** Native drag / CSS-animation handlers clash with motion's gesture props of the same name. */
type NativeSpanProps = Omit<
  React.ComponentProps<"span">,
  "onAnimationStart" | "onDrag" | "onDragStart" | "onDragEnd"
>;

export type BadgeProps = NativeSpanProps &
  BadgeContentProps & {
    variant?: BadgeVariant | null;
    size?: BadgeSize | null;
    /** Dims the badge and disables its remove button. */
    disabled?: boolean;
    /**
     * Animate in on mount and out on unmount inside `<AnimatePresence>` (scale + fade; a plain
     * fade with reduced motion). The badge is inert while it exits.
     */
    presence?: boolean;
    /** Class names for inner elements: `icon`, `dot`, `label` and `remove`. */
    classNames?: SlotClassNames<BadgeSlot>;
  };

const PRESENCE_SCALE = 0.8;

type PresenceMotion = Pick<MotionProps, "initial" | "animate" | "exit" | "transition">;

function presenceMotion(reduceMotion: boolean): PresenceMotion {
  if (reduceMotion) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: duration.fast, ease: ease.out },
    };
  }
  return {
    initial: { opacity: 0, scale: PRESENCE_SCALE },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: PRESENCE_SCALE },
    transition: { ...spring.snappy, opacity: { duration: duration.fast, ease: ease.out } },
  };
}

/**
 * A small label for status, metadata or tags.
 *
 * - Variants: `default`, `secondary`, `outline`, `destructive`, `success`, `warning`, `info`
 *   (status colours are solid fills with their foreground token).
 * - Sizes: `sm`, `md`, `lg`.
 * - Optional leading `icon` or status `dot`; long labels truncate with an ellipsis.
 * - `onRemove` adds a real remove button (Tab to it; Enter, Space, Delete or Backspace).
 * - `presence` makes it animate in / out inside `<AnimatePresence>`.
 *
 * CSS variables (override with a className like `[--badge-height:2rem]` or `style`):
 * - `--badge-height`, `--badge-px`: per size (md: `1.375rem`, `0.5rem`)
 * - `--badge-radius`: corner radius (default `calc(var(--radius) * 2)`, a pill)
 * - `--badge-dot-size` (default `0.375rem`), `--badge-dot-color` (default `currentColor`)
 *
 * Slots (`classNames` / `data-slot`): `dot` (badge-dot), `icon` (badge-icon), `label`
 * (badge-label), `remove` (badge-remove). The root has `data-slot="badge"`, plus
 * `data-disabled` and `data-removable`.
 */
export function Badge({
  className,
  classNames,
  variant,
  size,
  icon,
  dot = false,
  onRemove,
  removeLabel,
  removeRef,
  removeIcon,
  disabled = false,
  presence = false,
  children,
  ...props
}: BadgeProps) {
  const reduceMotion = useReducedMotionConfig();
  // Outside <AnimatePresence> this is always true.
  const exiting = !useIsPresent();

  return (
    <motion.span
      data-slot="badge"
      {...getBadgeStateProps({ disabled, removable: Boolean(onRemove) })}
      className={cn(badgeVariants({ variant, size }), exiting && "pointer-events-none", className)}
      inert={exiting || undefined}
      {...(presence ? presenceMotion(Boolean(reduceMotion)) : {})}
      {...props}
    >
      <BadgeContent
        icon={icon}
        dot={dot}
        onRemove={onRemove}
        removeLabel={removeLabel}
        removeRef={removeRef}
        removeIcon={removeIcon}
        disabled={disabled || exiting}
        classNames={classNames}
      >
        {children}
      </BadgeContent>
    </motion.span>
  );
}
