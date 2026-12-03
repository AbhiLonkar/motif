import { useState } from "react";
import { Bold, Copy, Italic, Trash2, Underline } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  tooltipMeta,
} from "@/registry/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/registry/ui/dialog";
import type { FloatingSide } from "@/lib/floating";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented } from "@/playground/components/Segmented";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";
import { usePortalScope } from "./portal-scope";

function variant(name: string): RegistryVariant {
  const found = tooltipMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`tooltip meta has no variant "${name}"`);
  return found;
}

const triggerClass =
  "inline-flex h-9 items-center justify-center gap-2 rounded-md border border-border bg-background px-3 text-sm font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-50 [&_svg]:size-4";
const iconClass = `${triggerClass} w-9 px-0`;

/* ---------------------------------------------------------------------------------------------- */

export function TooltipDemo() {
  const meta = variant("default");
  const scope = usePortalScope();
  const [arrow, setArrow] = useState(true);
  const [side, setSide] = useState<FloatingSide>("top");
  const [delay, setDelay] = useState<"0" | "300" | "600">("600");
  const [longPress, setLongPress] = useState(false);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block space-y-4"
      controls={
        <>
          <Segmented
            label="side"
            value={side}
            onChange={setSide}
            options={[
              { value: "top", label: "top" },
              { value: "bottom", label: "bottom" },
              { value: "start", label: "start" },
              { value: "end", label: "end" },
            ]}
          />
          <Segmented
            label="delay"
            value={delay}
            onChange={setDelay}
            options={[
              { value: "0", label: "0" },
              { value: "300", label: "300" },
              { value: "600", label: "600" },
            ]}
          />
          <ToggleSwitch label="arrow" checked={arrow} onChange={setArrow} />
          <ToggleSwitch label="longPress (touch)" checked={longPress} onChange={setLongPress} />
        </>
      }
      customize={
        <Tooltip>
          <TooltipTrigger className={triggerClass}>Customized</TooltipTrigger>
          <TooltipContent
            {...scope}
            arrow
            className={`${scope.className ?? ""} [--tooltip-bg:var(--color-primary)] [--tooltip-max-width:10rem]`}
            classNames={{ content: "text-primary-foreground" }}
          >
            Primary bubble that wraps at 10rem because this text is long.
          </TooltipContent>
        </Tooltip>
      }
      customizeLabel="[--tooltip-bg:var(--color-primary)] [--tooltip-max-width:10rem]"
    >
      <KeyboardMap
        title="Tooltip"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/tooltip/"
        bindings={[
          { keys: ["Tab"], action: "Focus a trigger: its tooltip shows at once" },
          { keys: ["Esc"], action: "Hide the tooltip (never closes a parent dialog)" },
          { keys: ["Tab"], action: "Move on: the tooltip hides on blur" },
        ]}
      />
      <TooltipProvider delayDuration={Number(delay)}>
        {/* Description mode: the button keeps its own name, the tooltip adds a description. */}
        <div className="flex flex-wrap items-center gap-3">
          <Tooltip longPress={longPress}>
            <TooltipTrigger className={triggerClass}>
              <Copy aria-hidden />
              Duplicate
            </TooltipTrigger>
            <TooltipContent {...scope} side={side} arrow={arrow}>
              Duplicates the layer (Ctrl+D)
            </TooltipContent>
          </Tooltip>
          <Tooltip longPress={longPress}>
            <TooltipTrigger className={triggerClass}>Long text</TooltipTrigger>
            <TooltipContent {...scope} side={side} arrow={arrow}>
              Tooltips wrap at --tooltip-max-width and flip / shift to stay in view. You can move
              the pointer onto this text without it closing (WCAG 1.4.13).
            </TooltipContent>
          </Tooltip>
        </div>
        {/* Label mode: icon-only buttons; the tooltip text is the name (read once). */}
        <div role="toolbar" aria-label="Text formatting" className="mt-4 flex gap-1">
          {[
            { label: "Bold", icon: <Bold aria-hidden /> },
            { label: "Italic", icon: <Italic aria-hidden /> },
            { label: "Underline", icon: <Underline aria-hidden /> },
          ].map((item) => (
            <Tooltip key={item.label} mode="label" label={item.label} longPress={longPress}>
              <TooltipTrigger className={iconClass}>{item.icon}</TooltipTrigger>
              <TooltipContent {...scope} side={side} arrow={arrow} />
            </Tooltip>
          ))}
        </div>
      </TooltipProvider>
      <p className="max-w-prose text-sm text-muted-foreground">
        Hover the formatting buttons one after another: after the first delay the next ones open
        instantly (skip delay) with no enter animation, and only one shows at a time.
      </p>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function TooltipStatesDemo() {
  const scope = usePortalScope();
  const [open, setOpen] = useState(false);
  return (
    <PreviewFrame
      title="Tooltip states"
      description="Disabled trigger (focusable wrapper), controlled, and a tooltip inside a dialog: Escape hides the tooltip first, the dialog only on the second press."
      previewClassName="flex flex-wrap items-center gap-3"
    >
      <Tooltip>
        <TooltipTrigger disabled className={triggerClass}>
          <Trash2 aria-hidden />
          Delete
        </TooltipTrigger>
        <TooltipContent {...scope}>Only owners can delete this project</TooltipContent>
      </Tooltip>

      <Tooltip open={open} onOpenChange={setOpen}>
        <TooltipTrigger className={triggerClass}>Controlled</TooltipTrigger>
        <TooltipContent {...scope}>open: {String(open)}</TooltipContent>
      </Tooltip>
      <button type="button" className={triggerClass} onClick={() => setOpen((v) => !v)}>
        Toggle tooltip
      </button>

      <Dialog>
        <DialogTrigger>Tooltip in a dialog</DialogTrigger>
        <DialogContent {...scope}>
          <DialogTitle>Share settings</DialogTitle>
          <DialogDescription>Focus the button, then press Escape twice.</DialogDescription>
          <Tooltip>
            <TooltipTrigger className={`${triggerClass} w-fit`}>Copy link</TooltipTrigger>
            <TooltipContent {...scope}>Copies a view-only link</TooltipContent>
          </Tooltip>
        </DialogContent>
      </Dialog>
    </PreviewFrame>
  );
}
