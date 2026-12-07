import { useCallback, useRef, useState } from "react";
import {
  AvatarFileUpload,
  CompactFileUpload,
  DocumentFileUpload,
  FileUpload,
  GalleryFileUpload,
  fileUploadMeta,
  type FileRejection,
  type Uploader,
} from "@/registry/ui/file-upload";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/registry/ui/field";
import { toast } from "@/registry/ui/toast";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { SLOW_NETWORK_MS } from "@/playground/lib/mock";

function variant(name: string): RegistryVariant {
  const found = fileUploadMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`file-upload meta has no variant "${name}"`);
  return found;
}

const MB = 1024 * 1024;

/**
 * A fake upload: random progress ticks, honours the header's Slow network (slower ticks) and
 * Fail requests (fails around 40–70%), and rejects with an AbortError when cancelled.
 */
function useMockUploader(): Uploader<{ id: string }> {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  return useCallback(
    (file, { signal, onProgress }) =>
      new Promise((resolve, reject) => {
        let progress = 0;
        const failAt = 40 + Math.random() * 30;
        const tick = 150 + (slowNetwork ? SLOW_NETWORK_MS / 5 : 0);
        const timer = window.setInterval(() => {
          progress += 4 + Math.random() * 14;
          if (failNetwork && progress >= failAt) {
            window.clearInterval(timer);
            reject(new Error("Upload failed (simulated)"));
            return;
          }
          onProgress(Math.min(progress, 100));
          if (progress >= 100) {
            window.clearInterval(timer);
            resolve({ id: `file_${file.name.replace(/\W+/g, "_")}` });
          }
        }, tick);
        signal.addEventListener(
          "abort",
          () => {
            window.clearInterval(timer);
            reject(new DOMException("Aborted", "AbortError"));
          },
          { once: true },
        );
      }),
    [slowNetwork, failNetwork],
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function FileUploadDemo() {
  const meta = variant("default");
  const [multiple, setMultiple] = useState(true);
  const [paste, setPaste] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [last, setLast] = useState<FileRejection[]>([]);
  const [submitted, setSubmitted] = useState<string>("");
  return (
    <>
      <PreviewFrame
        title={meta.title}
        description={meta.description}
        meta={meta.file}
        previewClassName="block"
        controls={
          <>
            <ToggleSwitch label="multiple" checked={multiple} onChange={setMultiple} />
            <ToggleSwitch label="paste images" checked={paste} onChange={setPaste} />
            <ToggleSwitch label="disabled" checked={disabled} onChange={setDisabled} />
          </>
        }
        customize={
          <FileUpload
            name="custom"
            className="[--file-upload-padding:0.75rem]"
            classNames={{ dropzone: "rounded-none border-solid" }}
            hint="Compact padding"
          />
        }
        customizeLabel="[--file-upload-padding:0.75rem] + classNames.dropzone"
      >
        <div className="grid w-full max-w-xl gap-6">
          <RenderProbe label="renders">
            <Field>
              <FieldLabel>Attachments</FieldLabel>
              <FileUpload
                multiple={multiple}
                pasteImages={paste}
                disabled={disabled}
                maxSize={5 * MB}
                maxFiles={4}
                accept="image/*,.pdf"
                onReject={setLast}
              />
              <FieldDescription>
                Images and PDFs up to 5 MB, 4 files. Rejections: {last.length}.
              </FieldDescription>
            </Field>
          </RenderProbe>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field required error="Attach at least one file.">
              <FieldLabel>Invalid</FieldLabel>
              <FileUpload name="invalid" />
              <FieldError />
            </Field>
            <Field>
              <FieldLabel>Disabled</FieldLabel>
              <FileUpload disabled />
            </Field>
          </div>
          <form
            className="grid gap-3 rounded-lg border border-border p-4"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              setSubmitted(
                (data.getAll("plain") as File[]).map((f) => `${f.name} (${f.size} B)`).join(", ") ||
                  "no files",
              );
            }}
          >
            <p className="text-sm font-medium">Plain {"<form>"} (no uploader): FormData</p>
            <FileUpload name="plain" multiple hint="Selected files are submitted natively." />
            <button
              type="submit"
              className="w-fit rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
            >
              Submit
            </button>
            <p aria-live="polite" className="text-xs text-muted-foreground">
              FormData: {submitted || "—"}
            </p>
          </form>
        </div>
      </PreviewFrame>
      <KeyboardMap
        title="File upload"
        source="https://developer.mozilla.org/en-US/docs/Web/HTML/Element/input/file"
        bindings={[
          {
            keys: ["Tab"],
            action: "Focuses the dropzone (ring on the zone); then each row's buttons",
          },
          { keys: ["Enter", "Space"], action: "Opens the file picker" },
          { keys: ["Enter", "Space"], action: "On a remove / cancel / retry button: activates it" },
        ]}
      />
    </>
  );
}

