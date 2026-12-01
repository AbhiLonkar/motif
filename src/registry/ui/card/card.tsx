import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { useReducedMotionConfig } from "motion/react";
import { Check, CircleAlert, ImageOff, Inbox, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { useImageStatus } from "@/lib/use-image-status";

// Re-exported so variant files only need "./card".
export { composeEventHandlers, dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Variants
 * -----------------------------------------------------------------------------------------------*/

export const cardVariants = cva(
  [
    "group/card relative isolate flex max-w-full min-w-0 flex-col overflow-hidden rounded-xl text-card-foreground",
    "[--card-gap:1.5rem] [--card-media-ratio:16/9] [--card-media-width:40%] [--card-padding:1.5rem]",
    "gap-(--card-gap) py-(--card-padding)",
    "transition-[border-color,box-shadow,background-color,opacity] duration-motion-fast ease-motion-out",
    // Selectable cards are focusable themselves; link cards show the ring when their link is focused.
    "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "has-[[data-slot=card-link]:focus-visible]:ring-2 has-[[data-slot=card-link]:focus-visible]:ring-ring",
    "has-[[data-slot=card-link]:focus-visible]:ring-offset-2 has-[[data-slot=card-link]:focus-visible]:ring-offset-background",
    "data-selectable:cursor-pointer data-selectable:select-none",
    "has-[[data-slot=card-link]:not([aria-disabled])]:hover:border-primary/50 data-selectable:not-data-disabled:hover:border-primary/50",
    "data-[state=selected]:border-primary data-[state=selected]:bg-accent/40 data-[state=selected]:inset-ring data-[state=selected]:inset-ring-primary",
    "data-disabled:cursor-not-allowed data-disabled:opacity-60",
  ],
  {
    variants: {
      variant: {
        default: "border border-border bg-card shadow-xs",
        outline: "border border-border bg-background",
        elevated:
          "border border-transparent bg-card shadow-lg shadow-foreground/5 dark:border-border dark:shadow-none",
        ghost: "border border-transparent bg-transparent",
      },
      size: {
        sm: "[--card-gap:1rem] [--card-padding:1rem]",
        md: "[--card-gap:1.5rem] [--card-padding:1.5rem]",
        lg: "[--card-gap:1.5rem] [--card-padding:2rem]",
      },
    },
    defaultVariants: { variant: "default", size: "md" },
  },
);

type CvaProps = VariantProps<typeof cardVariants>;
export type CardVariant = NonNullable<CvaProps["variant"]>;
export type CardSize = NonNullable<CvaProps["size"]>;
/** `horizontal` puts media beside the content from the `md` breakpoint up; mobile always stacks. */
export type CardOrientation = "vertical" | "horizontal";
/** How the card behaves: plain container, standalone checkbox, or radio inside a single CardGroup. */
export type CardMode = "static" | "checkbox" | "radio";

/* -------------------------------------------------------------------------------------------------
 * Contexts
 * -----------------------------------------------------------------------------------------------*/

interface CardContextValue {
  orientation: CardOrientation;
  disabled: boolean;
  selected: boolean;
  mode: CardMode;
  titleId?: string;
  descriptionId?: string;
}

const CardContext = React.createContext<CardContextValue | null>(null);

/** Card state for custom parts (e.g. a selection badge). `null` outside a Card. */
export function useCardContext() {
  return React.useContext(CardContext);
}

interface RovingItem {
  node: HTMLElement;
  value: string;
  disabled: boolean;
}

const EMPTY_VALUES: readonly string[] = [];
const getEmptyValues = () => EMPTY_VALUES;

function byDomOrder(a: RovingItem, b: RovingItem) {
  return a.node.compareDocumentPosition(b.node) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
}

/**
 * Tiny external store of the cards registered in a CardGroup, in DOM order. Cards register
 * from their ref callback (commit phase), and the group reads the enabled values through
 * useSyncExternalStore, so the roving tab stop is known without effects or render-time refs.
 */
function createRovingStore() {
  let items: RovingItem[] = [];
  let enabled: readonly string[] = EMPTY_VALUES;
  const listeners = new Set<() => void>();

  const commit = () => {
    items = [...items].sort(byDomOrder);
    const next = items.filter((item) => !item.disabled).map((item) => item.value);
    const changed = next.length !== enabled.length || next.some((v, i) => v !== enabled[i]);
    if (!changed) return;
    enabled = next;
    for (const listener of listeners) listener();
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getEnabledValues: () => enabled,
    /** Enabled items in current DOM order (re-sorted, in case items moved). */
    getEnabledItems() {
      items = [...items].sort(byDomOrder);
      return items.filter((item) => !item.disabled);
    },
    register(item: RovingItem) {
      items = [...items, item];
      commit();
      return () => {
        items = items.filter((i) => i !== item);
        commit();
      };
    },
  };
}

type RovingStore = ReturnType<typeof createRovingStore>;

interface CardGroupContextValue {
  multiple: boolean;
  disabled: boolean;
  isSelected: (value: string) => boolean;
  toggle: (value: string) => void;
  select: (value: string) => void;
  /** Value of the single-mode card that is in the tab order. */
  tabStop: string | undefined;
  store: RovingStore;
}

const CardGroupContext = React.createContext<CardGroupContextValue | null>(null);

/* -------------------------------------------------------------------------------------------------
 * Card
 * -----------------------------------------------------------------------------------------------*/

const NESTED_CONTROL =
  "a[href],button,input,select,textarea,summary,label,[role=button],[role=link],[contenteditable=true]";

/** True when the event started on a button / link / input nested inside the card. */
function fromNestedControl(event: React.SyntheticEvent<HTMLElement>) {
  const target = event.target;
  if (!(target instanceof Element)) return false;
  const control = target.closest(NESTED_CONTROL);
  return (
    control !== null && control !== event.currentTarget && event.currentTarget.contains(control)
  );
}

const ARROW_STEP: Partial<Record<string, number>> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
};

export type CardProps = React.ComponentProps<"div"> & {
  variant?: CardVariant | null;
  /** Sets `--card-padding` / `--card-gap`. Override either with a className or `style`. */
  size?: CardSize | null;
  /** `horizontal`: media beside the content from `md` up (wrap header/content/footer in CardBody). */
  orientation?: CardOrientation;
  /**
   * Replaces the children with a skeleton matching the header / media / content layout, and
   * sets `aria-busy`, `data-loading` and `data-state="loading"`.
   */
  loading?: boolean;
  /** Visually hidden text announced while loading. Default "Loading". */
  loadingLabel?: string;
  /** Custom loading placeholder. Default `<CardSkeleton />`. */
  skeleton?: React.ReactNode;
  /**
   * Dims the card and blocks selection / navigation. Selectable and link cards stay
   * focusable (`aria-disabled`), as required for soft-disabled controls.
   */
  disabled?: boolean;
  /**
   * Makes the whole card a checkbox (`role="checkbox"`, Space / Enter toggle). Cards inside a
   * CardGroup are always selectable (radio in `type="single"`, checkbox in `type="multiple"`).
   * Don't put other interactive elements inside a selectable card.
   */
  selectable?: boolean;
  /** Controlled selection (standalone selectable cards). */
  selected?: boolean;
  defaultSelected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  /** Identity of the card inside a CardGroup. Defaults to an auto id (uncontrolled groups only). */
  value?: string;
};

/**
 * Card container. Static by default; becomes a link card when it contains a `CardLink`,
 * a checkbox with `selectable`, or a radio / checkbox inside a `CardGroup`.
 *
 * Parts: CardHeader, CardTitle, CardDescription, CardAction, CardMedia, CardBody, CardContent,
 * CardFooter, CardLink, CardIndicator, CardSkeleton, CardError, CardEmpty, CardGroup.
 *
 * States: `loading` (built-in skeleton, `aria-busy`), `disabled`, selection
 * (`data-state="selected" | "unselected"` + `aria-checked`). Error and empty states are parts
 * (`<CardError onRetry>` / `<CardEmpty action>`), rendered as children so you control layout;
 * the root can be styled with `has-data-[slot=card-error]:`.
 *
 * CSS variables (override with a className like `[--card-padding:1rem]` or `style`):
 * - `--card-padding`: inner padding of every part (default `1.5rem`, set by `size`).
 * - `--card-gap`: vertical space between parts (default `1.5rem`, set by `size`).
 * - `--card-media-ratio`: CardMedia aspect ratio (default `16/9`).
 * - `--card-media-width`: CardMedia width in `horizontal` orientation (default `40%`).
 *
 * Link cards: put one `<CardLink href>` inside (usually in CardTitle). Its `::after` covers the
 * card, so the whole card is clickable while screen readers hear a single link. Give any other
 * button or link inside the card `relative z-10` so it stays clickable above the overlay
 * (CardAction, CardError's retry and the variant triggers already do).
 */
export function Card({
  className,
  variant,
  size,
  orientation = "vertical",
  loading = false,
  loadingLabel = "Loading",
  skeleton,
  disabled,
  selectable = false,
  selected: selectedProp,
  defaultSelected = false,
  onSelectedChange,
  value,
  children,
  ref,
  onClick,
  onKeyDown,
  ...props
}: CardProps) {
  const group = React.useContext(CardGroupContext);
  const autoId = React.useId();
  const itemValue = value ?? autoId;
  const titleId = `${autoId}-title`;
  const descriptionId = `${autoId}-description`;

  const [ownSelected, setOwnSelected] = useControllableState({
    value: selectedProp,
    defaultValue: defaultSelected,
    onChange: onSelectedChange,
  });

  const mode: CardMode = group
    ? group.multiple
      ? "checkbox"
      : "radio"
    : selectable
      ? "checkbox"
      : "static";
  const interactive = mode !== "static";
  const isSelected = group ? group.isSelected(itemValue) : interactive && ownSelected;
  const isDisabled = Boolean(disabled || group?.disabled);
  const inert = isDisabled || loading;

  const store = group?.store ?? null;
  const registerRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      if (!node || !store) return;
      return store.register({ node, value: itemValue, disabled: isDisabled });
    },
    [store, itemValue, isDisabled],
  );
  const mergedRef = useMergedRefs(ref, registerRef);

  const activate = () => {
    if (inert) return;
    if (group) group.toggle(itemValue);
    else setOwnSelected(!ownSelected);
  };

  const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || fromNestedControl(event)) return;
    activate();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!interactive || event.target !== event.currentTarget) return;
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      if (!event.repeat) activate();
      return;
    }
    if (mode !== "radio" || !group) return;
    const items = group.store.getEnabledItems();
    if (items.length === 0) return;
    const index = items.findIndex((item) => item.node === event.currentTarget);
    let next: RovingItem | undefined;
    if (event.key === "Home") next = items[0];
    else if (event.key === "End") next = items[items.length - 1];
    else {
      const step = ARROW_STEP[event.key];
      if (step === undefined) return;
      const from = index === -1 ? (step > 0 ? -1 : 0) : index;
      next = items[(from + step + items.length) % items.length];
    }
    if (!next) return;
    event.preventDefault();
    next.node.focus();
    group.select(next.value);
  };

  const tabIndex = !interactive
    ? undefined
    : mode === "radio"
      ? group?.tabStop === itemValue
        ? 0
        : -1
      : 0;

  const context = React.useMemo<CardContextValue>(
    () => ({
      orientation,
      disabled: isDisabled,
      selected: isSelected,
      mode,
      titleId,
      descriptionId,
    }),
    [orientation, isDisabled, isSelected, mode, titleId, descriptionId],
  );

  const state = loading
    ? "loading"
    : interactive
      ? isSelected
        ? "selected"
        : "unselected"
      : undefined;

  return (
    <div
      data-slot="card"
      data-state={state}
      data-orientation={orientation}
      data-loading={dataAttr(loading)}
      data-disabled={dataAttr(isDisabled)}
      data-selectable={dataAttr(interactive)}
      aria-busy={loading || undefined}
      role={interactive ? mode : undefined}
      aria-checked={interactive ? isSelected : undefined}
      aria-disabled={interactive && inert ? true : undefined}
      aria-labelledby={interactive ? titleId : undefined}
      aria-describedby={interactive ? descriptionId : undefined}
      tabIndex={tabIndex}
      className={cn(
        cardVariants({ variant, size }),
        orientation === "horizontal" && "md:flex-row md:gap-0 md:py-0",
        className,
      )}
      {...props}
      ref={mergedRef}
      onClick={composeEventHandlers(onClick, handleClick)}
      onKeyDown={composeEventHandlers(onKeyDown, handleKeyDown)}
    >
      <CardContext value={context}>
        {/* A card nested in a selectable card must not join the outer group. */}
        <CardGroupContext value={null}>
          {loading ? (
            <>
              {skeleton ?? <CardSkeleton />}
              <span className="sr-only">{loadingLabel}</span>
            </>
          ) : (
            children
          )}
        </CardGroupContext>
      </CardContext>
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Layout parts
 * -----------------------------------------------------------------------------------------------*/

export type CardHeaderProps = React.ComponentProps<"div">;

/** Title + description, with an optional CardAction pinned to the top-right. */
export function CardHeader({ className, ...props }: CardHeaderProps) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "grid min-w-0 auto-rows-min grid-rows-[auto_auto] items-start gap-1.5 px-(--card-padding)",
        "has-data-[slot=card-action]:grid-cols-[minmax(0,1fr)_auto]",
        className,
      )}
      {...props}
    />
  );
}

