import * as React from "react";
import { LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { useImageStatus } from "@/lib/use-image-status";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  type DropdownMenuContentProps,
  type DropdownMenuProps,
} from "./dropdown-menu";

export interface AccountDropdownMenuUser {
  name: string;
  email: string;
  /** Avatar image. Broken / missing URLs fall back to initials. */
  image?: string;
}

export type AccountDropdownMenuSlot = "trigger" | "avatar" | "header" | "signOut";

export type AccountDropdownMenuProps = DropdownMenuProps & {
  user: AccountDropdownMenuUser;
  /** Account items (DropdownMenuItem…), shown under the name / email header. */
  children?: React.ReactNode;
  /** Adds a "Sign out" item at the end. */
  onSignOut?: () => unknown;
  signOutLabel?: string;
  /** Trigger name. Default "Account menu for {name}". */
  triggerLabel?: string;
  contentProps?: Omit<DropdownMenuContentProps, "children">;
  classNames?: Partial<Record<AccountDropdownMenuSlot, string>>;
};

export function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.charAt(0) ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.charAt(0) ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

function AccountAvatar({
  user,
  size,
  className,
}: {
  user: AccountDropdownMenuUser;
  size: "sm" | "md";
  className?: string;
}) {
  const status = useImageStatus(user.image);
  return (
    <span
      aria-hidden="true"
      data-slot="account-dropdown-menu-avatar"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-medium text-muted-foreground",
        size === "sm" ? "size-8 text-xs" : "size-10 text-sm",
        className,
      )}
    >
      {status === "loaded" && user.image ? (
        <img src={user.image} alt="" className="size-full object-cover" />
      ) : (
        getInitials(user.name)
      )}
    </span>
  );
}

/**
 * Account menu: an avatar button opens a menu headed by the user's name and email (the header
 * names the first group, so it is announced with the items), the account items, then Sign out.
 */
export function AccountDropdownMenu({
  user,
  children,
  onSignOut,
  signOutLabel = "Sign out",
  triggerLabel,
  contentProps,
  classNames,
  ...props
}: AccountDropdownMenuProps) {
  const headerId = `${React.useId()}-account`;
  return (
    <DropdownMenu {...props}>
      <DropdownMenuTrigger
        variant="plain"
        size="icon"
        aria-label={triggerLabel ?? `Account menu for ${user.name}`}
        className={cn("rounded-full", classNames?.trigger)}
      >
        <AccountAvatar user={user} size="sm" className={classNames?.avatar} />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sheetTitle={user.name}
        {...contentProps}
        className={cn("[--menu-min-width:15rem]", contentProps?.className)}
      >
        <DropdownMenuGroup aria-labelledby={headerId}>
          <div
            id={headerId}
            data-slot="account-dropdown-menu-header"
            className={cn("flex items-center gap-3 px-2 py-2", classNames?.header)}
          >
            <AccountAvatar user={user} size="md" />
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium text-popover-foreground">
                {user.name}
              </span>
              <span className="truncate text-xs text-muted-foreground">{user.email}</span>
            </span>
          </div>
          {children ? (
            <>
              <DropdownMenuSeparator />
              {children}
            </>
          ) : null}
        </DropdownMenuGroup>
        {onSignOut ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              data-slot="account-dropdown-menu-sign-out"
              icon={<LogOut />}
              onSelect={() => onSignOut()}
              className={classNames?.signOut}
            >
              {signOutLabel}
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
