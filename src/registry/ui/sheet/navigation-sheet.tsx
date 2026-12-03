import * as React from "react";
import { cn } from "@/lib/utils";
import type { SlotClassNames } from "@/lib/compose";
import {
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  useSheet,
  type SheetContentProps,
  type SheetContentSlot,
} from "./sheet";

export interface NavigationSheetItem {
  href: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  /** The current page (`aria-current="page"`). */
  current?: boolean;
}

export type NavigationSheetSlot = SheetContentSlot | "nav" | "link";

export type NavigationSheetProps = Omit<
  SheetContentProps,
  "children" | "side" | "classNames" | "title"
> & {
  items: readonly NavigationSheetItem[];
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Default "start" (left in LTR, right in RTL). */
  side?: "start" | "end";
  /** Accessible name of the <nav>. Default "Main". */
  navLabel?: string;
  /** Called when a link is chosen (the sheet closes either way). */
  onNavigate?: (item: NavigationSheetItem, event: React.MouseEvent<HTMLAnchorElement>) => void;
  footer?: React.ReactNode;
  classNames?: SlotClassNames<NavigationSheetSlot>;
};

/**
 * A navigation drawer from the start edge: a labelled <nav> of links with `aria-current`, closing
 * when a link is followed. Use inside `<Sheet>` with a `<SheetTrigger aria-label="Open menu">`.
 */
export function NavigationSheet({
  items,
  title,
  description,
  side = "start",
  size = "sm",
  navLabel = "Main",
  onNavigate,
  footer,
  classNames,
  ...props
}: NavigationSheetProps) {
  const sheet = useSheet();
  return (
    <SheetContent side={side} size={size} classNames={classNames} {...props}>
      <SheetHeader>
        <SheetTitle>{title}</SheetTitle>
        {description ? <SheetDescription>{description}</SheetDescription> : null}
      </SheetHeader>
      <SheetBody className="px-3">
        <nav aria-label={navLabel} data-slot="navigation-sheet-nav" className={classNames?.nav}>
          <ul className="grid gap-1">
            {items.map((item) => (
              <li key={item.href}>
                <a
                  href={item.href}
                  aria-current={item.current ? "page" : undefined}
                  data-slot="navigation-sheet-link"
                  onClick={(event) => {
                    onNavigate?.(item, event);
                    sheet.setOpen(false);
                  }}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-foreground outline-none",
                    "transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
                    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                    "aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary",
                    classNames?.link,
                  )}
                >
                  {item.icon ? (
                    <span
                      aria-hidden="true"
                      className="flex size-5 items-center justify-center [&_svg]:size-4"
                    >
                      {item.icon}
                    </span>
                  ) : null}
                  <span className="min-w-0 truncate">{item.label}</span>
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </SheetBody>
      {footer ? <div className="shrink-0 border-t border-border p-4">{footer}</div> : null}
    </SheetContent>
  );
}
