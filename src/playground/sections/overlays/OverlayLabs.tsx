import { useCallback, useState } from "react";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  dialogButtonVariants as btn,
} from "@/registry/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/registry/ui/alert-dialog";
import {
  BottomSheetContent,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/registry/ui/sheet";
import { ProfileHoverCard } from "@/registry/ui/hover-card";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from "@/registry/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/registry/ui/tooltip";
import { Select } from "@/registry/ui/select";
import { Field, FieldLabel } from "@/registry/ui/field";
import { Input, Textarea } from "@/registry/ui/input";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import {
  BASE_LATENCY_MS,
  SLOW_NETWORK_MS,
  placeholderImage,
  useMockRequest,
} from "@/playground/lib/mock";
import { usePortalScope } from "./portal-scope";

const steps = (items: string[]) => (
  <ol className="list-inside list-decimal space-y-1 text-sm text-muted-foreground">
    {items.map((item) => (
      <li key={item}>{item}</li>
    ))}
  </ol>
);

const PRIORITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

/** Dialog → Select → Popover → Tooltip: four layers on one stack, each closes on its own. */
export function DialogNestingLab() {
  const scope = usePortalScope();
  const [priority, setPriority] = useState<string | null>("medium");
  return (
    <PreviewFrame
      title="Nesting lab: Dialog → Select → Popover → Tooltip"
      description="Floating panels opened from a dialog are portalled to <body> yet stay usable: they sit above the dialog on the shared layer stack, the focus trap lets focus into them, and Esc / outside presses close exactly one layer, from the top."
      previewClassName="block"
    >
      <div className="grid gap-4">
        {steps([
          "Open the dialog, open the Priority select, pick with ↑ / ↓ + Enter: only the select closes.",
          "Open the select again and press Esc: the select closes, the dialog stays.",
          "Open “Assignee details” (popover), then Tab to the ⓘ button: its tooltip shows.",
          "Esc → tooltip closes. Esc → popover closes, focus on its trigger. Esc → dialog closes.",
          "With the popover open, click inside the dialog (not the popover): only the popover closes.",
        ])}
        <Dialog>
          <DialogTrigger className={btn()}>Edit task</DialogTrigger>
          <DialogContent {...scope}>
            <DialogHeader>
              <DialogTitle>Edit task</DialogTitle>
              <DialogDescription>Layer 1: a modal dialog.</DialogDescription>
            </DialogHeader>
            <DialogBody className="space-y-4">
              <Field>
                <FieldLabel>Priority (layer 2: select)</FieldLabel>
                <Select
                  items={PRIORITIES}
                  getLabel={(p) => p.label}
                  getValue={(p) => p.value}
                  value={priority}
                  onValueChange={setPriority}
                  placeholder="Pick a priority"
                  contentProps={{ className: scope.className }}
                />
              </Field>
              <Popover>
                <PopoverTrigger className={btn({ variant: "outline" })}>
                  Assignee details
                </PopoverTrigger>
                <PopoverContent {...scope} arrow>
                  <PopoverTitle>Ada Lovelace</PopoverTitle>
                  <PopoverDescription>Layer 3: a non-modal popover.</PopoverDescription>
                  <div className="mt-3 flex items-center gap-2">
                    <Tooltip>
                      <TooltipTrigger
                        aria-label="About workload"
                        className="inline-flex size-8 items-center justify-center rounded-md border border-border text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
                      >
                        ⓘ
                      </TooltipTrigger>
                      <TooltipContent {...scope}>Layer 4: 3 open tasks this sprint.</TooltipContent>
                    </Tooltip>
                    <PopoverClose className={btn({ variant: "outline" })}>Done</PopoverClose>
                  </div>
                </PopoverContent>
              </Popover>
            </DialogBody>
            <DialogFooter>
              <DialogClose className={btn({ variant: "outline" })}>Cancel</DialogClose>
              <DialogClose className={btn()}>Save</DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <p className="text-sm text-muted-foreground">Priority: {priority ?? "none"}</p>
      </div>
    </PreviewFrame>
  );
}

/** Sheet → Dialog → AlertDialog: Escape closes one layer at a time, focus returns at each step. */
export function SheetNestingLab() {
  const scope = usePortalScope();
  return (
    <PreviewFrame
      title="Nesting lab: Sheet → Dialog → AlertDialog"
      description="Open all three, then press Esc repeatedly: exactly one layer closes per press, from the top, and focus returns to the control that opened it. Outside presses on the alert dialog do nothing (it never passes them down)."
      previewClassName="block"
    >
      <div className="grid gap-4">
        {steps([
          "Open the sheet, then “Edit item”, then “Delete…”.",
          "Esc → the alert closes, focus is on “Delete…”.",
          "Esc → the dialog closes, focus is on “Edit item”.",
          "Esc → the sheet closes, focus is on “Open sheet”.",
        ])}
        <Sheet>
          <SheetTrigger className={btn()}>Open sheet</SheetTrigger>
          <SheetContent side="end" {...scope}>
            <SheetHeader>
              <SheetTitle>Project</SheetTitle>
              <SheetDescription>Level 1 of 3.</SheetDescription>
            </SheetHeader>
            <SheetBody>
              <Dialog>
                <DialogTrigger className={btn({ variant: "outline" })}>Edit item</DialogTrigger>
                <DialogContent {...scope}>
                  <DialogHeader>
                    <DialogTitle>Edit item</DialogTitle>
                    <DialogDescription>Level 2 of 3.</DialogDescription>
                  </DialogHeader>
                  <DialogBody>
                    <AlertDialog>
                      <AlertDialogTrigger className={btn({ variant: "destructive" })}>
                        Delete…
                      </AlertDialogTrigger>
                      <AlertDialogContent {...scope}>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete this item?</AlertDialogTitle>
                          <AlertDialogDescription>Level 3 of 3.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction>Delete</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </DialogBody>
                  <DialogFooter>
                    <DialogClose className={btn({ variant: "outline" })}>Close</DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </SheetBody>
          </SheetContent>
        </Sheet>
      </div>
    </PreviewFrame>
  );
}

/** A long page to check scroll lock: no background scroll, no layout shift, exact restore. */
export function ScrollLockLab() {
  const scope = usePortalScope();
  return (
    <PreviewFrame
      title="Scroll lock lab"
      description="Scroll the page part-way down, then open an overlay. The page must not scroll behind it (wheel, keyboard, touch on iOS), the content must not shift sideways when the scrollbar disappears, and closing returns to the exact same position. Nested overlays share one lock."
      previewClassName="block"
    >
      <div className="grid gap-4">
        {steps([
          "Desktop with a classic scrollbar (Windows, or macOS “Always show scrollbars”): watch the edge of this frame while opening: nothing moves.",
          "Phone (or devtools touch emulation): try to drag the page behind the dialog / sheet.",
          "Open the dialog, then the sheet from inside it: close both, the scroll position is unchanged.",
        ])}
        <div className="flex flex-wrap gap-3">
          <Dialog>
            <DialogTrigger className={btn()}>Open dialog</DialogTrigger>
            <DialogContent {...scope}>
              <DialogHeader>
                <DialogTitle>Scroll is locked</DialogTitle>
                <DialogDescription>Try scrolling the page behind this dialog.</DialogDescription>
              </DialogHeader>
              <DialogBody className="space-y-3">
                {Array.from({ length: 30 }, (_, i) => (
                  <p key={i} className="text-sm text-muted-foreground">
                    Dialog body line {i + 1}: only this area scrolls.
                  </p>
                ))}
                <Sheet>
                  <SheetTrigger className={btn({ variant: "outline" })}>
                    Open a sheet too
                  </SheetTrigger>
                  <SheetContent side="bottom" {...scope}>
                    <SheetHeader>
                      <SheetTitle>Second lock</SheetTitle>
                      <SheetDescription>Two overlays, one shared scroll lock.</SheetDescription>
                    </SheetHeader>
                  </SheetContent>
                </Sheet>
              </DialogBody>
              <DialogFooter>
                <DialogClose className={btn()}>Close</DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Sheet>
            <SheetTrigger className={btn({ variant: "outline" })}>Open sheet</SheetTrigger>
            <SheetContent side="end" {...scope}>
              <SheetHeader>
                <SheetTitle>Scroll is locked</SheetTitle>
                <SheetDescription>The page behind doesn’t move.</SheetDescription>
              </SheetHeader>
            </SheetContent>
          </Sheet>
        </div>
        <div aria-hidden className="space-y-2 rounded-lg border border-dashed border-border p-4">
          {Array.from({ length: 60 }, (_, i) => (
            <div
              key={i}
              className="h-6 rounded bg-muted/60"
              style={{ width: `${40 + ((i * 37) % 60)}%` }}
            />
          ))}
        </div>
      </div>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const LAB_SNAP_POINTS = [0.3, 0.6, 0.95];

/** Phone-sized checks: a snapping bottom sheet with a real form, and a full-screen dialog. */
export function MobileLab() {
  const scope = usePortalScope();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [snap, setSnap] = useState(0.6);
  const [saved, setSaved] = useState("—");
  return (
    <PreviewFrame
      title="Mobile lab"
      description="Run at 375px (devtools device mode or a phone). The bottom sheet snaps to 30 / 60 / 95% and holds a form; the dialog goes full screen below the sm breakpoint. Both size themselves to the visible viewport when the on-screen keyboard opens."
      previewClassName="block"
    >
      <div className="grid gap-4">
        {steps([
          "Bottom sheet: drag the handle between snap points, or focus it and use ↑ / ↓ / Home / End.",
          "Focus “Address”: the sheet stays above the keyboard and the field scrolls into view.",
          "Scroll the form, then pull down: the sheet only drags once the content is back at the top.",
          "Full-screen dialog: header and footer stay pinned while the body scrolls; safe-area insets keep buttons clear of the home indicator.",
        ])}
        <div className="flex flex-wrap items-center gap-3">
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger className={btn()}>Delivery details (bottom sheet)</SheetTrigger>
            <BottomSheetContent
              snapPoints={LAB_SNAP_POINTS}
              snapPoint={snap}
              onSnapPointChange={setSnap}
              {...scope}
            >
              <SheetHeader>
                <SheetTitle>Delivery details</SheetTitle>
                <SheetDescription>Snap point: {Math.round(snap * 100)}%</SheetDescription>
              </SheetHeader>
              <form
                className="contents"
                onSubmit={(event) => {
                  event.preventDefault();
                  const data = new FormData(event.currentTarget);
                  setSaved(`${String(data.get("name"))}, ${String(data.get("address"))}`);
                  setSheetOpen(false);
                }}
              >
                <SheetBody className="space-y-4 pb-6">
                  <Field required>
                    <FieldLabel>Name</FieldLabel>
                    <Input name="name" autoComplete="name" />
                  </Field>
                  <Field required>
                    <FieldLabel>Address</FieldLabel>
                    <Input name="address" autoComplete="street-address" />
                  </Field>
                  <Field>
                    <FieldLabel>Notes for the driver</FieldLabel>
                    <Textarea name="notes" rows={3} />
                  </Field>
                  {Array.from({ length: 12 }, (_, i) => (
                    <p key={i} className="text-sm text-muted-foreground">
                      Delivery slot {i + 1}: scroll me, then pull down from the top.
                    </p>
                  ))}
                </SheetBody>
                <SheetFooter>
                  <button type="submit" className={btn()}>
                    Save
                  </button>
                </SheetFooter>
              </form>
            </BottomSheetContent>
          </Sheet>

          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger className={btn({ variant: "outline" })}>
              Edit profile (full screen on mobile)
            </DialogTrigger>
            <DialogContent mobile="fullscreen" size="lg" {...scope}>
              <DialogHeader>
                <DialogTitle>Edit profile</DialogTitle>
                <DialogDescription>Full screen below 640px, centred above.</DialogDescription>
              </DialogHeader>
              <form
                className="contents"
                onSubmit={(event) => {
                  event.preventDefault();
                  setSaved("profile saved");
                  setDialogOpen(false);
                }}
              >
                <DialogBody className="space-y-4">
                  <Field>
                    <FieldLabel>Display name</FieldLabel>
                    <Input defaultValue="Ada Lovelace" />
                  </Field>
                  <Field>
                    <FieldLabel>Bio</FieldLabel>
                    <Textarea rows={4} defaultValue="Poetical science." />
                  </Field>
                  {Array.from({ length: 16 }, (_, i) => (
                    <p key={i} className="text-sm text-muted-foreground">
                      Profile setting {i + 1}: only the body scrolls.
                    </p>
                  ))}
                </DialogBody>
                <DialogFooter>
                  <DialogClose className={btn({ variant: "outline" })}>Cancel</DialogClose>
                  <button type="submit" className={btn()}>
                    Save
                  </button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Last saved: {saved}
        </p>
      </div>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

function SlowActivity() {
  const request = useMockRequest(() => ["Invoice #1042 paid", "Card ending 4242 updated"]);
  return (
    <DialogBody
      status={request.status === "success" ? "idle" : request.status}
      errorMessage="Couldn’t load the activity (simulated)."
      onRetry={request.retry}
    >
      <ul className="grid gap-2 text-sm">
        {(request.data ?? []).map((item) => (
          <li key={item} className="rounded-md border border-border p-3">
            {item}
          </li>
        ))}
      </ul>
    </DialogBody>
  );
}

const LAB_PEOPLE = [
  { id: "ada", name: "Ada Lovelace", handle: "@ada", bio: "Poetical science." },
  { id: "grace", name: "Grace Hopper", handle: "@grace", bio: "Compilers and COBOL." },
  { id: "alan", name: "Alan Turing", handle: "@alan", bio: "Can machines think?" },
];

/** Every async path in one place, driven by the header's Slow network / Fail requests toggles. */
export function AsyncLab() {
  const scope = usePortalScope();
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const [log, setLog] = useState("—");
  const latency = BASE_LATENCY_MS + 600 + (slowNetwork ? SLOW_NETWORK_MS : 0);

  const archive = () =>
    new Promise<void>((resolve, reject) => {
      window.setTimeout(
        () => (failNetwork ? reject(new Error("Archiving failed (simulated).")) : resolve()),
        latency,
      );
    });

  const loadProfile = useCallback(
    (key: string, signal: AbortSignal) =>
      new Promise<{ name: string; handle: string; bio: string; avatarSrc: string }>(
        (resolve, reject) => {
          const timer = window.setTimeout(() => {
            const person = LAB_PEOPLE.find((p) => p.id === key);
            if (failNetwork || !person) reject(new Error("Request failed (simulated)"));
            else resolve({ ...person, avatarSrc: placeholderImage(key, 96, 96) });
          }, latency);
          signal.addEventListener("abort", () => {
            window.clearTimeout(timer);
            reject(new DOMException("Aborted", "AbortError"));
          });
        },
      ),
    [failNetwork, latency],
  );

  return (
    <PreviewFrame
      title="Async lab"
      description={`Turn on Slow network and Fail requests in the header (now: ${slowNetwork ? "slow" : "normal"} network, requests ${failNetwork ? "fail" : "succeed"}). Nothing jumps, nothing double-submits, and late results never land in a closed overlay.`}
      previewClassName="block"
    >
      <div className="grid gap-4">
        {steps([
          "Dialog: the body shows a skeleton (aria-busy) while loading, an alert with Retry on failure. Close it mid-load: no warning, no late update.",
          "Async confirm: the action shows its pending label, Esc is ignored while pending, a failure keeps the dialog open with the error announced.",
          "Hover cards: move quickly across the names; only the last one’s profile shows. Close mid-load: the request is aborted.",
        ])}
        <div className="flex flex-wrap items-center gap-3">
          <Dialog>
            <DialogTrigger className={btn({ variant: "outline" })}>
              Slow dialog content
            </DialogTrigger>
            <DialogContent {...scope}>
              <DialogHeader>
                <DialogTitle>Recent activity</DialogTitle>
              </DialogHeader>
              <SlowActivity />
              <DialogFooter>
                <DialogClose className={btn()}>Close</DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <AlertDialog>
            <AlertDialogTrigger className={btn({ variant: "destructive" })}>
              Archive project (async confirm)
            </AlertDialogTrigger>
            <AlertDialogContent className={scope.className} dir={scope.dir}>
              <AlertDialogHeader>
                <AlertDialogTitle>Archive this project?</AlertDialogTitle>
                <AlertDialogDescription>
                  It becomes read-only for everyone. You can restore it later.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  pendingLabel="Archiving…"
                  onConfirm={async () => {
                    await archive();
                    setLog("project archived");
                  }}
                >
                  Archive
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
        <p className="text-sm">
          Reviewers:{" "}
          {LAB_PEOPLE.map((person, index) => (
            <span key={person.id}>
              {index > 0 && ", "}
              <ProfileHoverCard
                href={`#user-${person.id}`}
                profileKey={person.id}
                loadProfile={loadProfile}
                openDelay={250}
                contentProps={{ dir: scope.dir }}
                className={scope.className}
              >
                {person.handle}
              </ProfileHoverCard>
            </span>
          ))}
        </p>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          Last result: {log}
        </p>
      </div>
    </PreviewFrame>
  );
}
