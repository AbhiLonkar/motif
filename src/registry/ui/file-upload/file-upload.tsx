import * as React from "react";
import {
  CircleCheck,
  CircleX,
  File as FileIcon,
  FileArchive,
  FileMusic,
  FileText,
  FileVideoCamera,
  Image as ImageIcon,
  RotateCcw,
  Trash,
  Upload,
  X,
} from "lucide-react";
import { useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { dataAttr, type SlotClassNames } from "@/lib/compose";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { joinIds, useFieldControl, type FieldControlProps } from "@/lib/use-field";

export { dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

export type UploadStatus = "idle" | "queued" | "uploading" | "success" | "error" | "canceled";

/** One file in the list. Without an `uploader` every item stays "idle". */
export interface UploadItem<R = unknown> {
  /** Unique within the list (derived from name + size + lastModified, which dedupe guarantees). */
  id: string;
  file: File;
  status: UploadStatus;
  /** 0–100. */
  progress: number;
  error?: string;
  /** Whatever the uploader resolved with. */
  result?: R;
}

export type RejectionCode = "invalid-type" | "too-large" | "too-small" | "too-many" | "duplicate";

export interface FileRejection {
  file: File;
  code: RejectionCode;
  message: string;
}

export interface UploaderContext {
  /** Aborted when the user cancels or removes the file, or the component unmounts. */
  signal: AbortSignal;
  /** Report progress as a percentage (0–100). */
  onProgress: (percent: number) => void;
}

/** Upload one file. Reject (or throw) to fail; honour `signal` to stop early. */
export type Uploader<R = unknown> = (file: File, context: UploaderContext) => Promise<R>;

export type FileUploadStatus = "idle" | "uploading" | "success" | "error";

/** Every user-facing string, so apps can translate or reword them (`messages` prop). */
export interface FileUploadMessages {
  invalidType: (name: string, accept: string) => string;
  tooLarge: (name: string, max: string) => string;
  tooSmall: (name: string, min: string) => string;
  tooMany: (name: string, max: number) => string;
  duplicate: (name: string) => string;
  /** Native validity message when `required` and nothing is selected / uploaded. */
  required: string;
  /** Native validity message while uploads run and `blockSubmit` is on. */
  uploading: string;
  added: (count: number) => string;
  removed: (name: string) => string;
  failed: (name: string) => string;
  uploaded: (name: string) => string;
  canceled: (name: string) => string;
  remove: (name: string) => string;
  cancel: (name: string) => string;
  retry: (name: string) => string;
  uploadingLabel: (name: string) => string;
  statusQueued: string;
  statusUploaded: string;
  statusCanceled: string;
  statusFailed: string;
  dropzone: string;
  dropzoneActive: string;
  rejectedTitle: string;
  browse: string;
  replace: string;
}

export const defaultMessages: FileUploadMessages = {
  invalidType: (name, accept) => `${name} isn't an accepted file type (${accept}).`,
  tooLarge: (name, max) => `${name} is larger than ${max}.`,
  tooSmall: (name, min) => `${name} is smaller than ${min}.`,
  tooMany: (name, max) =>
    `${name} was not added: you can add up to ${max} file${max === 1 ? "" : "s"}.`,
  duplicate: (name) => `${name} was already added.`,
  required: "Select a file.",
  uploading: "Wait for uploads to finish.",
  added: (count) => `${count} file${count === 1 ? "" : "s"} added.`,
  removed: (name) => `${name} removed.`,
  failed: (name) => `${name} failed to upload.`,
  uploaded: (name) => `${name} uploaded.`,
  canceled: (name) => `Upload of ${name} canceled.`,
  remove: (name) => `Remove ${name}`,
  cancel: (name) => `Cancel upload of ${name}`,
  retry: (name) => `Retry upload of ${name}`,
  uploadingLabel: (name) => `Uploading ${name}`,
  statusQueued: "Waiting…",
  statusUploaded: "Uploaded",
  statusCanceled: "Canceled",
  statusFailed: "Upload failed",
  dropzone: "Drag files here, or click to browse",
  dropzoneActive: "Drop to add files",
  rejectedTitle: "Some files were not added",
  browse: "Choose file",
  replace: "Replace",
};

/* -------------------------------------------------------------------------------------------------
 * Pure helpers
 * -----------------------------------------------------------------------------------------------*/

const UNITS = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte"] as const;
const SHORT = ["B", "KB", "MB", "GB", "TB"] as const;

/** "5 MB" using Intl unit formatting (1 KB = 1024 B). Non-finite or negative → "0 B". */
export function formatBytes(bytes: number, locale?: string): string {
  const value = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  const index = value < 1024 ? 0 : Math.min(UNITS.length - 1, Math.floor(Math.log2(value) / 10));
  const scaled = value / 1024 ** index;
  const unit = UNITS[index] ?? "byte";
  try {
    return new Intl.NumberFormat(locale, {
      style: "unit",
      unit,
      unitDisplay: "short",
      maximumFractionDigits: index === 0 ? 0 : 1,
    }).format(scaled);
  } catch {
    return `${Math.round(scaled * 10) / 10} ${SHORT[index] ?? "B"}`;
  }
}

/** Split an `accept` string ("image/*, .pdf") into lower-case tokens. */
export function parseAccept(accept: string | undefined): string[] {
  if (!accept) return [];
  return accept
    .split(",")
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
}

/** Does `file` satisfy the `accept` tokens (MIME, `type/*` wildcards, `.ext`)? Empty = anything. */
export function matchesAccept(file: Pick<File, "name" | "type">, accept: string | undefined) {
  const tokens = parseAccept(accept);
  if (tokens.length === 0) return true;
  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return tokens.some((token) => {
    if (token.startsWith(".")) return name.endsWith(token);
    if (token.endsWith("/*")) return type.startsWith(token.slice(0, -1));
    return type === token;
  });
}

/** Identity used for dedupe and item ids. */
export function fileKey(file: Pick<File, "name" | "size" | "lastModified">) {
  return `${file.name}:${file.size}:${file.lastModified}`;
}

export interface ValidateOptions {
  existing?: readonly File[];
  accept?: string;
  maxSize?: number;
  minSize?: number;
  maxFiles?: number;
  /** Single mode replaces the current file, so only the first candidate is considered. */
  multiple?: boolean;
  messages?: FileUploadMessages;
  locale?: string;
}

const positive = (n: number | undefined) =>
  typeof n === "number" && Number.isFinite(n) && n > 0 ? n : undefined;

/**
 * Split candidates into accepted and rejected (with a message each): type, size, duplicates,
 * count. Invalid numeric limits (NaN, ≤ 0) are ignored.
 */
export function validateFiles(
  candidates: readonly File[],
  {
    existing = [],
    accept,
    maxSize,
    minSize,
    maxFiles,
    multiple = false,
    messages = defaultMessages,
    locale,
  }: ValidateOptions = {},
) {
  const max = positive(maxSize);
  const min = positive(minSize);
  const limit = positive(maxFiles) !== undefined ? Math.floor(positive(maxFiles) ?? 1) : undefined;
  const base = multiple ? existing : [];
  const seen = new Set(base.map(fileKey));
  const accepted: File[] = [];
  const rejected: FileRejection[] = [];
  const reject = (file: File, code: RejectionCode, message: string) =>
    rejected.push({ file, code, message });

  for (const file of candidates) {
    if (!multiple && accepted.length >= 1) {
      reject(file, "too-many", messages.tooMany(file.name, 1));
    } else if (seen.has(fileKey(file))) {
      reject(file, "duplicate", messages.duplicate(file.name));
    } else if (!matchesAccept(file, accept)) {
      reject(file, "invalid-type", messages.invalidType(file.name, parseAccept(accept).join(", ")));
    } else if (max !== undefined && file.size > max) {
      reject(file, "too-large", messages.tooLarge(file.name, formatBytes(max, locale)));
    } else if (min !== undefined && file.size < min) {
      reject(file, "too-small", messages.tooSmall(file.name, formatBytes(min, locale)));
    } else if (multiple && limit !== undefined && base.length + accepted.length >= limit) {
      reject(file, "too-many", messages.tooMany(file.name, limit));
    } else {
      seen.add(fileKey(file));
      accepted.push(file);
    }
  }
  return { accepted, rejected };
}

export function clampPercent(value: number) {
  return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0;
}

/** Overall status of a list: uploading wins, then error, then success. */
export function getOverallStatus(items: readonly UploadItem[]): FileUploadStatus {
  if (items.some((i) => i.status === "uploading" || i.status === "queued")) return "uploading";
  if (items.some((i) => i.status === "error")) return "error";
  if (items.length > 0 && items.every((i) => i.status === "success")) return "success";
  return "idle";
}

function toItem<R>(file: File, status: UploadStatus): UploadItem<R> {
  return { id: fileKey(file), file, status, progress: status === "success" ? 100 : 0 };
}

function sameFiles(a: readonly UploadItem[], b: readonly UploadItem[]) {
  return a.length === b.length && a.every((item, i) => item.file === b[i]?.file);
}

/** Put `files` into a real `<input type=file>` (DataTransfer), so native form submit has them. */
export function writeInputFiles(input: HTMLInputElement | null, files: readonly File[]) {
  if (!input) return;
  try {
    const transfer = new DataTransfer();
    for (const file of files) transfer.items.add(file);
    input.files = transfer.files;
  } catch {
    // DataTransfer constructor / files assignment unsupported: the picked files stay as they are.
  }
}

/** Default hidden-input value for an uploaded item: string / number result, `.id`, `.url`, else the name. */
export function defaultResultValue(item: UploadItem): string {
  const result = item.result;
  if (typeof result === "string" || typeof result === "number") return String(result);
  if (typeof result === "object" && result !== null) {
    const { id, url } = result as { id?: unknown; url?: unknown };
    if (typeof id === "string" || typeof id === "number") return String(id);
    if (typeof url === "string") return url;
  }
  return item.file.name;
}

/* -------------------------------------------------------------------------------------------------
 * useObjectUrl
 * -----------------------------------------------------------------------------------------------*/

/**
 * An object URL for a Blob, revoked when the blob changes or the component unmounts (no memory
 * leaks). `undefined` until created or when `blob` is empty.
 */
export function useObjectUrl(blob: Blob | null | undefined) {
  const [url, setUrl] = React.useState<string | undefined>(undefined);
  React.useEffect(() => {
    let created: string | undefined;
    if (blob) {
      try {
        created = URL.createObjectURL(blob);
      } catch {
        created = undefined;
      }
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(created);
    return () => {
      if (created) URL.revokeObjectURL(created);
    };
  }, [blob]);
  return url;
}

/* -------------------------------------------------------------------------------------------------
 * useFileUpload: selection, validation, upload queue
 * -----------------------------------------------------------------------------------------------*/

export interface UseFileUploadOptions<R = unknown> {
  /** MIME types, `type/*` wildcards and `.ext`, comma separated (like the native attribute). */
  accept?: string;
  /** Bytes. */
  maxSize?: number;
  minSize?: number;
  /** Only with `multiple`. */
  maxFiles?: number;
  /** Default false: a new file replaces the current one. */
  multiple?: boolean;
  disabled?: boolean;
  /** Upload each accepted file. Without it the files go into the native `<input type=file>`. */
  uploader?: Uploader<R>;
  /** Parallel uploads. Default 3. */
  concurrency?: number;
  /** Controlled files (no uploader). */
  value?: File[];
  defaultValue?: File[];
  onValueChange?: (files: File[]) => void;
  /** Controlled upload items (with an uploader). */
  items?: UploadItem<R>[];
  defaultItems?: UploadItem<R>[];
  onItemsChange?: (items: UploadItem<R>[]) => void;
  onReject?: (rejections: FileRejection[]) => void;
  /** Fires when the "any upload running" flag changes (use it to block your own submit button). */
  onUploadingChange?: (uploading: boolean) => void;
  messages?: Partial<FileUploadMessages>;
  /** Locale for size formatting. Default: the runtime's. */
  locale?: string;
}

/**
 * The state machine behind every file-upload component: validation, dedupe, the item list
 * (controlled or not), the upload queue (concurrency, cancel, retry, abort on unmount) and the
 * polite announcement text. Components render it; `useFileUploadField` adds the DOM wiring.
 */
export function useFileUpload<R = unknown>({
  accept,
  maxSize,
  minSize,
  maxFiles,
  multiple = false,
  disabled = false,
  uploader,
  concurrency = 3,
  value,
  defaultValue,
  onValueChange,
  items: itemsProp,
  defaultItems,
  onItemsChange,
  onReject,
  onUploadingChange,
  messages: messagesProp,
  locale,
}: UseFileUploadOptions<R> = {}) {
  const messages = { ...defaultMessages, ...messagesProp };
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const mounted = React.useRef(false);
  const controllers = React.useRef(new Map<string, AbortController>());

  const valueItems = React.useMemo(
    () => (value ? value.map((file) => toItem<R>(file, "idle")) : undefined),
    [value],
  );
  const controlled = itemsProp ?? valueItems;
  const [internal, setInternal] = React.useState<UploadItem<R>[]>(
    () => defaultItems ?? defaultValue?.map((file) => toItem<R>(file, "idle")) ?? [],
  );
  const items = controlled ?? internal;
  const [rejections, setRejections] = React.useState<FileRejection[]>([]);
  const [announcement, setAnnouncement] = React.useState("");

  // Latest values for stable callbacks and async continuations.
  const itemsRef = React.useRef(items);
  const latest = React.useRef({
    controlled: controlled !== undefined,
    onItemsChange,
    onValueChange,
    onReject,
    uploader,
    messages,
  });
  React.useEffect(() => {
    itemsRef.current = items;
    latest.current = {
      controlled: controlled !== undefined,
      onItemsChange,
      onValueChange,
      onReject,
      uploader,
      messages,
    };
  });

  const update = React.useCallback((fn: (previous: UploadItem<R>[]) => UploadItem<R>[]) => {
    const previous = itemsRef.current;
    const next = fn(previous);
    if (next === previous) return;
    itemsRef.current = next;
    if (!latest.current.controlled) setInternal(next);
    latest.current.onItemsChange?.(next as UploadItem<R>[]);
    if (!sameFiles(previous, next)) latest.current.onValueChange?.(next.map((i) => i.file));
  }, []);

  const patch = React.useCallback(
    (id: string, changes: Partial<UploadItem<R>>) =>
      update((previous) =>
        previous.map((item) => (item.id === id ? { ...item, ...changes } : item)),
      ),
    [update],
  );

  const announce = (text: string) => setAnnouncement(text);

  /* ----- mount / unmount: abort everything, never set state afterwards ----- */
  React.useEffect(() => {
    mounted.current = true;
    const running = controllers.current;
    return () => {
      mounted.current = false;
      for (const controller of running.values()) controller.abort();
      running.clear();
    };
  }, []);

  /* ----- queue ----- */
  const limit = Number.isFinite(concurrency) ? Math.max(1, Math.floor(concurrency)) : 3;
  React.useEffect(() => {
    if (!uploader) return;
    let slots = limit - controllers.current.size;
    for (const item of items) {
      if (slots <= 0) break;
      const waiting = item.status === "queued" || item.status === "uploading";
      if (!waiting || controllers.current.has(item.id)) continue;
      slots -= 1;
      const controller = new AbortController();
      controllers.current.set(item.id, controller);
      const id = item.id;
      const name = item.file.name;
      patch(id, { status: "uploading", progress: 0, error: undefined });

      const finish = () => {
        if (controllers.current.get(id) === controller) controllers.current.delete(id);
      };
      const onProgress = (percent: number) => {
        if (controller.signal.aborted || !mounted.current) return;
        const next = clampPercent(percent);
        update((previous) =>
          previous.map((i) =>
            i.id === id && i.status === "uploading" && Math.round(i.progress) !== Math.round(next)
              ? { ...i, progress: next }
              : i,
          ),
        );
      };
      Promise.resolve()
        .then(() => latest.current.uploader?.(item.file, { signal: controller.signal, onProgress }))
        .then((result) => {
          if (controller.signal.aborted || !mounted.current) return;
          finish();
          patch(id, { status: "success", progress: 100, error: undefined, result: result as R });
          setAnnouncement(latest.current.messages.uploaded(name));
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted || !mounted.current) return;
          finish();
          patch(id, {
            status: "error",
            error:
              error instanceof Error && error.message
                ? error.message
                : latest.current.messages.statusFailed,
          });
          setAnnouncement(latest.current.messages.failed(name));
        });
    }
  }, [items, uploader, limit, patch, update]);

  /* ----- overall status + callbacks ----- */
  const status = uploader ? getOverallStatus(items) : "idle";
  const isUploading = status === "uploading";
  const uploadingChange = React.useRef(onUploadingChange);
  React.useEffect(() => {
    uploadingChange.current = onUploadingChange;
  });
  const wasUploading = React.useRef(false);
  React.useEffect(() => {
    if (wasUploading.current === isUploading) return;
    wasUploading.current = isUploading;
    uploadingChange.current?.(isUploading);
  }, [isUploading]);

  /* ----- actions ----- */
  const addFiles = (list: ArrayLike<File> | null | undefined) => {
    if (disabled || !list || list.length === 0) return;
    const existing = itemsRef.current;
    const { accepted, rejected } = validateFiles(Array.from(list), {
      existing: existing.map((i) => i.file),
      accept,
      maxSize,
      minSize,
      maxFiles,
      multiple,
      messages,
      locale,
    });
    setRejections(rejected);
    if (rejected.length > 0) onReject?.(rejected);
    if (accepted.length === 0) {
      if (!uploader && inputRef.current)
        writeInputFiles(
          inputRef.current,
          existing.map((i) => i.file),
        );
      return;
    }
    const added = accepted.map((file) => toItem<R>(file, uploader ? "queued" : "idle"));
    if (!multiple) {
      for (const item of existing) {
        controllers.current.get(item.id)?.abort();
        controllers.current.delete(item.id);
      }
    }
    update((previous) => (multiple ? [...previous, ...added] : added));
    if (!uploader)
      writeInputFiles(
        inputRef.current,
        itemsRef.current.map((i) => i.file),
      );
    announce(messages.added(accepted.length));
  };

  const remove = (id: string) => {
    const item = itemsRef.current.find((i) => i.id === id);
    if (!item) return;
    controllers.current.get(id)?.abort();
    controllers.current.delete(id);
    update((previous) => previous.filter((i) => i.id !== id));
    if (!uploader)
      writeInputFiles(
        inputRef.current,
        itemsRef.current.map((i) => i.file),
      );
    announce(messages.removed(item.file.name));
  };

  const cancel = (id: string) => {
    const item = itemsRef.current.find((i) => i.id === id);
    if (!item || (item.status !== "uploading" && item.status !== "queued")) return;
    controllers.current.get(id)?.abort();
    controllers.current.delete(id);
    patch(id, { status: "canceled", error: undefined });
    announce(messages.canceled(item.file.name));
  };

  const retry = (id: string) => {
    const item = itemsRef.current.find((i) => i.id === id);
    if (!item || (item.status !== "error" && item.status !== "canceled")) return;
    patch(id, { status: "queued", progress: 0, error: undefined });
  };

  const clear = () => {
    for (const controller of controllers.current.values()) controller.abort();
    controllers.current.clear();
    update(() => []);
    if (!uploader) writeInputFiles(inputRef.current, []);
  };

  // A controlled list changed from outside (reset, Controller): keep the native input in step.
  const key = items.map((i) => i.id).join("|");
  React.useEffect(() => {
    if (!uploader)
      writeInputFiles(
        inputRef.current,
        itemsRef.current.map((i) => i.file),
      );
  }, [key, uploader]);

  return {
    items,
    files: items.map((i) => i.file),
    rejections,
    clearRejections: () => setRejections([]),
    announcement,
    status,
    isUploading,
    hasUploader: Boolean(uploader),
    multiple,
    disabled,
    accept,
    maxSize,
    minSize,
    maxFiles,
    messages,
    locale,
    inputRef,
    addFiles,
    remove,
    cancel,
    retry,
    clear,
  };
}

export type FileUploadController<R = unknown> = ReturnType<typeof useFileUpload<R>>;

/* -------------------------------------------------------------------------------------------------
 * Drop target + paste
 * -----------------------------------------------------------------------------------------------*/

/**
 * Drag-over state without dragleave flicker: entering a child fires dragleave on the parent, so
 * a counter tracks nested enter / leave pairs instead of reacting to each event.
 */
export function useDropTarget(onFiles: (files: FileList) => void, disabled: boolean) {
  const [dragging, setDragging] = React.useState(false);
  const depth = React.useRef(0);
  const hasFiles = (event: React.DragEvent) =>
    Array.from(event.dataTransfer?.types ?? []).includes("Files");

  React.useEffect(() => {
    if (disabled) {
      depth.current = 0;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDragging(false);
    }
  }, [disabled]);

  return {
    dragging,
    handlers: {
      onDragEnter: (event: React.DragEvent<HTMLElement>) => {
        if (disabled || !hasFiles(event)) return;
        event.preventDefault();
        depth.current += 1;
        setDragging(true);
      },
      onDragOver: (event: React.DragEvent<HTMLElement>) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? "none" : "copy";
      },
      onDragLeave: (event: React.DragEvent<HTMLElement>) => {
        if (disabled || !hasFiles(event)) return;
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setDragging(false);
      },
      onDrop: (event: React.DragEvent<HTMLElement>) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        depth.current = 0;
        setDragging(false);
        if (!disabled) onFiles(event.dataTransfer.files);
      },
    },
  } as const;
}

