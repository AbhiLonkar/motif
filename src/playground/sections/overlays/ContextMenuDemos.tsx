import { useState } from "react";
import { ClipboardPaste, Copy, Pencil, RefreshCw, Scissors, Trash2 } from "lucide-react";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuRadioGroup,
  ContextMenuRadioItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
  EditorContextMenu,
  FileExplorerContextMenu,
  TableRowContextMenu,
  contextMenuMeta,
  type ExplorerFile,
  type ExplorerSort,
} from "@/registry/ui/context-menu";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";
import { usePortalScope } from "./portal-scope";

function variant(name: string): RegistryVariant {
  const found = contextMenuMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`context-menu meta has no variant "${name}"`);
  return found;
}

const CONTEXT_KEYS = [
  { keys: ["Shift", "F10"], action: "Open the menu for the focused element (anchored to it)" },
  { keys: ["Menu"], action: "Same, with the ContextMenu key" },
  { keys: ["â†“", "â†‘"], action: "Move between items; Home / End jump" },
  { keys: ["Enter", "Space"], action: "Activate" },
  { keys: ["â†’", "â†"], action: "Open / close a submenu (flipped in RTL)" },
  { keys: ["Esc"], action: "Close one level; focus returns to the element it opened on" },
] as const;

function LastAction({ value }: { value: string }) {
  return (
    <p className="w-full text-center text-sm text-muted-foreground" aria-live="polite">
      Last action: {value}
    </p>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function ContextMenuDemo() {
  const meta = variant("default");
  const scope = usePortalScope();
  const [disabled, setDisabled] = useState(false);
  const [override, setOverride] = useState(false);
  const [last, setLast] = useState("â€”");
  const [rulers, setRulers] = useState(true);
  const [zoom, setZoom] = useState("100");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block space-y-4"
      controls={
        <>
          <ToggleSwitch label="disabled" checked={disabled} onChange={setDisabled} />
          <ToggleSwitch
            label="overrideNativeInInputs"
            checked={override}
            onChange={setOverride}
          />
        </>
      }
    >
      <KeyboardMap
        title="Context menu"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/menu/"
        bindings={CONTEXT_KEYS}
      />
      <ContextMenu disabled={disabled} dir={scope.dir}>
        <ContextMenuTrigger
          overrideNativeInInputs={override}
          tabIndex={0}
          role="group"
          aria-label="Canvas. Right-click, long-press or press Shift+F10 for options."
          className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed border-border p-6 text-center text-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <p>
            Right-click anywhere here, long-press on a phone, or focus this area and press
            Shift+F10.
          </p>
          <label className="flex w-full max-w-xs flex-col gap-1 text-start text-xs">
            A text field inside the area keeps the browser&apos;s native menu (spelling, paste)
            unless overrideNativeInInputs is on:
            <input
              type="text"
              defaultValue="Right-click me"
              className="h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground"
            />
          </label>
        </ContextMenuTrigger>
        <ContextMenuContent aria-label="Canvas actions" className={scope.className}>
          <ContextMenuItem icon={<Scissors />} shortcut="Mod+X" onSelect={() => setLast("Cut")}>
            Cut
          </ContextMenuItem>
          <ContextMenuItem icon={<Copy />} shortcut="Mod+C" onSelect={() => setLast("Copy")}>
            Copy
          </ContextMenuItem>
          <ContextMenuItem icon={<ClipboardPaste />} shortcut="Mod+V" disabled>
            Paste (clipboard empty)
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuSub>
            <ContextMenuSubTrigger icon={<RefreshCw />}>Transform</ContextMenuSubTrigger>
            <ContextMenuSubContent className={scope.className}>
              <ContextMenuItem onSelect={() => setLast("Rotate 90Â°")}>Rotate 90Â°</ContextMenuItem>
              <ContextMenuItem onSelect={() => setLast("Flip horizontal")}>
                Flip horizontal
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => setLast("Flip vertical")}>
                Flip vertical
              </ContextMenuItem>
            </ContextMenuSubContent>
          </ContextMenuSub>
          <ContextMenuSeparator />
          <ContextMenuCheckboxItem
            checked={rulers}
            onCheckedChange={setRulers}
            closeOnSelect={false}
          >
            Show rulers
          </ContextMenuCheckboxItem>
          <ContextMenuGroup>
            <ContextMenuLabel>Zoom</ContextMenuLabel>
            <ContextMenuRadioGroup value={zoom} onValueChange={setZoom}>
              <ContextMenuRadioItem value="50">50%</ContextMenuRadioItem>
              <ContextMenuRadioItem value="100">100%</ContextMenuRadioItem>
              <ContextMenuRadioItem value="200">200%</ContextMenuRadioItem>
            </ContextMenuRadioGroup>
          </ContextMenuGroup>
          <ContextMenuSeparator />
          <ContextMenuItem
            icon={<Trash2 />}
            variant="destructive"
            shortcut="Delete"
            onSelect={() => setLast("Delete")}
          >
            Delete
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      <LastAction value={`${last} Â· rulers ${rulers ? "on" : "off"} Â· zoom ${zoom}%`} />
    </PreviewFrame>
  );
}

const INITIAL_FILES: ExplorerFile[] = [
  { id: "1", name: "Designs", kind: "folder", detail: "12 items" },
  { id: "2", name: "Invoices", kind: "folder", detail: "4 items" },
  { id: "3", name: "hero.png", kind: "image", detail: "2.4 MB" },
  { id: "4", name: "brief.pdf", kind: "document", detail: "320 KB" },
  { id: "5", name: "notes.txt", kind: "document", detail: "4 KB" },
  { id: "6", name: "archive.zip", kind: "file", detail: "48 MB" },
];

