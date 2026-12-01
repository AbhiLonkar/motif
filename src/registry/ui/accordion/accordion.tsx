import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Collapsible } from "@/lib/collapsible";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";

export { dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Item registry (counts items so role="region" can follow APG's "≤ 6 panels" guidance)
 * -----------------------------------------------------------------------------------------------*/

function createItemStore() {
  let count = 0;
  const listeners = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getCount: () => count,
    register() {
      count += 1;
      for (const l of listeners) l();
      return () => {
        count -= 1;
        for (const l of listeners) l();
      };
    },
  };
}

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

export type AccordionHeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

interface AccordionContextValue {
  baseId: string;
  isOpen: (value: string) => boolean;
  toggle: (value: string) => void;
  open: (value: string) => void;
  /** Single, non-collapsible: the open item can't be closed by its trigger. */
  lockOpen: boolean;
  disabled: boolean;
  headingLevel: AccordionHeadingLevel;
  regionRole: boolean;
  deepLinkValue: string | null;
  store: ReturnType<typeof createItemStore>;
}

const AccordionContext = React.createContext<AccordionContextValue | null>(null);

function useAccordion(component: string) {
  const ctx = React.useContext(AccordionContext);
  if (!ctx) throw new Error(`<${component}> must be used inside <Accordion>.`);
  return ctx;
}

interface ItemContextValue {
  value: string;
  open: boolean;
  disabled: boolean;
  triggerId: string;
  contentId: string;
}

const ItemContext = React.createContext<ItemContextValue | null>(null);

export function useAccordionItem(component: string) {
  const ctx = React.useContext(ItemContext);
  if (!ctx) throw new Error(`<${component}> must be used inside <AccordionItem>.`);
  return ctx;
}

function idPart(value: string) {
  return value.replace(/[^A-Za-z0-9_-]/g, (c) => `_${c.charCodeAt(0).toString(16)}`);
}

/* -------------------------------------------------------------------------------------------------
 * Accordion
 * -----------------------------------------------------------------------------------------------*/

type AccordionBaseProps = Omit<React.ComponentProps<"div">, "defaultValue" | "onChange"> & {
  /** Disable every item. */
  disabled?: boolean;
  /** Heading level wrapping each trigger. Default 3. */
  headingLevel?: AccordionHeadingLevel;
  /** ↑/↓/Home/End move focus between triggers. Default true. */
  arrowNavigation?: boolean;
  /**
   * Open the item whose `value` equals `location.hash` (without "#") on mount, and scroll it
   * into view. Item roots get that value as their DOM `id`. Uncontrolled mode only.
   */
  deepLink?: boolean;
};

export type AccordionSingleProps = AccordionBaseProps & {
  type?: "single";
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  /** Allow closing the open item (all closed). Default false. */
  collapsible?: boolean;
};

export type AccordionMultipleProps = AccordionBaseProps & {
  type: "multiple";
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
  /** Not applicable in multiple mode (everything can close). */
  collapsible?: never;
};

export type AccordionProps = AccordionSingleProps | AccordionMultipleProps;

function readHash() {
  if (typeof window === "undefined") return null;
  const raw = window.location.hash.slice(1);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Accordion following the WAI-ARIA APG "Accordion" pattern.
 *
 * - Each trigger is a `<button>` inside a heading (`headingLevel`, default h3) with
 *   `aria-expanded` and `aria-controls`; panels are labelled by their trigger. Panels get
 *   `role="region"` only when there are ≤ 6 items (APG: avoid landmark proliferation).
 * - Keys: Enter / Space toggle; ↑/↓/Home/End move between triggers (all triggers stay
 *   tabbable). Disabled items are skipped.
 * - `type="single"` (optionally `collapsible`) or `type="multiple"`; value is `string | null`
 *   or `string[]` accordingly. Controlled or uncontrolled.
 * - Closed content uses `hidden="until-found"` where supported, so browser find-in-page opens
 *   the matching item. Nested accordions are independent.
 */
export function Accordion({
  type,
  value,
  defaultValue,
  onValueChange,
  collapsible: collapsibleProp,
  disabled = false,
  headingLevel = 3,
  arrowNavigation = true,
  deepLink = false,
  className,
  children,
  onKeyDown,
  ...rest
}: AccordionProps) {
  const multiple = type === "multiple";
  const baseId = React.useId();
  const [store] = React.useState(createItemStore);
  const count = React.useSyncExternalStore(store.subscribe, store.getCount, store.getCount);
  const [deepLinkValue] = React.useState(() => (deepLink ? readHash() : null));

  // Normalise both modes to an array internally.
  const toArray = (v: string | string[] | null | undefined): string[] =>
    Array.isArray(v) ? v : v === null || v === undefined || v === "" ? [] : [v];
  const controlledValue = value === undefined ? undefined : toArray(value);
  const initial = (() => {
    const base = toArray(defaultValue);
    if (deepLinkValue === null) return base;
    return multiple ? [...new Set([...base, deepLinkValue])] : [deepLinkValue];
  })();

  const [openValues, setOpenValues] = useControllableState<string[]>({
    value: controlledValue,
    defaultValue: initial,
    onChange: (next) => {
      // The props union guarantees the callback matches the mode.
      if (multiple) (onValueChange as ((v: string[]) => void) | undefined)?.(next);
      else (onValueChange as ((v: string | null) => void) | undefined)?.(next[0] ?? null);
    },
  });

  const collapsible = !multiple && Boolean(collapsibleProp);
  const lockOpen = !multiple && !collapsible;

  const toggle = (value: string) => {
    const isOpen = openValues.includes(value);
    if (multiple) {
      setOpenValues(isOpen ? openValues.filter((v) => v !== value) : [...openValues, value]);
    } else if (isOpen) {
      if (collapsible) setOpenValues([]);
    } else {
      setOpenValues([value]);
    }
  };

  const open = (value: string) => {
    if (openValues.includes(value)) return;
    setOpenValues(multiple ? [...openValues, value] : [value]);
  };

  const ctx: AccordionContextValue = {
    baseId,
    isOpen: (value) => openValues.includes(value),
    toggle,
    open,
    lockOpen,
    disabled,
    headingLevel,
    regionRole: count <= 6,
    deepLinkValue,
    store,
  };

  return (
    <AccordionContext value={ctx}>
      <div
        data-slot="accordion"
        data-orientation="vertical"
        className={cn("flex w-full flex-col", className)}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.defaultPrevented || !arrowNavigation) return;
          const key = event.key;
          if (key !== "ArrowDown" && key !== "ArrowUp" && key !== "Home" && key !== "End") return;
          const target = event.target as HTMLElement;
          // Only triggers of THIS accordion (nested accordions handle their own keys).
          if (target.getAttribute("data-accordion-trigger") !== baseId) return;
          const triggers = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              `[data-accordion-trigger="${baseId}"]:not(:disabled)`,
            ),
          );
          const index = triggers.indexOf(target as HTMLButtonElement);
          if (index === -1 || triggers.length === 0) return;
          let next = index;
          if (key === "ArrowDown") next = (index + 1) % triggers.length;
          else if (key === "ArrowUp") next = (index - 1 + triggers.length) % triggers.length;
          else if (key === "Home") next = 0;
          else next = triggers.length - 1;
          event.preventDefault();
          triggers[next]?.focus();
        }}
        {...rest}
      >
        {children}
      </div>
    </AccordionContext>
  );
}

