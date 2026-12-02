import * as React from "react";
import { Camera, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import {
  RejectionList,
  UploadProgress,
  splitFieldProps,
  useFileUploadField,
  useObjectUrl,
  type FileUploadFieldProps,
} from "./file-upload";

export type AvatarFileUploadSlot = "preview" | "overlay" | "text" | "remove";

export type AvatarFileUploadProps<R = unknown> = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "ref" | "id" | "onFocus" | "onBlur" | "children"
> &
  FileUploadFieldProps<R> & {
    /** The current avatar (shown until a new file is picked). */
    src?: string;
    /** Alt text for the current avatar (decorative when empty). */
    alt?: string;
    /** Called when the user removes the current avatar (`src`) while nothing new is selected. */
    onRemoveCurrent?: () => void;
    classNames?: SlotClassNames<AvatarFileUploadSlot>;
  };

/**
 * Circular avatar picker: shows the current image or the new selection, "Replace" swaps it
 * (single file, no cropping), "Remove" clears it. Images only by default (`accept="image/*"`).
 * The camera overlay shows on hover and keyboard focus, and is always visible on touch.
 */
export function AvatarFileUpload<R = unknown>(props: AvatarFileUploadProps<R>) {
  const { field, rest } = splitFieldProps(props);
  const { src, alt = "", onRemoveCurrent, classNames, className, ...rootProps } = rest;
  const f = useFileUploadField<R>({
    accept: "image/*",
    multiple: false,
    ...(field as FileUploadFieldProps<R>),
  });
  const { upload, drop } = f;
  const item = upload.items[0];
  const previewUrl = useObjectUrl(item?.file ?? null);
  const shown = previewUrl ?? src;
  const hasImage = Boolean(shown);
  const busy = item?.status === "uploading" || item?.status === "queued";

  return (
    <div
      {...rootProps}
      data-slot="avatar-file-upload"
      data-state={upload.status}
      data-disabled={dataAttr(f.disabled)}
      data-invalid={dataAttr(f.invalid)}
      onPaste={f.onPaste}
      className={cn("flex min-w-0 items-center gap-4 [--file-upload-avatar-size:6rem]", className)}
    >
      <label
        data-slot="avatar-file-upload-label"
        data-dragging={dataAttr(drop.dragging)}
        data-disabled={dataAttr(f.disabled)}
        {...drop.handlers}
        className="group/avatar flex cursor-pointer items-center gap-4 data-disabled:cursor-not-allowed data-disabled:opacity-50"
      >
        <input {...f.inputProps} />
        <span
          data-slot="avatar-file-upload-preview"
          className={cn(
            "relative grid size-(--file-upload-avatar-size) shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-muted text-muted-foreground",
            "group-data-dragging/avatar:border-primary group-data-dragging/avatar:ring-2 group-data-dragging/avatar:ring-primary",
            "peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background",
            f.invalid && "border-destructive",
            classNames?.preview,
          )}
        >
          {shown ? (
            <img
              src={shown}
              alt={previewUrl ? "" : alt}
              className="size-full object-cover"
              draggable={false}
            />
          ) : (
            <User aria-hidden className="size-1/2" />
          )}
          <span
            data-slot="avatar-file-upload-overlay"
            aria-hidden
            className={cn(
              "absolute inset-0 grid place-items-center bg-foreground/50 text-background opacity-0 transition-opacity duration-motion-fast",
              "group-hover/avatar:opacity-100 group-has-[input:focus-visible]/avatar:opacity-100 [@media(hover:none)]:opacity-100",
              classNames?.overlay,
            )}
          >
            <Camera className="size-1/4" />
          </span>
        </span>
        <span
          data-slot="avatar-file-upload-text"
          className={cn("text-sm font-medium text-foreground", classNames?.text)}
        >
          {hasImage ? upload.messages.replace : upload.messages.browse}
        </span>
      </label>
      {f.hidden}
      <div className="flex min-w-0 flex-col gap-1.5">
        {busy && item ? (
          <UploadProgress
            value={item.progress}
            label={upload.messages.uploadingLabel(item.file.name)}
            className="w-32"
          />
        ) : null}
        {item?.status === "error" ? (
          <button
            type="button"
            className="text-start text-xs text-destructive underline-offset-2 hover:underline focus-visible:underline"
            onClick={() => upload.retry(item.id)}
          >
            {item.error ?? upload.messages.statusFailed} · {upload.messages.retry(item.file.name)}
          </button>
        ) : null}
        {(item || (src && onRemoveCurrent)) && !busy ? (
          <button
            type="button"
            disabled={f.disabled}
            aria-label={upload.messages.remove(item?.file.name ?? (alt || "avatar"))}
            onClick={() => (item ? upload.remove(item.id) : onRemoveCurrent?.())}
            className={cn(
              "w-fit rounded-sm text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
              classNames?.remove,
            )}
          >
            Remove
          </button>
        ) : null}
        <RejectionList upload={upload} />
      </div>
      {f.live}
    </div>
  );
}
