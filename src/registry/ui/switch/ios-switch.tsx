import { cn } from "@/lib/utils";
import { Switch, type SwitchProps } from "./switch";

export type IOSSwitchProps = Omit<SwitchProps, "size">;

/**
 * iOS look: larger green pill, soft shadow, and a thumb that stretches while pressed.
 * Tune with `[--switch-on:…]`, `[--switch-width:…]`, `[--switch-height:…]`.
 */
export function IOSSwitch({ className, classNames, ...props }: IOSSwitchProps) {
  return (
    <Switch
      {...props}
      size={null}
      className={cn(
        "[--switch-height:1.875rem] [--switch-on:var(--color-success)] [--switch-width:3.125rem]",
        className,
      )}
      classNames={{
        ...classNames,
        thumb: cn(
          "shadow-md transition-[translate,scale] duration-motion-base group-active/switch:scale-x-110",
          classNames?.thumb,
        ),
      }}
    />
  );
}
