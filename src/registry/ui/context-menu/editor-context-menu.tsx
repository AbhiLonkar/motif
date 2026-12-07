import * as React from "react";
import { Bold, ClipboardCopy, Italic, Scissors, TextSelect } from "lucide-react";
import { cn } from "@/lib/utils";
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
  ContextMenuTrigger,
  type ContextMenuContentProps,
} from "./context-menu";

export type EditorTextSize = "sm" | "base" | "lg";

export interface EditorFormat {
  bold: boolean;
  italic: boolean;
  wrap: boolean;
  size: EditorTextSize;
}

export type EditorContextMenuProps = Omit<React.ComponentProps<"div">, "children"> & {
  /** Document text (paragraphs split on blank lines). */
  text: string;
  /** Accessible name of the document region. Default "Document". */
  label?: string;
  defaultFormat?: Partial<EditorFormat>;
  onFormatChange?: (format: EditorFormat) => void;
  /** Called after Copy / Cut with the selected text (clipboard may be unavailable). */
  onCopy?: (text: string, cut: boolean) => void;
  /** Props for the portalled menu surface (e.g. a theme `className` from an outer scope). */
  contentProps?: Pick<ContextMenuContentProps, "className" | "container">;
};

const SIZE_CLASS: Record<EditorTextSize, string> = {
  sm: "text-sm",
  base: "text-base",
  lg: "text-lg",
};

function readSelection(area: HTMLElement | null) {
  const selection = typeof window === "undefined" ? null : window.getSelection();
  if (!selection || selection.isCollapsed || !area) return "";
  const node = selection.anchorNode;
  return node && area.contains(node) ? selection.toString() : "";
}

function EditorMenu({
  area,
  format,
  setFormat,
  onCopy,
  contentProps,
}: {
  area: HTMLElement | null;
  format: EditorFormat;
  setFormat: (next: EditorFormat) => void;
  onCopy?: (text: string, cut: boolean) => void;
  contentProps?: EditorContextMenuProps["contentProps"];
}) {
  return (
    <ContextMenuContent
      aria-label="Editor"
      className={cn("[--menu-min-width:13rem]", contentProps?.className)}
      container={contentProps?.container}
    >
      <EditorMenuItems area={area} format={format} setFormat={setFormat} onCopy={onCopy} />
    </ContextMenuContent>
  );
}

/** Mounted only while the menu is open, so the selection is read at open time. */
function EditorMenuItems({
  area,
  format,
  setFormat,
  onCopy,
}: {
  area: HTMLElement | null;
  format: EditorFormat;
  setFormat: (next: EditorFormat) => void;
  onCopy?: (text: string, cut: boolean) => void;
}) {
  const [selected] = React.useState(() => readSelection(area));
  const copy = (cut: boolean) => {
    if (!selected) return;
    void navigator.clipboard?.writeText(selected).catch(() => {});
    onCopy?.(selected, cut);
  };
  return (
    <>
      <ContextMenuItem
        icon={<Scissors />}
        shortcut="Mod+X"
        disabled={!selected}
        onSelect={() => copy(true)}
      >
        Cut
      </ContextMenuItem>
      <ContextMenuItem
        icon={<ClipboardCopy />}
        shortcut="Mod+C"
        disabled={!selected}
        onSelect={() => copy(false)}
      >
        Copy
      </ContextMenuItem>
      <ContextMenuItem
        icon={<TextSelect />}
        shortcut="Mod+A"
        onSelect={() => {
          if (!area) return;
          const range = document.createRange();
          range.selectNodeContents(area);
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
        }}
      >
        Select all
      </ContextMenuItem>
      <ContextMenuSeparator />
      <ContextMenuGroup>
        <ContextMenuLabel>Format</ContextMenuLabel>
        <ContextMenuCheckboxItem
          icon={<Bold />}
          shortcut="Mod+B"
          checked={format.bold}
          onCheckedChange={(bold) => setFormat({ ...format, bold })}
          closeOnSelect={false}
        >
          Bold
        </ContextMenuCheckboxItem>
        <ContextMenuCheckboxItem
          icon={<Italic />}
          shortcut="Mod+I"
          checked={format.italic}
          onCheckedChange={(italic) => setFormat({ ...format, italic })}
          closeOnSelect={false}
        >
          Italic
        </ContextMenuCheckboxItem>
        <ContextMenuCheckboxItem
          checked={format.wrap}
          onCheckedChange={(wrap) => setFormat({ ...format, wrap })}
          closeOnSelect={false}
        >
          Wrap lines
        </ContextMenuCheckboxItem>
      </ContextMenuGroup>
      <ContextMenuSeparator />
      <ContextMenuGroup>
        <ContextMenuLabel>Text size</ContextMenuLabel>
        <ContextMenuRadioGroup
          value={format.size}
          onValueChange={(size) => setFormat({ ...format, size: size as EditorTextSize })}
        >
          <ContextMenuRadioItem value="sm" closeOnSelect={false}>
            Small
          </ContextMenuRadioItem>
          <ContextMenuRadioItem value="base" closeOnSelect={false}>
            Normal
          </ContextMenuRadioItem>
          <ContextMenuRadioItem value="lg" closeOnSelect={false}>
            Large
          </ContextMenuRadioItem>
        </ContextMenuRadioGroup>
      </ContextMenuGroup>
    </>
  );
}

/**
 * Text-editor style context menu over a read-only document: Cut / Copy (disabled without a
 * selection), Select all, and format toggles as checkbox items (Bold, Italic, Wrap lines) plus
 * a Text size radio group that keep the menu open. The document is focusable, so Shift+F10
 * works too. Real text fields inside a context-menu area keep the native menu.
 */
export function EditorContextMenu({
  text,
  label = "Document",
  defaultFormat,
  onFormatChange,
  onCopy,
  contentProps,
  className,
  ...props
}: EditorContextMenuProps) {
  const [format, setFormatState] = React.useState<EditorFormat>({
    bold: false,
    italic: false,
    wrap: true,
    size: "base",
    ...defaultFormat,
  });
  const [area, setArea] = React.useState<HTMLElement | null>(null);
  const setFormat = (next: EditorFormat) => {
    setFormatState(next);
    onFormatChange?.(next);
  };
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim() !== "");
  return (
    <ContextMenu>
      <ContextMenuTrigger longPress {...props} className={cn("rounded-lg border border-border", className)}>
        <article
          ref={setArea}
          tabIndex={0}
          aria-label={label}
          data-slot="editor-context-menu-document"
          className={cn(
            "max-h-72 space-y-3 overflow-auto rounded-lg p-4 leading-relaxed text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring",
            SIZE_CLASS[format.size],
            format.bold && "font-semibold",
            format.italic && "italic",
            format.wrap ? "whitespace-normal" : "whitespace-pre",
          )}
        >
          {paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </article>
      </ContextMenuTrigger>
      <EditorMenu
        area={area}
        format={format}
        setFormat={setFormat}
        onCopy={onCopy}
        contentProps={contentProps}
      />
    </ContextMenu>
  );
}
