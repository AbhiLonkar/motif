import { useState, type CSSProperties, type ReactNode } from "react";
import { ArrowRight, Heart, Info, RotateCcw, ShoppingCart, Sparkles } from "lucide-react";
import { Button } from "@/registry/ui/button";
import {
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardMedia,
  CardTitle,
  ExpandableCard,
  ExpandableCardContent,
  ExpandableCardTrigger,
  FlipCard,
  FlipCardBack,
  FlipCardFront,
  FlipCardTrigger,
  GlassCard,
  GradientBorderCard,
  RevealCard,
  SpotlightCard,
  TiltCard,
} from "@/registry/ui/card";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { placeholderImage } from "@/playground/lib/mock";
import { variantMeta } from "./variant-meta";

const CARD_WIDTH = "w-full max-w-sm";

function useDisabledSwitch() {
  const [disabled, setDisabled] = useState(false);
  return {
    disabled,
    control: <Switch label="Disabled" checked={disabled} onChange={setDisabled} />,
  };
}

/* Spotlight ------------------------------------------------------------------------------------ */

export function SpotlightDemo() {
  const meta = variantMeta("spotlight");
  const { disabled, control } = useDisabledSwitch();
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={control}
      customize={
        <SpotlightCard className="w-full max-w-sm [--spotlight-color:color-mix(in_oklab,var(--color-destructive)_30%,transparent)] [--spotlight-size:10rem]">
          <CardHeader>
            <CardTitle>Small red spotlight</CardTitle>
            <CardDescription>Two CSS variables, no source changes.</CardDescription>
          </CardHeader>
        </SpotlightCard>
      }
      customizeLabel="[--spotlight-color:color-mix(…destructive 30%…)] [--spotlight-size:10rem]"
    >
      <SpotlightCard disabled={disabled} className={CARD_WIDTH}>
        <CardHeader>
          <CardTitle>Realtime analytics</CardTitle>
          <CardDescription>Move the pointer across the card, or Tab to the button.</CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Events stream in as they happen, with sub-second dashboards and alerts.
        </CardContent>
        <CardFooter>
          <Button size="sm" disabled={disabled} rightIcon={<ArrowRight aria-hidden />}>
            Explore
          </Button>
        </CardFooter>
      </SpotlightCard>
    </PreviewFrame>
  );
}

/* Tilt ----------------------------------------------------------------------------------------- */

type TiltOption = "4" | "8" | "16" | "99";
const tiltOptions: readonly SegmentedOption<TiltOption>[] = [
  { value: "4", label: "4°" },
  { value: "8", label: "8°" },
  { value: "16", label: "16°" },
  { value: "99", label: "99° (clamped)", title: "99 degrees, clamped to 30" },
];

export function TiltDemo() {
  const meta = variantMeta("tilt");
  const { disabled, control } = useDisabledSwitch();
  const [tilt, setTilt] = useState<TiltOption>("8");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <Segmented label="maxTilt" value={tilt} options={tiltOptions} onChange={setTilt} />
          {control}
        </>
      }
      customize={
        <TiltCard maxTilt={14} className="w-full max-w-sm [--tilt-perspective:400px]">
          <CardHeader>
            <CardTitle>Dramatic perspective</CardTitle>
            <CardDescription>maxTilt=14 and a short perspective.</CardDescription>
          </CardHeader>
        </TiltCard>
      }
      customizeLabel="maxTilt={14} [--tilt-perspective:400px]"
    >
      <TiltCard maxTilt={Number(tilt)} disabled={disabled} className={CARD_WIDTH}>
        <CardMedia src={placeholderImage(1, 640, 360, "Tilt")} alt="" />
        <CardHeader>
          <CardTitle>Hover to tilt</CardTitle>
          <CardDescription>Off on touch, with Reduce motion, and while disabled.</CardDescription>
        </CardHeader>
      </TiltCard>
    </PreviewFrame>
  );
}

/* Glass ---------------------------------------------------------------------------------------- */

function GlassBackdrop({ children }: { children: ReactNode }) {
  return (
    <div className="relative isolate flex w-full items-center justify-center overflow-hidden rounded-xl p-6 sm:p-10">
      <div aria-hidden className="absolute inset-0 -z-10 bg-accent" />
      <div aria-hidden className="absolute -top-10 -left-6 -z-10 size-48 rounded-full bg-primary" />
      <div aria-hidden className="absolute -right-8 bottom-0 -z-10 size-56 rounded-full bg-info" />
      <div
        aria-hidden
        className="absolute top-1/3 left-1/2 -z-10 size-28 rounded-full bg-success"
      />
      {children}
    </div>
  );
}

