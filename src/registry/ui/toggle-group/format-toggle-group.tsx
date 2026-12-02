import { Bold, Italic, Underline } from "lucide-react";
import { ToggleGroup, ToggleGroupItem, type MultipleToggleGroupProps } from "./toggle-group";

export type FormatToggleGroupProps = Omit<MultipleToggleGroupProps, "type" | "children"> & {
  /** Accessible names (i18n). */
  labels?: { bold?: string; italic?: string; underline?: string };
};

/** Text-format toolbar (Bold / Italic / Underline): `type="multiple"`, `aria-pressed` buttons. */
export function FormatToggleGroup({
  labels,
  "aria-label": ariaLabel = "Text formatting",
  ...props
}: FormatToggleGroupProps) {
  return (
    <ToggleGroup {...props} type="multiple" aria-label={ariaLabel}>
      <ToggleGroupItem value="bold" iconOnly aria-label={labels?.bold ?? "Bold"}>
        <Bold />
      </ToggleGroupItem>
      <ToggleGroupItem value="italic" iconOnly aria-label={labels?.italic ?? "Italic"}>
        <Italic />
      </ToggleGroupItem>
      <ToggleGroupItem value="underline" iconOnly aria-label={labels?.underline ?? "Underline"}>
        <Underline />
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