export function FileExplorerContextMenuDemo() {
  const scope = usePortalScope();
  const meta = variant("file-explorer");
  const [files, setFiles] = useState(INITIAL_FILES);
  const [sort, setSort] = useState<ExplorerSort>("name");
  const [last, setLast] = useState("â€”");
  const [counter, setCounter] = useState(1);
  const sorted = [...files].sort((a, b) =>
    sort === "name" ? a.name.localeCompare(b.name) : a.kind.localeCompare(b.kind),
  );
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block space-y-3"
    >
      <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
        On a phone: touch and hold a file for about half a second (don&apos;t move your finger:
        scrolling cancels it). On a desktop: right-click, or Tab into the grid, move with the arrow
        keys and press Shift+F10. Right-click empty space for folder actions.
      </p>
      <FileExplorerContextMenu
        contentProps={{ className: scope.className }}
        files={sorted}
        label="Project files"
        sort={sort}
        onSortChange={setSort}
        onOpenFile={(f) => setLast(`Open ${f.name}`)}
        onRename={(f) => setLast(`Rename ${f.name}`)}
        onDuplicate={(f) => {
          setFiles((prev) => [...prev, { ...f, id: `${f.id}-copy-${counter}`, name: `${f.name} copy` }]);
          setCounter((c) => c + 1);
          setLast(`Duplicate ${f.name}`);
        }}
        onDelete={(f) => {
          setFiles((prev) => prev.filter((x) => x.id !== f.id));
          setLast(`Delete ${f.name}`);
        }}
        onShare={(f, via) => setLast(`Share ${f.name} via ${via}`)}
        onNewFolder={() => {
          setFiles((prev) => [
            ...prev,
            { id: `new-${counter}`, name: `New folder ${counter}`, kind: "folder", detail: "0 items" },
          ]);
          setCounter((c) => c + 1);
          setLast("New folder");
        }}
      />
      <LastAction value={last} />
    </PreviewFrame>
  );
}

interface Invoice {
  id: string;
  number: string;
  customer: string;
  amount: string;
  status: "Paid" | "Due" | "Overdue";
}

const INVOICES: Invoice[] = [
  { id: "a", number: "INV-1042", customer: "Acme Corp", amount: "$1,200", status: "Paid" },
  { id: "b", number: "INV-1043", customer: "Globex", amount: "$860", status: "Due" },
  { id: "c", number: "INV-1044", customer: "Initech", amount: "$2,430", status: "Overdue" },
  { id: "d", number: "INV-1045", customer: "Umbrella", amount: "$310", status: "Due" },
];

export function TableRowContextMenuDemo() {
  const scope = usePortalScope();
  const meta = variant("table-row");
  const [rows, setRows] = useState(INVOICES);
  const [last, setLast] = useState("â€”");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block space-y-3"
    >
      <div className="w-full overflow-x-auto rounded-lg border border-border">
        <TableRowContextMenu
          contentProps={{ className: scope.className }}
          caption="Invoices"
          rows={rows}
          getRowLabel={(row) => row.number}
          columns={[
            { key: "number", header: "Invoice", cell: (row) => row.number },
            { key: "customer", header: "Customer", cell: (row) => row.customer },
            { key: "amount", header: "Amount", cell: (row) => row.amount, className: "tabular-nums" },
            { key: "status", header: "Status", cell: (row) => row.status },
          ]}
          actions={[
            { id: "open", label: "Open", onSelect: (row) => setLast(`Open ${row.number}`) },
            {
              id: "edit",
              label: "Edit",
              icon: <Pencil />,
              shortcut: "E",
              onSelect: (row) => setLast(`Edit ${row.number}`),
            },
            {
              id: "remind",
              label: "Send reminder",
              disabled: (row) => row.status === "Paid",
              onSelect: (row) => setLast(`Reminder sent for ${row.number}`),
            },
            {
              id: "delete",
              label: "Delete",
              icon: <Trash2 />,
              destructive: true,
              onSelect: (row) => {
                setRows((prev) => prev.filter((r) => r.id !== row.id));
                setLast(`Deleted ${row.number}`);
              },
            },
          ]}
        />
      </div>
      <LastAction value={last} />
    </PreviewFrame>
  );
}

const EDITOR_TEXT = `Motif menus share one engine, so the keyboard map is identical everywhere: arrows, typeahead, Escape per level and Tab out.

Select some of this text and right-click: Cut and Copy become available. Toggle Bold, Italic or Wrap lines; the menu stays open so you can change several at once.

Text size is a radio group. Press Shift+F10 while the document is focused to open the same menu from the keyboard.`;

export function EditorContextMenuDemo() {
  const scope = usePortalScope();
  const meta = variant("editor");
  const [last, setLast] = useState("â€”");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block space-y-3"
    >
      <EditorContextMenu
        contentProps={{ className: scope.className }}
        text={EDITOR_TEXT}
        label="Release notes"
        onFormatChange={(f) =>
          setLast(
            `format: ${[f.bold && "bold", f.italic && "italic", f.wrap ? "wrap" : "no wrap", f.size]
              .filter(Boolean)
              .join(", ")}`,
          )
        }
        onCopy={(text, cut) => setLast(`${cut ? "Cut" : "Copied"} ${text.length} characters`)}
      />
      <LastAction value={last} />
    </PreviewFrame>
  );
}
