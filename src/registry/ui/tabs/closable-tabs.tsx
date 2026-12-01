import * as React from "react";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import {
  Tabs,
  TabsContent,
  TabsList,
  tabsTriggerClassName,
  useTabsTrigger,
  type TabsProps,
} from "./tabs";

export interface ClosableTab {
  value: string;
  label: React.ReactNode;
  /** Plain-text name for the close action's description. Default: `label` if it's a string. */
  name?: string;
  /** Default true. */
  closable?: boolean;
  disabled?: boolean;
}

export type ClosableTabsSlot = "list" | "tab" | "close" | "add" | "panel";

export type ClosableTabsProps = Omit<
  TabsProps,
  "children" | "value" | "defaultValue" | "onValueChange" | "orientation"
> & {
  /** The open tabs (you own the list; update it in onTabsChange). */
  tabs: readonly ClosableTab[];
  onTabsChange: (tabs: ClosableTab[]) => void;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  /**
   * Called before a tab closes. Return (or resolve) `false` to cancel, e.g. after an
   * "unsaved changes" confirm. While it is pending the tab ignores further close requests.
   */
  onClose?: (value: string) => boolean | void | Promise<boolean | void>;
  /** Shows a "+" button after the tabs. */
  onAdd?: () => void;
  addLabel?: string;
  /** Panel content per tab. */
  renderPanel: (tab: ClosableTab) => React.ReactNode;
  /** Accessible name of the tablist. Default "Open tabs". */
  listLabel?: string;
  classNames?: SlotClassNames<ClosableTabsSlot>;
};

/**
 * Browser-style tabs: close buttons, an add button, and keyboard closing.
 *
 * - **Delete** (or Backspace) on a focused closable tab closes it (APG convention); the close
 *   button is a mouse affordance (`aria-hidden`, out of the tab order) because a `tablist` may
 *   only contain tabs. Closable tabs advertise the shortcut via `aria-keyshortcuts`.
 * - `onClose` may be async and may cancel (return `false`).
 * - After closing, selection (if the closed tab was selected) and focus move to the next tab,
 *   else the previous one.
 * - Panels stay mounted after first visit (`keepMounted`), so unsaved form state survives
 *   switching tabs.
 */
export function ClosableTabs({
  tabs,
  onTabsChange,
  value: valueProp,
  defaultValue,
  onValueChange,
  onClose,
  onAdd,
  addLabel = "Add tab",
  renderPanel,
  listLabel = "Open tabs",
  keepMounted = true,
  classNames,
  className,
  ...props
}: ClosableTabsProps) {
  const [value, setValue] = useControllableState<string | undefined>({
    value: valueProp,
    defaultValue: defaultValue ?? tabs[0]?.value,
    onChange: (next) => {
      if (next !== undefined) onValueChange?.(next);
    },
  });
  const [closing, setClosing] = React.useState<ReadonlySet<string>>(() => new Set());
  const listRef = React.useRef<HTMLDivElement>(null);

  const close = async (target: string) => {
    if (closing.has(target)) return;
    setClosing((prev) => new Set(prev).add(target));
    let allowed = true;
    try {
      allowed = (await onClose?.(target)) !== false;
    } finally {
      setClosing((prev) => {
        const next = new Set(prev);
        next.delete(target);
        return next;
      });
    }
    if (!allowed) return;

    const index = tabs.findIndex((t) => t.value === target);
    const remaining = tabs.filter((t) => t.value !== target);
    const enabled = remaining.filter((t) => !t.disabled);
    const neighbour = enabled[Math.min(index, enabled.length - 1)] ?? enabled[enabled.length - 1];
    if (value === target && neighbour) setValue(neighbour.value);

    // If focus was on the closed tab (or its close button), move it to the neighbour.
    const focusWasInside = listRef.current?.contains(document.activeElement) ?? false;
    onTabsChange(remaining);
    if (focusWasInside && neighbour) {
      requestAnimationFrame(() => {
        const node = listRef.current?.querySelector<HTMLElement>(
          `[role="tab"][data-value="${CSS.escape(neighbour.value)}"]`,
        );
        node?.focus();
      });
    }
  };

  return (
    <Tabs
      value={value}
      onValueChange={setValue}
      keepMounted={keepMounted}
      className={cn("w-full", className)}
      {...props}
    >
      <div className="flex max-w-full min-w-0 items-center gap-1 border-b border-border">
        <TabsList ref={listRef} aria-label={listLabel} className={cn("gap-0.5", classNames?.list)}>
          {tabs.map((tab) => (
            <ClosableTabTrigger
              key={tab.value}
              tab={tab}
              pending={closing.has(tab.value)}
              onRequestClose={() => void close(tab.value)}
              classNames={classNames}
            />
          ))}
        </TabsList>
        {onAdd && (
          <button
            type="button"
            aria-label={addLabel}
            data-slot="closable-tabs-add"
            onClick={onAdd}
            className={cn(
              "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              "outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4",
              classNames?.add,
            )}
          >
            <Plus aria-hidden />
          </button>
        )}
      </div>
      {tabs.map((tab) => (
        <TabsContent key={tab.value} value={tab.value} className={classNames?.panel}>
          {renderPanel(tab)}
        </TabsContent>
      ))}
    </Tabs>
  );
}

function ClosableTabTrigger({
  tab,
  pending,
  onRequestClose,
  classNames,
}: {
  tab: ClosableTab;
  pending: boolean;
  onRequestClose: () => void;
  classNames?: SlotClassNames<ClosableTabsSlot>;
}) {
  const trigger = useTabsTrigger({ value: tab.value, disabled: tab.disabled });
  const closable = (tab.closable ?? true) && !tab.disabled;
  const name = tab.name ?? (typeof tab.label === "string" ? tab.label : tab.value);

  return (
    <span
      role="none"
      data-slot="closable-tabs-item"
      className="relative inline-flex shrink-0 items-center"
    >
      <button
        data-slot="tabs-trigger"
        data-value={tab.value}
        data-closing={pending || undefined}
        {...trigger.props}
        aria-keyshortcuts={closable ? "Delete" : undefined}
        aria-description={closable ? "Press Delete to close" : undefined}
        onFocus={() => trigger.props.onFocus?.()}
        onClick={trigger.props.onClick}
        onKeyDown={(event) => {
          if (closable && (event.key === "Delete" || event.key === "Backspace")) {
            event.preventDefault();
            onRequestClose();
          }
        }}
        // Middle-click closes, like a browser.
        onAuxClick={(event) => {
          if (closable && event.button === 1) onRequestClose();
        }}
        className={cn(
          tabsTriggerClassName,
          "rounded-b-none data-[state=active]:bg-accent",
          closable && "pe-8",
          pending && "opacity-60",
          classNames?.tab,
        )}
      >
        {tab.label}
      </button>
      {closable && (
        <button
          type="button"
          tabIndex={-1}
          aria-hidden
          data-slot="closable-tabs-close"
          aria-label={`Close ${name}`}
          onClick={onRequestClose}
          className={cn(
            "absolute end-1.5 inline-flex size-5 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:size-3.5",
            classNames?.close,
          )}
        >
          <X />
        </button>
      )}
    </span>
  );
}