export type CardTitleProps = React.ComponentProps<"h3"> & {
  /** Heading level. Default 3. */
  level?: 1 | 2 | 3 | 4 | 5 | 6;
};

/**
 * Card heading. Its id is generated by Card and used as the accessible name of selectable
 * cards; if you pass your own `id`, also pass `aria-labelledby` to the Card.
 */
export function CardTitle({ className, level = 3, id, ...props }: CardTitleProps) {
  const ctx = React.useContext(CardContext);
  const Heading = `h${level}` as const;
  return (
    <Heading
      data-slot="card-title"
      id={id ?? ctx?.titleId}
      className={cn("text-lg leading-snug font-semibold tracking-tight wrap-break-word", className)}
      {...props}
    />
  );
}

export type CardDescriptionProps = React.ComponentProps<"p">;

export function CardDescription({ className, id, ...props }: CardDescriptionProps) {
  const ctx = React.useContext(CardContext);
  return (
    <p
      data-slot="card-description"
      id={id ?? ctx?.descriptionId}
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export type CardActionProps = React.ComponentProps<"div">;

/** Top-right slot inside CardHeader (menu, badge, CardIndicator). Sits above a CardLink overlay. */
export function CardAction({ className, ...props }: CardActionProps) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "relative z-10 col-start-2 row-span-2 row-start-1 flex items-center gap-2 self-start justify-self-end",
        className,
      )}
      {...props}
    />
  );
}

