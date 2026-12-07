import * as React from "react";

/* -------------------------------------------------------------------------------------------------
 * Platform
 * -----------------------------------------------------------------------------------------------*/

/** "mac" covers macOS and iOS / iPadOS (⌘ is the primary modifier there). */
export type HotkeyPlatform = "mac" | "other";

/** Detect the platform once per call. SSR-safe ("other" without `navigator`). */
export function getHotkeyPlatform(): HotkeyPlatform {
  if (typeof navigator === "undefined") return "other";
  const data = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData;
  const source = data?.platform || navigator.platform || navigator.userAgent || "";
  return /mac|iphone|ipad|ipod/i.test(source) ? "mac" : "other";
}

const subscribeNoop = () => () => {};

/**
 * The platform for rendering (Kbd, menu shortcuts). Returns "other" during SSR and hydration,
 * then the real platform, so server and client markup match.
 */
export function useHotkeyPlatform(override?: HotkeyPlatform): HotkeyPlatform {
  const detected = React.useSyncExternalStore(subscribeNoop, getHotkeyPlatform, () => "other");
  return override ?? detected;
}

/* -------------------------------------------------------------------------------------------------
 * Parsing
 * -----------------------------------------------------------------------------------------------*/

export interface ParsedHotkey {
  /** The platform-aware primary modifier: ⌘ on mac, Ctrl elsewhere. */
  mod: boolean;
  ctrl: boolean;
  meta: boolean;
  alt: boolean;
  shift: boolean;
  /** Normalised key (lowercase `KeyboardEvent.key`), e.g. "k", "escape", "arrowup", "/", "f8". */
  key: string;
}

const KEY_ALIASES: Record<string, string> = {
  esc: "escape",
  return: "enter",
  space: " ",
  spacebar: " ",
  up: "arrowup",
  down: "arrowdown",
  left: "arrowleft",
  right: "arrowright",
  del: "delete",
  ins: "insert",
  plus: "+",
  minus: "-",
  comma: ",",
  period: ".",
  slash: "/",
  pageup: "pageup",
  pagedown: "pagedown",
};

/**
 * Parse "Mod+Shift+K", "Alt+T", "F8", "Shift+?", "Mod+Plus". Modifier names are case-insensitive:
 * `Mod`, `Ctrl` / `Control`, `Meta` / `Cmd` / `Command`, `Alt` / `Option` / `Opt`, `Shift`.
 */
export function parseHotkey(combo: string): ParsedHotkey {
  const result: ParsedHotkey = {
    mod: false,
    ctrl: false,
    meta: false,
    alt: false,
    shift: false,
    key: "",
  };
  // "Mod++" means Mod + "+": split on "+" that is not the last character.
  const parts = combo.trim().split(/\+(?!$)/);
  for (const raw of parts) {
    const part = raw.trim().toLowerCase();
    if (part === "mod") result.mod = true;
    else if (part === "ctrl" || part === "control") result.ctrl = true;
    else if (part === "meta" || part === "cmd" || part === "command" || part === "super")
      result.meta = true;
    else if (part === "alt" || part === "option" || part === "opt") result.alt = true;
    else if (part === "shift") result.shift = true;
    else result.key = KEY_ALIASES[part] ?? part;
  }
  return result;
}

/** Resolve `Mod` for a platform: ⌘ (meta) on mac, Ctrl elsewhere. */
export function resolveHotkey(hotkey: ParsedHotkey, platform: HotkeyPlatform) {
  return {
    ctrl: hotkey.ctrl || (hotkey.mod && platform !== "mac"),
    meta: hotkey.meta || (hotkey.mod && platform === "mac"),
    alt: hotkey.alt,
    shift: hotkey.shift,
    key: hotkey.key,
  };
}

const CODE_BY_KEY: Record<string, string> = {
  " ": "Space",
  "/": "Slash",
  "\\": "Backslash",
  ",": "Comma",
  ".": "Period",
  ";": "Semicolon",
  "'": "Quote",
  "`": "Backquote",
  "-": "Minus",
  "=": "Equal",
  "[": "BracketLeft",
  "]": "BracketRight",
};

