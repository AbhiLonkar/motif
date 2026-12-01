import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { User } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SlotClassNames } from "@/lib/compose";
import { useImageStatus, type ImageStatus } from "@/lib/use-image-status";

// Shared with every family via the "compose" lib item; re-exported so variants can import
// them from "./avatar" like the button family does.
export { composeEventHandlers, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

export const avatarVariants = cva(
  [
    // Defaults first so `size: null` / consumer `[--avatar-size:…]` still work.
    "[--avatar-size:2.5rem] [--avatar-status-inset:0.1464]",
    "relative inline-flex size-(--avatar-size) shrink-0 items-center justify-center align-middle select-none",
  ],
  {
    variants: {
      size: {
        xs: "[--avatar-size:1.5rem]",
        sm: "[--avatar-size:2rem]",
        md: "[--avatar-size:2.5rem]",
        lg: "[--avatar-size:3rem]",
        xl: "[--avatar-size:4rem]",
      },
      // --avatar-status-inset: where the status dot's centre sits, as a fraction of the size
      // measured from the bottom-right corner. 0.1464 = 1 - 1/√2 puts it on a circle's edge.
      shape: {
        circle: "rounded-full [--avatar-status-inset:0.1464]",
        rounded: "rounded-[min(var(--radius),25%)] [--avatar-status-inset:0.08]",
        square: "rounded-none [--avatar-status-inset:0.04]",
      },
    },
    defaultVariants: { size: "md", shape: "circle" },
  },
);

type AvatarCvaProps = VariantProps<typeof avatarVariants>;
export type AvatarSize = NonNullable<AvatarCvaProps["size"]>;
export type AvatarShape = NonNullable<AvatarCvaProps["shape"]>;

export type AvatarPresence = "online" | "away" | "busy" | "offline";

/** Default screen-reader labels for each presence status. */
export const AVATAR_STATUS_LABELS: Record<AvatarPresence, string> = {
  online: "Online",
  away: "Away",
  busy: "Busy",
  offline: "Offline",
};

/**
 * Status dot. Size, ring and offset are derived from the avatar's `--avatar-size`, so it sits
 * correctly at every size and shape. Each status also has a shape cue (busy = bar, offline =
 * hollow) so it never relies on colour alone.
 */
export const avatarStatusVariants = cva(
  [
    "[--avatar-status-ring:max(1.5px,calc(var(--avatar-size)*0.05))] [--avatar-status-size:max(0.5rem,calc(var(--avatar-size)*0.28))]",
    "pointer-events-none absolute z-10 block size-(--avatar-status-size) rounded-full",
    "right-[calc(var(--avatar-size)*var(--avatar-status-inset)_-_var(--avatar-status-size)/2)]",
    "bottom-[calc(var(--avatar-size)*var(--avatar-status-inset)_-_var(--avatar-status-size)/2)]",
    // Ring in the surface colour; set --avatar-ring-color on any ancestor (e.g. a card).
    "[box-shadow:0_0_0_var(--avatar-status-ring)_var(--avatar-ring-color,var(--color-background))]",
    "after:absolute after:rounded-full",
  ],
  {
    variants: {
      status: {
        online: "bg-success",
        away: "bg-warning",
        busy: "bg-destructive after:inset-x-[22%] after:inset-y-[41%] after:bg-destructive-foreground",
        offline:
          "bg-muted-foreground after:inset-[28%] after:[background-color:var(--avatar-ring-color,var(--color-background))]",
      },
    },
    defaultVariants: { status: "offline" },
  },
);

/** Ring that separates overlapping avatars in a group; works on any surface. */
const GROUP_RING = "[box-shadow:0_0_0_2px_var(--avatar-ring-color,var(--color-background))]";

/* -------------------------------------------------------------------------------------------------
 * Initials + colour helpers (pure)
 * -----------------------------------------------------------------------------------------------*/

const WORD_START = /[\p{L}\p{N}]/u;

/** User-perceived characters: "👩🏽‍💻" or "é" count as one. */
function graphemes(value: string): string[] {
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(value), (part) => part.segment);
  }
  return Array.from(value);
}

/** Uppercase one grapheme, unless that would change its length ("ß" → "SS"). */
function upper(grapheme: string) {
  const result = grapheme.toUpperCase();
  return Array.from(result).length === Array.from(grapheme).length ? result : grapheme;
}