export type CardBodyProps = React.ComponentProps<"div">;

/**
 * Groups header / content / footer. Required for `orientation="horizontal"` (it becomes the
 * column next to the media); harmless in vertical cards.
 */
export function CardBody({ className, ...props }: CardBodyProps) {
  const ctx = React.useContext(CardContext);
  return (
    <div
      data-slot="card-body"
      className={cn(
        "flex min-w-0 flex-col gap-(--card-gap)",
        ctx?.orientation === "horizontal" && "md:flex-1 md:py-(--card-padding)",
        className,
      )}
      {...props}
    />
  );
}

export type CardContentProps = React.ComponentProps<"div">;

export function CardContent({ className, ...props }: CardContentProps) {
  return (
    <div
      data-slot="card-content"
      className={cn("min-w-0 px-(--card-padding)", className)}
      {...props}
    />
  );
}

export type CardFooterProps = React.ComponentProps<"div">;

export function CardFooter({ className, ...props }: CardFooterProps) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-2 px-(--card-padding) [.border-t]:pt-(--card-padding)",
        className,
      )}
      {...props}
    />
  );
}

/* -------------------------------------------------------------------------------------------------
 * Media
 * -----------------------------------------------------------------------------------------------*/

export type CardMediaStatus = "loading" | "loaded" | "error";

