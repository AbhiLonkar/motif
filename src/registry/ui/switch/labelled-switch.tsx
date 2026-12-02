import { cn } from "@/lib/utils";
import { Switch, type SwitchProps } from "./switch";

export type LabelledSwitchProps = Omit<SwitchProps, "trackContent" | "size"> & {
  /** Text in the track while on (i18n). Default "On". */
  onLabel?: string;
  /** Text in the track while off (i18n). Default "Off". */
  offLabel?: string;
};

/**
 * Switch with On / Off text inside the track. The text is decorative (`aria-hidden`): the
 * state is already announced by the switch role, so it is never read twice.
 */
export function LabelledSwitch({
  onLabel = "On",
  offLabel = "Off",
  className,
  ...props
}: LabelledSwitchProps) {
  return (
    <Switch
      {...props}
      size={null}
      className={cn("[--switch-height:1.875rem] [--switch-width:4rem]", className)}
      trackContent={
        <>
          <span
            data-slot="labelled-switch-on"
            className="ms-2.5 text-primary-foreground opacity-0 transition-opacity duration-motion-fast group-data-checked/switch:opacity-100 motion-reduce:transition-none"
          >
            {onLabel}
          </span>
          <span
            data-slot="labelled-switch-off"
            className="absolute end-2.5 text-muted-foreground transition-opacity duration-motion-fast group-data-checked/switch:opacity-0 motion-reduce:transition-none"
          >
            {offLabel}
          </span>
        </>
      }
    />
  );
}
