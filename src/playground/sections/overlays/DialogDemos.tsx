import { useEffect, useState } from "react";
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
  LightboxDialog,
  ScaleDialogContent,
  SidePanelDialogContent,
  SlideUpDialogContent,
  dialogButtonVariants,
  dialogMeta,
  useDialog,
  type DialogMobile,
  type DialogSize,
} from "@/registry/ui/dialog";
import { ConfirmProvider, useConfirm } from "@/registry/ui/alert-dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import { Input, Textarea } from "@/registry/ui/input";
import {
  Form,
  FormField,
  FormMessage,
  FormSubmitButton,
  required,
  useForm,
  useFormStatus,
} from "@/registry/ui/form";
import type { RegistryVariant } from "@/registry/types";
import { usePortalScope } from "./portal-scope";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import {
  BASE_LATENCY_MS,
  SLOW_NETWORK_MS,
  placeholderImage,
  useMockRequest,
} from "@/playground/lib/mock";

function variant(name: string): RegistryVariant {
  const found = dialogMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`dialog meta has no variant "${name}"`);
  return found;
}

const btn = dialogButtonVariants;

const sizes: readonly SegmentedOption<DialogSize>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
  { value: "xl", label: "xl" },
  { value: "full", label: "full" },
];
const mobiles: readonly SegmentedOption<DialogMobile>[] = [
  { value: "default", label: "centred" },
  { value: "fullscreen", label: "fullscreen" },
  { value: "sheet", label: "sheet" },
];

const LOREM =
  "Overlays lock page scroll without shifting the layout, trap focus, and hand it back to the trigger when they close. The header and footer stay put while this body scrolls.";

/* ---------------------------------------------------------------------------------------------- */

export function DialogDemo() {
  const meta = variant("default");
  const scope = usePortalScope();
  const [size, setSize] = useState<DialogSize>("md");
  const [mobile, setMobile] = useState<DialogMobile>("default");
  const [modal, setModal] = useState(true);
  const [long, setLong] = useState(false);
  const [escape, setEscape] = useState(true);
  const [outside, setOutside] = useState(true);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="size" options={sizes} value={size} onChange={setSize} />
          <Segmented label="below sm" options={mobiles} value={mobile} onChange={setMobile} />
          <ToggleSwitch label="modal" checked={modal} onChange={setModal} />
          <ToggleSwitch label="long content" checked={long} onChange={setLong} />
          <ToggleSwitch label="Esc closes" checked={escape} onChange={setEscape} />
          <ToggleSwitch label="outside press closes" checked={outside} onChange={setOutside} />
        </>
      }
      customize={
        <Dialog>
          <DialogTrigger className={btn({ variant: "outline" })}>Custom padding</DialogTrigger>
          <DialogContent
            {...scope}
            className={`${scope.className ?? ""} [--dialog-padding:2.5rem]`}
          >
            <DialogHeader>
              <DialogTitle>Roomier dialog</DialogTitle>
              <DialogDescription>--dialog-padding: 2.5rem</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose className={btn()}>Done</DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      }
      customizeLabel="[--dialog-padding:2.5rem]"
    >
      <div className="grid gap-4">
        <KeyboardMap
          title="Dialog (modal)"
          source="https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/"
          bindings={[
            { keys: ["Tab"], action: "Next focusable inside (wraps to the first)" },
            { keys: ["Shift", "Tab"], action: "Previous focusable inside (wraps to the last)" },
            {
              keys: ["Esc"],
              action: "Close the top-most layer only; focus returns to the trigger",
            },
          ]}
        />
        <div className="flex flex-wrap gap-3">
          <Dialog modal={modal} dismissible={{ escape, outsidePress: outside }}>
            <DialogTrigger className={btn()}>Open dialog</DialogTrigger>
            <DialogContent size={size} mobile={mobile} {...scope}>
              <DialogHeader>
                <DialogTitle>Edit profile</DialogTitle>
                <DialogDescription>Changes are saved when you press Save.</DialogDescription>
              </DialogHeader>
              <DialogBody className="grid gap-4">
                <Field>
                  <FieldLabel>Display name</FieldLabel>
                  <Input defaultValue="Ada Lovelace" />
                </Field>
                <Field>
                  <FieldLabel>Bio</FieldLabel>
                  <Textarea defaultValue="Analyst, metaphysician." />
                </Field>
                {long
                  ? Array.from({ length: 14 }, (_, i) => (
                      <p key={i} className="text-sm text-muted-foreground">
                        {LOREM}
                      </p>
                    ))
                  : null}
              </DialogBody>
              <DialogFooter>
                <DialogClose className={btn({ variant: "outline" })}>Cancel</DialogClose>
                <DialogClose className={btn()}>Save</DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <Dialog>
            <DialogTrigger className={btn({ variant: "outline" })}>
              Long text (focus on dialog)
            </DialogTrigger>
            <DialogContent initialFocus="container" {...scope}>
              <DialogHeader>
                <DialogTitle>Terms of service</DialogTitle>
              </DialogHeader>
              <DialogBody>
                {Array.from({ length: 10 }, (_, i) => (
                  <p key={i} className="mb-3 text-sm">
                    {LOREM}
                  </p>
                ))}
              </DialogBody>
              <DialogFooter>
                <DialogClose className={btn()}>I agree</DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

