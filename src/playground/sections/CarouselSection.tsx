import { useRef, useState } from "react";
import {
  AutoplayProgressCarousel,
  BasicCarousel,
  Carousel,
  CarouselContent,
  CarouselCounter,
  CarouselDots,
  CarouselImage,
  CarouselItem,
  CarouselNext,
  CarouselPlayPause,
  CarouselPrevious,
  CoverflowCarousel,
  CoverflowCarouselItem,
  FadeCarousel,
  Marquee,
  MultiItemCarousel,
  SwipeCards,
  ThumbnailCarousel,
  carouselMeta,
  type CarouselAlign,
  type CarouselOrientation,
  type CarouselSlidesPerView,
} from "@/registry/ui/carousel";
import { Button } from "@/registry/ui/button";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { BROKEN_IMAGE_URL, placeholderImage, useSimulatedImageSrc } from "@/playground/lib/mock";
import { SectionHeader } from "./SectionHeader";

function variantMeta(name: string): RegistryVariant {
  const found = carouselMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`carousel meta has no variant "${name}"`);
  return found;
}

/* ---------------------------------------------------------------------------------------------- */

type PerViewKey = "1" | "responsive" | "auto";
const perViewOptions: readonly SegmentedOption<PerViewKey>[] = [
  { value: "1", label: "1" },
  { value: "responsive", label: "1/2/3" },
  { value: "auto", label: "auto" },
];
const PER_VIEW: Record<PerViewKey, CarouselSlidesPerView> = {
  "1": 1,
  responsive: { base: 1, md: 2, lg: 3 },
  auto: "auto",
};
const alignOptions: readonly SegmentedOption<CarouselAlign>[] = [
  { value: "start", label: "start" },
  { value: "center", label: "center" },
];
const orientationOptions: readonly SegmentedOption<CarouselOrientation>[] = [
  { value: "horizontal", label: "horizontal" },
  { value: "vertical", label: "vertical" },
];

const AUTO_WIDTHS = ["w-48", "w-72", "w-56", "w-80", "w-40", "w-64"];