export type CardMediaProps = React.ComponentProps<"div"> & {
  /** Image or video URL. A missing / failing URL shows the fallback. Ignored when `children` is set. */
  src?: string;
  /** Alt text. Empty (default) marks the image as decorative. Kept on the fallback when it fails. */
  alt?: string;
  /** Default "image". */
  kind?: "image" | "video";
  /** Aspect ratio as a number (e.g. `4 / 3`); non-finite or <= 0 keeps `--card-media-ratio`. */
  ratio?: number;
  /** Shown when the media fails to load. Default: an "image off" icon. */
  fallback?: React.ReactNode;
  /** Extra props for the `<video>` (autoPlay, loop, muted, poster, controls…). */
  videoProps?: Omit<React.ComponentProps<"video">, "src">;
  /** Class names for `image` (the img / video) and `fallback`. */
  classNames?: SlotClassNames<"image" | "fallback">;
};

/**
 * Full-bleed media with a stable aspect ratio. Images are tracked with useImageStatus: a
 * pulsing placeholder while loading, then the image, or the fallback (keeping `alt` as its
 * accessible name) when it fails. `data-state` is `loading | loaded | error`. Pass `children`
 * to render your own media (no status tracking).
 *
 * In a vertical card it bleeds to the edges when first or last; in a horizontal card it fills
 * the `--card-media-width` column from `md` up and stacks on mobile.
 */
