import { useState, type CSSProperties, type ReactNode } from "react";
import { Smartphone, Maximize2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { Segmented, type SegmentedOption } from "./Segmented";

type Width = "full" | "mobile";
type FontMode = "site" | "system" | "serif";

const widthOptions: readonly SegmentedOption<Width>[] = [
  { value: "full", label: <Maximize2 aria-hidden />, title: "Full width" },
  { value: "mobile", label: <Smartphone aria-hidden />, title: "375px (mobile)" },
];

const fontOptions: readonly SegmentedOption<FontMode>[] = [
  { value: "site", label: "Site" },
  { value: "system", label: "System" },
  { value: "serif", label: "Serif" },
];

// Components must look right in any font, so the preview can swap the inherited family.
const fontStacks: Record<FontMode, CSSProperties | undefined> = {
  site: undefined,
  system: { "--font-sans": "ui-sans-serif, system-ui, sans-serif" } as CSSProperties,
  serif: { "--font-sans": "ui-serif, Georgia, serif" } as CSSProperties,
};

interface PreviewFrameProps {
  title: string;
  description?: string;
  /** Extra controls rendered in the toolbar (size, disabled, loading…). */
  controls?: ReactNode;
  /** Small mono label, e.g. the source file. */
  meta?: string;
  children: ReactNode;
  /**
   * "Customization demo": the same component once more with a className / classNames /
   * CSS-variable override, rendered next to the default to prove overrides work and
   * instances stay independent.
   */
  customize?: ReactNode;
  /** Short mono caption describing the override, e.g. "[--glow-color:var(--color-destructive)]". */
  customizeLabel?: string;
  className?: string;
  previewClassName?: string;
}

export function PreviewFrame({
  title,
  description,
  controls,
  meta,
  children,
  customize,
  customizeLabel,
  className,
  previewClassName,
}: PreviewFrameProps) {
  const [width, setWidth] = useState<Width>("full");
  const [font, setFont] = useState<FontMode>("site");
  const { themeOverride, rtl } = usePlaygroundSettings();

  // Theme override wraps every preview in the .theme-test token scope (see globals.css);
  // RTL sets dir on the preview so components inherit it.
  const scope = (content: ReactNode, extra?: string) => (
    <div
      dir={rtl ? "rtl" : undefined}
      style={fontStacks[font]}
      className={cn(
        "mx-auto flex min-h-44 flex-wrap items-center justify-center gap-4 p-6 font-sans transition-[max-width] duration-motion-base ease-motion-out",
        width === "mobile"
          ? "max-w-[375px] rounded-lg border border-dashed border-border bg-background/70"
          : "max-w-full",
        themeOverride && "theme-test rounded-none bg-background",
        extra,
      )}
    >
      {content}
    </div>
  );

  return (
    <article
      className={cn("overflow-hidden rounded-xl border border-border bg-card shadow-xs", className)}
    >
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 px-5 pt-4 pb-3">
        <div className="min-w-0">
          <h3 className="text-lg text-card-foreground">{title}</h3>
          {description && (
            <p className="mt-0.5 max-w-prose text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        {meta && (
          <code className="rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
            {meta}
          </code>
        )}
      </header>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-border bg-background/60 px-5 py-2">
        {controls}
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <Segmented label="Font" value={font} options={fontOptions} onChange={setFont} />
          <Segmented
            label="Width"
            hideLabel
            value={width}
            options={widthOptions}
            onChange={setWidth}
          />
        </div>
      </div>

      <div
        className={cn(
          "bg-background p-4 sm:p-6",
          "bg-[radial-gradient(var(--color-border)_1px,transparent_1px)] bg-size-[18px_18px]",
        )}
      >
        {scope(children, previewClassName)}
      </div>

      {customize && (
        <div className="border-t border-border bg-background px-4 pt-3 pb-4 sm:px-6">
          <p className="flex flex-wrap items-baseline gap-x-2 text-xs font-medium text-muted-foreground">
            Customized instance
            {customizeLabel && (
              <code className="font-mono text-[11px] font-normal break-all">{customizeLabel}</code>
            )}
          </p>
          {scope(customize, "min-h-28")}
        </div>
      )}
    </article>
  );
}