/** The physical `KeyboardEvent.code` for a normalised key (US layout positions). */
export function hotkeyCode(key: string) {
  if (/^[a-z]$/.test(key)) return `Key${key.toUpperCase()}`;
  if (/^[0-9]$/.test(key)) return `Digit${key}`;
  if (CODE_BY_KEY[key]) return CODE_BY_KEY[key];
  // Named keys: "escape" → "Escape", "arrowup" → "ArrowUp", "f8" → "F8".
  if (/^f\d{1,2}$/.test(key)) return key.toUpperCase();
  const named: Record<string, string> = {
    arrowup: "ArrowUp",
    arrowdown: "ArrowDown",
    arrowleft: "ArrowLeft",
    arrowright: "ArrowRight",
    pageup: "PageUp",
    pagedown: "PageDown",
  };
  return named[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
}

export interface MatchHotkeyOptions {
  platform?: HotkeyPlatform;
  /**
   * Match the physical key (`event.code`, US positions) instead of the produced character:
   * "Mod+Z" stays on the same key in AZERTY / Dvorak. Default false (character match).
   */
  useCode?: boolean;
}

/**
 * True when `event` is exactly this combo. Modifiers must match exactly, except Shift for
 * punctuation that needs it ("?" is Shift+/ on many layouts). With Alt held, mac produces special
 * characters (Alt+T → "†"), so Alt combos also match on `event.code`.
 */
export function matchHotkey(
  event: Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey">,
  hotkey: string | ParsedHotkey,
  { platform = getHotkeyPlatform(), useCode = false }: MatchHotkeyOptions = {},
) {
  const parsed = typeof hotkey === "string" ? parseHotkey(hotkey) : hotkey;
  const want = resolveHotkey(parsed, platform);
  if (!want.key) return false;
  if (event.ctrlKey !== want.ctrl || event.metaKey !== want.meta || event.altKey !== want.alt) {
    return false;
  }
  const punctuation = want.key.length === 1 && !/[a-z0-9 ]/.test(want.key);
  if (!punctuation || parsed.shift) {
    if (event.shiftKey !== want.shift) return false;
  }
  const code = hotkeyCode(want.key);
  if (useCode) return event.code === code;
  const key = (event.key ?? "").toLowerCase();
  if (key === want.key) return true;
  return want.alt && event.code === code;
}

/* -------------------------------------------------------------------------------------------------
 * Formatting (shared by Kbd and menu shortcuts)
 * -----------------------------------------------------------------------------------------------*/

export interface HotkeyPart {
  /** What is shown: "⌘", "Ctrl", "K", "↑". */
  symbol: string;
  /** What is read: "Command", "Control", "K", "Up arrow". */
  label: string;
}

export interface FormattedHotkey {
  parts: HotkeyPart[];
  /** Visual text: "⌘K" on mac, "Ctrl+K" elsewhere. */
  text: string;
  /** Accessible text: "Command K" / "Control K". */
  label: string;
}

const NAMED_KEYS: Record<string, { mac: string; other: string; label: string }> = {
  enter: { mac: "↩", other: "Enter", label: "Enter" },
  escape: { mac: "Esc", other: "Esc", label: "Escape" },
  backspace: { mac: "⌫", other: "Backspace", label: "Backspace" },
  delete: { mac: "⌦", other: "Del", label: "Delete" },
  tab: { mac: "⇥", other: "Tab", label: "Tab" },
  " ": { mac: "Space", other: "Space", label: "Space" },
  arrowup: { mac: "↑", other: "↑", label: "Up arrow" },
  arrowdown: { mac: "↓", other: "↓", label: "Down arrow" },
  arrowleft: { mac: "←", other: "←", label: "Left arrow" },
  arrowright: { mac: "→", other: "→", label: "Right arrow" },
  home: { mac: "Home", other: "Home", label: "Home" },
  end: { mac: "End", other: "End", label: "End" },
  pageup: { mac: "PgUp", other: "PgUp", label: "Page up" },
  pagedown: { mac: "PgDn", other: "PgDn", label: "Page down" },
  "/": { mac: "/", other: "/", label: "Slash" },
  "?": { mac: "?", other: "?", label: "Question mark" },
  ",": { mac: ",", other: ",", label: "Comma" },
  ".": { mac: ".", other: ".", label: "Period" },
  "+": { mac: "+", other: "+", label: "Plus" },
  "-": { mac: "-", other: "-", label: "Minus" },
  "=": { mac: "=", other: "=", label: "Equals" },
  "[": { mac: "[", other: "[", label: "Left bracket" },
  "]": { mac: "]", other: "]", label: "Right bracket" },
  "\\": { mac: "\\", other: "\\", label: "Backslash" },
};

function keyPart(key: string, platform: HotkeyPlatform): HotkeyPart {
  const named = NAMED_KEYS[key];
  if (named) return { symbol: platform === "mac" ? named.mac : named.other, label: named.label };
  if (/^f\d{1,2}$/.test(key)) return { symbol: key.toUpperCase(), label: key.toUpperCase() };
  const symbol = key.length === 1 ? key.toUpperCase() : key.charAt(0).toUpperCase() + key.slice(1);
  return { symbol, label: symbol };
}

/**
 * Format a combo for display. Mac: modifier symbols in Apple's order (⌃⌥⇧⌘) with no separator
 * ("⇧⌘K"); elsewhere: "Ctrl+Shift+K". The accessible label spells modifiers out ("Shift
 * Command K") so screen readers never read symbol names.
 */
export function formatHotkey(
  combo: string,
  platform: HotkeyPlatform = getHotkeyPlatform(),
): FormattedHotkey {
  const resolved = resolveHotkey(parseHotkey(combo), platform);
  const mac = platform === "mac";
  const parts: HotkeyPart[] = [];
  if (mac) {
    if (resolved.ctrl) parts.push({ symbol: "⌃", label: "Control" });
    if (resolved.alt) parts.push({ symbol: "⌥", label: "Option" });
    if (resolved.shift) parts.push({ symbol: "⇧", label: "Shift" });
    if (resolved.meta) parts.push({ symbol: "⌘", label: "Command" });
  } else {
    if (resolved.ctrl) parts.push({ symbol: "Ctrl", label: "Control" });
    if (resolved.meta) parts.push({ symbol: "Win", label: "Windows" });
    if (resolved.alt) parts.push({ symbol: "Alt", label: "Alt" });
    if (resolved.shift) parts.push({ symbol: "Shift", label: "Shift" });
  }
  if (resolved.key) parts.push(keyPart(resolved.key, platform));
  return {
    parts,
    text: parts.map((p) => p.symbol).join(mac ? "" : "+"),
    label: parts.map((p) => p.label).join(" "),
  };
}

/**
 * The `aria-keyshortcuts` value for a combo ("Mod+Shift+K" → "Meta+Shift+K" on mac,
 * "Control+Shift+K" elsewhere).
 */
export function ariaKeyShortcuts(combo: string, platform: HotkeyPlatform = getHotkeyPlatform()) {
  const r = resolveHotkey(parseHotkey(combo), platform);
  const keys: string[] = [];
  if (r.ctrl) keys.push("Control");
  if (r.meta) keys.push("Meta");
  if (r.alt) keys.push("Alt");
  if (r.shift) keys.push("Shift");
  if (r.key) {
    const code = hotkeyCode(r.key);
    keys.push(
      r.key === " "
        ? "Space"
        : r.key.length === 1
          ? r.key.toUpperCase()
          : code.startsWith("Key") || code.startsWith("Digit")
            ? r.key.toUpperCase()
            : code,
    );
  }
  return keys.join("+");
}

/* -------------------------------------------------------------------------------------------------
 * useHotkeys
 * -----------------------------------------------------------------------------------------------*/

export type HotkeyHandler = (event: KeyboardEvent, hotkey: string) => void;

export interface UseHotkeysOptions extends MatchHotkeyOptions {
  /** Default true. */
  enabled?: boolean;
  /**
   * Scope. Default: global (one shared document listener). An element (or ref) scopes the
   * shortcut to keys pressed while focus is inside it.
   */
  target?: HTMLElement | React.RefObject<HTMLElement | null> | null;
  /**
   * Also fire while typing in an input, textarea, select or contenteditable. Default false: a
   * shortcut never hijacks typing.
   */
  allowInInputs?: boolean;
  /** Call `preventDefault()` on a match. Default true. */
  preventDefault?: boolean;
  /** Fire again while the key is held (auto-repeat). Default false. */
  repeat?: boolean;
  /** Shown in the development duplicate warning. */
  description?: string;
}

/** True for events typed into a text field / contenteditable. */
export function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  if (target instanceof HTMLInputElement) {
    return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"].includes(
      target.type,
    );
  }
  return target.closest("[contenteditable]:not([contenteditable=false])") !== null;
}

