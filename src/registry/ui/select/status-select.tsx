import { cn } from "@/lib/utils";
import { Select, type SelectCommonProps, type SelectModeProps, type SelectProps } from "./select";

export type StatusTone = "success" | "warning" | "info" | "destructive" | "primary" | "neutral";

/** Status tokens only: the dot is decoration, the label always says the status. */
const DOT: Record<StatusTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  info: "bg-info",
  destructive: "bg-destructive",
  primary: "bg-primary",
  neutral: "bg-muted-foreground",
};

export interface StatusSelectItem<T = string> {
  value: T;
  label: string;
  tone: StatusTone;
  disabled?: boolean;
}

export type StatusSelectProps<T = string> = Omit<
  SelectCommonProps<T, StatusSelectItem<T>>,
  | "items"
  | "getLabel"
  | "getValue"
  | "getDisabled"
  | "getGroup"
  | "renderItem"
  | "renderValue"
  | "children"
> &
  SelectModeProps<T> & {
    items: readonly StatusSelectItem<T>[];
    className?: string;
  };

function statusValue<T>(item: StatusSelectItem<T>) {
  return item.value;
}
function statusLabel<T>(item: StatusSelectItem<T>) {
  return item.label;
}
function statusDisabled<T>(item: StatusSelectItem<T>) {
  return item.disabled ?? false;
}

function StatusLabel<T>({ item }: { item: StatusSelectItem<T> }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span
        aria-hidden="true"
        data-slot="status-select-dot"
        data-tone={item.tone}
        className={cn("size-2 shrink-0 rounded-full", DOT[item.tone])}
      />
      <span className="truncate">{item.label}</span>
    </span>
  );
}

/** A Select whose options have a coloured status dot (success, warning, info, …). */
export function StatusSelect<T = string>({
  items,
  className,
  triggerProps,
  ...props
}: StatusSelectProps<T>) {
  return (
    <Select<T, StatusSelectItem<T>>
      {...(props as Omit<SelectProps<T, StatusSelectItem<T>>, "items">)}
      items={items}
      getValue={statusValue}
      getLabel={statusLabel}
      getDisabled={statusDisabled}
      renderItem={(item) => <StatusLabel item={item} />}
      triggerProps={{ ...triggerProps, className: cn(className, triggerProps?.className) }}
    />
  );
}
