import type { RegistryItemMeta, RegistrySlot } from "@/registry/types";

const variantDeps = ["utils", "compose", "file-upload/default"];

const rejectionSlot: RegistrySlot = {
  name: "rejections",
  dataSlot: "file-upload-rejections",
  description: "Rejected files with their reasons",
};

export const meta = {
  name: "file-upload",
  title: "File upload",
  description:
    "A dropzone around a real, visually hidden <input type=file> (click, Enter / Space, drag & drop, opt-in paste), with accept / size / count validation and per-file messages, deduplication, object-URL thumbnails that are revoked, and an optional uploader queue with progress, cancel, retry and a concurrency limit. FormData works natively (DataTransfer sync) or through hidden result inputs.",
  category: "ui",
  variants: [
    {
      name: "default",
      title: "File upload",
      description:
        "Dropzone + file list. Without an uploader the files live in the native file input (FormData under `name`). With an uploader each file uploads (concurrency 3, progress, cancel via AbortSignal, retry), `onUploadingChange` and a native validity message block submit while uploading (blockSubmit), and uploaded results submit as hidden inputs with the same name. Controlled (value / items) or uncontrolled; unmount aborts in-flight uploads. Also exports useFileUpload, useFileUploadField, useObjectUrl and the pure helpers (validateFiles, formatBytes, matchesAccept).",
      file: "file-upload.tsx",
      dependencies: ["react", "lucide-react", "motion"],
      registryDependencies: ["utils", "compose", "use-merged-refs", "use-field"],
      cssVars: [
        { name: "--file-upload-padding", default: "1.5rem", description: "Dropzone padding" },
        {
          name: "--file-upload-thumb-size",
          default: "2.5rem",
          description:
            "List thumbnail size (read with a fallback, so it can be set on any ancestor)",
        },
      ],
      slots: [
        {
          name: "dropzone",
          dataSlot: "file-upload-dropzone",
          description: "The drop target label",
        },
        { name: "icon", dataSlot: "file-upload-icon", description: "Icon circle" },
        { name: "text", dataSlot: "file-upload-text", description: "Prompt text" },
        { name: "hint", dataSlot: "file-upload-hint", description: "Limits summary" },
        { name: "list", dataSlot: "file-upload-list", description: "File list" },
        { name: "item", dataSlot: "file-upload-item", description: "One file row" },
        rejectionSlot,
      ],
    },
    {
      name: "compact",
      title: "Compact",
      description:
        "A button-only picker with removable file chips, for comment boxes and toolbars. Multiple by default.",
      file: "compact-file-upload.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: variantDeps,
      cssVars: [
        {
          name: "--file-upload-compact-height",
          default: "2.25rem",
          description: "Button height",
        },
      ],
      slots: [
        {
          name: "button",
          dataSlot: "compact-file-upload-button",
          description: "The picker button",
        },
        { name: "chips", dataSlot: "compact-file-upload-chips", description: "Chip list" },
        { name: "chip", dataSlot: "compact-file-upload-chip", description: "One file chip" },
      ],
    },
    {
      name: "avatar",
      title: "Avatar",
      description:
        "Circular avatar picker: current image or new selection, Replace and Remove, progress and retry. Single file, images only by default, camera overlay on hover / focus (always visible on touch).",
      file: "avatar-file-upload.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: variantDeps,
      cssVars: [
        { name: "--file-upload-avatar-size", default: "6rem", description: "Avatar diameter" },
      ],
      slots: [
        { name: "preview", dataSlot: "avatar-file-upload-preview", description: "The circle" },
        { name: "overlay", dataSlot: "avatar-file-upload-overlay", description: "Camera overlay" },
        { name: "text", dataSlot: "avatar-file-upload-text", description: "Replace / choose text" },
      ],
    },
    {
      name: "gallery",
      title: "Gallery",
      description:
        "Image grid with square tiles, thumbnails, per-tile progress, cancel / retry / remove and an add tile that is the dropzone. Multiple by default.",
      file: "gallery-file-upload.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: variantDeps,
      cssVars: [
        { name: "--file-upload-tile-size", default: "7rem", description: "Minimum tile size" },
      ],
      slots: [
        { name: "grid", dataSlot: "gallery-file-upload-grid", description: "The grid" },
        { name: "tile", dataSlot: "gallery-file-upload-tile", description: "One image tile" },
        { name: "add", dataSlot: "gallery-file-upload-add", description: "The add / drop tile" },
      ],
    },
    {
      name: "document",
      title: "Document list",
      description:
        "A slim dropzone over a document list with type icons, sizes, per-file progress with percent, status and cancel / retry / remove. Multiple by default.",
      file: "document-file-upload.tsx",
      dependencies: ["react", "lucide-react"],
      registryDependencies: variantDeps,
      slots: [
        {
          name: "dropzone",
          dataSlot: "document-file-upload-dropzone",
          description: "The drop target label",
        },
        { name: "list", dataSlot: "document-file-upload-list", description: "Document list" },
        { name: "row", dataSlot: "document-file-upload-row", description: "One document row" },
      ],
    },
  ],
} satisfies RegistryItemMeta;

export default meta;
