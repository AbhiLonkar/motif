import * as React from "react";
import { cn } from "@/lib/utils";
import { Checkbox } from "./checkbox";
import { CheckboxGroup, type CheckboxGroupProps } from "./checkbox-group";

export interface CheckboxListItem {
  value: string;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
}

export type CheckboxListProps = Omit<CheckboxGroupProps, "children" | "orientation"> & {
  items: readonly CheckboxListItem[];
};

/** A CheckboxGroup rendered as a divided list: label + description per row, whole row clickable. */
export function CheckboxList({ items, className, classNames, ...props }: CheckboxListProps) {
  return (
    <CheckboxGroup
      {...props}
      orientation="vertical"
      className={className}
      classNames={{
        ...classNames,
        items: cn(
          "gap-0 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card",
          classNames?.items,
        ),
      }}
    >
      {items.map((item) => (
        <Checkbox
          key={item.value}
          value={item.value}
          label={item.label}
          description={item.description}
          disabled={item.disabled}
          className="w-full p-3 hover:bg-muted/50 has-checked:bg-primary/5 data-disabled:hover:bg-transparent"
        />
      ))}
    </CheckboxGroup>
  );
}