function isProduction() {
  const env = (globalThis as unknown as { process?: { env?: { NODE_ENV?: string } } }).process?.env;
  return env?.NODE_ENV === "production";
}

interface Binding {
  hotkeys: { combo: string; parsed: ParsedHotkey }[];
  handle: (event: KeyboardEvent) => void;
}

/**
 * Page-level registry of global bindings (the allowed kind of module state: subscribers only).
 * One document `keydown` listener exists while at least one global binding is registered.
 */
const globalBindings = new Set<Binding>();
const warned = new Set<string>();

function onGlobalKeyDown(event: KeyboardEvent) {
  for (const binding of [...globalBindings]) binding.handle(event);
}

function signature(parsed: ParsedHotkey, platform: HotkeyPlatform) {
  const r = resolveHotkey(parsed, platform);
  return `${r.ctrl ? "c" : ""}${r.meta ? "m" : ""}${r.alt ? "a" : ""}${r.shift ? "s" : ""}+${r.key}`;
}

function registerGlobal(binding: Binding, description?: string) {
  if (!isProduction()) {
    const platform = getHotkeyPlatform();
    for (const { combo, parsed } of binding.hotkeys) {
      const sig = signature(parsed, platform);
      const clash = [...globalBindings].some((other) =>
        other.hotkeys.some((h) => signature(h.parsed, platform) === sig),
      );
      if (clash && !warned.has(sig)) {
        warned.add(sig);
        console.warn(
          `[motif] useHotkeys: "${combo}"${description ? ` (${description})` : ""} is already bound globally; both handlers will run. Scope one of them with \`target\` or disable it.`,
        );
      }
    }
  }
  if (globalBindings.size === 0 && typeof document !== "undefined") {
    document.addEventListener("keydown", onGlobalKeyDown);
  }
  globalBindings.add(binding);
  return () => {
    globalBindings.delete(binding);
    if (globalBindings.size === 0 && typeof document !== "undefined") {
      document.removeEventListener("keydown", onGlobalKeyDown);
    }
  };
}