function imageFilesFrom(data: DataTransfer | null) {
  return Array.from(data?.files ?? []).filter((file) => file.type.startsWith("image/"));
}

/* -------------------------------------------------------------------------------------------------
 * useFileUploadField: the DOM wiring shared by every variant
 * -----------------------------------------------------------------------------------------------*/

export interface FileUploadFieldProps<R = unknown>
  extends
    UseFileUploadOptions<R>,
    Pick<FieldControlProps, "aria-describedby" | "aria-labelledby" | "onFocus" | "onBlur"> {
  id?: string;
  name?: string;
  required?: boolean;
  invalid?: boolean;
  "aria-label"?: string;
  /** Ref to the real `<input type="file">`. */
  ref?: React.Ref<HTMLInputElement>;
  /** Paste images from the clipboard: inside the component (`true`) or anywhere on the page. */
  pasteImages?: boolean | "document";
  /**
   * With an uploader: make the form invalid (native validity message) while uploads run, so a
   * submit waits. Default true. Set false to submit with whatever finished.
   */
  blockSubmit?: boolean;
  /** Hidden-input value for an uploaded item (with `name` + an uploader). */
  getResultValue?: (item: UploadItem<R>) => string;
}

/** The prop names `useFileUploadField` consumes (so variants can split them from root props). */
export const FIELD_PROP_KEYS = [
  "accept",
  "maxSize",
  "minSize",
  "maxFiles",
  "multiple",
  "disabled",
  "uploader",
  "concurrency",
  "value",
  "defaultValue",
  "onValueChange",
  "items",
  "defaultItems",
  "onItemsChange",
  "onReject",
  "onUploadingChange",
  "messages",
  "locale",
  "id",
  "name",
  "required",
  "invalid",
  "aria-describedby",
  "aria-labelledby",
  "aria-label",
  "onFocus",
  "onBlur",
  "ref",
  "pasteImages",
  "blockSubmit",
  "getResultValue",
] as const;

