import { useEffect, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import {
  PillToaster,
  ProgressToaster,
  Toaster,
  toast,
  toastMeta,
  toastUndo,
  useUndoableList,
  type ToasterPosition,
} from "@/registry/ui/toast";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/registry/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/registry/ui/avatar";
import { ProgressBar } from "@/registry/ui/loader";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented } from "@/playground/components/Segmented";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS, placeholderImage } from "@/playground/lib/mock";
import { scheduleOutsideReactToast } from "./outside-react";
import { usePortalScope } from "./portal-scope";

function variant(name: string): RegistryVariant {
  const found = toastMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`toast meta has no variant "${name}"`);
  return found;
}

const btn =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-border bg-background px-3 text-sm font-medium text-foreground outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const TOAST_KEYS = [
  { keys: ["F8"], action: "Jump to the notifications region (from anywhere, even an input)" },
  { keys: ["Tab"], action: "Move through toasts and their buttons" },
  { keys: ["Esc"], action: "Dismiss the focused toast (focus moves to the next one)" },
  { keys: ["Esc"], action: "On the region itself: return to where you were" },
] as const;

/** Simulated request honouring Slow network / Fail requests. */
function useMockAction() {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  return () =>
    new Promise<{ name: string }>((resolve, reject) => {
      window.setTimeout(
        () =>
          failNetwork
            ? reject(new Error("Request failed (simulated)"))
            : resolve({ name: "report.pdf" }),
        BASE_LATENCY_MS * 3 + (slowNetwork ? SLOW_NETWORK_MS : 0),
      );
    });
}

function richUploadToast() {
  const id = "rich-upload";
  let percent = 0;
  const show = () =>
    toast.custom(
      ({ dismiss }) => (
        <div className="flex w-full gap-3 rounded-lg border border-border bg-popover p-4 text-sm text-popover-foreground shadow-lg">
          <Avatar name="Ada Lovelace" size="sm">
            <AvatarImage src={placeholderImage(3, 64, 64, "AL")} alt="" />
            <AvatarFallback />
          </Avatar>
          <div className="grid min-w-0 flex-1 gap-1.5">
            <p className="font-medium">
              Ada is uploading <span className="font-normal">design-v2.fig</span>
            </p>
            <ProgressBar value={percent} size="sm" label="Upload progress" />
            <div className="flex gap-2">
              <button type="button" className={btn} onClick={dismiss}>
                Hide
              </button>
              <button
                type="button"
                className={btn}
                onClick={() => {
                  window.clearInterval(interval);
                  toast.error("Upload cancelled", { id });
                }}
              >
                Cancel upload
              </button>
            </div>
          </div>
        </div>
      ),
      { id, duration: Infinity },
    );
  show();
  const interval = window.setInterval(() => {
    percent = Math.min(100, percent + 20);
    if (percent >= 100) {
      window.clearInterval(interval);
      toast.success("design-v2.fig uploaded", { id, description: "Ada shared it with the team." });
      return;
    }
    show();
  }, 600);
}

/* ---------------------------------------------------------------------------------------------- */

