import { usePlaygroundSettings } from "@/playground/lib/settings";

/**
 * Overlays portal to <body>, outside the PreviewFrame scope, so the playground's Theme override
 * and RTL toggles are re-applied on the overlay content itself.
 */
export function usePortalScope() {
  const { themeOverride, rtl } = usePlaygroundSettings();
  return {
    className: themeOverride ? "theme-test" : undefined,
    dir: rtl ? ("rtl" as const) : undefined,
  };
}
