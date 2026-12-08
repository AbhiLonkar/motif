import * as React from "react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMediaQuery } from "@/lib/use-media-query";
import { OverlayDepthProvider, OverlayPortal, useOverlay, useVisualViewportVars } from "@/lib/overlay";
import { useHotkeys } from "@/lib/use-hotkeys";
import { Command, useCommandClose, type CommandProps } from "./command";

export interface CommandPaletteProps extends Omit<CommandProps, "onEscape"> {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * Combo(s) that toggle the palette. Default "Mod+K" (⌘K / Ctrl+K). `false` registers none
   * (useful when the app already owns the shortcut).
   */
  hotkey?: string | readonly string[] | false;
  /** Accessible name for the dialog. */
  label?: string;
  /** Keep the query and page stack when the palette closes. Default false (reset). */
  rememberState?: boolean;
  /** Portal target. `null` renders in place. */
  container?: HTMLElement | null;
  className?: string;
  /** Class for the backdrop. */
  backdropClassName?: string;
  dir?: "ltr" | "rtl";
  children?: React.ReactNode;
}

const MOBILE_BELOW = 640;

/**
 * The ⌘K palette: a modal dialog wrapping `<Command>`.
 *
 * Uses the shared overlay foundations (focus trap, scroll lock, inert background, layer
 * stack, focus return). Positioned near the top on desktop and full-screen on phones, where
 * the on-screen keyboard leaves very little room.
 */
export function CommandPalette({
  open: openProp,
  defaultOpen,
  onOpenChange,
  hotkey = "Mod+K",
  label = "Command palette",
  rememberState = false,
  container,
  className,
  backdropClassName,
  dir,
  children,
  value,
  defaultValue,
  onValueChange,
  pages,
  defaultPages,
  onPagesChange,
  ...commandProps
}: CommandPaletteProps) {
  const [open, setOpen] = useControllableState<boolean>({
    value: openProp,
    defaultValue: defaultOpen ?? false,
    onChange: onOpenChange,
  });
  const reduceMotion = useReducedMotionConfig();
  const isMobile = useMediaQuery(`(max-width: ${MOBILE_BELOW - 1}px)`);

  const combos = hotkey === false ? [] : typeof hotkey === "string" ? [hotkey] : hotkey;
  useHotkeys(
    combos,
    () => setOpen(!open),
    // Must fire while the user is typing in a form field, which is most of the time.
    { allowInInputs: true, enabled: combos.length > 0, description: "Command palette" },
  );

  /**
   * Remounts the Command on each open, which clears the query and the page stack.
   *
   * This is React's "adjust state when a prop changes" pattern (set state during render, not in
   * an effect): the re-render happens before the browser paints, so the stale query is never
   * shown. `rememberState` keeps one key, so the Command is never remounted.
   */
  const [openCount, setOpenCount] = React.useState(0);
  const [lastOpen, setLastOpen] = React.useState(open);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setOpenCount((count) => count + 1);
  }
  const resetKey = rememberState ? 0 : openCount;

  return (
    <AnimatePresence>
      {open ? (
        <PaletteSurface
          key="palette"
          resetKey={resetKey}
          label={label}
          container={container}
          className={className}
          backdropClassName={backdropClassName}
          dir={dir}
          isMobile={isMobile === true}
          reduceMotion={reduceMotion === true}
          onClose={() => setOpen(false)}
          commandProps={{
            ...commandProps,
            value,
            defaultValue,
            onValueChange,
            pages,
            defaultPages,
            onPagesChange,
          }}
        >
          {children}
        </PaletteSurface>
      ) : null}
    </AnimatePresence>
  );
}