export function ToastLabDemo() {
  const meta = variant("default");
  const run = useMockAction();
  const [spamClicks, setSpamClicks] = useState(0);
  return (
    <PreviewFrame
      title={`Toast lab: ${meta.title}`}
      description={meta.description}
      meta={meta.file}
      previewClassName="block space-y-4"
    >
      <KeyboardMap
        title="Toasts (notifications region)"
        source="https://www.w3.org/WAI/ARIA/apg/practices/landmark-regions/"
        bindings={TOAST_KEYS}
      />
      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">Types</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={() => toast("Event created")}>
            Default
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => toast.success("Profile saved", { description: "Changes are live." })}
          >
            Success
          </button>
          <button
            type="button"
            className={btn}
            onClick={() =>
              toast.error("Couldn't send the invite", {
                description: "The server didn't respond. Errors are announced assertively.",
                action: { label: "Retry", onClick: () => toast.success("Invite sent") },
              })
            }
          >
            Error
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => toast.warning("Storage almost full", { description: "92% used." })}
          >
            Warning
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => toast.info("New version available", { cancel: { label: "Later" } })}
          >
            Info
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => {
              const id = toast.loading("Syncing…");
              window.setTimeout(() => toast.update(id, { type: "success", title: "Synced" }), 2000);
            }}
          >
            Loading → update by id
          </button>
          <button
            type="button"
            className={btn}
            onClick={() =>
              toast("Release notes", {
                description:
                  "This is a deliberately long description that keeps going so that it wraps across several lines and gets clamped to three lines. Use Show more to read the rest: long text never pushes the action buttons off screen, and the toast's height is re-measured for the expanded stack. Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor.",
                action: { label: "Open" },
                actions: [{ label: "Copy link" }],
              })
            }
          >
            Long text + 2 actions
          </button>
          <button type="button" className={btn} onClick={richUploadToast}>
            Rich (avatar + progress)
          </button>
        </div>
      </div>

      <div className="grid gap-3">
        <p className="text-sm text-muted-foreground">Behaviour</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={btn}
            onClick={() =>
              void toast
                .promise(run(), {
                  loading: "Exporting report…",
                  success: (data) => `${data.name} is ready`,
                  error: (error) => ({
                    title: "Export failed",
                    description: error instanceof Error ? error.message : String(error),
                  }),
                })
                .catch(() => {})
            }
          >
            Promise (Fail requests → error)
          </button>
          <button
            type="button"
            className={btn}
            onClick={() => {
              setSpamClicks((n) => n + 1);
              toast("Copied to clipboard", { id: "copy" });
            }}
          >
            Dedupe: click 20× fast
          </button>
          <span className="self-center text-xs text-muted-foreground tabular-nums" aria-live="off">
            clicks {spamClicks} → toasts {spamClicks > 0 ? 1 : 0}
          </span>
          <button
            type="button"
            className={btn}
            onClick={() =>
              toast("Persistent", {
                duration: Infinity,
                description: "Stays until dismissed (×, swipe or Esc).",
              })
            }
          >
            Persistent
          </button>
          <button
            type="button"
            className={btn}
            onClick={() =>
              toast.info("Important", {
                important: true,
                description: "Announced assertively, like an error.",
              })
            }
          >
            Important
          </button>
          <button type="button" className={btn} onClick={() => scheduleOutsideReactToast()}>
            Fire from outside React (1.5 s)
          </button>
          <button type="button" className={btn} onClick={() => toast.dismiss()}>
            Dismiss all
          </button>
        </div>
      </div>
    </PreviewFrame>
  );
}

const POSITIONS: { value: ToasterPosition; label: string }[] = [
  { value: "top-start", label: "top-start" },
  { value: "top-center", label: "top-center" },
  { value: "top-end", label: "top-end" },
  { value: "bottom-start", label: "bottom-start" },
  { value: "bottom-center", label: "bottom-center" },
  { value: "bottom-end", label: "bottom-end" },
];

export function ToastPositionsDemo() {
  const scope = usePortalScope();
  const [position, setPosition] = useState<ToasterPosition>("top-end");
  const [expand, setExpand] = useState(false);
  const count = useRef(0);
  return (
    <PreviewFrame
      title="Toast positions"
      description="A second, scoped Toaster (toasterId) so the position can change live. Swipe follows the position: sideways towards the near edge for start / end, up / down for center. Below sm the toaster is full width with safe-area insets."
      previewClassName="block space-y-4"
      controls={
        <>
          <Segmented label="position" value={position} onChange={setPosition} options={POSITIONS} />
          <ToggleSwitch label="expand" checked={expand} onChange={setExpand} />
        </>
      }
    >
      <button
        type="button"
        className={btn}
        onClick={() => {
          count.current += 1;
          toast(`Toast #${count.current}`, {
            toasterId: "positions",
            description: position,
          });
        }}
      >
        Add a toast at {position}
      </button>
      <Toaster
        toasterId="positions"
        label="Position demo notifications"
        position={position}
        expand={expand}
        className={scope.className}
        dir={scope.dir}
      />
    </PreviewFrame>
  );
}

interface FileRow {
  id: number;
  name: string;
}

