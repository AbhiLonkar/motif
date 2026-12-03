import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { composeEventHandlers, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import {
  FloatingPanel,
  useFloatingLayer,
  type FloatingAlign,
  type FloatingSide,
  type VirtualAnchor,
} from "@/lib/floating";
import { getTabbables, useFocusTrap, useHideOthers, type FocusTarget } from "@/lib/overlay";

/* -------------------------------------------------------------------------------------------------
 * Shared styles
 * -----------------------------------------------------------------------------------------------*/

/** Button look shared by the popover parts and variants (no cross-family imports). */
export const popoverButtonClassName =
  "inline-flex h-9 items-center justify-center gap-2 rounded-md border border-border bg-background px-3 text-sm font-medium text-foreground outline-none transition-colors duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";

export const popoverContentVariants = cva(
  [
    "[--popover-padding:1rem]",
    "max-h-(--floating-available-height) w-(--popover-width) max-w-[calc(100vw-1rem)] overflow-auto rounded-lg border border-border bg-popover p-(--popover-padding) text-sm text-popover-foreground shadow-lg outline-none",
  ],
  {
    variants: {
      size: {
        sm: "[--popover-width:14rem]",
        md: "[--popover-width:18rem]",
        lg: "[--popover-width:24rem]",
        auto: "[--popover-width:auto]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type PopoverSize = NonNullable<VariantProps<typeof popoverContentVariants>["size"]>;

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

interface PopoverContextValue {
  open: boolean;
  setOpen: (open: boolean) => void;
  modal: boolean;
  trigger: HTMLElement | null;
  setTrigger: (node: HTMLElement | null) => void;
  anchor: HTMLElement | VirtualAnchor | null;
  setAnchorElement: (node: HTMLElement | null) => void;
  contentId: string;
  titleId: string;
  descriptionId: string;
  hasTitle: boolean;
  setHasTitle: (value: boolean) => void;
  hasDescription: boolean;
  setHasDescription: (value: boolean) => void;
}

const PopoverContext = React.createContext<PopoverContextValue | null>(null);

/** The surrounding popover (for custom parts). Throws outside <Popover>. */
export function usePopover(part = "usePopover") {
  const ctx = React.useContext(PopoverContext);
  if (!ctx) throw new Error(`<${part}> must be used inside <Popover>.`);
  return ctx;
}

/* -------------------------------------------------------------------------------------------------
 * Popover (root)
 * -----------------------------------------------------------------------------------------------*/

export interface PopoverProps {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * Modal: traps focus, hides everything else from assistive tech, and outside presses never
   * reach layers below. Default false (non-modal: Tab out closes it).
   */
  modal?: boolean;
  /**
   * Position against this instead of the trigger: an element, or a virtual anchor
   * (`createVirtualAnchor({ x, y })`, a text selection's rect…). `<PopoverAnchor>` is the
   * declarative alternative.
   */
  anchor?: HTMLElement | VirtualAnchor | null;
  children?: React.ReactNode;
}

/**
 * A non-modal dialog anchored to a trigger. Focus moves into it on open; Escape, an outside
 * press, the trigger and `PopoverClose` close it, returning focus to the trigger. Non-modal Tab
 * behaviour: Tab past the last control closes it and continues to the element after the
 * trigger; Shift+Tab before the first returns to the trigger. `modal` traps focus instead.
 */
export function Popover({
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  modal = false,
  anchor: anchorProp,
  children,
}: PopoverProps) {
  const [open, setOpen] = useControllableState({
    value: openProp,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });
  const [trigger, setTrigger] = React.useState<HTMLElement | null>(null);
  const [anchorElement, setAnchorElement] = React.useState<HTMLElement | null>(null);
  const [hasTitle, setHasTitle] = React.useState(false);
  const [hasDescription, setHasDescription] = React.useState(false);
  const baseId = React.useId();
  const anchor = anchorProp ?? anchorElement ?? trigger;

  const value = React.useMemo<PopoverContextValue>(
    () => ({
      open,
      setOpen,
      modal,
      trigger,
      setTrigger,
      anchor,
      setAnchorElement,
      contentId: `${baseId}-content`,
      titleId: `${baseId}-title`,
      descriptionId: `${baseId}-description`,
      hasTitle,
      setHasTitle,
      hasDescription,
      setHasDescription,
    }),
    [open, setOpen, modal, trigger, anchor, baseId, hasTitle, hasDescription],
  );
  return <PopoverContext.Provider value={value}>{children}</PopoverContext.Provider>;
}

/* -------------------------------------------------------------------------------------------------
 * Trigger / Anchor / Close
 * -----------------------------------------------------------------------------------------------*/

export type PopoverTriggerProps = React.ComponentProps<"button">;

/** Toggles the popover. `aria-haspopup="dialog"`, `aria-expanded`, `aria-controls` while open. */
export function PopoverTrigger({
  className,
  onClick,
  ref,
  type = "button",
  ...props
}: PopoverTriggerProps) {
  const ctx = usePopover("PopoverTrigger");
  const mergedRef = useMergedRefs<HTMLButtonElement>(ref, ctx.setTrigger);
  return (
    <button
      type={type}
      ref={mergedRef}
      data-slot="popover-trigger"
      data-state={ctx.open ? "open" : "closed"}
      aria-haspopup="dialog"
      aria-expanded={ctx.open}
      aria-controls={ctx.open ? ctx.contentId : undefined}
      className={cn(popoverButtonClassName, className)}
      onClick={composeEventHandlers(onClick, () => ctx.setOpen(!ctx.open))}
      {...props}
    />
  );
}

export type PopoverAnchorProps = React.ComponentProps<"div">;

/** Positions the popover against this element instead of the trigger. */
export function PopoverAnchor({ ref, ...props }: PopoverAnchorProps) {
  const ctx = usePopover("PopoverAnchor");
  const mergedRef = useMergedRefs<HTMLDivElement>(ref, ctx.setAnchorElement);
  return <div ref={mergedRef} data-slot="popover-anchor" {...props} />;
}

export type PopoverCloseProps = React.ComponentProps<"button">;

/** Closes the popover (focus returns to the trigger). */
export function PopoverClose({ className, onClick, type = "button", ...props }: PopoverCloseProps) {
  const ctx = usePopover("PopoverClose");
  return (
    <button
      type={type}
      data-slot="popover-close"
      className={cn(popoverButtonClassName, className)}
      onClick={composeEventHandlers(onClick, () => ctx.setOpen(false))}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Title / Description
 * -----------------------------------------------------------------------------------------------*/

export type PopoverTitleProps = React.ComponentProps<"h2">;

/** Names the popover dialog (`aria-labelledby`). */
export function PopoverTitle({ className, ...props }: PopoverTitleProps) {
  const ctx = usePopover("PopoverTitle");
  const { setHasTitle } = ctx;
  React.useEffect(() => {
    setHasTitle(true);
    return () => setHasTitle(false);
  }, [setHasTitle]);
  return (
    <h2
      id={ctx.titleId}
      data-slot="popover-title"
      className={cn("text-sm leading-tight font-semibold", className)}
      {...props}
    />
  );
}

export type PopoverDescriptionProps = React.ComponentProps<"p">;

/** Describes the popover dialog (`aria-describedby`). */
export function PopoverDescription({ className, ...props }: PopoverDescriptionProps) {
  const ctx = usePopover("PopoverDescription");
  const { setHasDescription } = ctx;
  React.useEffect(() => {
    setHasDescription(true);
    return () => setHasDescription(false);
  }, [setHasDescription]);
  return (
    <p
      id={ctx.descriptionId}
      data-slot="popover-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Content
 * -----------------------------------------------------------------------------------------------*/

export type PopoverContentSlot = "panel" | "arrow";

export type PopoverContentProps = Omit<React.ComponentProps<"div">, "dir"> & {
  side?: FloatingSide;
  align?: FloatingAlign;
  /** Distance from the anchor, px. Default 8. */
  sideOffset?: number;
  collisionPadding?: number;
  /** Arrow pointing at the anchor (px size, or true for 10). */
  arrow?: boolean | number;
  size?: PopoverSize | null;
  /** Hide (visibility) while the anchor is scrolled out of view. Default false. */
  hideWhenDetached?: boolean;
  /** Where focus goes on open: "first" (default), "container", a ref / element, or false. */
  initialFocus?: "first" | "container" | false | FocusTarget;
  /** Where focus goes on close. Default: the element focused before opening (the trigger). */
  finalFocus?: FocusTarget;
  /** Portal target. Default document.body. */
  container?: HTMLElement | null;
  dir?: "ltr" | "rtl";
  classNames?: SlotClassNames<PopoverContentSlot>;
};

/**
 * The popover surface: `role="dialog"` (`aria-modal` when modal), named by `PopoverTitle`,
 * positioned with the floating panel (flip / shift / size, optional arrow, RTL).
 */
export function PopoverContent({
  side = "bottom",
  align = "center",
  sideOffset = 8,
  collisionPadding,
  arrow,
  size,
  hideWhenDetached,
  initialFocus,
  finalFocus,
  container,
  dir,
  classNames,
  className,
  children,
  ...props
}: PopoverContentProps) {
  const ctx = usePopover("PopoverContent");
  return (
    <FloatingPanel
      open={ctx.open}
      anchor={ctx.anchor}
      onOpenChange={(next) => ctx.setOpen(next)}
      side={side}
      align={align}
      offset={sideOffset}
      collisionPadding={collisionPadding}
      arrow={arrow === true ? 10 : arrow}
      arrowClassName={cn("border-border bg-popover", classNames?.arrow)}
      hideWhenDetached={hideWhenDetached}
      dir={dir}
      container={container}
      modal={ctx.modal}
      focusOutDismiss={!ctx.modal}
      // Focus return is handled by the focus scope below (trigger, or finalFocus).
      returnFocus={false}
      insideElements={[ctx.trigger]}
      className={classNames?.panel}
    >
      <PopoverFocusScope
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={cn(popoverContentVariants({ size }), className)}
        {...props}
      >
        {children}
      </PopoverFocusScope>
    </FloatingPanel>
  );
}

type FocusScopeProps = Omit<React.ComponentProps<"div">, "dir"> & {
  initialFocus?: PopoverContentProps["initialFocus"];
  finalFocus?: FocusTarget;
};

/** Next tabbable element after `reference` in the document, skipping `exclude`. */
function nextTabbableAfter(reference: Element, exclude: Element) {
  const all = getTabbables(document.body).filter((el) => !exclude.contains(el));
  const after = all.find(
    (el) => reference.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
  return after ?? null;
}

function PopoverFocusScope({
  initialFocus,
  finalFocus,
  onKeyDown,
  ref,
  ...props
}: FocusScopeProps) {
  const ctx = usePopover("PopoverContent");
  const layer = useFloatingLayer();
  const [element, setElement] = React.useState<HTMLDivElement | null>(null);
  const mergedRef = useMergedRefs<HTMLDivElement>(ref, setElement);

  // Wait for the first position: until then the panel is invisible and can't take focus.
  const ready = ctx.open && (layer?.isPositioned ?? true);
  useFocusTrap({
    enabled: ready,
    container: element,
    trapped: ctx.modal,
    initialFocus,
    finalFocus,
    fallbackFocus: ctx.trigger,
    isAllowedOutside: layer?.isInLayerAbove,
  });
  // Modal: hide the rest of the page from assistive tech (the panel wrapper is the root).
  useHideOthers(ready && ctx.modal, element?.closest("[data-slot=floating-panel]") ?? null);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (ctx.modal || event.key !== "Tab" || !element) return;
    // Only Tab presses from this popover's own DOM (not from a nested, portalled layer).
    if (!(event.target instanceof Node) || !element.contains(event.target)) return;
    const tabbables = getTabbables(element);
    const first = tabbables[0];
    const last = tabbables[tabbables.length - 1];
    const active = document.activeElement;
    const trigger = ctx.trigger;
    // Moving focus to an element outside closes it through the layer's focus-out dismissal; the
    // trigger counts as inside, so going back to it closes explicitly (exactly one close).
    if (event.shiftKey && (active === first || active === element || !first)) {
      if (!trigger) return;
      event.preventDefault();
      trigger.focus({ preventScroll: true });
      ctx.setOpen(false);
    } else if (!event.shiftKey && (active === last || !last)) {
      event.preventDefault();
      const next = trigger ? nextTabbableAfter(trigger, element) : null;
      if (next) {
        next.focus({ preventScroll: true });
      } else {
        trigger?.focus({ preventScroll: true });
        ctx.setOpen(false);
      }
    }
  };

  return (
    <div
      ref={mergedRef}
      id={ctx.contentId}
      role="dialog"
      aria-modal={ctx.modal || undefined}
      aria-labelledby={ctx.hasTitle ? ctx.titleId : undefined}
      aria-describedby={ctx.hasDescription ? ctx.descriptionId : undefined}
      tabIndex={-1}
      data-slot="popover-content"
      data-state={ctx.open ? "open" : "closed"}
      onKeyDown={composeEventHandlers(onKeyDown, handleKeyDown)}
      {...props}
    />
  );
}
