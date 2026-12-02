import * as React from "react";
import { CircleCheck, CircleX, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import {
  FileTypeIcon,
  ItemActions,
  RejectionList,
  UploadProgress,
  describeLimits,
  formatBytes,
  splitFieldProps,
  useFileUploadField,
  type FileUploadFieldProps,
} from "./file-upload";

export type DocumentFileUploadSlot = "dropzone" | "list" | "row";

export type DocumentFileUploadProps<R = unknown> = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "ref" | "id" | "onFocus" | "onBlur" | "children"
> &
  FileUploadFieldProps<R> & {
    classNames?: SlotClassNames<DocumentFileUploadSlot>;
  };

/**
 * A slim dropzone over a document list: type icon, name, size, per-file progress with percent,
 * status, cancel / retry / remove. Multiple by default; parallelism from `concurrency`.
 */
export function DocumentFileUpload<R = unknown>(props: DocumentFileUploadProps<R>) {
  const { field, rest } = splitFieldProps(props);
  const { classNames, className, ...rootProps } = rest;
  const f = useFileUploadField<R>({ multiple: true, ...(field as FileUploadFieldProps<R>) });
  const { upload, drop } = f;
  const limits = describeLimits(upload, upload.locale);

  return (
    <div
      {...rootProps}
      data-slot="document-file-upload"
      data-state={upload.status}
      data-disabled={dataAttr(f.disabled)}
      data-invalid={dataAttr(f.invalid)}
      onPaste={f.onPaste}
      className={cn("flex w-full min-w-0 flex-col gap-3", className)}
    >
      <label
        data-slot="document-file-upload-dropzone"
        data-dragging={dataAttr(drop.dragging)}
        data-disabled={dataAttr(f.disabled)}
        {...drop.handlers}
        className={cn(
          "flex min-w-0 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-input bg-background px-4 py-3 text-sm",
          "transition-[border-color,background-color] duration-motion-fast hover:border-ring/60",
          "has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-2 has-[input:focus-visible]:ring-offset-background",
          "data-dragging:border-primary data-dragging:bg-primary/5",
          "data-disabled:cursor-not-allowed data-disabled:opacity-50",
          f.invalid && "border-destructive",
          classNames?.dropzone,
        )}
      >
        <input {...f.inputProps} />
        <Upload aria-hidden className="size-5 shrink-0 text-muted-foreground" />
        <span className="min-w-0">
          <span className="block font-medium text-foreground">
            {drop.dragging ? upload.messages.dropzoneActive : upload.messages.dropzone}
          </span>
          {limits ? (
            <span className="block truncate text-xs text-muted-foreground">{limits}</span>
          ) : null}
        </span>
      </label>
      {f.hidden}
      <RejectionList upload={upload} />
      {upload.items.length > 0 ? (
        <ul
          data-slot="document-file-upload-list"
          className={cn("divide-y divide-border rounded-lg border border-border", classNames?.list)}
        >
          {upload.items.map((item) => (
            <li
              key={item.id}
              data-slot="document-file-upload-row"
              data-state={item.status}
              className={cn("flex items-center gap-3 px-3 py-2.5", classNames?.row)}
            >
              <FileTypeIcon file={item.file} className="text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <p
                    className="truncate text-sm font-medium text-foreground"
                    title={item.file.name}
                  >
                    {item.file.name}
                  </p>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatBytes(item.file.size, upload.locale)}
                  </span>
                </div>
                {item.status === "uploading" ? (
                  <div className="mt-1.5 flex items-center gap-2">
                    <UploadProgress
                      value={item.progress}
                      label={upload.messages.uploadingLabel(item.file.name)}
                    />
                    <span className="w-9 shrink-0 text-end text-xs text-muted-foreground tabular-nums">
                      {Math.round(item.progress)}%
                    </span>
                  </div>
                ) : (
                  <p
                    className={cn(
                      "mt-0.5 flex items-center gap-1 text-xs text-muted-foreground",
                      item.status === "error" && "text-destructive",
                    )}
                  >
                    {item.status === "error" ? <CircleX aria-hidden className="size-3.5" /> : null}
                    {item.status === "success" ? (
                      <CircleCheck aria-hidden className="size-3.5 text-success" />
                    ) : null}
                    {item.status === "queued"
                      ? upload.messages.statusQueued
                      : item.status === "success"
                        ? upload.messages.statusUploaded
                        : item.status === "canceled"
                          ? upload.messages.statusCanceled
                          : item.status === "error"
                            ? (item.error ?? upload.messages.statusFailed)
                            : null}
                  </p>
                )}
              </div>
              <ItemActions item={item} upload={upload} />
            </li>
          ))}
        </ul>
      ) : null}
      {f.live}
    </div>
  );
}