export function CardMedia({
  className,
  classNames,
  src,
  alt = "",
  kind = "image",
  ratio,
  fallback,
  videoProps,
  style,
  children,
  ...props
}: CardMediaProps) {
  const ctx = React.useContext(CardContext);
  const reduceMotion = useReducedMotionConfig();
  const custom = children !== undefined && children !== null;
  const imageStatus = useImageStatus(kind === "image" && !custom ? src : undefined);
  // The failed src (not a boolean) so a new src retries without resetting state in an effect.
  const [failedVideo, setFailedVideo] = React.useState<string | undefined>(undefined);

  let status: CardMediaStatus;
  if (custom) status = "loaded";
  else if (kind === "video") status = !src || failedVideo === src ? "error" : "loaded";
  else status = imageStatus === "loaded" ? "loaded" : imageStatus === "error" ? "error" : "loading";

  const validRatio = ratio !== undefined && Number.isFinite(ratio) && ratio > 0;
  const mergedStyle = validRatio
    ? ({ ...style, "--card-media-ratio": String(ratio) } as React.CSSProperties)
    : style;

  const mediaClass = cn("size-full object-cover", classNames?.image);

  let content: React.ReactNode;
  if (custom) content = children;
  else if (status === "loaded" && kind === "video") {
    content = (
      <video
        data-slot="card-media-image"
        muted
        playsInline
        {...videoProps}
        src={src}
        className={mediaClass}
        onError={composeEventHandlers(videoProps?.onError, () => setFailedVideo(src))}
      />
    );
  } else if (status === "loaded") {
    content = <img data-slot="card-media-image" src={src} alt={alt} className={mediaClass} />;
  } else if (status === "loading") {
    content = (
      <div
        aria-hidden
        className={cn("size-full bg-muted-foreground/15", !reduceMotion && "animate-pulse")}
      />
    );
  } else {
    content = (
      <div
        data-slot="card-media-fallback"
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
        className={cn(
          "flex size-full items-center justify-center text-muted-foreground [&_svg:not([class*='size-'])]:size-8",
          classNames?.fallback,
        )}
      >
        {fallback ?? <ImageOff aria-hidden />}
      </div>
    );
  }

  return (
    <div
      data-slot="card-media"
      data-state={status}
      className={cn(
        "relative aspect-(--card-media-ratio) w-full shrink-0 overflow-hidden bg-muted",
        "first:-mt-(--card-padding) last:-mb-(--card-padding)",
        ctx?.orientation === "horizontal" &&
          "md:aspect-auto md:min-h-48 md:w-(--card-media-width) md:self-stretch md:first:mt-0 md:last:mb-0",
        className,
      )}
      style={mergedStyle}
      {...props}
    >
      {content}
    </div>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Interaction parts
 * -----------------------------------------------------------------------------------------------*/

export type CardLinkProps = React.ComponentProps<"a">;

/**
 * The single real link of a link card ("stretched link"): its `::after` covers the whole card.
 * Focus shows the ring on the card. When the Card is `disabled`, the link loses its href,
 * stays focusable with `aria-disabled`, and ignores clicks.
 */
export function CardLink({ className, href, onClick, ...props }: CardLinkProps) {
  const ctx = React.useContext(CardContext);
  const disabled = ctx?.disabled ?? false;
  return (
    <a
      data-slot="card-link"
      href={disabled ? undefined : href}
      role={disabled ? "link" : undefined}
      tabIndex={disabled ? 0 : undefined}
      aria-disabled={disabled || undefined}
      className={cn(
        "outline-none after:absolute after:inset-0 after:z-0 after:rounded-[inherit] after:content-['']",
        "decoration-primary/60 underline-offset-4 group-hover/card:underline focus-visible:underline",
        "aria-disabled:cursor-not-allowed aria-disabled:no-underline",
        className,
      )}
      {...props}
      onClick={(event) => {
        if (disabled) {
          event.preventDefault();
          return;
        }
        onClick?.(event);
      }}
    />
  );
}

export type CardIndicatorProps = React.ComponentProps<"span">;

/**
 * Visual selection mark (checkbox square or radio dot) for selectable cards; hidden from
 * assistive tech because the card itself carries `aria-checked`. Renders nothing in a static card.
 */
export function CardIndicator({ className, ...props }: CardIndicatorProps) {
  const ctx = React.useContext(CardContext);
  if (!ctx || ctx.mode === "static") return null;
  const radio = ctx.mode === "radio";
  return (
    <span
      aria-hidden
      data-slot="card-indicator"
      data-state={ctx.selected ? "selected" : "unselected"}
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center border border-input bg-background text-primary-foreground",
        "transition-[background-color,border-color] duration-motion-fast ease-motion-out",
        "data-[state=selected]:border-primary data-[state=selected]:bg-primary",
        radio ? "rounded-full" : "rounded-sm",
        className,
      )}
      {...props}
    >
      {ctx.selected &&
        (radio ? (
          <span className="size-2 rounded-full bg-primary-foreground" />
        ) : (
          <Check className="size-3.5" strokeWidth={3} />
        ))}
    </span>
  );
}

