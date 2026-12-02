import * as React from "react";
import { Plus, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import {
  FileTypeIcon,
  RejectionList,
  UploadProgress,
  isImageFile,
  splitFieldProps,
  useFileUploadField,
  useObjectUrl,
  type FileUploadController,
  type FileUploadFieldProps,
  type UploadItem,
} from "./file-upload";

export type GalleryFileUploadSlot = "grid" | "tile" | "add";

export type GalleryFileUploadProps<R = unknown> = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "ref" | "id" | "onFocus" | "onBlur" | "children"
> &
  FileUploadFieldProps<R> & {
    classNames?: SlotClassNames<GalleryFileUploadSlot>;
  };

const tileButton =
  "grid size-7 place-items-center rounded-full bg-background/90 text-foreground shadow-xs outline-none hover:bg-background focus-visible:ring-2 focus-visible:ring-ring";

function Tile({
  item,
  upload,
  className,
}: {
  item: UploadItem;
  upload: FileUploadController;
  className?: string;
}) {
  const url = useObjectUrl(isImageFile(item.file) ? item.file : null);
  const busy = item.status === "uploading" || item.status === "queued";
  const failed = item.status === "error" || item.status === "canceled";
  return (
    <li
      data-slot="gallery-file-upload-tile"
      data-state={item.status}
      className={cn(
        "relative aspect-square overflow-hidden rounded-lg border border-border bg-muted data-[state=error]:border-destructive/60",
        className,
      )}
    >
      {url ? (
        <img src={url} alt="" className="size-full object-cover" draggable={false} />
      ) : (
        <span className="grid size-full place-items-center text-muted-foreground">
          <FileTypeIcon file={item.file} className="size-8" />
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 truncate bg-background/80 px-2 py-1 text-xs text-foreground">
        {item.file.name}
      </span>
      <span className="absolute end-1.5 top-1.5 flex gap-1">
        {failed ? (
          <button
            type="button"
            className={tileButton}
            aria-label={upload.messages.retry(item.file.name)}
            onClick={() => upload.retry(item.id)}
          >
            <RotateCcw aria-hidden className="size-3.5" />
          </button>
        ) : null}
        <button
          type="button"
          className={tileButton}
          aria-label={
            busy ? upload.messages.cancel(item.file.name) : upload.messages.remove(item.file.name)
          }
          onClick={() => (busy ? upload.cancel(item.id) : upload.remove(item.id))}
        >
          <X aria-hidden className="size-3.5" />
        </button>
      </span>
      {busy ? (
        <span className="absolute inset-x-2 bottom-7">
          <UploadProgress
            value={item.progress}
            label={upload.messages.uploadingLabel(item.file.name)}
          />
        </span>
      ) : null}
      {item.status === "error" ? (
        <span className="absolute inset-x-0 top-0 truncate bg-destructive/90 py-1 ps-2 pe-14 text-xs text-destructive-foreground">
          {item.error ?? upload.messages.statusFailed}
        </span>
      ) : null}
    </li>
  );
}

/**
 * Image grid: square tiles with thumbnails (object URLs, revoked on remove / unmount), per-tile
 * progress, cancel / retry / remove, and an "add" tile that is the dropzone. Multiple by default.
 */
export function GalleryFileUpload<R = unknown>(props: GalleryFileUploadProps<R>) {
  const { field, rest } = splitFieldProps(props);
  const { classNames, className, ...rootProps } = rest;
  const f = useFileUploadField<R>({
    accept: "image/*",
    multiple: true,
    ...(field as FileUploadFieldProps<R>),
  });
  const { upload, drop } = f;
  const full = upload.maxFiles !== undefined && upload.items.length >= upload.maxFiles;

  return (
    <div
      {...rootProps}
      data-slot="gallery-file-upload"
      data-state={upload.status}
      data-disabled={dataAttr(f.disabled)}
      data-invalid={dataAttr(f.invalid)}
      onPaste={f.onPaste}
      className={cn("flex min-w-0 flex-col gap-3 [--file-upload-tile-size:7rem]", className)}
    >
      <ul
        data-slot="gallery-file-upload-grid"
        className={cn(
          "grid grid-cols-[repeat(auto-fill,minmax(var(--file-upload-tile-size),1fr))] gap-3",
          classNames?.grid,
        )}
      >
        {upload.items.map((item) => (
          <Tile key={item.id} item={item} upload={upload} className={classNames?.tile} />
        ))}
        <li className="contents">
          <label
            data-slot="gallery-file-upload-add"
            data-dragging={dataAttr(drop.dragging)}
            data-disabled={dataAttr(f.disabled || full)}
            {...drop.handlers}
            className={cn(
              "flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-input bg-background text-center text-xs font-medium text-muted-foreground",
              "transition-[border-color,background-color] duration-motion-fast hover:border-ring/60 hover:text-foreground",
              "has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-2 has-[input:focus-visible]:ring-offset-background",
              "data-dragging:border-primary data-dragging:bg-primary/5",
              "data-disabled:cursor-not-allowed data-disabled:opacity-50",
              f.invalid && "border-destructive",
              classNames?.add,
            )}
          >
            <input {...f.inputProps} disabled={f.disabled || full} />
            <Plus aria-hidden className="size-5" />
            <span>{drop.dragging ? upload.messages.dropzoneActive : "Add images"}</span>
          </label>
        </li>
      </ul>
      {f.hidden}
      <RejectionList upload={upload} />
      {f.live}
    </div>
  );
}
