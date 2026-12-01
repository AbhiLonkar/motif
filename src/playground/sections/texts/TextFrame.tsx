import { useEffect, useId, useState, type ReactNode } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/registry/ui/button";
import type { RegistryVariant } from "@/registry/types";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import {
  EDGE_PRESETS,
  accessibleText,
  roleOf,
  triggerOptions,
  type TextDemoState,
  type TextPreset,
} from "./shared";

interface Readout {
  role: string;
  text: string;
  live: string | null;
}

/**
 * Shows what assistive tech gets from the rendered component: watches the DOM (so typewriter /
 * rotating phrases update) and computes the accessible text of the first element.
 */
function ScreenReaderPreview({ children }: { children: ReactNode }) {
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const [readout, setReadout] = useState<Readout | null>(null);

  useEffect(() => {
    if (!node) return;
    const read = () => {
      const element = node.firstElementChild;
      if (!element) return setReadout(null);
      const live = element.querySelector("[aria-live]")?.getAttribute("aria-live") ?? null;
      const text = accessibleText(element).replace(/\s+/g, " ").trim();
      setReadout((prev) =>
        prev && prev.text === text && prev.live === live && prev.role === roleOf(element)
          ? prev
          : { role: roleOf(element), text, live },
      );
    };
    const frame = requestAnimationFrame(read);
    const observer = new MutationObserver(read);
    observer.observe(node, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["aria-label", "aria-hidden", "aria-live"],
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [node]);

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div ref={setNode} className="flex w-full min-w-0 justify-center">
        {children}
      </div>
      <p
        dir="ltr"
        className="w-full max-w-2xl rounded-md border border-dashed border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground"
      >
        <span className="font-medium text-foreground">Screen reader: </span>
        {readout ? (
          <>
            {readout.role}, <q className="text-foreground">{readout.text}</q>
            {readout.live && <> · live region ({readout.live})</>}
          </>
        ) : (
          "…"
        )}
      </p>
    </div>
  );
}

interface TextFrameProps {
  meta: RegistryVariant;
  demo: TextDemoState;
  /** Replace the generic edge-case presets (e.g. numbers for the ticker). */
  presets?: readonly TextPreset[];
  /** Label for the text input. Default "Text". */
  textLabel?: string;
  options?: ReactNode;
  customize?: ReactNode;
  customizeLabel?: string;
  children: ReactNode;
}

/** PreviewFrame with the common text controls: text + presets, trigger, play, replay. */
export function TextFrame({
  meta,
  demo,
  presets = EDGE_PRESETS,
  textLabel = "Text",
  options,
  customize,
  customizeLabel,
  children,
}: TextFrameProps) {
  const inputId = useId();
  const allPresets: readonly TextPreset[] = [
    { id: "default", label: "Default", text: demo.defaultText },
    ...presets,
  ];
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <label htmlFor={inputId} className="text-xs text-muted-foreground">
              {textLabel}
            </label>
            <input
              id={inputId}
              value={demo.text}
              onChange={(event) => demo.setText(event.target.value)}
              className="h-7 w-56 max-w-full min-w-0 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <div className="flex flex-wrap gap-1" role="group" aria-label="Text presets">
              {allPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={demo.text === preset.text}
                  onClick={() => demo.setText(preset.text)}
                  className="h-7 cursor-pointer rounded-sm border border-border px-2 text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <Segmented
            label="Trigger"
            value={demo.trigger}
            options={triggerOptions}
            onChange={demo.setTrigger}
          />
          {demo.trigger === "manual" && (
            <Switch label="play" checked={demo.play} onChange={demo.setPlay} />
          )}
          {options}
          <Button
            size="sm"
            variant="outline"
            leftIcon={<RotateCcw aria-hidden />}
            onClick={demo.replay}
          >
            Replay
          </Button>
        </>
      }
      customize={customize}
      customizeLabel={customizeLabel}
    >
      <ScreenReaderPreview>{children}</ScreenReaderPreview>
    </PreviewFrame>
  );
}