type Rename = { name: string; notes: string };

function RenameForm({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { close } = useDialog();
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const form = useForm<Rename>({
    defaultValues: { name: "Quarterly report", notes: "" },
    onSubmit: async () => {
      await new Promise((resolve) =>
        window.setTimeout(resolve, BASE_LATENCY_MS + (slowNetwork ? SLOW_NETWORK_MS : 0)),
      );
      if (failNetwork)
        throw { formError: "Couldn’t save (simulated). Your changes are still here." };
      close();
    },
  });
  return (
    <Form form={form} className="contents">
      <DialogBody className="grid gap-4">
        <FormField name="name" validate={required("Enter a name.")}>
          <Field required>
            <FieldLabel>Name</FieldLabel>
            <Input />
            <FieldError />
          </Field>
        </FormField>
        <FormField name="notes">
          <Field>
            <FieldLabel>Notes</FieldLabel>
            <Textarea />
            <FieldDescription>
              Edit something, then press Esc: you’ll be asked first.
            </FieldDescription>
          </Field>
        </FormField>
        <FormMessage />
      </DialogBody>
      <DialogFooter>
        <DialogClose className={btn({ variant: "outline" })}>Cancel</DialogClose>
        <FormSubmitButton>Save</FormSubmitButton>
      </DialogFooter>
      <DirtyReporter onDirtyChange={onDirtyChange} />
    </Form>
  );
}

/** Reports the surrounding form's dirty state to the dialog (for onDismissAttempt). */
function DirtyReporter({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { isDirty } = useFormStatus();
  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);
  return null;
}

function FormDialogInner() {
  const confirm = useConfirm();
  const scope = usePortalScope();
  const [dirty, setDirty] = useState(false);
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) setDirty(false);
      }}
      onDismissAttempt={async () =>
        !dirty ||
        (await confirm({
          title: "Discard changes?",
          description: "You have unsaved edits in this dialog.",
          confirmLabel: "Discard",
          cancelLabel: "Keep editing",
          destructive: true,
        }))
      }
    >
      <DialogTrigger className={btn()}>Rename (form)</DialogTrigger>
      <DialogContent {...scope}>
        <DialogHeader>
          <DialogTitle>Rename document</DialogTitle>
          <DialogDescription>
            Save stays open while pending and on failure (Fail requests toggle).
          </DialogDescription>
        </DialogHeader>
        <RenameForm onDirtyChange={setDirty} />
      </DialogContent>
    </Dialog>
  );
}

