import * as React from "react";
import { Ellipsis } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  type DropdownMenuContentProps,
  type DropdownMenuProps,
} from "./dropdown-menu";

/** Same shape as AlertDialog's `ConfirmOptions`, so `useConfirm()` can be passed directly. */
export interface ActionConfirmOptions {
  title: React.ReactNode;
  description?: React.ReactNode;
  confirmLabel?: React.ReactNode;
  cancelLabel?: React.ReactNode;
  destructive?: boolean;
}

export interface MenuAction {
  id: string;
  label: string;
  icon?: React.ReactNode;
  shortcut?: string;
  disabled?: boolean;
  /** Red, separated at the end of the menu. */
  destructive?: boolean;
  /** Ask before running (needs the `confirm` prop, e.g. AlertDialog's useConfirm()). */
  confirm?: ActionConfirmOptions;
  onSelect: () => unknown;
}

export type ActionsDropdownMenuProps = DropdownMenuProps & {
  actions: readonly MenuAction[];
  /**
   * Confirmation dialog for actions with `confirm`. Pass AlertDialog's `useConfirm()` (from
   * a `<ConfirmProvider>`): `confirm={useConfirm()}`. It opens after the menu has closed and
   * focus is back on the trigger, so when the dialog closes focus returns to the trigger.
   * Without it, the action runs immediately.
   */
  confirm?: (options: ActionConfirmOptions) => Promise<boolean>;
  /** Trigger name. Default "More actions". */
  triggerLabel?: string;
  triggerClassName?: string;
  /** Props for the portalled menu surface (e.g. a theme `className` from an outer scope). */
  contentProps?: Pick<DropdownMenuContentProps, "className" | "container">;
};

function isProduction() {
  const env = (globalThis as unknown as { process?: { env?: { NODE_ENV?: string } } }).process?.env;
  return env?.NODE_ENV === "production";
}

/**
 * "⋯" actions menu (row / card actions). Destructive actions are grouped last in red and can
 * ask for confirmation through an AlertDialog; focus returns to the ⋯ trigger afterwards.
 */
export function ActionsDropdownMenu({
  actions,
  confirm,
  triggerLabel = "More actions",
  triggerClassName,
  contentProps,
  ...props
}: ActionsDropdownMenuProps) {
  const alive = React.useRef(true);
  React.useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = (action: MenuAction) => {
    if (!action.confirm) {
      void action.onSelect();
      return;
    }
    if (!confirm) {
      if (!isProduction()) {
        console.warn(
          `[ActionsDropdownMenu] "${action.label}" asks for confirmation but no \`confirm\` prop was passed; running it directly.`,
        );
      }
      void action.onSelect();
      return;
    }
    const options = { destructive: action.destructive, ...action.confirm };
    // Open the dialog after the menu closed and handed focus back to the trigger, so the
    // dialog's focus return lands on the trigger.
    window.setTimeout(() => {
      if (!alive.current) return;
      void confirm(options).then((ok) => {
        if (ok) void action.onSelect();
      });
    }, 0);
  };

  const regular = actions.filter((a) => !a.destructive);
  const destructive = actions.filter((a) => a.destructive);
  const item = (action: MenuAction) => (
    <DropdownMenuItem
      key={action.id}
      data-slot="actions-dropdown-menu-item"
      icon={action.icon}
      shortcut={action.shortcut}
      disabled={action.disabled}
      variant={action.destructive ? "destructive" : "default"}
      textValue={action.label}
      onSelect={() => run(action)}
    >
      {action.confirm ? `${action.label}…` : action.label}
    </DropdownMenuItem>
  );

  return (
    <DropdownMenu {...props}>
      <DropdownMenuTrigger
        variant="ghost"
        size="icon"
        aria-label={triggerLabel}
        className={triggerClassName}
      >
        <Ellipsis aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sheetTitle={triggerLabel} {...contentProps}>
        {regular.map(item)}
        {regular.length > 0 && destructive.length > 0 ? <DropdownMenuSeparator /> : null}
        {destructive.map(item)}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
