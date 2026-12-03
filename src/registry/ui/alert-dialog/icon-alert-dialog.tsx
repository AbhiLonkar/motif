import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const alertDialogIconVariants = cva(
  [
    "[--alert-dialog-icon-size:3rem]",
    "inline-flex size-(--alert-dialog-icon-size) shrink-0 items-center justify-center rounded-full [&_svg]:size-[45%]",
  ],
  {
    variants: {
      tone: {
        destructive: "bg-destructive/10 text-destructive",
        warning: "bg-warning text-warning-foreground",
        info: "bg-info text-info-foreground",
        success: "bg-success text-success-foreground",
        neutral: "bg-muted text-foreground",
      },
    },
    defaultVariants: { tone: "destructive" },
  },
);

export type AlertDialogIconTone = NonNullable<VariantProps<typeof alertDialogIconVariants>["tone"]>;

export type AlertDialogIconProps = React.ComponentProps<"div"> &
  VariantProps<typeof alertDialogIconVariants>;

/**
 * Decorative icon / illustration badge for an alert dialog header (`aria-hidden`: the title
 * carries the meaning). Pass a lucide icon or an inline SVG illustration as children.
 */
export function AlertDialogIcon({ tone, className, ...props }: AlertDialogIconProps) {
  return (
    <div
      aria-hidden="true"
      data-slot="alert-dialog-icon"
      data-tone={tone ?? "destructive"}
      className={cn(alertDialogIconVariants({ tone }), className)}
      {...props}
    />
  );
}