/* -------------------------------------------------------------------------------------------------
 * AccordionItem
 * -----------------------------------------------------------------------------------------------*/

export type AccordionItemProps = React.ComponentProps<"div"> & {
  value: string;
  disabled?: boolean;
};

/** One section. `data-state="open" | "closed"`, `data-disabled`. */
export function AccordionItem({
  value,
  disabled = false,
  className,
  ref,
  id,
  ...props
}: AccordionItemProps) {
  const accordion = useAccordion("AccordionItem");
  const open = accordion.isOpen(value);
  const isDisabled = disabled || accordion.disabled;
  const part = idPart(value);
  const store = accordion.store;
  const deepLinked = accordion.deepLinkValue === value;

  // Stable callback ref: registers once per mount (counts items) and scrolls a deep-linked item.
  const register = React.useCallback(
    (node: HTMLDivElement | null) => {
      if (!node) return;
      const unregister = store.register();
      if (deepLinked) node.scrollIntoView({ block: "start" });
      return unregister;
    },
    [store, deepLinked],
  );
  const setRefs = useMergedRefs(ref, register);

  return (
    <ItemContext
      value={{
        value,
        open,
        disabled: isDisabled,
        triggerId: `${accordion.baseId}-trigger-${part}`,
        contentId: `${accordion.baseId}-content-${part}`,
      }}
    >
      <div
        ref={setRefs}
        id={id ?? (accordion.deepLinkValue !== null ? value : undefined)}
        data-slot="accordion-item"
        data-state={open ? "open" : "closed"}
        data-disabled={dataAttr(isDisabled)}
        className={cn("border-b border-border", className)}
        {...props}
      />
    </ItemContext>
  );
}