/**
 * Up to two initials from a display name (first + last word), as graphemes.
 *
 * - `"Ada Lovelace"` → `"AL"`, `"  Plato  "` → `"P"`, `"Jean-Luc Picard"` → `"JP"`
 * - no spaces (e.g. CJK `"李小龙"`) → first character `"李"`
 * - words that start with punctuation use their first letter (`"@ada"` → `"A"`)
 * - emoji words are skipped (`"🙂 Smiley"` → `"S"`); an emoji-only name gives its first emoji
 * - empty / whitespace / `null` / `undefined` → `""`
 */
export function getInitials(name: string | null | undefined): string {
  if (!name) return "";
  const words = name.normalize("NFC").trim().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return "";
  const letters = words
    .map((word) => graphemes(word).find((g) => WORD_START.test(g)))
    .filter((g): g is string => g !== undefined);
  if (letters.length === 0) return graphemes(words.join(""))[0] ?? "";
  const first = letters[0];
  const last = letters.length > 1 ? letters.at(-1) : undefined;
  return [first, last]
    .filter((g): g is string => g !== undefined)
    .map(upper)
    .join("");
}

/** Token-based fill + foreground pairs used by `colorize`. All pass AA in both themes. */
export const AVATAR_COLORS = [
  "bg-primary text-primary-foreground",
  "bg-secondary text-secondary-foreground",
  "bg-accent text-accent-foreground",
  "bg-success text-success-foreground",
  "bg-info text-info-foreground",
  "bg-warning text-warning-foreground",
] as const;

