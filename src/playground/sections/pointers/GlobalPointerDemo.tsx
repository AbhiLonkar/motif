import { useState } from "react";
import { DotRingPointer, FollowerPointer, PointerProvider } from "@/registry/ui/pointer";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Switch } from "@/playground/components/Switch";
import { ToolbarButton } from "../loaders/controls";

/**
 * Global mode: one PointerProvider pointer for the whole page (off by default). "Mount a second
 * global pointer" also turns the first one on, so two are mounted and the development warning
 * appears in the console.
 */
export function GlobalPointerDemo() {
  const [enabled, setEnabled] = useState(false);
  const [second, setSecond] = useState(false);

  return (
    <PreviewFrame
      title="Global pointer"
      description="PointerProvider: the pointer follows anywhere in the window and hides when it leaves the window. Only one global pointer may exist per page; mounting a second logs a development warning."
      meta="PointerProvider"
      controls={
        <>
          <Switch label="Global pointer" checked={enabled} onChange={setEnabled} />
          <ToolbarButton
            aria-pressed={second}
            onClick={() => {
              if (!second) setEnabled(true);
              setSecond(!second);
            }}
          >
            {second ? "Unmount the second global pointer" : "Mount a second global pointer"}
          </ToolbarButton>
        </>
      }
    >
      <RenderProbe label="renders">
        {enabled && (
          <PointerProvider>
            <DotRingPointer />
          </PointerProvider>
        )}
        {second && (
          <PointerProvider>
            <FollowerPointer size="sm">👻</FollowerPointer>
          </PointerProvider>
        )}
      </RenderProbe>
      <p className="max-w-prose text-sm text-muted-foreground">
        {second
          ? "Two global pointers are mounted: check the browser console for the [motif] warning."
          : enabled
            ? "The global dot-ring pointer is on for the whole page (the native cursor stays, since hideNative only applies to a provider's children)."
            : "Off by default. Turn it on to follow the pointer across the whole page."}
      </p>
    </PreviewFrame>
  );
}

/** One global dot-ring pointer for the stress-test section. */
export function GlobalPointerStress() {
  return (
    <PointerProvider>
      <DotRingPointer />
    </PointerProvider>
  );
}
