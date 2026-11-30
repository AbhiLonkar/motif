import { useState, type ReactNode } from "react";
import type { ButtonSize, ButtonVariant } from "@/registry/ui/button";
import type { RegistryVariant } from "@/registry/types";
import { PreviewFrame } from "./PreviewFrame";
import { Segmented, type SegmentedOption } from "./Segmented";
import { Switch } from "./Switch";

export interface DemoState<S extends ButtonSize = ButtonSize> {
  variant: ButtonVariant;
  size: S;
  disabled: boolean;
  loading: boolean;
  flags: Record<string, boolean>;
}

const variantOptions: readonly SegmentedOption<ButtonVariant>[] = [
  { value: "default", label: "Default" },
  { value: "secondary", label: "Secondary" },
  { value: "outline", label: "Outline" },
  { value: "ghost", label: "Ghost" },
  { value: "destructive", label: "Destructive" },
  { value: "link", label: "Link" },
];

interface VariantDemoProps<S extends ButtonSize> {
  meta: RegistryVariant;
  /** Show the base `variant` picker (for behaviour-only animated variants). */
  variantPicker?: boolean;
  sizes: readonly S[];
  loading?: boolean;
  /** Extra boolean switches, keyed by state name. */
  flags?: Record<string, string>;
  /** Same component with an override (className / classNames / CSS var). See PreviewFrame. */
  customize?: ReactNode;
  customizeLabel?: string;
  children: (state: DemoState<S>) => ReactNode;
}

/** PreviewFrame wired to the meta.ts entry plus standard size / disabled / loading controls. */
export function VariantDemo<S extends ButtonSize>({
  meta,
  variantPicker = false,
  sizes,
  loading: withLoading = false,
  flags = {},
  customize,
  customizeLabel,
  children,
}: VariantDemoProps<S>) {
  const [variant, setVariant] = useState<ButtonVariant>("default");
  const [size, setSize] = useState<S>(sizes.includes("md" as S) ? ("md" as S) : (sizes[0] as S));
  const [disabled, setDisabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [flagState, setFlagState] = useState<Record<string, boolean>>({});

  const controls = (
    <>
      {variantPicker && (
        <Segmented label="Variant" value={variant} options={variantOptions} onChange={setVariant} />
      )}
      <Segmented
        label="Size"
        value={size}
        options={sizes.map((s) => ({ value: s, label: s }))}
        onChange={setSize}
      />
      <Switch label="Disabled" checked={disabled} onChange={setDisabled} />
      {withLoading && <Switch label="Loading" checked={loading} onChange={setLoading} />}
      {Object.entries(flags).map(([key, label]) => (
        <Switch
          key={key}
          label={label}
          checked={flagState[key] ?? false}
          onChange={(value) => setFlagState((prev) => ({ ...prev, [key]: value }))}
        />
      ))}
    </>
  );

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={controls}
      customize={customize}
      customizeLabel={customizeLabel}
    >
      {children({ variant, size, disabled, loading, flags: flagState })}
    </PreviewFrame>
  );
}
