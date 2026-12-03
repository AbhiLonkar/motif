import { useRef, useState } from "react";
import { Settings2, Share2, Smile } from "lucide-react";
import {
  PickerPopover,
  Popover,
  PopoverAnchor,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
  RenamePopover,
  SharePopover,
  popoverMeta,
  type PickerOption,
  type PopoverSize,
} from "@/registry/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/registry/ui/dialog";
import { createVirtualAnchor, type FloatingSide, type VirtualAnchor } from "@/lib/floating";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented } from "@/playground/components/Segmented";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS } from "@/playground/lib/mock";
import { usePortalScope } from "./portal-scope";

function variant(name: string): RegistryVariant {
  const found = popoverMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`popover meta has no variant "${name}"`);
  return found;
}

const inputClass =
  "h-8 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

const POPOVER_KEYS = [
  { keys: ["Enter"], action: "On the trigger: open / close (also Space)" },
  { keys: ["Tab"], action: "Inside: next control; past the last one closes it and moves on" },
  { keys: ["Shift", "Tab"], action: "From the first control: close and return to the trigger" },
  { keys: ["Esc"], action: "Close only the popover (focus returns to the trigger)" },
] as const;

/* ---------------------------------------------------------------------------------------------- */

export function PopoverDemo() {
  const meta = variant("default");
  const scope = usePortalScope();
  const [arrow, setArrow] = useState(true);
  const [modal, setModal] = useState(false);
  const [hideWhenDetached, setHideWhenDetached] = useState(false);
  const [size, setSize] = useState<PopoverSize>("md");
  const [side, setSide] = useState<FloatingSide>("bottom");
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
            label="size"
            value={size}
            onChange={setSize}
            options={[
              { value: "sm", label: "sm" },
              { value: "md", label: "md" },
              { value: "lg", label: "lg" },
            ]}
          />
          <ToggleSwitch label="arrow" checked={arrow} onChange={setArrow} />
          <ToggleSwitch label="modal" checked={modal} onChange={setModal} />
          <ToggleSwitch
            label="hideWhenDetached"
            checked={hideWhenDetached}
            onChange={setHideWhenDetached}
          />
        </>
      }
      customize={
        <Popover>
          <PopoverTrigger className="rounded-full">Customized</PopoverTrigger>
          <PopoverContent
            {...scope}
            className={`${scope.className ?? ""} rounded-none [--popover-padding:0.5rem] [--popover-width:12rem]`}
          >
            <PopoverTitle>Compact</PopoverTitle>
            <p className="text-muted-foreground">Narrow, square, less padding.</p>
          </PopoverContent>
        </Popover>
      }
      customizeLabel="[--popover-width:12rem] [--popover-padding:0.5rem] rounded-none"
    >
      <KeyboardMap
        title="Popover (non-modal dialog)"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/"
        bindings={POPOVER_KEYS}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={inputClass + " w-auto px-3"}>
          Before
        </button>
        <Popover modal={modal}>
          <PopoverTrigger>
            <Settings2 aria-hidden />
            Dimensions
          </PopoverTrigger>
          <PopoverContent
            {...scope}
            side={side}
            size={size}
            arrow={arrow}
            hideWhenDetached={hideWhenDetached}
          >
            <div className="grid gap-3">
              <div className="grid gap-1">
                <PopoverTitle>Dimensions</PopoverTitle>
                <PopoverDescription>Set the dimensions for the layer.</PopoverDescription>
              </div>
              {(["Width", "Height"] as const).map((name) => (
                <label key={name} className="grid grid-cols-[5rem_1fr] items-center gap-2 text-sm">
                  {name}
                  <input className={inputClass} defaultValue={name === "Width" ? "100%" : "25px"} />
                </label>
              ))}
              <PopoverClose className="h-8 justify-self-end">Done</PopoverClose>
            </div>
          </PopoverContent>
        </Popover>
        <button type="button" className={inputClass + " w-auto px-3"}>
          After (Tab lands here)
        </button>
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">
        Non-modal: Tab past “Done” closes the popover and continues to “After”, as if the popover
        sat right after its trigger. Turn on <code>modal</code> to trap focus instead.
        <code> hideWhenDetached</code>: scroll the page until the trigger leaves the view.
      </p>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function PopoverStatesDemo() {
  const scope = usePortalScope();
  const [open, setOpen] = useState(false);
  const [point, setPoint] = useState<VirtualAnchor | null>(null);
  const [selection, setSelection] = useState<VirtualAnchor | null>(null);
  const textRef = useRef<HTMLParagraphElement | null>(null);

  return (
    <PreviewFrame
      title="Popover states"
      description="Controlled, anchored to another element, virtual anchors (pointer coordinates, text selection), and nested inside a dialog (Escape closes only the popover)."
      previewClassName="grid gap-6"
    >
      <div className="flex flex-wrap items-center gap-3">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger>Controlled</PopoverTrigger>
          <PopoverContent {...scope} size="sm">
            <PopoverTitle>Controlled</PopoverTitle>
            <p className="text-muted-foreground">open is owned by the parent.</p>
          </PopoverContent>
        </Popover>
        <button
          type="button"
          className={inputClass + " w-auto px-3"}
          onClick={() => setOpen((v) => !v)}
        >
          Toggle from outside
        </button>
        <span className="text-sm text-muted-foreground" aria-live="polite">
          open: {String(open)}
        </span>
      </div>

      <Popover>
        <div className="flex flex-wrap items-center gap-3">
          <PopoverAnchor className="rounded-md border border-dashed border-border px-3 py-2 text-sm">
            Anchor (positioned here)
          </PopoverAnchor>
          <PopoverTrigger>Opens at the anchor</PopoverTrigger>
        </div>
        <PopoverContent {...scope} size="sm" side="top" arrow>
          <PopoverTitle>PopoverAnchor</PopoverTitle>
          <p className="text-muted-foreground">
            The trigger and the anchor are different elements.
          </p>
        </PopoverContent>
      </Popover>

      <div>
        <div
          role="presentation"
          className="grid h-32 place-items-center rounded-md border border-dashed border-border text-sm text-muted-foreground"
          onContextMenu={(event) => {
            event.preventDefault();
            setPoint(
              createVirtualAnchor({ x: event.clientX, y: event.clientY }, event.currentTarget),
            );
          }}
        >
          Right-click anywhere here (virtual anchor at the pointer)
        </div>
        <Popover
          open={point !== null}
          onOpenChange={(next) => !next && setPoint(null)}
          anchor={point}
        >
          <PopoverContent {...scope} size="sm" side="bottom" align="start" sideOffset={4}>
            <PopoverTitle>At the pointer</PopoverTitle>
            <PopoverClose className="mt-2 h-8">Close</PopoverClose>
          </PopoverContent>
        </Popover>
      </div>

      <div className="grid gap-2">
        <p
          ref={textRef}
          className="max-w-prose text-sm"
          onMouseUp={() => {
            const range = window.getSelection()?.rangeCount
              ? window.getSelection()?.getRangeAt(0)
              : null;
            if (
              !range ||
              range.collapsed ||
              !textRef.current?.contains(range.commonAncestorContainer)
            )
              return;
            const rect = range.getBoundingClientRect();
            setSelection(
              createVirtualAnchor(
                { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
                textRef.current,
              ),
            );
          }}
        >
          Select some of this text with the mouse: a popover opens above the selection, anchored to
          a virtual element built from the selection&apos;s bounding rectangle.
        </p>
        <Popover
          open={selection !== null}
          onOpenChange={(next) => !next && setSelection(null)}
          anchor={selection}
        >
          <PopoverContent {...scope} size="auto" side="top" arrow initialFocus={false}>
            <span className="text-xs text-muted-foreground">Selection toolbar placeholder</span>
          </PopoverContent>
        </Popover>
      </div>

      <Dialog>
        <DialogTrigger className="w-fit">Popover inside a dialog</DialogTrigger>
        <DialogContent {...scope}>
          <DialogTitle>Edit layer</DialogTitle>
          <DialogDescription>Open the popover, then press Escape twice.</DialogDescription>
          <Popover>
            <PopoverTrigger className="w-fit">Layer settings</PopoverTrigger>
            <PopoverContent {...scope} size="sm">
              <PopoverTitle>Layer settings</PopoverTitle>
              <input aria-label="Opacity" className={inputClass + " mt-2"} defaultValue="100%" />
            </PopoverContent>
          </Popover>
        </DialogContent>
      </Dialog>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function RenamePopoverDemo() {
  const meta = variant("form");
  const scope = usePortalScope();
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const [name, setName] = useState("Quarterly report");
  return (
    <PreviewFrame title={meta.title} description={meta.description} meta={meta.file}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium">{name}</span>
        <RenamePopover
          value={name}
          contentProps={scope}
          validate={(next) =>
            !next.trim()
              ? "Enter a name."
              : next.trim().length > 40
                ? "Use 40 characters or fewer."
                : null
          }
          onRename={(next) =>
            new Promise<string | void>((resolve, reject) => {
              window.setTimeout(
                () => {
                  if (failNetwork) reject(new Error("Request failed (simulated)"));
                  else if (next.toLowerCase() === "taken") resolve("That name is already taken.");
                  else {
                    setName(next);
                    resolve();
                  }
                },
                BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0),
              );
            })
          }
        />
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        Try an empty name, “taken” (server error), or the Fail requests toggle.
      </p>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const COLORS: PickerOption[] = [
  {
    value: "primary",
    label: "Violet",
    display: <span className="size-5 rounded-full bg-primary" />,
  },
  {
    value: "success",
    label: "Green",
    display: <span className="size-5 rounded-full bg-success" />,
  },
  { value: "info", label: "Blue", display: <span className="size-5 rounded-full bg-info" /> },
  {
    value: "warning",
    label: "Amber",
    display: <span className="size-5 rounded-full bg-warning" />,
  },
  {
    value: "destructive",
    label: "Red",
    display: <span className="size-5 rounded-full bg-destructive" />,
  },
  {
    value: "muted",
    label: "Grey (unavailable)",
    display: <span className="size-5 rounded-full bg-muted-foreground" />,
    disabled: true,
  },
];

const EMOJI: PickerOption[] = [
  ["👍", "Thumbs up"],
  ["❤️", "Heart"],
  ["😂", "Laughing"],
  ["🎉", "Party"],
  ["😮", "Surprised"],
  ["😢", "Sad"],
  ["🔥", "Fire"],
  ["👀", "Eyes"],
  ["🚀", "Rocket"],
  ["✅", "Check"],
  ["🙏", "Thanks"],
  ["💡", "Idea"],
].map(([display, label]) => ({ value: label ?? "", label: label ?? "", display }));

export function PickerPopoverDemo() {
  const meta = variant("picker");
  const scope = usePortalScope();
  const [color, setColor] = useState<string | null>("primary");
  const [emoji, setEmoji] = useState<string | null>(null);
  return (
    <PreviewFrame title={meta.title} description={meta.description} meta={meta.file}>
      <div className="flex flex-wrap items-center gap-3">
        <PickerPopover
          title="Label colour"
          options={COLORS}
          value={color}
          onValueChange={setColor}
          columns={6}
          contentProps={scope}
        >
          {(selected) => (
            <>
              {selected?.display}
              {selected ? selected.label : "Colour"}
            </>
          )}
        </PickerPopover>
        <PickerPopover
          title="Add reaction"
          showTitle={false}
          options={EMOJI}
          value={emoji}
          onValueChange={setEmoji}
          columns={6}
          contentProps={scope}
          triggerProps={{ "aria-label": emoji ? `Reaction: ${emoji}` : "Add reaction" }}
        >
          {(selected) => selected?.display ?? <Smile aria-hidden />}
        </PickerPopover>
      </div>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function SharePopoverDemo() {
  const meta = variant("share");
  const scope = usePortalScope();
  return (
    <PreviewFrame title={meta.title} description={meta.description} meta={meta.file}>
      <SharePopover
        url="https://motif.example/doc/q3-planning"
        description="Anyone with the link can view."
        contentProps={scope}
        footer={
          <p className="text-xs text-muted-foreground">
            Blocked clipboard (insecure context, permissions)? The link is selected with a hint.
          </p>
        }
      >
        <Share2 aria-hidden />
        Share
      </SharePopover>
    </PreviewFrame>
  );
}
