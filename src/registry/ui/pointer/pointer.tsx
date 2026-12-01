import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
  animate,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotionConfig,
  useSpring,
  type MotionValue,
} from "motion/react";
import { cn } from "@/lib/utils";
import { dataAttr } from "@/lib/compose";
import { duration, ease, spring } from "@/lib/motion";
import { useIsTouch } from "@/lib/use-media-query";
import { useMergedRefs } from "@/lib/use-merged-refs";
import { subscribePointer } from "@/lib/use-pointer";

// Re-exported so variant files only need "./pointer".
export { dataAttr, type SlotClassNames } from "@/lib/compose";

/* -------------------------------------------------------------------------------------------------
 * Constants
 * -----------------------------------------------------------------------------------------------*/

/**
 * Elements the custom pointer reacts to (ring grows, label shows…). Add `data-cursor` to any
 * element to opt it in, and `data-cursor-label="View"` for the label pointer.
 */
export const POINTER_INTERACTIVE_SELECTOR =
  "a,button,[role=button],input,select,textarea,[data-cursor],[data-cursor-label]";

/**
 * Elements that always keep their native cursor (text caret, select arrow), even with
 * `hideNative`. The custom pointer fades its parts out over them so the two never clash.
 */
export const POINTER_NATIVE_SELECTOR = "input,textarea,select,[contenteditable]";

const HIDE_NATIVE_ATTR = "data-pointer-hide-native";
const CURSOR_ATTR = "data-pointer-cursor";
const HIDDEN_SCOPE = `[${HIDE_NATIVE_ATTR}][${CURSOR_ATTR}]`;

/**
 * Native-cursor hiding, scoped to a PointerArea / PointerProvider that has `hideNative` AND a
 * mounted custom pointer (the pointer sets `data-pointer-cursor` on its scope while it renders,
 * so the native cursor is never hidden with nothing to replace it). Form fields and
 * contenteditable keep their native cursor. Only applies to fine hovering pointers outside
 * forced-colors mode, so touch devices and Windows High Contrast always keep the native cursor
 * (also before hydration). Rendered once per page by React 19's de-duplicated style tag.
 */
export const POINTER_STYLES =
  `@media (hover:hover) and (pointer:fine) and (forced-colors:none){` +
  `${HIDDEN_SCOPE},${HIDDEN_SCOPE} *{cursor:none!important}` +
  `${HIDDEN_SCOPE} :is(${POINTER_NATIVE_SELECTOR},[contenteditable] *){cursor:auto!important}}`;

/** One copy of the family's CSS per page (React 19 hoists and de-duplicates by `href`). */
export function PointerStyles() {
  return (
    <style href="motif-pointer-styles" precedence="motif">
      {POINTER_STYLES}
    </style>
  );
}

/* -------------------------------------------------------------------------------------------------
 * Page-level registries (allowed exception: they hold subscribers / a counter, never
 * per-instance component state)
 * -----------------------------------------------------------------------------------------------*/

let globalPointerCount = 0;

function isProduction() {
  // Typed access: `process` only exists in bundlers that define it.
  const env = (globalThis as unknown as { process?: { env?: { NODE_ENV?: string } } }).process?.env;
  return env?.NODE_ENV === "production";
}

/** Counts mounted global pointers and warns (outside production) when a second one mounts. */
function registerGlobalPointer() {
  globalPointerCount += 1;
  if (globalPointerCount > 1 && !isProduction()) {
    console.warn(
      `[motif] ${globalPointerCount} global pointers are mounted. Only one global pointer ` +
        "(PointerProvider, or a pointer rendered outside any PointerArea) should exist per page; " +
        "scope extra pointers with <PointerArea>.",
    );
  }
  return () => {
    globalPointerCount = Math.max(0, globalPointerCount - 1);
  };
}

/*
 * One shared focusin listener: when focus moves by keyboard (:focus-visible), every custom
 * pointer hides until the next pointer move, so it can never sit on top of a focus ring.
 */
const keyboardListeners = new Set<() => void>();

function onFocusIn(event: FocusEvent) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  let keyboard = false;
  try {
    keyboard = target.matches(":focus-visible");
  } catch {
    keyboard = false;
  }
  if (keyboard) for (const listener of keyboardListeners) listener();
}

function subscribeKeyboardFocus(listener: () => void) {
  if (typeof document === "undefined") return () => {};
  if (keyboardListeners.size === 0) document.addEventListener("focusin", onFocusIn, true);
  keyboardListeners.add(listener);
  return () => {
    keyboardListeners.delete(listener);
    if (keyboardListeners.size === 0) document.removeEventListener("focusin", onFocusIn, true);
  };
}