/** Split a variant's props into the field/upload props and the rest (root element props). */
export function splitFieldProps<P extends object>(props: P) {
  const field: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props)) {
    if ((FIELD_PROP_KEYS as readonly string[]).includes(key)) field[key] = value;
    else rest[key] = value;
  }
  return {
    field: field as FileUploadFieldProps,
    rest: rest as Omit<P, (typeof FIELD_PROP_KEYS)[number]>,
  };
}

/**
 * Wires `useFileUpload` to the DOM: the real visually-hidden `<input type="file">` (Field
 * `id` / `aria-*`, ref, keyboard Enter / Space, FormData sync), hidden inputs for uploaded
 * results, submit blocking, drag & drop, paste, and the polite live region.
 *
 * FormData: without an uploader the selected files live in the file input (via DataTransfer),
 * submitted under `name`. With an uploader the file input is unnamed (the bytes already went
 * to your server) and each successful item adds `<input type="hidden" name value=result-id>`.
 */
export function useFileUploadField<R = unknown>(props: FileUploadFieldProps<R>) {
  const {
    id,
    name,
    required,
    invalid: invalidProp,
    "aria-describedby": describedBy,
    "aria-labelledby": labelledBy,
    "aria-label": ariaLabel,
    onFocus,
    onBlur,
    ref,
    pasteImages,
    blockSubmit = true,
    getResultValue,
    ...options
  } = props;

  const { field, props: control } = useFieldControl({
    id,
    name,
    disabled: options.disabled,
    required,
    "aria-describedby": describedBy,
    "aria-labelledby": labelledBy,
    "aria-invalid": invalidProp ? true : undefined,
    onFocus,
    onBlur,
  });

  // Form-state binding (FormField / adapters): only when the consumer controls nothing.
  const bound =
    field?.control &&
    options.value === undefined &&
    options.defaultValue === undefined &&
    options.items === undefined &&
    options.defaultItems === undefined &&
    !options.onValueChange
      ? field.control
      : null;
  const boundFiles = bound
    ? Array.isArray(bound.value)
      ? (bound.value as File[])
      : []
    : undefined;

  const upload = useFileUpload<R>({
    ...options,
    disabled: control.disabled ?? options.disabled,
    value: boundFiles ?? options.value,
    onValueChange: bound ? (files) => bound.setValue(files) : options.onValueChange,
  });
  const { inputRef, addFiles, messages } = upload;
  const disabled = Boolean(control.disabled);
  const invalid = Boolean(control["aria-invalid"]);
  const mergedRef = useMergedRefs<HTMLInputElement>(ref, inputRef, bound?.ref);
  const drop = useDropTarget((files) => addFiles(files), disabled);

  // Native validity: block submit while uploading, and `required` when uploads replace the files.
  const successCount = upload.items.filter((i) => i.status === "success").length;
  const message =
    upload.hasUploader && blockSubmit && upload.isUploading
      ? messages.uploading
      : upload.hasUploader && control.required && successCount === 0
        ? messages.required
        : "";
  React.useEffect(() => {
    inputRef.current?.setCustomValidity(message);
  }, [message, inputRef]);

  const paste = (event: ClipboardEvent | React.ClipboardEvent) => {
    const images = imageFilesFrom(event.clipboardData);
    if (images.length === 0 || disabled) return;
    event.preventDefault();
    addFiles(images);
  };
  const pasteRef = React.useRef(paste);
  React.useEffect(() => {
    pasteRef.current = paste;
  });
  React.useEffect(() => {
    if (pasteImages !== "document") return;
    const onPaste = (event: ClipboardEvent) => pasteRef.current(event);
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [pasteImages]);

  const describedByIds = joinIds(control["aria-describedby"]);
  const inputProps: React.ComponentProps<"input"> = {
    ref: mergedRef,
    type: "file",
    id: control.id,
    // With an uploader the bytes are not submitted: only the hidden result inputs are.
    name: upload.hasUploader ? undefined : control.name,
    accept: upload.accept,
    multiple: upload.multiple,
    disabled,
    required: upload.hasUploader ? undefined : control.required,
    "aria-required": upload.hasUploader && control.required ? true : undefined,
    "aria-describedby": describedByIds,
    "aria-labelledby": control["aria-labelledby"],
    "aria-label": ariaLabel,
    "aria-invalid": control["aria-invalid"],
    "aria-errormessage": control["aria-errormessage"],
    "data-slot": "file-upload-input",
    className: "peer sr-only",
    onChange: (event) => {
      addFiles(event.target.files);
      // Allow picking the same file again later; the synced list is the source of truth.
      if (upload.hasUploader) event.target.value = "";
    },
    onKeyDown: (event) => {
      if (event.defaultPrevented || disabled) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.currentTarget.click();
      }
    },
    onFocus: control.onFocus,
    onBlur: control.onBlur,
  };

  const resultValue = getResultValue ?? (defaultResultValue as (item: UploadItem<R>) => string);
  const hidden =
    upload.hasUploader && control.name
      ? upload.items
          .filter((item) => item.status === "success")
          .map((item) => (
            <input
              key={item.id}
              type="hidden"
              name={control.name}
              value={resultValue(item)}
              data-slot="file-upload-value"
            />
          ))
      : null;

  const live = (
    <div role="status" aria-live="polite" className="sr-only" data-slot="file-upload-status">
      {upload.announcement}
    </div>
  );

  return {
    upload,
    inputProps,
    hidden,
    live,
    drop,
    disabled,
    invalid,
    required: Boolean(control.required),
    onPaste: pasteImages === true ? (paste as React.ClipboardEventHandler<HTMLElement>) : undefined,
  };
}