function BaseDemo() {
  const meta = variantMeta("default");
  const nextId = useRef(6);
  const [slides, setSlides] = useState(() => [0, 1, 2, 3, 4, 5]);
  const [index, setIndex] = useState(0);
  const [perView, setPerView] = useState<PerViewKey>("1");
  const [align, setAlign] = useState<CarouselAlign>("start");
  const [orientation, setOrientation] = useState<CarouselOrientation>("horizontal");
  const [loop, setLoop] = useState(false);
  const [autoplay, setAutoplay] = useState(false);
  const [draggable, setDraggable] = useState(true);
  const [settled, setSettled] = useState<number | null>(null);

  const setCount = (n: number) => {
    setSlides(Array.from({ length: n }, (_, i) => i));
    nextId.current = n;
    setIndex(0);
  };

  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Edge cases: try 0 / 1 slides, add a slide, remove the current one, resize the window, and click Next very fast.`}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented
            label="per view"
            value={perView}
            options={perViewOptions}
            onChange={setPerView}
          />
          <Segmented label="align" value={align} options={alignOptions} onChange={setAlign} />
          <Segmented
            label="orientation"
            value={orientation}
            options={orientationOptions}
            onChange={setOrientation}
          />
          <Switch label="loop" checked={loop} onChange={setLoop} />
          <Switch label="autoplay" checked={autoplay} onChange={setAutoplay} />
          <Switch label="mouse drag" checked={draggable} onChange={setDraggable} />
        </>
      }
      customizeLabel="[--carousel-gap:0.25rem] [--dots-color:var(--color-destructive)] + rounded-none slides"
      customize={
        <BasicCarousel
          aria-label="Customized carousel"
          className="max-w-sm [--carousel-gap:0.25rem] [--dots-color:var(--color-destructive)]"
        >
          {[0, 1, 2].map((i) => (
            <CarouselItem key={i}>
              <div className="flex h-32 items-center justify-center bg-secondary text-secondary-foreground">
                {i + 1}
              </div>
            </CarouselItem>
          ))}
        </BasicCarousel>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => setCount(0)}>
          0 slides
        </Button>
        <Button size="sm" variant="outline" onClick={() => setCount(1)}>
          1 slide
        </Button>
        <Button size="sm" variant="outline" onClick={() => setCount(6)}>
          Reset (6)
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setSlides((s) => [...s, nextId.current++])}
        >
          Add slide
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={slides.length === 0}
          onClick={() => setSlides((s) => s.filter((_, i) => i !== index))}
        >
          Remove current
        </Button>
        <Button size="sm" variant="outline" onClick={() => setIndex(99)}>
          index = 99 (clamps)
        </Button>
        <span className="font-mono text-xs text-muted-foreground">
          index {index} · settled {settled ?? "–"}
        </span>
      </div>
      <RenderProbe label="carousel" className="mb-2 inline-block">
        <Carousel
          key={`${orientation}-${perView}-${align}`}
          aria-label="Configurable carousel"
          index={index}
          onIndexChange={setIndex}
          onSettle={setSettled}
          slidesPerView={PER_VIEW[perView]}
          align={align}
          orientation={orientation}
          loop={loop}
          autoplay={autoplay ? { interval: 3000 } : false}
          draggable={draggable}
          className="mx-auto max-w-3xl"
        >
          <CarouselContent>
            {slides.map((id, i) => (
              <CarouselItem
                key={id}
                className={perView === "auto" ? AUTO_WIDTHS[i % AUTO_WIDTHS.length] : undefined}
              >
                <div className="flex h-full min-h-40 flex-col justify-between rounded-lg border border-border bg-card p-4 text-card-foreground">
                  <span className="text-3xl font-semibold">#{id + 1}</span>
                  <a href={`#slide-${id}`} className="text-sm text-primary underline">
                    Focusable link in slide {id + 1}
                  </a>
                </div>
              </CarouselItem>
            ))}
          </CarouselContent>
          {slides.length === 0 && (
            <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">
              No slides (nothing breaks, controls hide).
            </p>
          )}
          <div className="mt-3 flex items-center justify-between gap-2">
            <CarouselPrevious />
            <div className="flex items-center gap-2">
              <CarouselPlayPause />
              <CarouselDots />
            </div>
            <CarouselCounter />
            <CarouselNext />
          </div>
        </Carousel>
      </RenderProbe>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const PRODUCTS = Array.from({ length: 20 }, (_, i) => ({
  id: i,
  name: `Product ${i + 1}`,
  price: `$${(19 + i * 7).toFixed(2)}`,
  broken: i % 6 === 4,
}));

function ProductCard({ product }: { product: (typeof PRODUCTS)[number] }) {
  const src = useSimulatedImageSrc(
    product.broken
      ? BROKEN_IMAGE_URL
      : placeholderImage(product.id, 480, 360, String(product.id + 1)),
  );
  return (
    <article className="overflow-hidden rounded-lg border border-border bg-card text-card-foreground">
      <CarouselImage src={src} alt={product.name} className="aspect-4/3" />
      <div className="p-3">
        <h3 className="text-sm font-medium">{product.name}</h3>
        <p className="text-sm text-muted-foreground">{product.price}</p>
      </div>
    </article>
  );
}

function MultiItemDemo() {
  const meta = variantMeta("multi-item");
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} 20 products; every 6th image is broken (fallback keeps the alt text). Slow network / Fail toggles apply.`}
      meta={meta.file}
      previewClassName="block"
    >
      <MultiItemCarousel aria-label="Recommended products" title="Recommended">
        {PRODUCTS.map((p) => (
          <CarouselItem key={p.id}>
            <ProductCard product={p} />
          </CarouselItem>
        ))}
      </MultiItemCarousel>
    </PreviewFrame>
  );
}

function LinksDemo() {
  const [clicks, setClicks] = useState(0);
  return (
    <PreviewFrame
      title="Links inside slides"
      description="Drag the rail with the mouse (or swipe): releasing over a link must NOT count a click. A plain click still does."
      previewClassName="block"
    >
      <p className="mb-2 font-mono text-xs text-muted-foreground" aria-live="polite">
        Link clicks: {clicks}
      </p>
      <Carousel
        aria-label="Linked cards"
        slidesPerView={{ base: 2, md: 4 }}
        draggable
        className="[--carousel-gap:0.75rem]"
      >
        <CarouselContent>
          {Array.from({ length: 10 }, (_, i) => (
            <CarouselItem key={i}>
              <a
                href={`#card-${i}`}
                onClick={(event) => {
                  event.preventDefault();
                  setClicks((n) => n + 1);
                }}
                className="flex h-28 items-center justify-center rounded-lg border border-border bg-muted text-sm font-medium text-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                Card link {i + 1}
              </a>
            </CarouselItem>
          ))}
        </CarouselContent>
        <div className="mt-3 flex justify-end gap-2">
          <CarouselPrevious />
          <CarouselNext />
        </div>
      </Carousel>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const HERO = [
  { title: "Spring collection", body: "Light layers for longer days." },
  { title: "Free shipping", body: "On every order over $50." },
  { title: "New: Motif cards", body: "Animated, accessible, copy-paste." },
  { title: "Members save 20%", body: "Join in under a minute." },
];

