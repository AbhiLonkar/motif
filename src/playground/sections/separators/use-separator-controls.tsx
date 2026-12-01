import { useState, type CSSProperties, type ReactNode } from "react";
import { Leaf } from "lucide-react";
import type { SeparatorAlign, SeparatorOrientation } from "@/registry/ui/separator";
import { Segmented } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import {
  LONG_LABEL,
  alignOptions,
  labelOptions,
  orientationOptions,
  thicknessOptions,
  type LabelOption,
  type ThicknessOption,
} from "./shared";

export interface SeparatorDemoProps {
  orientation: SeparatorOrientation;
  decorative: boolean;
  align: SeparatorAlign;
  style: CSSProperties;
}

/**
 * Shared toolbar state for the separator frames: orientation, decorative, align, thickness and
 * (optionally) a label. `props` spread onto any separator; `label` is its children.
 */
export function useSeparatorControls({
  withLabel = true,
  initialLabel = "short",
}: { withLabel?: boolean; initialLabel?: LabelOption } = {}) {
  const [orientation, setOrientation] = useState<SeparatorOrientation>("horizontal");
  const [decorative, setDecorative] = useState(true);
  const [align, setAlign] = useState<SeparatorAlign>("center");
  const [thickness, setThickness] = useState<ThicknessOption>("1px");
  const [labelOption, setLabelOption] = useState<LabelOption>(initialLabel);

  let label: ReactNode;
  if (!withLabel || labelOption === "none") label = undefined;
  else if (labelOption === "short") label = orientation === "vertical" ? "or" : "Continue";
  else if (labelOption === "long") label = LONG_LABEL;
  else label = <Leaf aria-hidden />;

  const props: SeparatorDemoProps = {
    orientation,
    decorative,
    align,
    style: { "--separator-thickness": thickness } as CSSProperties,
  };

  const controls = (
    <>
      <Segmented
        label="Orientation"
        value={orientation}
        options={orientationOptions}
        onChange={setOrientation}
      />
      <Switch label="Decorative" checked={decorative} onChange={setDecorative} />
      <Segmented label="Align" value={align} options={alignOptions} onChange={setAlign} />
      <Segmented
        label="Thickness"
        value={thickness}
        options={thicknessOptions}
        onChange={setThickness}
      />
      {withLabel && (
        <Segmented
          label="Label"
          value={labelOption}
          options={labelOptions}
          onChange={setLabelOption}
        />
      )}
    </>
  );

  return { props, label, labeled: label !== undefined, controls };
}
