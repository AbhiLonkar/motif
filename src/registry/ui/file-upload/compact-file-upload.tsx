import * as React from "react";
import { Paperclip, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import {
  FileTypeIcon,
  RejectionList,
  formatBytes,
  splitFieldProps,
  useFileUploadField,
  type FileUploadFieldProps,
} from "./file-upload";

export type CompactFileUploadSlot = "button" | "chips" | "chip";

export type CompactFileUploadProps<R = unknown> = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "ref" | "id" | "onFocus" | "onBlur" | "children"
> &
  FileUploadFieldProps<R> & {
    /** Button text. Default "Attach files". */
    children?: React.ReactNode;
    /** Replace the paperclip. */
    icon?: React.ReactNode;
    classNames?: SlotClassNames<CompactFileUploadSlot>;
  };

/**
 * A button-only picker (no dropzone) with removable file chips: for comment boxes, chat and
 * toolbars. The button is a `<label>` around the real file input, so Space / Enter and Field
 * labels work natively. Files can still be dropped on the button.
 */
export function CompactFileUpload<R = unknown>(props: CompactFileUploadProps<R>) {
  const { field, rest } = splitFieldProps(props);
  const { children, icon, classNames, className, ...rootProps } = rest;
  const f = useFileUploadField<R>({ multiple: true, ...(field as FileUploadFieldProps<R>) });
  const { upload, drop } = f;

  return (
    <div
      {...rootProps}
      data-slot="compact-file-upload"
      data-state={upload.status}
      data-disabled={dataAttr(f.disabled)}
      data-invalid={dataAttr(f.invalid)}
      onPaste={f.onPaste}
      className={cn(
        "flex min-w-0 flex-col items-start gap-2 [--file-upload-compact-height:2.25rem]",
        className,
      )}
    >
      <label
        data-slot="compact-file-upload-button"
        data-dragging={dataAttr(drop.dragging)}
        data-disabled={dataAttr(f.disabled)}
        {...drop.handlers}
        className={cn(
          "inline-flex h-(--file-upload-compact-height) max-w-full cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground shadow-xs",
          "transition-[border-color,background-color] duration-motion-fast ease-motion-out hover:bg-muted",
          "has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-2 has-[input:focus-visible]:ring-offset-background",
          "data-dragging:border-primary data-dragging:bg-primary/5",
          "data-disabled:cursor-not-allowed data-disabled:opacity-50",
          f.invalid && "border-destructive",
          classNames?.button,
        )}
      >
        <input {...f.inputProps} />
        {icon ?? <Paperclip aria-hidden className="size-4 shrink-0" />}
        <span className="truncate">{children ?? "Attach files"}</span>
      </label>
      {f.hidden}
      <RejectionList upload={upload} className="w-full" />
      {upload.items.length > 0 ? (
        <ul
          data-slot="compact-file-upload-chips"
          className={cn("flex max-w-full flex-wrap gap-1.5", classNames?.chips)}
        >
          {upload.items.map((item) => {
            const busy = item.status === "uploading" || item.status === "queued";
            return (
              <li
                key={item.id}
                data-slot="compact-file-upload-chip"
                data-state={item.status}
                className={cn(
                  "flex max-w-full items-center gap-1.5 rounded-full border border-border bg-muted/50 py-0.5 ps-2 pe-0.5 text-xs text-foreground data-[state=error]:border-destructive/50",
                  classNames?.chip,
                )}
              >
                <FileTypeIcon file={item.file} className="size-3.5" />
                <span className="max-w-40 truncate" title={item.file.name}>
                  {item.file.name}
                </span>
                <span className="text-muted-foreground">
                  {item.status === "uploading"
                    ? `${Math.round(item.progress)}%`
                    : item.status === "error"
                      ? upload.messages.statusFailed
                      : formatBytes(item.file.size, upload.locale)}
                </span>
                <button
                  type="button"
                  aria-label={
                    busy
                      ? upload.messages.cancel(item.file.name)
                      : upload.messages.remove(item.file.name)
                  }
                  disabled={f.disabled && !busy}
                  onClick={() => (busy ? upload.cancel(item.id) : upload.remove(item.id))}
                  className="grid size-5 place-items-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X aria-hidden className="size-3" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      {f.live}
    </div>
  );
}