export function GlassDemo() {
  const meta = variantMeta("glass");
  const { disabled, control } = useDisabledSwitch();
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={control}
      customize={
        <GlassBackdrop>
          <GlassCard className="w-full max-w-sm [--glass-blur:4px] [--glass-opacity:35%]">
            <CardHeader>
              <CardTitle>Thin glass</CardTitle>
              <CardDescription>Less blur, more see-through.</CardDescription>
            </CardHeader>
          </GlassCard>
        </GlassBackdrop>
      }
      customizeLabel="[--glass-blur:4px] [--glass-opacity:35%]"
    >
      <GlassBackdrop>
        <GlassCard disabled={disabled} className={CARD_WIDTH}>
          <CardHeader>
            <CardTitle>Frosted surface</CardTitle>
            <CardDescription>Text stays readable over busy backgrounds.</CardDescription>
          </CardHeader>
          <CardFooter>
            <Button size="sm" variant="outline" disabled={disabled}>
              Details
            </Button>
          </CardFooter>
        </GlassCard>
      </GlassBackdrop>
    </PreviewFrame>
  );
}

/* Gradient border ------------------------------------------------------------------------------ */

type Radius = "default" | "none" | "large";
const radiusOptions: readonly SegmentedOption<Radius>[] = [
  { value: "default", label: "rounded-xl" },
  { value: "none", label: "rounded-none" },
  { value: "large", label: "rounded-[2rem]" },
];
const radiusClass: Record<Radius, string> = {
  default: "",
  none: "rounded-none",
  large: "rounded-[2rem]",
};

export function GradientBorderDemo() {
  const meta = variantMeta("gradient-border");
  const { disabled, control } = useDisabledSwitch();
  const [radius, setRadius] = useState<Radius>("default");
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <Segmented label="Radius" value={radius} options={radiusOptions} onChange={setRadius} />
          {control}
        </>
      }
      customize={
        <GradientBorderCard
          lapDuration={3}
          className="w-full max-w-sm [--gradient-border-color:var(--color-destructive)] [--gradient-border-width:2px]"
        >
          <CardHeader>
            <CardTitle>Fast, thick, destructive</CardTitle>
            <CardDescription>lapDuration=3 plus two CSS variables.</CardDescription>
          </CardHeader>
        </GradientBorderCard>
      }
      customizeLabel="lapDuration={3} [--gradient-border-width:2px] [--gradient-border-color:var(--color-destructive)]"
    >
      <GradientBorderCard disabled={disabled} className={`${CARD_WIDTH} ${radiusClass[radius]}`}>
        <CardMedia src={placeholderImage(4, 640, 300)} alt="" ratio={21 / 9} />
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles aria-hidden className="size-4 text-primary" />
            Pro plan
          </CardTitle>
          <CardDescription>The border stays visible around the media.</CardDescription>
        </CardHeader>
        <CardFooter>
          <Button size="sm" disabled={disabled}>
            Upgrade
          </Button>
        </CardFooter>
      </GradientBorderCard>
    </PreviewFrame>
  );
}

/* Reveal --------------------------------------------------------------------------------------- */

export function RevealDemo() {
  const meta = variantMeta("reveal");
  const { disabled, control } = useDisabledSwitch();
  const actions = (
    <>
      <Button size="sm" disabled={disabled} leftIcon={<ShoppingCart aria-hidden />}>
        Add to cart
      </Button>
      <Button size="icon" variant="outline" aria-label="Add to wishlist" disabled={disabled}>
        <Heart />
      </Button>
    </>
  );
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={control}
      customize={
        <RevealCard
          className="w-full max-w-sm"
          classNames={{ reveal: "bg-primary text-primary-foreground border-primary" }}
          reveal={<span className="text-sm font-medium">Free shipping over $50</span>}
        >
          <CardHeader>
            <CardTitle>Coloured panel</CardTitle>
            <CardDescription>classNames.reveal overrides the panel only.</CardDescription>
          </CardHeader>
          <CardContent className="h-10" />
        </RevealCard>
      }
      customizeLabel='classNames={{ reveal: "bg-primary text-primary-foreground" }}'
    >
      <RevealCard disabled={disabled} className={CARD_WIDTH} reveal={actions}>
        <CardMedia src={placeholderImage(2, 640, 400, "Lamp")} alt="Desk lamp" ratio={4 / 3} />
        <CardHeader>
          <CardTitle>Arc desk lamp</CardTitle>
          <CardDescription>$89 · Hover, or Tab into the card, to reveal actions.</CardDescription>
        </CardHeader>
      </RevealCard>
    </PreviewFrame>
  );
}