/* -------------------------------------------------------------------------------------------------
 * Presentation: icons, thumbnails, progress, rows
 * -----------------------------------------------------------------------------------------------*/

export function isImageFile(file: Pick<File, "type">) {
  return file.type.startsWith("image/");
}

/** Lucide icon for a file's type. */
export function FileTypeIcon({
  file,
  className,
}: {
  file: Pick<File, "type" | "name">;
  className?: string;
}) {
  const type = file.type;
  const Icon = type.startsWith("image/")
    ? ImageIcon
    : type.startsWith("audio/")
      ? FileMusic
      : type.startsWith("video/")
        ? FileVideoCamera
        : type === "application/pdf" ||
            type.startsWith("text/") ||
            /\.(docx?|txt|md|rtf)$/i.test(file.name)
          ? FileText
          : /zip|tar|rar|7z|compressed/i.test(type) || /\.(zip|tar|gz|rar|7z)$/i.test(file.name)
            ? FileArchive
            : FileIcon;
  return <Icon aria-hidden className={cn("size-5 shrink-0", className)} />;
}

/** Image thumbnail from an object URL (revoked on unmount / change), else the type icon. */
export function FileThumb({ file, className }: { file: File; className?: string }) {
  const url = useObjectUrl(isImageFile(file) ? file : null);
  return (
    <span
      data-slot="file-upload-thumb"
      className={cn(
        "grid size-(--file-upload-thumb-size,2.5rem) shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-muted text-muted-foreground",
        className,
      )}
    >
      {url ? (
        <img src={url} alt="" className="size-full object-cover" draggable={false} />
      ) : (
        <FileTypeIcon file={file} />
      )}
    </span>
  );
}

