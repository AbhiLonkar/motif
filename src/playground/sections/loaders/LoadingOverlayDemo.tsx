import { useEffect, useId, useRef, useState } from "react";
import { Save } from "lucide-react";
import { Button } from "@/registry/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/registry/ui/card";
import { DotsLoader, LoadingOverlay } from "@/registry/ui/loader";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Switch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { SLOW_NETWORK_MS } from "@/playground/lib/mock";
import { cn } from "@/lib/utils";
import { variantMeta } from "./variant-meta";

const SAVE_MS = 2000;

function describe(element: Element | null) {
  if (!element || element === document.body) return "nothing (body)";
  const name =
    element.getAttribute("aria-label") ??
    element.textContent?.trim().replace(/\s+/g, " ").slice(0, 32) ??
    "";
  const slot = element.getAttribute("data-slot");
  return `<${element.tagName.toLowerCase()}${slot ? ` data-slot="${slot}"` : ""}> ${name}`;
}

/** Live readout of document.activeElement, to verify focus moves and restoration. */
function FocusReadout() {
  const [focused, setFocused] = useState("nothing (body)");
  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setFocused(describe(document.activeElement)));
    };
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
    };
  }, []);
  return (
    <p className="w-full text-center font-mono text-[11px] break-all text-muted-foreground">
      Focus: {focused}
    </p>
  );
}

const inputClass = cn(
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground",
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
);

export function LoadingOverlayDemo() {
  const meta = variantMeta("loading-overlay");
  const { slowNetwork } = usePlaygroundSettings();
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(0);
  const timer = useRef<number | undefined>(undefined);
  const inputId = useId();

  useEffect(() => {
    const t = timer;
    return () => window.clearTimeout(t.current);
  }, []);

  const save = () => {
    window.clearTimeout(timer.current);
    setLoading(true);
    timer.current = window.setTimeout(
      () => {
        setLoading(false);
        setSaved((n) => n + 1);
      },
      SAVE_MS + (slowNetwork ? SLOW_NETWORK_MS : 0),
    );
  };

  const toggle = (next: boolean) => {
    window.clearTimeout(timer.current);
    setLoading(next);
  };

  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Tab to "Save" and press Enter: focus moves to the overlay, then back to Save. Toggling "Loading" from here (focus outside) leaves focus alone.`}
      meta={meta.file}
      controls={<Switch label="Loading" checked={loading} onChange={toggle} />}
      customize={
        <LoadingOverlay
          loading
          label="Refreshing"
          indicator={<DotsLoader aria-hidden size="lg" className="text-primary" />}
          className="w-full max-w-sm rounded-none [--loading-overlay-blur:0px]"
          classNames={{ backdrop: "bg-muted/90" }}
        >
          <Card className="rounded-none">
            <CardHeader>
              <CardTitle>Custom indicator</CardTitle>
              <CardDescription>DotsLoader, no blur, opaque muted backdrop.</CardDescription>
            </CardHeader>
            <CardFooter>
              <Button size="sm" variant="outline">
                Unreachable while loading
              </Button>
            </CardFooter>
          </Card>
        </LoadingOverlay>
      }
      customizeLabel='indicator={<DotsLoader />} className="[--loading-overlay-blur:0px]" classNames={{ backdrop: "bg-muted/90" }}'
    >
      <LoadingOverlay
        loading={loading}
        delay={150}
        minDuration={500}
        label="Saving changes"
        className="w-full max-w-sm rounded-xl"
      >
        <Card>
          <CardHeader>
            <CardTitle>Profile</CardTitle>
            <CardDescription>
              {saved > 0 ? `Saved ${saved} time${saved === 1 ? "" : "s"}.` : "Not saved yet."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <label htmlFor={inputId} className="text-sm font-medium">
              Display name
            </label>
            <input id={inputId} defaultValue="Ada Lovelace" className={inputClass} />
          </CardContent>
          <CardFooter>
            <Button onClick={save} leftIcon={<Save aria-hidden />}>
              Save
            </Button>
            <Button variant="outline">Cancel</Button>
          </CardFooter>
        </Card>
      </LoadingOverlay>
      <FocusReadout />
    </PreviewFrame>
  );
}
