import * as React from "react";
import {
  Copy,
  File,
  FileImage,
  FileText,
  Folder,
  FolderPlus,
  Link,
  Mail,
  Pencil,
  Share2,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { RovingFocusProvider, useRovingFocus, useRovingFocusItem } from "@/lib/use-roving-focus";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuGroup,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
  useContextMenuTarget,
  type ContextMenuContentProps,
} from "./context-menu";

export type ExplorerFileKind = "folder" | "image" | "document" | "file";

export interface ExplorerFile {
  id: string;
  name: string;
  kind: ExplorerFileKind;
  /** Secondary text, e.g. "2.4 MB". */
  detail?: string;
}

export type ExplorerSort = "name" | "kind";

export type FileExplorerContextMenuProps = Omit<React.ComponentProps<"div">, "children"> & {
  files: readonly ExplorerFile[];
  /** Accessible name of the file list. Default "Files". */
  label?: string;
  sort?: ExplorerSort;
  onSortChange?: (sort: ExplorerSort) => void;
  onOpenFile?: (file: ExplorerFile) => void;
  onRename?: (file: ExplorerFile) => void;
  onDuplicate?: (file: ExplorerFile) => void;
  onDelete?: (file: ExplorerFile) => void;
  onShare?: (file: ExplorerFile, via: "email" | "link") => void;
  onNewFolder?: () => void;
  /** Props for the portalled menu surface (e.g. a theme `className` from an outer scope). */
  contentProps?: Pick<ContextMenuContentProps, "className" | "container">;
};

const ICONS: Record<ExplorerFileKind, React.ReactNode> = {
  folder: <Folder />,
  image: <FileImage />,
  document: <FileText />,
  file: <File />,
};

function FileTile({ file, onOpen }: { file: ExplorerFile; onOpen?: (file: ExplorerFile) => void }) {
  const roving = useRovingFocusItem({ value: file.id });
  return (
    <li className="min-w-0">
      <button
        ref={roving.ref}
        type="button"
        tabIndex={roving.tabIndex}
        onFocus={roving.onFocus}
        data-file-id={file.id}
        data-slot="file-explorer-item"
        onClick={() => onOpen?.(file)}
        className="flex w-full min-w-0 flex-col items-center gap-1.5 rounded-md p-2 text-center text-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-[context=open]:bg-accent [&_svg]:size-8 [&_svg]:text-muted-foreground"
      >
        <span aria-hidden="true">{ICONS[file.kind]}</span>
        <span className="w-full truncate font-medium text-foreground">{file.name}</span>
        {file.detail ? <span className="text-muted-foreground">{file.detail}</span> : null}
      </button>
    </li>
  );
}

function ExplorerMenu({
  files,
  sort,
  onSortChange,
  onOpenFile,
  onRename,
  onDuplicate,
  onDelete,
  onShare,
  onNewFolder,
  contentProps,
}: Omit<FileExplorerContextMenuProps, "label"> & { sort: ExplorerSort }) {
  const target = useContextMenuTarget();
  const id = target?.closest("[data-file-id]")?.getAttribute("data-file-id");
  const file = id ? files.find((f) => f.id === id) : undefined;

  if (!file) {
    // Right-click on empty space: actions for the folder itself.
    return (
      <ContextMenuContent
        aria-label="Folder actions"
        className={cn("[--menu-min-width:12rem]", contentProps?.className)}
        container={contentProps?.container}
      >
        <ContextMenuItem icon={<FolderPlus />} onSelect={() => onNewFolder?.()} disabled={!onNewFolder}>
          New folder
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuGroup>
          <ContextMenuLabel>Sort by</ContextMenuLabel>
          <ContextMenuRadioGroup
            value={sort}
            onValueChange={(value) => onSortChange?.(value as ExplorerSort)}
          >
            <ContextMenuRadioItem value="name">Name</ContextMenuRadioItem>
            <ContextMenuRadioItem value="kind">Kind</ContextMenuRadioItem>
          </ContextMenuRadioGroup>
        </ContextMenuGroup>
      </ContextMenuContent>
    );
  }

  return (
    <ContextMenuContent
      aria-label={`Actions for ${file.name}`}
      className={cn("[--menu-min-width:12rem]", contentProps?.className)}
      container={contentProps?.container}
    >
      <ContextMenuItem onSelect={() => onOpenFile?.(file)}>Open</ContextMenuItem>
      <ContextMenuItem icon={<Pencil />} shortcut="F2" onSelect={() => onRename?.(file)}>
        Rename
      </ContextMenuItem>
      <ContextMenuItem icon={<Copy />} shortcut="Mod+D" onSelect={() => onDuplicate?.(file)}>
        Duplicate
      </ContextMenuItem>
      <ContextMenuSub>
        <ContextMenuSubTrigger icon={<Share2 />}>Share</ContextMenuSubTrigger>
        <ContextMenuSubContent>
          <ContextMenuItem icon={<Mail />} onSelect={() => onShare?.(file, "email")}>
            Email
          </ContextMenuItem>
          <ContextMenuItem icon={<Link />} onSelect={() => onShare?.(file, "link")}>
            Copy link
          </ContextMenuItem>
        </ContextMenuSubContent>
      </ContextMenuSub>
      <ContextMenuSeparator />
      <ContextMenuItem
        icon={<Trash2 />}
        variant="destructive"
        shortcut="Delete"
        onSelect={() => onDelete?.(file)}
      >
        Delete
      </ContextMenuItem>
    </ContextMenuContent>
  );
}

/**
 * File grid with per-item context menus: right-click / long-press a file for its actions
 * (Open, Rename, Duplicate, Share ▸, Delete), or empty space for folder actions (New folder,
 * Sort by). The grid is one tab stop with arrow-key roving; Shift+F10 / the ContextMenu key
 * opens the focused file's menu next to it.
 */
export function FileExplorerContextMenu({
  files,
  label = "Files",
  sort = "name",
  onSortChange,
  onOpenFile,
  onRename,
  onDuplicate,
  onDelete,
  onShare,
  onNewFolder,
  contentProps,
  className,
  ...props
}: FileExplorerContextMenuProps) {
  const roving = useRovingFocus({ orientation: "both" });
  return (
    <ContextMenu>
      <ContextMenuTrigger
        data-slot="file-explorer"
        className={cn("rounded-lg border border-border bg-background p-3", className)}
        {...props}
      >
        {files.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            This folder is empty. Right-click for options.
          </p>
        ) : (
          <ul
            aria-label={label}
            className="grid grid-cols-[repeat(auto-fill,minmax(6.5rem,1fr))] gap-2"
            onKeyDown={roving.onKeyDown}
            onBlur={roving.onBlur}
          >
            <RovingFocusProvider value={roving}>
              {files.map((file) => (
                <FileTile key={file.id} file={file} onOpen={onOpenFile} />
              ))}
            </RovingFocusProvider>
          </ul>
        )}
      </ContextMenuTrigger>
      <ExplorerMenu
        files={files}
        sort={sort}
        onSortChange={onSortChange}
        onOpenFile={onOpenFile}
        onRename={onRename}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
        onShare={onShare}
        onNewFolder={onNewFolder}
        contentProps={contentProps}
      />
    </ContextMenu>
  );
}