/* -------------------------------------------------------------------------------------------------
 * Scope (PointerArea / PointerProvider)
 * -----------------------------------------------------------------------------------------------*/

export type PointerScope = "area" | "global";

interface PointerScopeContextValue {
  scope: PointerScope;
  /** The scope element (`display: contents` for the provider). */
  hostRef: React.RefObject<HTMLElement | null>;
  disabled: boolean;
  /** Called by a pointer while it renders; marks the scope so `hideNative` may apply. */
  registerCursor: () => () => void;
}

const PointerScopeContext = React.createContext<PointerScopeContextValue | null>(null);

/** "area" inside a PointerArea, otherwise "global". */
export function usePointerScope(): PointerScope {
  return React.useContext(PointerScopeContext)?.scope ?? "global";
}

function useScopeValue(
  scope: PointerScope,
  hostRef: React.RefObject<HTMLElement | null>,
  disabled: boolean,
) {
  const cursorCount = React.useRef(0);
  const registerCursor = React.useCallback(() => {
    const host = hostRef.current;
    cursorCount.current += 1;
    host?.setAttribute(CURSOR_ATTR, "");
    return () => {
      cursorCount.current = Math.max(0, cursorCount.current - 1);
      if (cursorCount.current === 0) host?.removeAttribute(CURSOR_ATTR);
    };
  }, [hostRef]);

  return React.useMemo<PointerScopeContextValue>(
    () => ({ scope, hostRef, disabled, registerCursor }),
    [scope, hostRef, disabled, registerCursor],
  );
}

export type PointerAreaProps = React.ComponentProps<"div"> & {
  /**
   * Hide the native cursor inside this area while a custom pointer renders in it. Form fields
   * and contenteditable keep theirs. Never applies on touch or in forced-colors mode.
   */
  hideNative?: boolean;
  /** Turns every pointer inside off (and restores the native cursor). */
  disabled?: boolean;
};

/**
 * Scoped custom pointer (the default mode). Put any pointer inside; it shows only while the
 * pointer is over this element and hides (fading) when it leaves the area or the window.
 *
 * @example
 * <PointerArea hideNative>
 *   <DotRingPointer />
 *   …content
 * </PointerArea>
 *
 * Slots: root `data-slot="pointer-area"` (`data-disabled`, `data-pointer-hide-native`, and
 * `data-pointer-cursor` while a pointer renders inside).
 */
export function PointerArea({
  hideNative = false,
  disabled = false,
  className,
  ref,
  children,
  ...props
}: PointerAreaProps) {
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const mergedRef = useMergedRefs(hostRef, ref);
  const value = useScopeValue("area", hostRef, disabled);

  return (
    <PointerScopeContext value={value}>
      <div
        ref={mergedRef}
        data-slot="pointer-area"
        data-disabled={dataAttr(disabled)}
        data-pointer-hide-native={dataAttr(hideNative && !disabled)}
        className={cn("relative", className)}
        {...props}
      >
        {hideNative && <PointerStyles />}
        {children}
      </div>
    </PointerScopeContext>
  );
}

export interface PointerProviderProps {
  /** Your app (or nothing: the pointer is global either way). */
  children?: React.ReactNode;
  /** Hide the native cursor over this provider's children while a pointer renders. */
  hideNative?: boolean;
  disabled?: boolean;
}

/**
 * Global mode: pointers inside follow the pointer anywhere in the window and hide when it
 * leaves the window. Only one global pointer may exist per page (a development warning is
 * logged when a second one mounts). Renders a `display: contents` wrapper, so it never affects
 * layout.
 *
 * @example
 * <PointerProvider hideNative>
 *   <DotRingPointer />
 *   <App />
 * </PointerProvider>
 */
export function PointerProvider({
  children,
  hideNative = false,
  disabled = false,
}: PointerProviderProps) {
  const hostRef = React.useRef<HTMLDivElement | null>(null);
  const value = useScopeValue("global", hostRef, disabled);

  return (
    <PointerScopeContext value={value}>
      <div
        ref={hostRef}
        data-slot="pointer-provider"
        data-pointer-hide-native={dataAttr(hideNative && !disabled)}
        className="contents"
      >
        {hideNative && <PointerStyles />}
        {children}
      </div>
    </PointerScopeContext>
  );
}

/* -------------------------------------------------------------------------------------------------
 * usePointerCursor (shared plumbing for every pointer variant)
 * -----------------------------------------------------------------------------------------------*/

/** Spring preset names from the motion tokens. */
export type PointerSpring = keyof typeof spring;