function PaletteSurface({
  resetKey,
  label,
  container,
  className,
  backdropClassName,
  dir,
  isMobile,
  reduceMotion,
  onClose,
  commandProps,
  children,
}: {
  resetKey: number;
  label: string;
  container: HTMLElement | null | undefined;
  className: string | undefined;
  backdropClassName: string | undefined;
  dir: "ltr" | "rtl" | undefined;
  isMobile: boolean;
  reduceMotion: boolean;
  onClose: () => void;
  commandProps: Omit<CommandProps, "onEscape" | "children">;
  children?: React.ReactNode;
}) {
  const [content, setContent] = React.useState<HTMLElement | null>(null);
  const [root, setRoot] = React.useState<HTMLElement | null>(null);

  useVisualViewportVars(true, content);
  useOverlay({
    open: true,
    onClose,
    element: content,
    root,
    modal: true,
    // The Command input focuses itself; focusing the first tabbable would be the same
    // element, but being explicit avoids focusing a close button in custom layouts.
    initialFocus: () => content?.querySelector<HTMLElement>('[data-slot="command-input"]') ?? null,
  });

  const transition = reduceMotion
    ? { duration: duration.fast, ease: ease.out }
    : { duration: duration.base, ease: ease.out };

  return (
    <OverlayPortal container={container}>
      <div ref={setRoot} dir={dir} data-slot="command-palette-root">
        <motion.div
          data-slot="command-palette-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: duration.fast, ease: ease.out }}
          onPointerDown={onClose}
          className={cn("fixed inset-0 z-(--z-modal) bg-foreground/30", backdropClassName)}
        />
        <div
          className={cn(
            "fixed inset-0 z-(--z-modal) flex justify-center p-4",
            isMobile ? "items-stretch p-0" : "items-start pt-[12vh]",
          )}
          // Presses on the padding around the panel close it; the panel stops them.
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <motion.div
            ref={setContent}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            data-slot="command-palette"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -8 }}
            animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: -8 }}
            transition={transition}
            style={
              isMobile
                ? { maxHeight: "var(--visual-viewport-height, 100dvh)" }
                : { maxHeight: "min(32rem, var(--visual-viewport-height, 100dvh))" }
            }
            className={cn(
              "flex w-full flex-col overflow-hidden border border-border bg-popover text-popover-foreground shadow-lg",
              isMobile ? "h-full rounded-none" : "max-w-xl rounded-xl",
              className,
            )}
          >
            <OverlayDepthProvider>
              <Command
                {...commandProps}
                key={resetKey}
                onEscape={onClose}
                className="min-h-0 flex-1 rounded-none"
              >
                <PaletteCloseBinding onClose={onClose} />
                {children}
              </Command>
            </OverlayDepthProvider>
          </motion.div>
        </div>
      </div>
    </OverlayPortal>
  );
}

/** Tells the Command how to close the palette after a selection resolves. */
function PaletteCloseBinding({ onClose }: { onClose: () => void }) {
  useCommandClose(onClose);
  return null;
}

/* -------------------------------------------------------------------------------------------------
 * Recent items
 * -----------------------------------------------------------------------------------------------*/

export interface UseRecentCommandsOptions {
  /** localStorage key. */
  storageKey?: string;
  /** Keep at most this many. Default 5. */
  max?: number;
}

/**
 * Recently used command values, persisted in localStorage.
 *
 * Every storage access is wrapped: private windows, blocked site data and quota errors must
 * never break the palette, so a failure simply means recents are not remembered.
 */
export function useRecentCommands({
  storageKey = "motif-command-recents",
  max = 5,
}: UseRecentCommandsOptions = {}) {
  const [recents, setRecents] = React.useState<readonly string[]>(() => read(storageKey, max));

  const push = React.useCallback(
    (value: string) => {
      setRecents((previous) => {
        const next = [value, ...previous.filter((item) => item !== value)].slice(0, Math.max(1, max));
        write(storageKey, next);
        return next;
      });
    },
    [storageKey, max],
  );

  const clear = React.useCallback(() => {
    setRecents([]);
    write(storageKey, []);
  }, [storageKey]);

  return { recents, push, clear };
}

function read(key: string, max: number): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string").slice(0, Math.max(1, max));
  } catch {
    return [];
  }
}

function write(key: string, value: readonly string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage unavailable or full: recents simply aren't remembered.
  }
}
