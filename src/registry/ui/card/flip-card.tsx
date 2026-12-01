import * as React from "react";
import { motion, useReducedMotionConfig } from "motion/react";
import { cn } from "@/lib/utils";
import { duration, ease } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { Card, composeEventHandlers, dataAttr, type CardProps } from "./card";

interface FlipCardContextValue {
  flipped: boolean;
  disabled: boolean;
  reduceMotion: boolean;
  toggle: () => void;
}

const FlipCardContext = React.createContext<FlipCardContextValue | null>(null);

function useFlipCard(part: string) {
  const ctx = React.useContext(FlipCardContext);
  if (!ctx) throw new Error(`<${part}> must be used inside <FlipCard>.`);
  return ctx;
}

export type FlipCardProps = React.ComponentProps<"div"> & {
  /** Controlled: true shows the back face. */
  flipped?: boolean;
  defaultFlipped?: boolean;
  onFlippedChange?: (flipped: boolean) => void;
  /** Disables every FlipCardTrigger. */
  disabled?: boolean;
};

const FLIP_TRANSITION = { duration: duration.slow * 1.5, ease: ease.inOut };

/**
 * A two-sided card: `FlipCardFront` and `FlipCardBack` (each a full Card, so every Card part
 * works inside) flip in 3D when a `FlipCardTrigger` (a real button, so click, Enter and Space
 * all work; never hover-only) is activated. Both faces share one grid cell, so the card is as
 * tall as the taller face. The hidden face is `inert` and `aria-hidden` (not focusable, not
 * read). After a trigger flips the card, focus moves to the trigger on the visible face (or to
 * the face itself). Reduced motion crossfades instead of rotating.
 *
 * Controlled (`flipped` + `onFlippedChange`) or uncontrolled (`defaultFlipped`).
 * The root carries `data-state="front" | "back"`.
 *
 * CSS variables (override with a className like `[--flip-perspective:600px]` or `style`):
 * - `--flip-perspective`: perspective distance (default `1200px`).
 *
 * Slots: root `flip-card`, `inner` (`flip-card-inner`, the rotating layer), `front`
 * (`flip-card-front`), `back` (`flip-card-back`), `trigger` (`flip-card-trigger`). Each
 * face / trigger takes `className`.
 */
export function FlipCard({
  className,
  flipped: flippedProp,
  defaultFlipped = false,
  onFlippedChange,
  disabled = false,
  children,
  ...props
}: FlipCardProps) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const [flipped, setFlipped] = useControllableState({
    value: flippedProp,
    defaultValue: defaultFlipped,
    onChange: onFlippedChange,
  });
  const context = React.useMemo<FlipCardContextValue>(
    () => ({
      flipped,
      disabled,
      reduceMotion,
      toggle: () => setFlipped(!flipped),
    }),
    [flipped, disabled, reduceMotion, setFlipped],
  );

  return (
    <div
      data-slot="flip-card"
      data-state={flipped ? "back" : "front"}
      data-disabled={dataAttr(disabled)}
      className={cn(
        "relative max-w-full min-w-0 [--flip-perspective:1200px] [perspective:var(--flip-perspective)]",
        className,
      )}
      {...props}
    >
      <FlipCardContext value={context}>
        <motion.div
          data-slot="flip-card-inner"
          className={cn("grid h-full", !reduceMotion && "[transform-style:preserve-3d]")}
          initial={false}
          animate={{ rotateY: !reduceMotion && flipped ? 180 : 0 }}
          transition={reduceMotion ? { duration: 0 } : FLIP_TRANSITION}
        >
          {children}
        </motion.div>
      </FlipCardContext>
    </div>
  );
}

export type FlipCardFaceProps = CardProps;

/** Wrapper classes shared by both faces: same grid cell, hidden backface, crossfade fallback. */
function faceClass(shown: boolean, reduceMotion: boolean, back: boolean) {
  return cn(
    "flex min-w-0 outline-none [grid-area:1/1]",
    reduceMotion
      ? cn("transition-opacity duration-motion-base ease-motion-out", !shown && "opacity-0")
      : cn("backface-hidden", back && "[transform:rotateY(180deg)]"),
  );
}

/** The face shown by default. Takes every Card prop; `className` goes to the Card. */
export function FlipCardFront({ className, ...props }: FlipCardFaceProps) {
  const ctx = useFlipCard("FlipCardFront");
  const shown = !ctx.flipped;
  return (
    <div
      data-slot="flip-card-front"
      tabIndex={-1}
      inert={!shown}
      aria-hidden={!shown || undefined}
      className={faceClass(shown, ctx.reduceMotion, false)}
    >
      <Card className={cn("w-full", className)} {...props} />
    </div>
  );
}

/** The face shown when flipped. Takes every Card prop; `className` goes to the Card. */
export function FlipCardBack({ className, ...props }: FlipCardFaceProps) {
  const ctx = useFlipCard("FlipCardBack");
  const shown = ctx.flipped;
  return (
    <div
      data-slot="flip-card-back"
      tabIndex={-1}
      inert={!shown}
      aria-hidden={!shown || undefined}
      className={faceClass(shown, ctx.reduceMotion, true)}
    >
      <Card className={cn("w-full", className)} {...props} />
    </div>
  );
}

export type FlipCardTriggerProps = React.ComponentProps<"button">;

/**
 * Flips the card. Put one on each face (e.g. "Details" on the front, "Back" on the back).
 * `aria-pressed` is not used: the label should say what happens ("Show details").
 */
export function FlipCardTrigger({ className, disabled, onClick, ...props }: FlipCardTriggerProps) {
  const ctx = useFlipCard("FlipCardTrigger");
  return (
    <button
      type="button"
      data-slot="flip-card-trigger"
      disabled={disabled ?? ctx.disabled}
      className={cn(
        "relative z-10 inline-flex h-9 max-w-full cursor-pointer items-center justify-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground",
        "transition-[color,background-color,border-color] duration-motion-fast ease-motion-out hover:bg-accent hover:text-accent-foreground",
        "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
      onClick={composeEventHandlers(onClick, (event: React.MouseEvent<HTMLButtonElement>) => {
        const root = event.currentTarget.closest<HTMLElement>('[data-slot="flip-card"]');
        ctx.toggle();
        // The click's update commits before the next frame; by then the new face is no longer
        // inert, so move focus there instead of leaving it on a now-hidden trigger. If a
        // controlled parent didn't flip, this re-focuses the same face (a no-op).
        requestAnimationFrame(() => {
          const face = root?.querySelector<HTMLElement>(
            ':scope > [data-slot="flip-card-inner"] > :not([inert])',
          );
          if (!face || face.contains(document.activeElement)) return;
          const trigger = face.querySelector<HTMLElement>(
            '[data-slot="flip-card-trigger"]:not(:disabled)',
          );
          (trigger ?? face).focus();
        });
      })}
    />
  );
}