export interface UsePointerCursorOptions {
  /** Spring preset for the lagging position (`lagX` / `lagY`), or `false` for none. */
  lag?: PointerSpring | false;
  disabled?: boolean;
}

export interface PointerCursor {
  /** False on touch / coarse pointers and while disabled: render nothing. */
  enabled: boolean;
  scope: PointerScope;
  reduceMotion: boolean;
  /** Exact pointer position (viewport px). */
  x: MotionValue<number>;
  y: MotionValue<number>;
  /** Spring-smoothed position; identical to x / y with reduced motion or `lag: false`. */
  lagX: MotionValue<number>;
  lagY: MotionValue<number>;
  /** Fades between 0 and 1 when the pointer enters / leaves the scope. Bind to the root. */
  opacity: MotionValue<number>;
  /** 1 while the pointer is inside the scope, 0 otherwise (no fade). */
  visible: MotionValue<number>;
  /** The hovered interactive element (POINTER_INTERACTIVE_SELECTOR), or null. Changes only when the element changes. */
  target: MotionValue<Element | null>;
  /** Attach to the root element (PointerRoot does it). Receives data-visible / data-hover / data-native. */
  rootRef: React.RefObject<HTMLDivElement | null>;
}

/**
 * Everything a custom pointer needs, with zero React renders per move: subscribes to the
 * shared pointer listener (`@/lib/use-pointer`), writes motion values, and toggles data
 * attributes on the root only when the hovered target type changes:
 * - `data-visible`: pointer inside the scope
 * - `data-hover`: over an interactive element (not a form field)
 * - `data-native`: over a form field / contenteditable (keeps its native cursor)
 *
 * The two are exclusive, so variant styles never compete.
 *
 * Hides on touch input, when the pointer leaves the area or window, and while the keyboard
 * moves focus (until the next pointer move). With reduced motion the lag is removed.
 */
export function usePointerCursor({
  lag = false,
  disabled = false,
}: UsePointerCursorOptions = {}): PointerCursor {
  const context = React.useContext(PointerScopeContext);
  const scope: PointerScope = context?.scope ?? "global";
  const isTouch = useIsTouch();
  const reduceMotion = useReducedMotionConfig() ?? false;
  const enabled = !isTouch && !disabled && !(context?.disabled ?? false);
  const followLag = lag !== false && !reduceMotion;

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const lagX = useSpring(0, spring[lag === false ? "gentle" : lag]);
  const lagY = useSpring(0, spring[lag === false ? "gentle" : lag]);
  const opacity = useMotionValue(0);
  const visible = useMotionValue(0);
  const target = useMotionValue<Element | null>(null);
  const rootRef = React.useRef<HTMLDivElement | null>(null);

  // Only one global pointer per page.
  React.useEffect(() => {
    if (!enabled || scope !== "global") return;
    return registerGlobalPointer();
  }, [enabled, scope]);

  // Mark the scope while rendering, so `hideNative` only hides the native cursor when replaced.
  React.useEffect(() => {
    if (!enabled || !context) return;
    return context.registerCursor();
  }, [enabled, context]);

  React.useEffect(() => {
    if (!enabled) return;
    let shown = false;
    let hovered: Element | null = null;
    let native = false;
    let fade: ReturnType<typeof animate> | undefined;

    const setShown = (next: boolean) => {
      if (shown === next) return;
      shown = next;
      rootRef.current?.toggleAttribute("data-visible", next);
      fade?.stop();
      fade = animate(opacity, next ? 1 : 0, { duration: duration.fast, ease: ease.out });
      visible.set(next ? 1 : 0);
    };

    const setHovered = (element: Element | null) => {
      const nextHovered = element?.closest(POINTER_INTERACTIVE_SELECTOR) ?? null;
      const nextNative = (element?.closest(POINTER_NATIVE_SELECTOR) ?? null) !== null;
      if (nextHovered === hovered && nextNative === native) return;
      // data-hover and data-native are exclusive, so variant styles never compete.
      rootRef.current?.toggleAttribute("data-hover", nextHovered !== null && !nextNative);
      rootRef.current?.toggleAttribute("data-native", nextNative);
      native = nextNative;
      if (nextHovered !== hovered) {
        hovered = nextHovered;
        target.set(nextHovered);
      }
    };

    const hide = () => {
      setShown(false);
      setHovered(null);
    };

    const unsubscribePointer = subscribePointer((state, event) => {
      // Left the window, or touch input on a hybrid device: never show for touch.
      if (event === null || event.pointerType === "touch") {
        hide();
        return;
      }
      const element = event.target instanceof Element ? event.target : null;
      const host = context?.hostRef.current ?? null;
      const inside =
        scope === "global" || (host !== null && element !== null && host.contains(element));
      if (!inside) {
        hide();
        return;
      }

      x.set(state.x);
      y.set(state.y);
      // Jump (no spring travel) when appearing, and always with reduced motion.
      if (followLag && shown) {
        lagX.set(state.x);
        lagY.set(state.y);
      } else {
        lagX.jump(state.x);
        lagY.jump(state.y);
      }
      setHovered(element);
      setShown(true);
    });
    const unsubscribeKeyboard = subscribeKeyboardFocus(() => setShown(false));
    const root = rootRef.current;

    return () => {
      unsubscribePointer();
      unsubscribeKeyboard();
      fade?.stop();
      opacity.jump(0);
      visible.jump(0);
      target.jump(null);
      root?.removeAttribute("data-visible");
      root?.removeAttribute("data-hover");
      root?.removeAttribute("data-native");
    };
  }, [enabled, scope, context, followLag, x, y, lagX, lagY, opacity, visible, target]);

  return { enabled, scope, reduceMotion, x, y, lagX, lagY, opacity, visible, target, rootRef };
}