export function DialogFormDemo() {
  return (
    <PreviewFrame
      title="Forms in dialogs"
      description="Motif useForm inside a dialog: submit keeps it open while pending, closes on success (useDialog().close()), shows the server error on failure. A dirty form asks before Esc / outside press / Cancel close it (onDismissAttempt + useConfirm). Slow network / Fail requests apply."
      previewClassName="block"
    >
      <ConfirmProvider>
        <FormDialogInner />
      </ConfirmProvider>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

function AsyncBody() {
  const request = useMockRequest(() => [
    "Invoice #1042 paid",
    "Invoice #1043 sent",
    "Card ending 4242 updated",
  ]);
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

export function DialogAsyncDemo() {
  const scope = usePortalScope();
  return (
    <PreviewFrame
      title="Async content"
      description="DialogBody status: skeleton rows while loading (aria-busy), an alert with Retry on error. Turn on Slow network / Fail requests in the header."
      previewClassName="block"
    >
      <Dialog>
        <DialogTrigger className={btn({ variant: "outline" })}>Recent activity</DialogTrigger>
        <DialogContent {...scope}>
          <DialogHeader>
            <DialogTitle>Recent activity</DialogTitle>
          </DialogHeader>
          <AsyncBody />
          <DialogFooter>
            <DialogClose className={btn()}>Close</DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const photos = Array.from({ length: 5 }, (_, i) => ({
  src: placeholderImage(i, 1200, 800, `Photo ${i + 1}`),
  alt: `Placeholder photo ${i + 1}`,
  caption: `Photo ${i + 1} of the gallery`,
}));

function SimpleContent({ title }: { title: string }) {
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{LOREM}</DialogDescription>
      </DialogHeader>
      <DialogBody>
        <Field>
          <FieldLabel>Comment</FieldLabel>
          <Input />
        </Field>
      </DialogBody>
      <DialogFooter>
        <DialogClose className={btn()}>Close</DialogClose>
      </DialogFooter>
    </>
  );
}

export function DialogVariantsDemo() {
  const scope = usePortalScope();
  const slide = variant("slide-up");
  const scale = variant("scale-from-trigger");
  const side = variant("side-panel");
  const lightbox = variant("lightbox");
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  return (
    <>
      <PreviewFrame title={slide.title} description={slide.description} meta={slide.file}>
        <Dialog>
          <DialogTrigger className={btn()}>Slide up</DialogTrigger>
          <SlideUpDialogContent {...scope}>
            <SimpleContent title="Slide-up dialog" />
          </SlideUpDialogContent>
        </Dialog>
      </PreviewFrame>
      <PreviewFrame title={scale.title} description={scale.description} meta={scale.file}>
        <div className="flex w-full flex-wrap justify-between gap-3">
          {["Left", "Middle", "Right"].map((label) => (
            <Dialog key={label}>
              <DialogTrigger className={btn({ variant: "outline" })}>From {label}</DialogTrigger>
              <ScaleDialogContent {...scope}>
                <SimpleContent title={`Scaled from “${label}”`} />
              </ScaleDialogContent>
            </Dialog>
          ))}
        </div>
      </PreviewFrame>
      <PreviewFrame title={side.title} description={side.description} meta={side.file}>
        <Dialog>
          <DialogTrigger className={btn()}>Open side panel</DialogTrigger>
          <SidePanelDialogContent {...scope}>
            <DialogHeader>
              <DialogTitle>Order #1042</DialogTitle>
              <DialogDescription>Placed 2 days ago</DialogDescription>
            </DialogHeader>
            <DialogBody className="grid gap-3">
              {Array.from({ length: 16 }, (_, i) => (
                <p key={i} className="text-sm text-muted-foreground">
                  {LOREM}
                </p>
              ))}
            </DialogBody>
            <DialogFooter>
              <DialogClose className={btn({ variant: "outline" })}>Close</DialogClose>
            </DialogFooter>
          </SidePanelDialogContent>
        </Dialog>
      </PreviewFrame>
      <PreviewFrame title={lightbox.title} description={lightbox.description} meta={lightbox.file}>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {photos.map((photo, i) => (
            <button
              key={photo.src}
              type="button"
              aria-label={`Open ${photo.alt}`}
              onClick={() => {
                setIndex(i);
                setOpen(true);
              }}
              className="overflow-hidden rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <img src={photo.src} alt="" className="aspect-[3/2] w-full object-cover" />
            </button>
          ))}
        </div>
        <LightboxDialog
          images={photos}
          index={index}
          onIndexChange={setIndex}
          open={open}
          onOpenChange={setOpen}
          className={scope.className}
        />
      </PreviewFrame>
    </>
  );
}
