import * as React from "react";
import { cn } from "@/lib/utils";
import { Select, type SelectCommonProps, type SelectModeProps, type SelectProps } from "./select";

export interface RichSelectItem<T = string> {
  value: T;
  label: string;
  /** Secondary line under the label (list only). */
  description?: React.ReactNode;
  /** Leading icon (decorative: the label names the option). */
  icon?: React.ReactNode;
  /** Leading avatar: image with initials behind it as a fallback. */
  avatar?: { src?: string; initials: string };
  disabled?: boolean;
  group?: string;
}

export type RichSelectProps<T = string> = Omit<
  SelectCommonProps<T, RichSelectItem<T>>,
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
    items: readonly RichSelectItem<T>[];
    className?: string;
  };

function richValue<T>(item: RichSelectItem<T>) {
  return item.value;
}
function richLabel<T>(item: RichSelectItem<T>) {
  return item.label;
}
function richDisabled<T>(item: RichSelectItem<T>) {
  return item.disabled ?? false;
}
function richGroup<T>(item: RichSelectItem<T>) {
  return item.group;
}

function Lead<T>({ item }: { item: RichSelectItem<T> }) {
  if (item.avatar) {
    return (
      <span
        aria-hidden="true"
        data-slot="rich-select-avatar"
        className="relative grid size-6 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-[0.625rem] font-medium text-muted-foreground"
      >
        {item.avatar.initials}
        {item.avatar.src ? (
          <img src={item.avatar.src} alt="" className="absolute inset-0 size-full object-cover" />
        ) : null}
      </span>
    );
  }
  if (item.icon) {
    return (
      <span
        aria-hidden="true"
        data-slot="rich-select-icon"
        className="flex size-5 shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-4"
      >
        {item.icon}
      </span>
    );
  }
  return null;
}

/**
 * A Select whose options carry an icon or avatar and a description. The trigger shows the
 * icon / avatar and label; the list also shows the description. Built on the `items` API.
 */
export function RichSelect<T = string>({
  items,
  className,
  triggerProps,
  ...props
}: RichSelectProps<T>) {
  return (
    <Select<T, RichSelectItem<T>>
      {...(props as Omit<SelectProps<T, RichSelectItem<T>>, "items">)}
      items={items}
      getValue={richValue}
      getLabel={richLabel}
      getDisabled={richDisabled}
      getGroup={richGroup}
      renderItem={(item) => (
        <span className="flex min-w-0 items-center gap-2">
          <Lead item={item} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate">{item.label}</span>
            {item.description ? (
              <span
                data-slot="rich-select-description"
                className="truncate text-xs font-normal text-muted-foreground"
              >
                {item.description}
              </span>
            ) : null}
          </span>
        </span>
      )}
      renderValue={(item) => (
        <span className="flex min-w-0 items-center gap-2">
          <Lead item={item} />
          <span className="truncate">{item.label}</span>
        </span>
      )}
      triggerProps={{ ...triggerProps, className: cn(className, triggerProps?.className) }}
      rowHeight={props.rowHeight ?? 48}
    />
  );
}