/* -------------------------------------------------------------------------------------------------
 * PointerRoot / PointerPosition (building blocks for variants and your own pointers)
 * -----------------------------------------------------------------------------------------------*/

/**
 * Root of every pointer: fixed to the viewport origin (physical top / left on purpose: pointer
 * coordinates are physical in LTR and RTL), zero-size, `pointer-events: none`, `aria-hidden`,
 * `inert`, above content (`--pointer-z`). Hidden in forced-colors mode and print.
 */
export const pointerVariants = cva(
  "group/pointer pointer-events-none fixed top-0 left-0 z-(--pointer-z) size-0 select-none [--pointer-color:var(--color-foreground)] [--pointer-z:100] print:hidden forced-colors:hidden",
  {
    variants: {
      size: {
        sm: "[--pointer-size:1.25rem]",
        md: "[--pointer-size:2rem]",
        lg: "[--pointer-size:3rem]",
      },
    },
    defaultVariants: { size: "md" },
  },
);

export type PointerSize = NonNullable<VariantProps<typeof pointerVariants>["size"]>;

/** Native drag / CSS-animation handlers clash with motion's gesture props of the same name. */
type MotionConflicts = "onAnimationStart" | "onDrag" | "onDragStart" | "onDragEnd";

/** Props every pointer variant accepts (root element props + size). */
export type PointerBaseProps = Omit<React.ComponentProps<"div">, MotionConflicts | "children"> & {
  /** Sets `--pointer-size` (sm 1.25rem, md 2rem, lg 3rem). `null` leaves it to your CSS. */
  size?: PointerSize | null;
  /** Render nothing (and restore the native cursor in a `hideNative` scope). */
  disabled?: boolean;
};

export type PointerRootProps = Omit<PointerBaseProps, "disabled"> & {
  cursor: PointerCursor;
  children?: React.ReactNode;
};

/** The pointer root for a `usePointerCursor()` result. Children are positioned with PointerPosition. */
export function PointerRoot({
  cursor,
  size,
  className,
  style,
  ref,
  children,
  ...props
}: PointerRootProps) {
  const mergedRef = useMergedRefs(cursor.rootRef, ref);
  return (
    <motion.div
      {...props}
      ref={mergedRef}
      aria-hidden
      inert
      data-slot="pointer"
      data-scope={cursor.scope}
      data-reduced-motion={dataAttr(cursor.reduceMotion)}
      className={cn(pointerVariants({ size }), className)}
      style={{ ...style, opacity: cursor.opacity }}
    >
      {children}
    </motion.div>
  );
}

export type PointerPositionProps = Omit<React.ComponentProps<"div">, MotionConflicts> & {
  x: MotionValue<number>;
  y: MotionValue<number>;
};

/**
 * Moves its children to (x, y) with `translate3d` written by motion (no React render). Centre
 * the child yourself (`-translate-x-1/2 -translate-y-1/2`), and put `scale` / hover effects on
 * the child, never on this element.
 */
export function PointerPosition({ x, y, className, style, ...props }: PointerPositionProps) {
  const transform = useMotionTemplate`translate3d(${x}px, ${y}px, 0)`;
  return (
    <motion.div
      data-slot="pointer-position"
      className={cn("absolute top-0 left-0 will-change-transform", className)}
      {...props}
      style={{ ...style, transform }}
    />
  );
}
