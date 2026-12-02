import { Switch, type SwitchProps } from "./switch";

export type SpringSwitchProps = Omit<SwitchProps, "thumbMotion">;

/** Switch whose thumb travels with a bouncy layout spring (instant under reduced motion). */
export function SpringSwitch(props: SpringSwitchProps) {
  return <Switch {...props} thumbMotion="spring" />;
}