/* Expandable ----------------------------------------------------------------------------------- */

export function ExpandableDemo() {
  const meta = variantMeta("expandable");
  const { disabled, control } = useDisabledSwitch();
  const [expanded, setExpanded] = useState(false);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <Switch label="Expanded (controlled)" checked={expanded} onChange={setExpanded} />
          {control}
        </>
      }
      customize={
        <ExpandableCard defaultExpanded variant="outline" className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>Uncontrolled, open by default</CardTitle>
          </CardHeader>
          <ExpandableCardContent className="text-sm text-muted-foreground">
            defaultExpanded with an outline variant; state is independent of the card above.
          </ExpandableCardContent>
          <CardFooter>
            <ExpandableCardTrigger>Toggle</ExpandableCardTrigger>
          </CardFooter>
        </ExpandableCard>
      }
      customizeLabel='defaultExpanded variant="outline"'
    >
      <ExpandableCard
        expanded={expanded}
        onExpandedChange={setExpanded}
        disabled={disabled}
        className={CARD_WIDTH}
      >
        <CardHeader>
          <CardTitle>Order #4821</CardTitle>
          <CardDescription>3 items · arriving Thursday</CardDescription>
        </CardHeader>
        <ExpandableCardContent>
          <ul className="space-y-2 text-sm">
            <li className="flex justify-between gap-4">
              <span>Arc desk lamp</span>
              <span className="tabular-nums">$89.00</span>
            </li>
            <li className="flex justify-between gap-4">
              <span>Linen notebook ×2</span>
              <span className="tabular-nums">$24.00</span>
            </li>
            <li className="flex justify-between gap-4 font-medium">
              <span>Total</span>
              <span className="tabular-nums">$113.00</span>
            </li>
          </ul>
        </ExpandableCardContent>
        <CardFooter>
          <ExpandableCardTrigger>{expanded ? "Hide items" : "Show items"}</ExpandableCardTrigger>
        </CardFooter>
      </ExpandableCard>
    </PreviewFrame>
  );
}

/* Flip ----------------------------------------------------------------------------------------- */

export function FlipDemo() {
  const meta = variantMeta("flip");
  const { disabled, control } = useDisabledSwitch();
  const [flipped, setFlipped] = useState(false);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <Switch label="Flipped (controlled)" checked={flipped} onChange={setFlipped} />
          {control}
        </>
      }
      customize={
        <FlipCard
          className="w-full max-w-sm"
          style={{ "--flip-perspective": "500px" } as CSSProperties}
        >
          <FlipCardFront className="bg-primary text-primary-foreground">
            <CardHeader>
              <CardTitle>Uncontrolled</CardTitle>
              <CardDescription className="text-primary-foreground/80">
                Short perspective via style.
              </CardDescription>
            </CardHeader>
            <CardFooter className="mt-auto">
              <FlipCardTrigger>Flip</FlipCardTrigger>
            </CardFooter>
          </FlipCardFront>
          <FlipCardBack>
            <CardHeader>
              <CardTitle>Back side</CardTitle>
            </CardHeader>
            <CardFooter className="mt-auto">
              <FlipCardTrigger>Flip back</FlipCardTrigger>
            </CardFooter>
          </FlipCardBack>
        </FlipCard>
      }
      customizeLabel="style={{ '--flip-perspective': '500px' }} + face className"
    >
      <FlipCard
        flipped={flipped}
        onFlippedChange={setFlipped}
        disabled={disabled}
        className={CARD_WIDTH}
      >
        <FlipCardFront>
          <CardMedia src={placeholderImage(5, 640, 360, "Fern")} alt="Fern" />
          <CardHeader>
            <CardTitle>Boston fern</CardTitle>
            <CardDescription>Indoor · medium light</CardDescription>
          </CardHeader>
          <CardFooter className="mt-auto">
            <FlipCardTrigger>
              <Info aria-hidden />
              Care guide
            </FlipCardTrigger>
          </CardFooter>
        </FlipCardFront>
        <FlipCardBack>
          <CardHeader>
            <CardTitle>Care guide</CardTitle>
            <CardDescription>Boston fern</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">
              <li>Keep the soil evenly moist.</li>
              <li>Bright, indirect light.</li>
              <li>Mist leaves in dry weather.</li>
              <li>Feed monthly in spring and summer.</li>
            </ul>
          </CardContent>
          <CardFooter className="mt-auto">
            <FlipCardTrigger>
              <RotateCcw aria-hidden />
              Back to photo
            </FlipCardTrigger>
          </CardFooter>
        </FlipCardBack>
      </FlipCard>
    </PreviewFrame>
  );
}
