import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { Switch, type SwitchProps } from "./switch";

export type IconSwitchProps = Omit<SwitchProps, "renderThumb"> & {
  /** Shown while on. Default a moon. */
  checkedIcon?: React.ReactNode;
  /** Shown while off. Default a sun. */
  uncheckedIcon?: React.ReactNode;
};

/** Switch with a sun / moon (or any two icons) that cross-fade and turn inside the thumb. */
export function IconSwitch({
  checkedIcon = <Moon />,
  uncheckedIcon = <Sun />,
  ...props
}: IconSwitchProps) {
  return (
    <Switch
      {...props}
      renderThumb={() => (
        <>
          <span
            aria-hidden="true"
            data-slot="icon-switch-unchecked"
            className="absolute inset-0 grid place-items-center transition-[opacity,rotate] duration-motion-base group-data-checked/switch:-rotate-90 group-data-checked/switch:opacity-0 motion-reduce:transition-none [&>svg]:size-[65%]"
          >
            {uncheckedIcon}
          </span>
          <span
            aria-hidden="true"
            data-slot="icon-switch-checked"
            className="absolute inset-0 grid rotate-90 place-items-center opacity-0 transition-[opacity,rotate] duration-motion-base group-data-checked/switch:rotate-0 group-data-checked/switch:opacity-100 motion-reduce:transition-none [&>svg]:size-[65%]"
          >
            {checkedIcon}
          </span>
        </>
      )}
    />
  );
}