export function UndoToastDemo() {
  const meta = variant("undo");
  const { failNetwork } = usePlaygroundSettings();
  const failRef = useRef(failNetwork);
  useEffect(() => {
    failRef.current = failNetwork;
  });
  const { items, setItems, remove } = useUndoableList<FileRow>(
    [
      { id: 1, name: "Quarterly report.pdf" },
      { id: 2, name: "Team photo.jpg" },
      { id: 3, name: "Budget 2027.xlsx" },
      { id: 4, name: "Roadmap.key" },
    ],
    {
      message: (file) => `Deleted “${file.name}”`,
      onCommit: () =>
        failRef.current
          ? Promise.reject(new Error("Request failed (simulated)"))
          : Promise.resolve(),
      errorMessage: (file) => `Couldn't delete “${file.name}”. It was restored.`,
    },
  );
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} With Fail requests on, the commit fails and the file comes back.`}
      meta={meta.file}
      previewClassName="block space-y-3"
    >
      <ul aria-label="Files" className="grid max-w-md gap-2">
        {items.map((file) => (
          <li
            key={file.id}
            className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm"
          >
            <span className="min-w-0 truncate">{file.name}</span>
            <button
              type="button"
              className={btn}
              aria-label={`Delete ${file.name}`}
              onClick={() => remove(file)}
            >
              <Trash2 aria-hidden className="size-4" />
            </button>
          </li>
        ))}
        {items.length === 0 ? (
          <li className="text-sm text-muted-foreground">No files.</li>
        ) : null}
      </ul>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={btn}
          onClick={() =>
            setItems([
              { id: 1, name: "Quarterly report.pdf" },
              { id: 2, name: "Team photo.jpg" },
              { id: 3, name: "Budget 2027.xlsx" },
              { id: 4, name: "Roadmap.key" },
            ])
          }
        >
          Reset list
        </button>
        <button
          type="button"
          className={btn}
          onClick={() =>
            toastUndo("Archived 3 conversations", {
              onUndo: () => toast("Restored 3 conversations"),
              onCommit: () => {},
            })
          }
        >
          toastUndo()
        </button>
      </div>
    </PreviewFrame>
  );
}

export function ToastInDialogDemo() {
  const scope = usePortalScope();
  return (
    <PreviewFrame
      title="Toasts from inside a Dialog"
      description="The global Toaster carries data-overlay-ignore, so a modal never makes it inert or aria-hidden: a toast fired from the dialog stays visible and is announced. The modal keeps keyboard focus, so actionable toasts inside a dialog go to a scoped Toaster rendered in place (toasterId + container={null}), which is reachable by Tab."
      previewClassName="block"
    >
      <Dialog>
        <DialogTrigger>Open dialog</DialogTrigger>
        <DialogContent {...scope}>
          <DialogHeader>
            <DialogTitle>Share document</DialogTitle>
            <DialogDescription>Fire toasts while the modal is open.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-wrap gap-2">
            <button type="button" className={btn} onClick={() => toast.success("Link copied")}>
              Global toast
            </button>
            <button
              type="button"
              className={btn}
              onClick={() =>
                toast("Invite sent to ada@example.com", {
                  toasterId: "dialog",
                  action: { label: "Undo", onClick: () => toast("Invite withdrawn", { toasterId: "dialog" }) },
                })
              }
            >
              Toast inside the dialog
            </button>
          </DialogBody>
          <Toaster
            toasterId="dialog"
            label="Dialog notifications"
            container={null}
            position="bottom-center"
            className="absolute! bottom-3! [--toast-width:calc(100%-1.5rem)]"
          />
        </DialogContent>
      </Dialog>
    </PreviewFrame>
  );
}

export function PillToasterDemo() {
  const meta = variant("pill");
  const scope = usePortalScope();
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="flex flex-wrap gap-2"
    >
      <button
        type="button"
        className={btn}
        onClick={() => toast.success("Copied", { toasterId: "pill" })}
      >
        Copied
      </button>
      <button
        type="button"
        className={btn}
        onClick={() =>
          toast("Message archived", {
            toasterId: "pill",
            action: { label: "Undo", onClick: () => toast("Restored", { toasterId: "pill" }) },
          })
        }
      >
        With action
      </button>
      <button
        type="button"
        className={btn}
        onClick={() => toast.error("Offline", { toasterId: "pill" })}
      >
        Error
      </button>
      <PillToaster
        toasterId="pill"
        label="Pill notifications"
        className={scope.className}
        dir={scope.dir}
      />
    </PreviewFrame>
  );
}

export function ProgressToasterDemo() {
  const meta = variant("progress");
  const scope = usePortalScope();
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="flex flex-wrap gap-2"
    >
      <button
        type="button"
        className={btn}
        onClick={() =>
          toast("Draft saved", {
            toasterId: "progress",
            duration: 8000,
            description: "Hover or focus to pause the countdown; switch tabs and come back.",
          })
        }
      >
        8 s countdown
      </button>
      <button
        type="button"
        className={btn}
        onClick={() =>
          toast.warning("Session expires soon", {
            toasterId: "progress",
            duration: 15_000,
            action: { label: "Stay signed in" },
          })
        }
      >
        15 s with action
      </button>
      <ProgressToaster
        toasterId="progress"
        label="Countdown notifications"
        position="top-start"
        className={scope.className}
        dir={scope.dir}
      />
    </PreviewFrame>
  );
}