/** Determinate progress bar (transform only). */
export function UploadProgress({
  value,
  label,
  className,
}: {
  value: number;
  label: string;
  className?: string;
}) {
  const reduceMotion = useReducedMotionConfig();
  const percent = clampPercent(value);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      data-slot="file-upload-progress"
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className={cn(
          "h-full origin-left rounded-full bg-primary rtl:origin-right",
          reduceMotion
            ? "transition-none"
            : "transition-transform duration-motion-base ease-motion-out",
        )}
        style={{ transform: `scaleX(${percent / 100})` }}
      />
    </div>
  );
}

/** Status text for a row: size when idle, otherwise the upload state. */
export function itemStatusText(
  item: UploadItem,
  upload: Pick<FileUploadController, "messages" | "locale">,
) {
  const { messages, locale } = upload;
  switch (item.status) {
    case "queued":
      return messages.statusQueued;
    case "uploading":
      return `${Math.round(item.progress)}%`;
    case "success":
      return `${messages.statusUploaded} · ${formatBytes(item.file.size, locale)}`;
    case "canceled":
      return messages.statusCanceled;
    case "error":
      return item.error ?? messages.statusFailed;
    default:
      return formatBytes(item.file.size, locale);
  }
}

const rowButton =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors duration-motion-fast hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50";

