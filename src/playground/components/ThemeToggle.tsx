import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme, type ThemePreference } from "@/playground/lib/theme";
import { Segmented, type SegmentedOption } from "./Segmented";

const options: readonly SegmentedOption<ThemePreference>[] = [
  { value: "light", label: <Sun aria-hidden />, title: "Light theme" },
  { value: "dark", label: <Moon aria-hidden />, title: "Dark theme" },
  { value: "system", label: <Monitor aria-hidden />, title: "System theme" },
];

export function ThemeToggle() {
  const [theme, setTheme] = useTheme();
  return <Segmented label="Theme" hideLabel value={theme} options={options} onChange={setTheme} />;
}