/* -------------------------------------------------------------------------------------------------
 * AccordionTrigger
 * -----------------------------------------------------------------------------------------------*/

export type AccordionTriggerProps = React.ComponentProps<"button"> & {
  /** Replaces the chevron. `null` hides it. */
  icon?: React.ReactNode;
  classNames?: SlotClassNames<"heading" | "icon">;
};

/** Shared trigger props (ids, ARIA, toggling) for variant triggers. */
export function useAccordionTrigger() {
  const accordion = useAccordion("AccordionTrigger");
  const item = useAccordionItem("AccordionTrigger");
  const locked = accordion.lockOpen && item.open;
  const Heading = `h${accordion.headingLevel}` as const;
  return {
    Heading,
    item,
    props: {
      type: "button" as const,
      id: item.triggerId,
      "aria-expanded": item.open,
      "aria-controls": item.contentId,
      // APG: a panel that can't be collapsed has its button marked aria-disabled.
      "aria-disabled": locked || undefined,
      disabled: item.disabled,
      "data-state": item.open ? ("open" as const) : ("closed" as const),
      "data-disabled": dataAttr(item.disabled),
      "data-accordion-trigger": accordion.baseId,
      onClick: () => {
        if (!item.disabled) accordion.toggle(item.value);
      },
    },
  };
}

export const accordionTriggerClassName = cn(
  "group flex w-full flex-1 cursor-pointer items-center justify-between gap-4 py-4 text-start text-sm font-medium",
  "underline-offset-4 transition-colors duration-motion-fast hover:underline",
  "rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  "disabled:cursor-not-allowed disabled:no-underline disabled:opacity-50 aria-disabled:cursor-default",
);

/** The heading + button. Default icon: a chevron that rotates when open. */
export function AccordionTrigger({
  icon,
  classNames,
  className,
  children,
  onClick,
  ...props
}: AccordionTriggerProps) {
  const trigger = useAccordionTrigger();
  const { Heading } = trigger;
  return (
    <Heading data-slot="accordion-heading" className={cn("flex", classNames?.heading)}>
      <button
        data-slot="accordion-trigger"
        {...trigger.props}
        {...props}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) trigger.props.onClick();
        }}
        className={cn(accordionTriggerClassName, className)}
      >
        {children}
        {icon === undefined ? (
          <ChevronDown
            aria-hidden
            data-slot="accordion-icon"
            className={cn(
              "size-4 shrink-0 text-muted-foreground transition-transform duration-motion-base ease-motion-out group-data-[state=open]:rotate-180 motion-reduce:transition-none",
              classNames?.icon,
            )}
          />
        ) : (
          icon
        )}
      </button>
    </Heading>
  );
}

/* -------------------------------------------------------------------------------------------------
 * AccordionContent
 * -----------------------------------------------------------------------------------------------*/

export type AccordionContentProps = Omit<React.ComponentProps<"div">, "hidden"> & {
  /** Unmount content when closed (loses find-in-page and inner state). Default false. */
  unmountOnClose?: boolean;
  /** Class for the inner padding wrapper. */
  innerClassName?: string;
};

/** Shared content props for variant panels. */
export function useAccordionContent() {
  const accordion = useAccordion("AccordionContent");
  const item = useAccordionItem("AccordionContent");
  return {
    item,
    accordion,
    props: {
      open: item.open,
      "data-state": item.open ? ("open" as const) : ("closed" as const),
      onFind: () => accordion.open(item.value),
      // Semantics live on the element that becomes hidden, so closed panels leave the a11y tree.
      contentProps: {
        id: item.contentId,
        role: accordion.regionRole ? ("region" as const) : undefined,
        "aria-labelledby": item.triggerId,
      },
    },
  };
}

/** The panel. Animated with the Collapsible primitive; find-in-page opens it. */
export function AccordionContent({
  unmountOnClose = false,
  innerClassName,
  className,
  children,
  ...props
}: AccordionContentProps) {
  const content = useAccordionContent();
  return (
    <Collapsible
      data-slot="accordion-content"
      {...content.props}
      unmountOnClose={unmountOnClose}
      className={cn("text-sm", className)}
      {...props}
    >
      <div data-slot="accordion-content-inner" className={cn("pb-4", innerClassName)}>
        {children}
      </div>
    </Collapsible>
  );
}