/* -------------------------------------------------------------------------------------------------
 * State parts
 * -----------------------------------------------------------------------------------------------*/

export type CardSkeletonProps = React.ComponentProps<"div"> & {
  /** Show a media block. Default true. */
  media?: boolean;
  /** Body text lines, 0–6. Default 2. */
  lines?: number;
  /** Show a footer button placeholder. Default false. */
  footer?: boolean;
};

const DEFAULT_SKELETON_LINES = 2;
const MAX_SKELETON_LINES = 6;
const SKELETON_LINE_WIDTHS = ["w-full", "w-11/12", "w-4/5", "w-full", "w-3/4", "w-5/6"] as const;

function resolveLines(lines: number) {
  if (!Number.isFinite(lines)) return DEFAULT_SKELETON_LINES;
  return Math.min(Math.max(Math.floor(lines), 0), MAX_SKELETON_LINES);
}

/**
 * Placeholder matching the media / header / content / footer layout (Card renders it while
 * `loading`). Decorative: hidden from assistive tech; Card announces `loadingLabel` instead.
 */
export function CardSkeleton({
  className,
  media = true,
  lines = DEFAULT_SKELETON_LINES,
  footer = false,
  ...props
}: CardSkeletonProps) {
  const ctx = React.useContext(CardContext);
  const reduceMotion = useReducedMotionConfig();
  const horizontal = ctx?.orientation === "horizontal";
  const bar = cn("rounded-md bg-muted-foreground/15", !reduceMotion && "animate-pulse");
  const count = resolveLines(lines);

  return (
    <div
      aria-hidden
      data-slot="card-skeleton"
      className={cn(
        "flex min-w-0 flex-col gap-(--card-gap)",
        horizontal && "md:flex-row md:gap-0",
        className,
      )}
      {...props}
    >
      {media && (
        <div
          className={cn(
            bar,
            "-mt-(--card-padding) aspect-(--card-media-ratio) w-full shrink-0 rounded-none",
            horizontal &&
              "md:mt-0 md:aspect-auto md:min-h-48 md:w-(--card-media-width) md:self-stretch",
          )}
        />
      )}
      <div
        className={cn(
          "flex min-w-0 flex-col gap-(--card-gap)",
          horizontal && "md:flex-1 md:py-(--card-padding)",
        )}
      >
        <div className="flex flex-col gap-2.5 px-(--card-padding)">
          <div className={cn(bar, "h-5 w-2/3")} />
          <div className={cn(bar, "h-4 w-1/2")} />
        </div>
        {count > 0 && (
          <div className="flex flex-col gap-2 px-(--card-padding)">
            {SKELETON_LINE_WIDTHS.slice(0, count).map((width, i) => (
              <div key={i} className={cn(bar, "h-3.5", width)} />
            ))}
          </div>
        )}
        {footer && (
          <div className="px-(--card-padding)">
            <div className={cn(bar, "h-9 w-28")} />
          </div>
        )}
      </div>
    </div>
  );
}