/** Cancel / retry / remove buttons for one item (each with an accessible name). */
export function ItemActions({
  item,
  upload,
  className,
}: {
  item: UploadItem;
  upload: Pick<FileUploadController, "messages" | "cancel" | "retry" | "remove" | "disabled">;
  className?: string;
}) {
  const { messages } = upload;
  const name = item.file.name;
  const busy = item.status === "uploading" || item.status === "queued";
  return (
    <span data-slot="file-upload-actions" className={cn("inline-flex items-center", className)}>
      {item.status === "error" || item.status === "canceled" ? (
        <button
          type="button"
          className={rowButton}
          aria-label={messages.retry(name)}
          disabled={upload.disabled}
          onClick={() => upload.retry(item.id)}
        >
          <RotateCcw aria-hidden className="size-4" />
        </button>
      ) : null}
      {busy ? (
        <button
          type="button"
          className={rowButton}
          aria-label={messages.cancel(name)}
          onClick={() => upload.cancel(item.id)}
        >
          <X aria-hidden className="size-4" />
        </button>
      ) : (
        <button
          type="button"
          className={rowButton}
          aria-label={messages.remove(name)}
          disabled={upload.disabled}
          onClick={() => upload.remove(item.id)}
        >
          <Trash aria-hidden className="size-4" />
        </button>
      )}
    </span>
  );
}

