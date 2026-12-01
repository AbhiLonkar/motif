import { useState } from "react";
import type { PointerSize } from "@/registry/ui/pointer";
import { Segmented } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { colorClass, colorOptions, sizeOptions, type ColorPreset } from "./shared";

/** hideNative / disabled / size / colour state + toolbar, shared by every cursor demo. */
export function usePointerControls() {
  const [hideNative, setHideNative] = useState(true);
  const [disabled, setDisabled] = useState(false);
  const [size, setSize] = useState<PointerSize>("md");
  const [color, setColor] = useState<ColorPreset>("default");

  const controls = (
    <>
      <Switch label="hideNative" checked={hideNative} onChange={setHideNative} />
      <Switch label="Disabled" checked={disabled} onChange={setDisabled} />
      <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
      <Segmented label="Colour" value={color} options={colorOptions} onChange={setColor} />
    </>
  );

  return { hideNative, disabled, size, colorClassName: colorClass[color], controls };
}