/** Stable 32-bit FNV-1a hash of a string (same result on server and client). */
export function hashString(value: string) {
  let hash = 0x811c9dc5;
  for (const char of value) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Deterministic colour classes for a name. Case and extra spaces don't change the result.
 * Pass your own `palette` (token classes) to customise.
 */
export function getAvatarColor(name: string, palette: readonly string[] = AVATAR_COLORS) {
  const key = name.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
  if (!key || palette.length === 0) return undefined;
  return palette[hashString(key) % palette.length];
}

/* -------------------------------------------------------------------------------------------------
 * Context
 * -----------------------------------------------------------------------------------------------*/

interface AvatarContextValue {
  /** src reported by the mounted AvatarImage (`undefined` when there is none). */
  imageSrc: string | undefined;
  /** "idle" until an AvatarImage reports, and again after it unmounts. */
  imageStatus: ImageStatus;
  name: string | undefined;
  reportImage: (src: string | undefined, status: ImageStatus) => void;
}

const AvatarContext = React.createContext<AvatarContextValue | null>(null);

function useAvatarContext(part: string) {
  const context = React.useContext(AvatarContext);
  if (!context) throw new Error(`<${part}> must be rendered inside <Avatar>.`);
  return context;
}

interface AvatarGroupContextValue {
  size: AvatarSize | null | undefined;
  shape: AvatarShape | null | undefined;
}

const AvatarGroupContext = React.createContext<AvatarGroupContextValue | null>(null);

/* -------------------------------------------------------------------------------------------------
 * Avatar (root)
 * -----------------------------------------------------------------------------------------------*/

export type AvatarProps = React.ComponentProps<"span"> & {
  /** Default `"md"`; inherits the AvatarGroup's size when omitted. `null` = only `--avatar-size`. */
  size?: AvatarSize | null;
  /** Default `"circle"`; inherits the AvatarGroup's shape when omitted. */
  shape?: AvatarShape | null;
  /**
   * Display name. Used for the fallback initials, colour and accessible name, as the image's
   * default `alt`, and for AvatarGroup's list of hidden names.
   */
  name?: string;
};

/**
 * Avatar root. Compose with `AvatarImage`, `AvatarFallback` and `AvatarStatus`.
 *
 * The image is only rendered once it has loaded; until then (and on error, or with no image)
 * the fallback shows. Cached images are reported as loaded on the first render, so there is no
 * fallback flash.
 *
 * State: `data-state="loading" | "loaded" | "error"` on the root (`"error"` also when there is no
 * AvatarImage or its src is empty).
 *
 * CSS variables:
 * - `--avatar-size`: diameter (sizes: xs 1.5rem, sm 2rem, md 2.5rem, lg 3rem, xl 4rem).
 * - `--avatar-ring-color`: ring around the status dot and grouped avatars. Not declared, read
 *   with a `var(--color-background)` fallback, so set it on any ancestor (`[--avatar-ring-color:var(--color-card)]`).
 * - `--avatar-status-inset`: status dot position (set per shape).
 *
 * @example
 * <Avatar name="Ada Lovelace" size="lg">
 *   <AvatarImage src={user.avatarUrl} />
 *   <AvatarFallback colorize delayMs={300} />
 *   <AvatarStatus status="online" />
 * </Avatar>
 */
export function Avatar({ className, size, shape, name, children, ...props }: AvatarProps) {
  const group = React.useContext(AvatarGroupContext);
  const [image, setImage] = React.useState<{ src: string | undefined; status: ImageStatus }>({
    src: undefined,
    status: "idle",
  });

  const reportImage = React.useCallback((src: string | undefined, status: ImageStatus) => {
    setImage((prev) => (prev.src === src && prev.status === status ? prev : { src, status }));
  }, []);

  const context = React.useMemo<AvatarContextValue>(
    () => ({ imageSrc: image.src, imageStatus: image.status, name, reportImage }),
    [image, name, reportImage],
  );

  return (
    <AvatarContext value={context}>
      <span
        data-slot="avatar"
        data-state={image.status === "idle" ? "error" : image.status}
        className={cn(
          avatarVariants({
            size: size === undefined ? group?.size : size,
            shape: shape === undefined ? group?.shape : shape,
          }),
          group && GROUP_RING,
          className,
        )}
        {...props}
      >
        {children}
      </span>
    </AvatarContext>
  );
}

/* -------------------------------------------------------------------------------------------------
 * AvatarImage
 * -----------------------------------------------------------------------------------------------*/

export type AvatarImageProps = Omit<React.ComponentProps<"img">, "src"> & {
  /** Empty, `null` or `undefined` counts as an error (the fallback shows). */
  src?: string | null;
};

/**
 * The photo. Rendered only after it has loaded; a src that changes mid-load never shows the
 * previous image. `alt` defaults to the Avatar's `name` (pass `alt=""` when the name is
 * already visible next to the avatar).
 */
export function AvatarImage({
  src,
  alt,
  className,
  crossOrigin,
  referrerPolicy,
  ...props
}: AvatarImageProps) {
  const { name, reportImage } = useAvatarContext("AvatarImage");
  const url = src ?? undefined;
  const status = useImageStatus(url, { crossOrigin, referrerPolicy });

  // Layout effects run before paint, so the fallback never flashes for a cached image.
  React.useLayoutEffect(() => {
    reportImage(url, status);
  }, [reportImage, url, status]);
  React.useLayoutEffect(() => () => reportImage(undefined, "idle"), [reportImage]);

  if (status !== "loaded") return null;

  return (
    <img
      data-slot="avatar-image"
      src={url}
      alt={alt ?? name ?? ""}
      crossOrigin={crossOrigin}
      referrerPolicy={referrerPolicy}
      className={cn("absolute inset-0 size-full rounded-[inherit] object-cover", className)}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * AvatarFallback
 * -----------------------------------------------------------------------------------------------*/

const MAX_DELAY_MS = 10_000;

function resolveDelay(ms: number | undefined) {
  if (ms === undefined || !Number.isFinite(ms) || ms <= 0) return 0;
  return Math.min(ms, MAX_DELAY_MS);
}

export type AvatarFallbackProps = React.ComponentProps<"span"> & {
  /** Overrides the Avatar's `name` for initials, colour and accessible name. */
  name?: string;
  /** Deterministic background colour from the name (token palette, see `AVATAR_COLORS`). */
  colorize?: boolean;
  /**
   * While an image is loading, wait this long before showing the fallback, so fast loads
   * don't flash initials. Applies when a load starts from nothing or from a shown image;
   * a fallback that is already visible stays visible. Default `0`.
   */
  delayMs?: number;
  /** Shown when there is no name (default: lucide `User`). */
  icon?: React.ReactNode;
};

/**
 * Initials from `name` (or `children`, or an icon), shown while the image loads, when it fails
 * and when there is none. With a name it is exposed as `role="img"` labelled by the name.
 */
export function AvatarFallback({
  name: nameProp,
  colorize = false,
  delayMs,
  icon,
  className,
  children,
  "aria-label": ariaLabel,
  ...props
}: AvatarFallbackProps) {
  const { imageSrc, imageStatus, name: avatarName } = useAvatarContext("AvatarFallback");
  const delay = resolveDelay(delayMs);

  // `closed` = still inside the delay window for the current load. Derived during render when
  // the image src / status changes; the timer below opens it.
  const [gate, setGate] = React.useState(() => ({
    src: imageSrc,
    status: imageStatus,
    closed: imageStatus === "loading" && delay > 0,
  }));
  let current = gate;
  if (gate.src !== imageSrc || gate.status !== imageStatus) {
    const wasVisible = gate.status === "error" || (gate.status === "loading" && !gate.closed);
    current = {
      src: imageSrc,
      status: imageStatus,
      closed: imageStatus === "loading" && delay > 0 && !wasVisible,
    };
    setGate(current);
  }

  const closed = current.closed;
  React.useEffect(() => {
    if (!closed) return;
    const timer = window.setTimeout(() => {
      setGate((prev) => (prev.src === imageSrc && prev.closed ? { ...prev, closed: false } : prev));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [closed, imageSrc, delay]);

  if (imageStatus === "loaded" || closed) return null;

  const name = (nameProp ?? avatarName)?.trim() || undefined;
  const initials = getInitials(name);
  const label = ariaLabel ?? (children === undefined ? name : undefined);

  return (
    <span
      data-slot="avatar-fallback"
      role={label ? "img" : undefined}
      aria-label={label}
      className={cn(
        "absolute inset-0 flex size-full items-center justify-center overflow-hidden rounded-[inherit] bg-muted font-medium text-muted-foreground",
        "text-[length:calc(var(--avatar-size)*0.4)] leading-none [&_svg:not([class*='size-'])]:size-[55%]",
        colorize && name && getAvatarColor(name),
        className,
      )}
      {...props}
    >
      {children ??
        (initials ? <span aria-hidden>{initials}</span> : (icon ?? <User aria-hidden />))}
    </span>
  );
}

/* -------------------------------------------------------------------------------------------------
 * AvatarStatus
 * -----------------------------------------------------------------------------------------------*/

export type AvatarStatusProps = Omit<React.ComponentProps<"span">, "children"> & {
  status: AvatarPresence;
  /** Screen-reader text. Default from `AVATAR_STATUS_LABELS` ("Online"…). `""` hides it. */
  label?: string;
};

/** Presence dot in the bottom-right corner, ringed in the surface colour. */
export function AvatarStatus({ status, label, className, ...props }: AvatarStatusProps) {
  return (
    <span
      data-slot="avatar-status"
      data-status={status}
      className={cn(avatarStatusVariants({ status }), className)}
      {...props}
    >
      <span className="sr-only">{label ?? AVATAR_STATUS_LABELS[status]}</span>
    </span>
  );
}

/* -------------------------------------------------------------------------------------------------
 * AvatarGroup
 * -----------------------------------------------------------------------------------------------*/

export const avatarGroupVariants = cva(
  ["[--avatar-group-spacing:-0.625rem]", "isolate flex max-w-full items-center"],
  {
    variants: {
      // Overlap scales with the avatar size; a positive value adds a gap instead.
      size: {
        xs: "[--avatar-group-spacing:-0.375rem]",
        sm: "[--avatar-group-spacing:-0.5rem]",
        md: "[--avatar-group-spacing:-0.625rem]",
        lg: "[--avatar-group-spacing:-0.75rem]",
        xl: "[--avatar-group-spacing:-1rem]",
      },
    },
  },
);

export type AvatarGroupStacking = "first-on-top" | "last-on-top";
export type AvatarGroupSlot = "item" | "overflow";

export interface AvatarGroupOverflowInfo {
  /** Number of hidden avatars. */
  count: number;
  /** Names of the hidden avatars (from each child's `name` or `aria-label` prop). */
  names: string[];
  /** The hidden child elements, e.g. for a popover. */
  hidden: React.ReactElement[];
}

/** What `renderItem` receives: render an element with these props and `data-slot="avatar-group-item"`. */
export interface AvatarGroupItem {
  index: number;
  /** Rendered items, including the overflow item. */
  count: number;
  overflow: boolean;
  className: string;
  style: React.CSSProperties;
  children: React.ReactNode;
}

export type AvatarGroupProps = React.ComponentProps<"div"> & {
  /** Show at most this many avatars, then a "+N" item. Invalid / missing = show all. */
  max?: number;
  /** Size for every avatar inside (each Avatar can still override it). */
  size?: AvatarSize | null;
  shape?: AvatarShape | null;
  /** Which end of the stack overlaps the other. Default `"first-on-top"`. */
  stacking?: AvatarGroupStacking;
  /** Replaces the default "+N" item. */
  renderOverflow?: (info: AvatarGroupOverflowInfo) => React.ReactNode;
  /** Screen-reader text for the default "+N" item. Default "and N more: names…". */
  overflowLabel?: (info: AvatarGroupOverflowInfo) => string;
  /** Wraps each item (used by animated variants, or to add tooltips). */
  renderItem?: (item: AvatarGroupItem) => React.ReactNode;
  /** Class names for `item` (each wrapper) and `overflow` (the default "+N" element). */
  classNames?: SlotClassNames<AvatarGroupSlot>;
};

const MAX_LISTED_NAMES = 20;
const MAX_OVERFLOW_DIGITS = 99;

type NamedElement = React.ReactElement<{ name?: unknown; "aria-label"?: unknown }>;

function elementName(element: NamedElement) {
  const { name, "aria-label": ariaLabel } = element.props;
  const value = typeof name === "string" ? name : typeof ariaLabel === "string" ? ariaLabel : "";
  return value.trim();
}

function defaultOverflowLabel({ count, names }: AvatarGroupOverflowInfo) {
  if (names.length === 0) return `and ${count} more`;
  const listed = names.slice(0, MAX_LISTED_NAMES);
  const rest = count - listed.length;
  return `and ${count} more: ${listed.join(", ")}${rest > 0 ? `, and ${rest} others` : ""}`;
}

/** Splits children into visible and hidden avatars for a given `max`. */
export function getAvatarGroupItems(children: React.ReactNode, max: number | undefined) {
  const items = React.Children.toArray(children).filter((child): child is NamedElement =>
    React.isValidElement(child),
  );
  const limit =
    max === undefined || !Number.isFinite(max)
      ? items.length
      : Math.min(items.length, Math.max(1, Math.floor(max)));
  const visible = items.slice(0, limit);
  const hidden = items.slice(limit);
  const names = hidden.map(elementName).filter(Boolean);
  return { total: items.length, visible, hidden, names };
}

/**
 * Overlapping stack of avatars with a "+N" overflow item. Exposed as `role="group"` with an
 * accessible name (default "N people"); the overflow item lists the hidden names for screen
 * readers. Every avatar gets a ring in `--avatar-ring-color` (default: the background token).
 *
 * CSS variables: `--avatar-group-spacing` (negative = overlap, per size; md `-0.625rem`).
 */
export function AvatarGroup({
  className,
  classNames,
  children,
  max,
  size,
  shape,
  stacking = "first-on-top",
  renderOverflow,
  overflowLabel = defaultOverflowLabel,
  renderItem,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...props
}: AvatarGroupProps) {
  const { total, visible, hidden, names } = getAvatarGroupItems(children, max);
  const context = React.useMemo<AvatarGroupContextValue>(() => ({ size, shape }), [size, shape]);
  const hasOverflow = hidden.length > 0;
  const count = visible.length + (hasOverflow ? 1 : 0);
  const itemClassName = cn(
    "relative inline-flex shrink-0 not-first:ms-(--avatar-group-spacing)",
    classNames?.item,
  );

  const renderSlot = (index: number, key: React.Key, content: React.ReactNode) => {
    const overflow = hasOverflow && index === count - 1;
    const style: React.CSSProperties = {
      zIndex: stacking === "first-on-top" ? count - index : index + 1,
    };
    if (renderItem) {
      return (
        <React.Fragment key={key}>
          {renderItem({
            index,
            count,
            overflow,
            className: itemClassName,
            style,
            children: content,
          })}
        </React.Fragment>
      );
    }
    return (
      <span key={key} data-slot="avatar-group-item" className={itemClassName} style={style}>
        {content}
      </span>
    );
  };

  let overflowNode: React.ReactNode = null;
  if (hasOverflow) {
    const info: AvatarGroupOverflowInfo = { count: hidden.length, names, hidden };
    overflowNode = renderOverflow ? (
      renderOverflow(info)
    ) : (
      <span
        data-slot="avatar-group-overflow"
        className={cn(
          avatarVariants({ size, shape }),
          GROUP_RING,
          "bg-muted font-medium text-muted-foreground tabular-nums",
          "text-[length:calc(var(--avatar-size)*0.36)] leading-none",
          classNames?.overflow,
        )}
      >
        <span aria-hidden>
          {hidden.length > MAX_OVERFLOW_DIGITS ? `${MAX_OVERFLOW_DIGITS}+` : `+${hidden.length}`}
        </span>
        <span className="sr-only">{overflowLabel(info)}</span>
      </span>
    );
  }

  return (
    <AvatarGroupContext value={context}>
      <div
        role="group"
        data-slot="avatar-group"
        aria-label={
          ariaLabel ??
          (ariaLabelledBy ? undefined : `${total} ${total === 1 ? "person" : "people"}`)
        }
        aria-labelledby={ariaLabelledBy}
        className={cn(avatarGroupVariants({ size }), className)}
        {...props}
      >
        {visible.map((child, index) => renderSlot(index, child.key ?? index, child))}
        {hasOverflow && renderSlot(count - 1, "avatar-group-overflow", overflowNode)}
      </div>
    </AvatarGroupContext>
  );
}