/** Rejected files with their reasons. Rendered only when there are some. */
export function RejectionList({
  upload,
  className,
}: {
  upload: Pick<FileUploadController, "rejections" | "messages" | "clearRejections">;
  className?: string;
}) {
  if (upload.rejections.length === 0) return null;
  return (
    <div
      data-slot="file-upload-rejections"
      className={cn(
        "rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-foreground",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium">{upload.messages.rejectedTitle}</p>
        <button
          type="button"
          className={rowButton}
          aria-label="Dismiss"
          onClick={() => upload.clearRejections()}
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <ul className="mt-1 list-disc ps-5 text-muted-foreground">
        {upload.rejections.map((rejection, index) => (
          <li key={`${fileKey(rejection.file)}-${index}`}>{rejection.message}</li>
        ))}
      </ul>
    </div>
  );
}

export type FileUploadSlot = "dropzone" | "icon" | "text" | "hint" | "list" | "item" | "rejections";

/** One row of the default list. */
export function FileUploadItemRow({
  item,
  upload,
  className,
}: {
  item: UploadItem;
  upload: FileUploadController;
  className?: string;
}) {
  const failed = item.status === "error";
  return (
    <li
      data-slot="file-upload-item"
      data-state={item.status}
      className={cn(
        "flex items-center gap-3 rounded-md border border-border bg-background p-2 data-[state=error]:border-destructive/50",
        className,
      )}
    >
      <FileThumb file={item.file} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground" title={item.file.name}>
          {item.file.name}
        </p>
        <p
          className={cn(
            "flex items-center gap-1 truncate text-xs text-muted-foreground",
            failed && "text-destructive",
          )}
        >
          {failed ? <CircleX aria-hidden className="size-3.5 shrink-0" /> : null}
          {item.status === "success" ? (
            <CircleCheck aria-hidden className="size-3.5 shrink-0 text-success" />
          ) : null}
          <span className="truncate">{itemStatusText(item, upload)}</span>
        </p>
        {item.status === "uploading" ? (
          <UploadProgress
            value={item.progress}
            label={upload.messages.uploadingLabel(item.file.name)}
            className="mt-1.5"
          />
        ) : null}
      </div>
      <ItemActions item={item} upload={upload} />
    </li>
  );
}

/* -------------------------------------------------------------------------------------------------
 * FileUpload (dropzone + list)
 * -----------------------------------------------------------------------------------------------*/

export type FileUploadProps<R = unknown> = Omit<
  React.ComponentProps<"div">,
  "defaultValue" | "onChange" | "ref" | "id" | "onFocus" | "onBlur" | "children"
> &
  FileUploadFieldProps<R> & {
    /** Replace the default prompt text. */
    children?: React.ReactNode;
    /** Helper line under the prompt. Default: a summary of the accepted types and size limit. */
    hint?: React.ReactNode;
    /** Replace the upload icon. */
    icon?: React.ReactNode;
    /** Render the file list. Default true. */
    list?: boolean;
    classNames?: SlotClassNames<FileUploadSlot>;
  };

/** "PNG, JPG · up to 5 MB · up to 3 files" */
export function describeLimits(
  {
    accept,
    maxSize,
    maxFiles,
    multiple,
  }: Pick<FileUploadController, "accept" | "maxSize" | "maxFiles" | "multiple">,
  locale?: string,
) {
  const parts: string[] = [];
  const types = parseAccept(accept).map((t) =>
    (t.startsWith(".") ? t.slice(1) : t.replace("/*", "")).toUpperCase(),
  );
  if (types.length > 0) parts.push(types.join(", "));
  const max = positive(maxSize);
  if (max !== undefined) parts.push(`up to ${formatBytes(max, locale)}`);
  const count = positive(maxFiles);
  if (multiple && count !== undefined) parts.push(`up to ${Math.floor(count)} files`);
  return parts.join(" · ");
}

/**
 * Dropzone + file list. The dropzone is a `<label>` around the real, visually hidden
 * `<input type="file">`, so click, Enter / Space, Field label clicks and screen readers all use
 * the native control; drag & drop and (opt-in) paste add files to the same list.
 */
export function FileUpload<R = unknown>(props: FileUploadProps<R>) {
  const { field, rest } = splitFieldProps(props);
  const { children, hint, icon, list = true, classNames, className, ...rootProps } = rest;
  const f = useFileUploadField<R>(field as FileUploadFieldProps<R>);
  const { upload, drop } = f;
  const limits = describeLimits(upload, upload.locale);

  return (
    <div
      {...rootProps}
      data-slot="file-upload"
      data-state={upload.status}
      data-disabled={dataAttr(f.disabled)}
      data-invalid={dataAttr(f.invalid)}
      onPaste={f.onPaste}
      className={cn("flex w-full min-w-0 flex-col gap-3 [--file-upload-padding:1.5rem]", className)}
    >
      <label
        data-slot="file-upload-dropzone"
        data-dragging={dataAttr(drop.dragging)}
        data-disabled={dataAttr(f.disabled)}
        {...drop.handlers}
        className={cn(
          "flex min-w-0 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-input bg-background p-(--file-upload-padding) text-center text-sm text-foreground",
          "transition-[border-color,background-color] duration-motion-fast ease-motion-out",
          "hover:border-ring/60 has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring has-[input:focus-visible]:ring-offset-2 has-[input:focus-visible]:ring-offset-background",
          "data-dragging:border-primary data-dragging:bg-primary/5",
          "data-disabled:cursor-not-allowed data-disabled:opacity-50 data-disabled:hover:border-input",
          f.invalid && "border-destructive",
          classNames?.dropzone,
        )}
      >
        <input {...f.inputProps} />
        <span
          data-slot="file-upload-icon"
          className={cn(
            "grid size-10 place-items-center rounded-full bg-muted text-muted-foreground",
            classNames?.icon,
          )}
        >
          {icon ?? <Upload aria-hidden className="size-5" />}
        </span>
        <span data-slot="file-upload-text" className={cn("font-medium", classNames?.text)}>
          {children ?? (drop.dragging ? upload.messages.dropzoneActive : upload.messages.dropzone)}
        </span>
        {hint !== null && (hint ?? limits) ? (
          <span
            data-slot="file-upload-hint"
            className={cn("text-xs text-muted-foreground", classNames?.hint)}
          >
            {hint ?? limits}
          </span>
        ) : null}
      </label>
      {f.hidden}
      <RejectionList upload={upload} className={classNames?.rejections} />
      {list && upload.items.length > 0 ? (
        <ul data-slot="file-upload-list" className={cn("flex flex-col gap-2", classNames?.list)}>
          {upload.items.map((item) => (
            <FileUploadItemRow
              key={item.id}
              item={item}
              upload={upload}
              className={classNames?.item}
            />
          ))}
        </ul>
      ) : null}
      {f.live}
    </div>
  );
}