export function UploaderDemo() {
  const meta = variant("default");
  const mockUploader = useMockUploader();
  const [uploading, setUploading] = useState(false);
  // Playground only: report failures per file and a summary when the queue drains (toasts are
  // not a dependency of FileUpload itself).
  const completed = useRef(0);
  const uploader = useCallback<Uploader<{ id: string }>>(
    (file, context) =>
      mockUploader(file, context).then(
        (result) => {
          completed.current += 1;
          return result;
        },
        (error: unknown) => {
          if (!(error instanceof DOMException && error.name === "AbortError")) {
            toast.error(`Couldn't upload ${file.name}`, {
              id: `upload-${file.name}`,
              description: "Use Retry next to the file to try again.",
            });
          }
          throw error;
        },
      ),
    [mockUploader],
  );
  const onUploadingChange = (next: boolean) => {
    setUploading(next);
    if (next || completed.current === 0) return;
    const count = completed.current;
    completed.current = 0;
    toast.success(count === 1 ? "1 file uploaded" : `${count} files uploaded`, { id: "upload-batch" });
  };
  const [result, setResult] = useState("");
  return (
    <PreviewFrame
      title="Uploader queue"
      description="uploader(file, { signal, onProgress }): 2 at a time, per-file progress, cancel (AbortController), retry, and a native validity message that blocks submit while uploading. Use the header's Slow network and Fail requests toggles."
      meta={meta.file}
      previewClassName="block"
    >
      <form
        className="grid w-full max-w-xl gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setResult(new FormData(event.currentTarget).getAll("assets").join(", ") || "none");
        }}
      >
        <Field>
          <FieldLabel>Assets</FieldLabel>
          <FileUpload
            name="assets"
            multiple
            concurrency={2}
            uploader={uploader}
            onUploadingChange={onUploadingChange}
            hint="Try 5+ files, cancel one, then turn on Fail requests and retry."
          />
        </Field>
        <button
          type="submit"
          className="w-fit rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
        >
          {uploading ? "Submit (blocked while uploading)" : "Submit"}
        </button>
        <p aria-live="polite" className="text-xs text-muted-foreground">
          Submitted result ids: {result || "—"}
        </p>
      </form>
    </PreviewFrame>
  );
}

export function FileUploadVariantsDemo() {
  const uploader = useMockUploader();
  const compact = variant("compact");
  const avatar = variant("avatar");
  const gallery = variant("gallery");
  const documents = variant("document");
  const [hasAvatar, setHasAvatar] = useState(true);
  return (
    <div className="grid gap-8">
      <PreviewFrame
        title={compact.title}
        description={compact.description}
        meta={compact.file}
        previewClassName="block"
        customize={
          <CompactFileUpload className="[--file-upload-compact-height:3rem]">
            Taller
          </CompactFileUpload>
        }
        customizeLabel="[--file-upload-compact-height:3rem]"
      >
        <div className="grid gap-4">
          <CompactFileUpload maxSize={2 * MB}>Attach files</CompactFileUpload>
          <CompactFileUpload uploader={uploader} multiple>
            Attach (uploads)
          </CompactFileUpload>
          <CompactFileUpload disabled>Disabled</CompactFileUpload>
        </div>
      </PreviewFrame>
      <PreviewFrame
        title={avatar.title}
        description={avatar.description}
        meta={avatar.file}
        previewClassName="block"
        customize={<AvatarFileUpload className="[--file-upload-avatar-size:4rem]" />}
        customizeLabel="[--file-upload-avatar-size:4rem]"
      >
        <div className="grid gap-6">
          <AvatarFileUpload
            src={
              hasAvatar
                ? "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Crect width='10' height='10' fill='%238b7cf6'/%3E%3C/svg%3E"
                : undefined
            }
            alt="Current avatar"
            onRemoveCurrent={() => setHasAvatar(false)}
            maxSize={2 * MB}
          />
          <AvatarFileUpload uploader={uploader} />
        </div>
      </PreviewFrame>
      <PreviewFrame
        title={gallery.title}
        description={gallery.description}
        meta={gallery.file}
        previewClassName="block"
        customize={<GalleryFileUpload className="[--file-upload-tile-size:5rem]" />}
        customizeLabel="[--file-upload-tile-size:5rem]"
      >
        <GalleryFileUpload uploader={uploader} maxFiles={8} maxSize={5 * MB} />
      </PreviewFrame>
      <PreviewFrame
        title={documents.title}
        description={documents.description}
        meta={documents.file}
        previewClassName="block"
      >
        <DocumentFileUpload
          uploader={uploader}
          concurrency={2}
          accept=".pdf,.doc,.docx,.txt,text/*"
          maxSize={10 * MB}
        />
      </PreviewFrame>
    </div>
  );
}
