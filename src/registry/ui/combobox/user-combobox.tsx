import * as React from "react";
import { cn } from "@/lib/utils";
import { useAsyncOptions, type LoadOptions } from "@/lib/use-async-options";
import {
  Combobox,
  ComboboxChips,
  ComboboxClear,
  ComboboxContent,
  ComboboxField,
  ComboboxInput,
  ComboboxTrigger,
  type ComboboxSize,
} from "./combobox";

export interface UserOption {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  disabled?: boolean;
}

export type UserComboboxProps = {
  /** Called as the user types. Abort with `signal`; the hook drops stale responses. */
  loadUsers: LoadOptions<UserOption>;
  value?: UserOption[];
  defaultValue?: UserOption[];
  onValueChange?: (users: UserOption[]) => void;
  name?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  size?: ComboboxSize | null;
  className?: string;
  /** Wait this long after a keystroke before requesting. Default 300ms. */
  debounceMs?: number;
  /** Don't search until the query is this long. Default 1. */
  minLength?: number;
  maxSelected?: number;
};

/**
 * Async multi-select user picker: avatars + email, chips in the field.
 *
 * Search runs through `useAsyncOptions`, so typing quickly aborts the previous request and a
 * late response for an earlier query is never rendered. Local filtering is turned off
 * (`filter={null}`) because the server already decided what matches.
 */
export function UserCombobox({
  loadUsers,
  value,
  defaultValue,
  onValueChange,
  name,
  placeholder = "Search people…",
  disabled,
  required,
  size,
  className,
  debounceMs = 300,
  minLength = 1,
  maxSelected,
}: UserComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");

  const async = useAsyncOptions(loadUsers, query, {
    enabled: open,
    debounceMs,
    minLength,
  });

  const tooShort = async.status === "too-short";

  return (
    <Combobox<UserOption, UserOption>
      multiple
      items={async.items}
      getKey={(user) => user.id}
      getLabel={(user) => user.name}
      getDisabled={(user) => user.disabled ?? false}
      // The server filters; ranking locally would fight its ordering.
      filter={null}
      open={open}
      onOpenChange={setOpen}
      inputValue={query}
      onInputChange={setQuery}
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      maxSelected={maxSelected}
      loading={async.loading}
      error={async.error}
      onRetry={async.retry}
      hasMore={async.hasMore}
      onLoadMore={async.loadMore}
      emptyMessage={tooShort ? `Type ${minLength}+ characters` : "No people found"}
      name={name}
      placeholder={placeholder}
      disabled={disabled}
      required={required}
      size={size}
      renderItem={(user) => (
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <UserAvatar user={user} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-sm">{user.name}</span>
            <span className="truncate text-xs text-muted-foreground">{user.email}</span>
          </span>
        </span>
      )}
    >
      <ComboboxField className={cn(className)} size={size}>
        <ComboboxChips />
        <ComboboxInput />
        <ComboboxClear />
        <ComboboxTrigger />
      </ComboboxField>
      <ComboboxContent classNames={{ list: "[--combobox-item-height:3rem]" }} />
    </Combobox>
  );
}

/** Avatar with an initials fallback, so a broken or missing image never leaves a gap. */
function UserAvatar({ user }: { user: UserOption }) {
  // Store WHICH url failed, not a boolean: a new url is then automatically "not failed", with
  // no reset effect (which would render the broken image for one frame).
  const [failedUrl, setFailedUrl] = React.useState<string | null>(null);
  const failed = user.avatarUrl !== undefined && failedUrl === user.avatarUrl;
  const initials = getInitials(user.name);

  if (user.avatarUrl && !failed) {
    return (
      <img
        src={user.avatarUrl}
        alt=""
        aria-hidden="true"
        onError={() => setFailedUrl(user.avatarUrl ?? null)}
        className="size-7 shrink-0 rounded-full object-cover"
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground"
    >
      {initials}
    </span>
  );
}

/** "Ada Lovelace" -> "AL". Falls back to the first character for single words. */
export function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase();
}