export function HeroSlides({ prefix = "hero" }: { prefix?: string }) {
  return HERO.map((slide, i) => (
    <CarouselItem key={`${prefix}-${i}`}>
      <div className="relative aspect-video max-h-80 w-full overflow-hidden rounded-lg sm:aspect-21/9">
        <img
          src={placeholderImage(i + 2, 1200, 500)}
          alt=""
          className="absolute inset-0 size-full object-cover"
          draggable={false}
        />
        <div className="absolute inset-0 flex flex-col justify-center gap-1 bg-background/40 p-6 pb-16 sm:p-10">
          <h3 className="text-2xl font-semibold text-foreground sm:text-4xl">{slide.title}</h3>
          <p className="text-foreground">{slide.body}</p>
        </div>
      </div>
    </CarouselItem>
  ));
}

function HeroDemo() {
  const meta = variantMeta("autoplay-progress");
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Hover or focus pauses it; any manual navigation stops it (press Play to restart); it starts paused with Reduce motion.`}
      meta={meta.file}
      previewClassName="block"
    >
      <RenderProbe label="hero" className="mb-2 inline-block">
        <AutoplayProgressCarousel aria-label="Promotions" autoplay={{ interval: 4000 }}>
          <HeroSlides />
        </AutoplayProgressCarousel>
      </RenderProbe>
    </PreviewFrame>
  );
}

function ThumbnailDemo() {
  const meta = variantMeta("thumbnails");
  const images = Array.from({ length: 9 }, (_, i) => ({
    src: i === 5 ? BROKEN_IMAGE_URL : placeholderImage(i, 1200, 675, `Photo ${i + 1}`),
    thumbSrc: i === 5 ? BROKEN_IMAGE_URL : placeholderImage(i, 160, 112),
    alt: `Photo ${i + 1}`,
  }));
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
    >
      <ThumbnailCarousel aria-label="Photo gallery" images={images} className="mx-auto max-w-2xl" />
    </PreviewFrame>
  );
}

function EffectsDemo() {
  return (
    <>
      <PreviewFrame
        title={variantMeta("fade").title}
        description={variantMeta("fade").description}
        meta={variantMeta("fade").file}
        previewClassName="block"
      >
        <FadeCarousel aria-label="Fading slides" className="mx-auto max-w-2xl">
          <HeroSlides prefix="fade" />
        </FadeCarousel>
      </PreviewFrame>
      <PreviewFrame
        title={variantMeta("coverflow").title}
        description={`${variantMeta("coverflow").description} RTL flips the angle and drag direction.`}
        meta={variantMeta("coverflow").file}
        previewClassName="block"
      >
        <CoverflowCarousel aria-label="Album covers" className="mx-auto max-w-3xl">
          {Array.from({ length: 7 }, (_, i) => (
            <CoverflowCarouselItem key={i} faceClassName="w-1/2 sm:w-2/5">
              <img
                src={placeholderImage(i, 400, 400, `${i + 1}`)}
                alt={`Album ${i + 1}`}
                className="aspect-square w-full rounded-lg object-cover shadow-lg"
                draggable={false}
              />
            </CoverflowCarouselItem>
          ))}
        </CoverflowCarousel>
      </PreviewFrame>
    </>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const PEOPLE = ["Ada", "Grace", "Linus", "Margaret", "Alan", "Barbara"].map((name, i) => ({
  id: name.toLowerCase(),
  name,
  role: ["Engineer", "Admiral", "Maintainer", "Director", "Researcher", "Designer"][i] ?? "",
  seed: i,
}));

function SwipeDemo() {
  const meta = variantMeta("swipe-cards");
  const [log, setLog] = useState<string[]>([]);
  const [deck, setDeck] = useState(0);
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Drag a card, use ←/→ on the focused card, or the buttons.`}
      meta={meta.file}
      previewClassName="flex flex-col items-center gap-3"
    >
      <SwipeCards
        key={deck}
        aria-label="People to meet"
        items={PEOPLE}
        getKey={(p) => p.id}
        getCardLabel={(p) => `${p.name}, ${p.role}`}
        onSwipe={(direction, p) => setLog((l) => [`${direction}: ${p.name}`, ...l].slice(0, 4))}
        onUndo={(p) => setLog((l) => [`undo: ${p.name}`, ...l].slice(0, 4))}
        empty={
          <>
            <p className="font-medium text-foreground">You&rsquo;ve seen everyone.</p>
            <Button size="sm" variant="outline" onClick={() => setDeck((d) => d + 1)}>
              Start over
            </Button>
          </>
        }
        renderCard={(p) => (
          <div className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-md">
            <img
              src={placeholderImage(p.seed, 480, 360, p.name[0])}
              alt=""
              draggable={false}
              className="aspect-4/3 w-full object-cover"
            />
            <div className="p-4">
              <p className="text-lg font-semibold">{p.name}</p>
              <p className="text-sm text-muted-foreground">{p.role}</p>
            </div>
          </div>
        )}
      />
      <p className="font-mono text-xs text-muted-foreground">
        {log.join(" · ") || "No swipes yet"}
      </p>
    </PreviewFrame>
  );
}