/** Number of registered global bindings (tests / diagnostics). */
export function getGlobalHotkeyCount() {
  return globalBindings.size;
}

/**
 * Keyboard shortcuts with a platform-aware `Mod` (⌘ on mac, Ctrl elsewhere).
 *
 * - **Scope:** global by default (one shared document listener for every binding on the page),
 *   or an element (`target`) for shortcuts that only apply while focus is inside it.
 * - Ignores keys typed into inputs / textareas / selects / contenteditable unless
 *   `allowInInputs`; never fires during IME composition; ignores auto-repeat unless `repeat`.
 * - `useCode` matches the physical key (layout independent).
 * - Cleans up on unmount; warns in development when a global combo is bound twice.
 *
 * ```tsx
 * useHotkeys("Mod+K", () => setOpen(true));
 * useHotkeys(["Mod+S", "Mod+Shift+S"], (event, combo) => save(combo));
 * ```
 */
export function useHotkeys(
  hotkeys: string | readonly string[],
  handler: HotkeyHandler,
  {
    enabled = true,
    target,
    allowInInputs = false,
    preventDefault = true,
    repeat = false,
    useCode = false,
    platform,
    description,
  }: UseHotkeysOptions = {},
) {
  const handlerRef = React.useRef(handler);
  React.useEffect(() => {
    handlerRef.current = handler;
  });

  const list = typeof hotkeys === "string" ? [hotkeys] : hotkeys;
  // A stable key for the effect: arrays passed inline must not re-register every render.
  const key = list.join("\u0000");
  const [scopeElement, setScopeElement] = React.useState<HTMLElement | null>(null);
  const isRefTarget = target !== undefined && target !== null && !(target instanceof HTMLElement);

  // Refs are read after commit (never during render).
  React.useEffect(() => {
    if (!isRefTarget) return;
    const node = (target as React.RefObject<HTMLElement | null>).current;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ref targets are only known after commit
    setScopeElement((current) => (current === node ? current : node));
  });

  const element = target instanceof HTMLElement ? target : isRefTarget ? scopeElement : null;
  const scoped = target !== undefined && target !== null;

  React.useEffect(() => {
    if (!enabled || key === "") return;
    if (scoped && !element) return;
    const combos = key.split("\u0000");
    const binding: Binding = {
      hotkeys: combos.map((combo) => ({ combo, parsed: parseHotkey(combo) })),
      handle: (event) => {
        if (event.defaultPrevented) return;
        // IME: keystrokes while composing belong to the composition.
        if (event.isComposing || event.keyCode === 229) return;
        if (event.repeat && !repeat) return;
        if (!allowInInputs && isTypingTarget(event.target)) return;
        for (const { combo, parsed } of binding.hotkeys) {
          if (matchHotkey(event, parsed, { platform, useCode })) {
            if (preventDefault) event.preventDefault();
            handlerRef.current(event, combo);
            return;
          }
        }
      },
    };
    if (element) {
      element.addEventListener("keydown", binding.handle);
      return () => element.removeEventListener("keydown", binding.handle);
    }
    return registerGlobal(binding, description);
  }, [
    enabled,
    key,
    scoped,
    element,
    allowInInputs,
    preventDefault,
    repeat,
    useCode,
    platform,
    description,
  ]);
}