const stateButtonClass = cn(
  "relative z-10 inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground",
  "transition-[color,background-color,border-color] duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  "[&_svg]:size-4 [&_svg]:shrink-0",
);

export type CardErrorProps = Omit<React.ComponentProps<"div">, "title"> & {
  /** Default "Something went wrong". */
  title?: React.ReactNode;
  /** Replaces the default alert icon. */
  icon?: React.ReactNode;
  /** Shows a retry button that calls this. */
  onRetry?: () => void;
  /** Default "Try again". */
  retryLabel?: React.ReactNode;
};

/**
 * Error state (`data-state="error"`): icon, title, optional message (children) and a retry
 * button. A polite `role="status"` region, so it is announced without moving focus.
 */
export function CardError({
  className,
  title = "Something went wrong",
  icon,
  onRetry,
  retryLabel = "Try again",
  children,
  ...props
}: CardErrorProps) {
  return (
    <div
      role="status"
      data-slot="card-error"
      data-state="error"
      className={cn(
        "flex min-w-0 flex-col items-center gap-3 px-(--card-padding) py-4 text-center",
        className,
      )}
      {...props}
    >
      <span className="flex size-10 items-center justify-center rounded-full bg-destructive/10 text-destructive [&_svg]:size-5">
        {icon ?? <CircleAlert aria-hidden />}
      </span>
      <div className="space-y-1">
        <p className="font-medium text-foreground">{title}</p>
        {children && <div className="text-sm text-muted-foreground">{children}</div>}
      </div>
      {onRetry && (
        <button type="button" className={stateButtonClass} onClick={onRetry}>
          <RotateCcw aria-hidden />
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export type CardEmptyProps = Omit<React.ComponentProps<"div">, "title"> & {
  /** Default "Nothing here yet". */
  title?: React.ReactNode;
  /** Replaces the default inbox icon. */
  icon?: React.ReactNode;
  /** Call to action, e.g. a button. Give it `relative z-10` inside link cards. */
  action?: React.ReactNode;
};

/** Empty state (`data-state="empty"`): icon, title, optional message (children) and action. */
export function CardEmpty({
  className,
  title = "Nothing here yet",
  icon,
  action,
  children,
  ...props
}: CardEmptyProps) {
  return (
    <div
      data-slot="card-empty"
      data-state="empty"
      className={cn(
        "flex min-w-0 flex-col items-center gap-3 px-(--card-padding) py-4 text-center",
        className,
      )}
      {...props}
    >
      <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5">
        {icon ?? <Inbox aria-hidden />}
      </span>
      <div className="space-y-1">
        <p className="font-medium text-foreground">{title}</p>
        {children && <div className="text-sm text-muted-foreground">{children}</div>}
      </div>
      {action}
    </div>
  );
}

/** Class string for a neutral button inside card states, exported for custom empty actions. */
export const cardStateButtonClassName = stateButtonClass;

/* -------------------------------------------------------------------------------------------------
 * CardGroup
 * -----------------------------------------------------------------------------------------------*/

type CardGroupBaseProps = Omit<React.ComponentProps<"div">, "defaultValue" | "onChange"> & {
  /** Disables every card in the group. */
  disabled?: boolean;
};

export type CardGroupSingleProps = CardGroupBaseProps & {
  /** Radio group: one card at a time, arrow keys move and select (roving tabindex). */
  type?: "single";
  /** Controlled value; `null` = controlled with nothing selected. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
};

export type CardGroupMultipleProps = CardGroupBaseProps & {
  /** Checkbox group: any number of cards, each in the tab order. */
  type: "multiple";
  value?: string[];
  defaultValue?: string[];
  onValueChange?: (value: string[]) => void;
};

export type CardGroupProps = CardGroupSingleProps | CardGroupMultipleProps;

function toValueArray(value: string | string[] | null) {
  if (Array.isArray(value)) return value;
  return value === null ? [] : [value];
}

/**
 * Selection group for cards. `type="single"` (default) is a `radiogroup`: arrow keys / Home /
 * End move focus and select, only one card is in the tab order. `type="multiple"` is a
 * `group` of checkboxes. Controlled (`value` + `onValueChange`) or uncontrolled
 * (`defaultValue`). Give every child Card a `value`; label the group with `aria-label` or
 * `aria-labelledby`. Lays out as a grid (`gap-4`); add columns with a className.
 */
export function CardGroup({
  className,
  disabled = false,
  type = "single",
  value,
  defaultValue,
  onValueChange,
  children,
  ...props
}: CardGroupProps) {
  const multiple = type === "multiple";
  // One handler shape for both modes; the payload below matches the mode's declared type.
  const emit = onValueChange as ((value: string | string[] | null) => void) | undefined;

  const [selected, setSelected] = useControllableState<string[]>({
    value: value === undefined ? undefined : toValueArray(value),
    defaultValue: defaultValue === undefined ? [] : toValueArray(defaultValue),
    onChange: (next) => emit?.(multiple ? next : (next[0] ?? null)),
  });

  const [store] = React.useState(createRovingStore);
  const enabled = React.useSyncExternalStore(
    store.subscribe,
    store.getEnabledValues,
    getEmptyValues,
  );

  const current = selected[0];
  const tabStop = current !== undefined && enabled.includes(current) ? current : enabled[0];

  const context = React.useMemo<CardGroupContextValue>(
    () => ({
      multiple,
      disabled,
      store,
      tabStop,
      isSelected: (v) => selected.includes(v),
      select: (v) => {
        if (multiple) {
          if (!selected.includes(v)) setSelected([...selected, v]);
        } else if (selected[0] !== v || selected.length !== 1) setSelected([v]);
      },
      toggle: (v) => {
        if (!multiple) {
          if (selected[0] !== v || selected.length !== 1) setSelected([v]);
          return;
        }
        setSelected(selected.includes(v) ? selected.filter((s) => s !== v) : [...selected, v]);
      },
    }),
    [multiple, disabled, store, tabStop, selected, setSelected],
  );

  return (
    <div
      role={multiple ? "group" : "radiogroup"}
      aria-disabled={disabled || undefined}
      data-slot="card-group"
      data-disabled={dataAttr(disabled)}
      className={cn("grid min-w-0 gap-4", className)}
      {...props}
    >
      <CardGroupContext value={context}>{children}</CardGroupContext>
    </div>
  );
}