const LOGOS = [
  "Acme",
  "Globex Corporation",
  "Initech",
  "Umbrella",
  "Hooli",
  "Stark Industries",
  "Wayne",
  "Soylent",
  "Cyberdyne Systems",
];

export function LogoMarquee(props: { reverse?: boolean; showControl?: boolean }) {
  return (
    <Marquee
      direction={props.reverse ? "reverse" : "forward"}
      showControl={props.showControl}
      className="py-2"
    >
      {LOGOS.map((logo) => (
        <span
          key={logo}
          className="rounded-full border border-border bg-muted px-4 py-2 text-sm font-semibold whitespace-nowrap text-foreground"
        >
          {logo}
        </span>
      ))}
    </Marquee>
  );
}

function MarqueeDemo() {
  const meta = variantMeta("marquee");
  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Variable-width logos; the second row runs in reverse with a visible pause button. Reduce motion shows a static wrapping row.`}
      meta={meta.file}
      previewClassName="block space-y-3"
      customizeLabel="[--marquee-gap:0.5rem] speed={120}"
      customize={
        <Marquee speed={120} className="[--marquee-gap:0.5rem]">
          {LOGOS.slice(0, 5).map((logo) => (
            <span
              key={logo}
              className="rounded-sm bg-secondary px-2 py-1 text-xs text-secondary-foreground"
            >
              {logo}
            </span>
          ))}
        </Marquee>
      }
    >
      <RenderProbe label="marquee" className="inline-block">
        <LogoMarquee />
      </RenderProbe>
      <LogoMarquee reverse showControl />
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function CarouselSection() {
  return (
    <section id="carousel" aria-labelledby="carousel-title" className="scroll-mt-32 space-y-6">
      <SectionHeader
        id="carousel-title"
        title={carouselMeta.title}
        description={carouselMeta.description}
        count={carouselMeta.variants.length}
      />
      <KeyboardMap
        title="Carousel"
        source="https://www.w3.org/WAI/ARIA/apg/patterns/carousel/"
        bindings={[
          {
            keys: ["Tab"],
            action: "Track, then the links in the visible slide(s) only, then the controls",
          },
          {
            keys: ["←", "→"],
            action:
              "Previous / next slide while the track is focused (RTL flips; ↑/↓ when vertical)",
          },
          { keys: ["Home", "End"], action: "First / last slide" },
          { keys: ["Enter", "Space"], action: "Activate prev / next / dot / play-pause" },
          { keys: ["←", "→"], action: "Swipe cards: dismiss the focused card left / right" },
        ]}
      />
      <BaseDemo />
      <MultiItemDemo />
      <LinksDemo />
      <HeroDemo />
      <ThumbnailDemo />
      <EffectsDemo />
      <SwipeDemo />
      <MarqueeDemo />
    </section>
  );
}
