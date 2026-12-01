import { useState, type ReactNode } from "react";
import { Layers, Sparkles, TrendingUp, Users, Zap } from "lucide-react";
import { Badge } from "@/registry/ui/badge";
import { Button } from "@/registry/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardMedia,
  CardTitle,
} from "@/registry/ui/card";
import {
  BentoGrid,
  BentoItem,
  FilterableGrid,
  Grid,
  GridItem,
  InfiniteGrid,
  MasonryGrid,
  VirtualGrid,
  type BentoItemHover,
  type FilterControlsApi,
  type SortOption,
} from "@/registry/ui/grid";
import { SkeletonCard } from "@/registry/ui/skeleton";
import { cn } from "@/lib/utils";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import {
  CATEGORIES,
  formatPrice,
  generateItems,
  gridVariantMeta,
  type Category,
  type GridDemoItem,
} from "./data";

/* Shared bits ---------------------------------------------------------------------------------- */

type Count = "12" | "100" | "1000";
const countOptions: readonly SegmentedOption<Count>[] = [
  { value: "12", label: "12" },
  { value: "100", label: "100" },
  { value: "1000", label: "1,000" },
];

type Gap = "sm" | "md" | "lg";
const gapOptions: readonly SegmentedOption<Gap>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];
const GAP_PX: Record<Gap, number> = { sm: 8, md: 16, lg: 28 };

/** Compact tile: title, category badge, optional description. */
function Tile({ item, className }: { item: GridDemoItem; className?: string }) {
  return (
    <div
      className={cn(
        "flex h-full flex-col gap-2 rounded-lg border border-border bg-card p-4",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 truncate font-medium text-card-foreground">{item.title}</p>
        <Badge variant="secondary" size="sm">
          {item.categories[0]}
        </Badge>
      </div>
      <p className="line-clamp-2 text-sm text-muted-foreground">
        {item.description ?? <em>No description</em>}
      </p>
    </div>
  );
}

/** Product-style card with media (broken URLs fall back) and possibly missing fields. */
function ItemCard({ item, ratio }: { item: GridDemoItem; ratio?: number }) {
  return (
    <Card size="sm" className="h-full">
      <CardMedia src={item.image} alt="" ratio={ratio ?? 16 / 9} />
      <CardHeader>
        <CardTitle className="text-base">{item.title}</CardTitle>
        {item.description && <CardDescription>{item.description}</CardDescription>}
      </CardHeader>
      <CardContent className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium tabular-nums">{formatPrice(item.price)}</span>
        <span className="flex flex-wrap gap-1">
          {item.categories.map((c) => (
            <Badge key={c} variant="outline" size="sm">
              {c}
            </Badge>
          ))}
        </span>
      </CardContent>
    </Card>
  );
}

/* 1. Grid -------------------------------------------------------------------------------------- */

type GridMode = "responsive" | "auto";
const gridModeOptions: readonly SegmentedOption<GridMode>[] = [
  { value: "responsive", label: "{ base:1, sm:2, lg:4 }" },
  { value: "auto", label: "auto-fit 12rem" },
];

export function GridDemo() {
  const meta = gridVariantMeta("default");
  const [mode, setMode] = useState<GridMode>("responsive");
  const [gap, setGap] = useState<Gap>("md");
  const [keyboard, setKeyboard] = useState(true);
  const items = generateItems(8);
  const layout =
    mode === "auto" ? { minItemWidth: "12rem" } : { columns: { base: 1, sm: 2, lg: 4 } };

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="Columns" value={mode} options={gridModeOptions} onChange={setMode} />
          <Segmented label="Gap" value={gap} options={gapOptions} onChange={setGap} />
          <Switch label="Arrow-key navigation" checked={keyboard} onChange={setKeyboard} />
        </>
      }
      customizeLabel="columns={3} className='[--grid-gap:2px]' + GridItem className"
      customize={
        <Grid columns={3} className="w-full [--grid-gap:2px]">
          {items.slice(0, 6).map((item) => (
            <GridItem key={item.id}>
              <Tile item={item} className="rounded-none" />
            </GridItem>
          ))}
        </Grid>
      }
    >
      <Grid aria-label="Projects" keyboardNavigation={keyboard} gap={GAP_PX[gap]} {...layout}>
        {items.map((item) => (
          <GridItem key={item.id}>
            <Tile item={item} />
          </GridItem>
        ))}
      </Grid>
      {keyboard && (
        <p className="mt-3 text-xs text-muted-foreground">
          Tab into the grid, then use arrow keys, Home/End and Ctrl+Home/End.
        </p>
      )}
    </PreviewFrame>
  );
}

/* 2. Bento ------------------------------------------------------------------------------------- */

const hoverOptions: readonly SegmentedOption<BentoItemHover>[] = [
  { value: "none", label: "none" },
  { value: "lift", label: "lift" },
  { value: "glow", label: "glow" },
];

function BentoContent({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <>
      <span className="mb-3 inline-flex size-9 items-center justify-center rounded-md bg-accent text-accent-foreground [&_svg]:size-4">
        {icon}
      </span>
      <h4 className="text-base font-semibold">{title}</h4>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      <a
        href="#grids"
        className="mt-auto pt-3 text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        Learn more
      </a>
    </>
  );
}

export function BentoDemo() {
  const meta = gridVariantMeta("bento");
  const [hover, setHover] = useState<BentoItemHover>("lift");

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <Segmented label="Hover" value={hover} options={hoverOptions} onChange={setHover} />
      }
      customizeLabel="columns={3} rowHeight={120} variant='muted' [--bento-item-padding:1rem]"
      customize={
        <BentoGrid columns={3} rowHeight={120} className="w-full">
          <BentoItem variant="muted" size="wide" className="[--bento-item-padding:1rem]">
            Wide muted
          </BentoItem>
          <BentoItem variant="muted" className="[--bento-item-padding:1rem]">
            Small
          </BentoItem>
        </BentoGrid>
      }
    >
      <BentoGrid aria-label="Features">
        <BentoItem size="lg" hover={hover}>
          <BentoContent
            icon={<Sparkles />}
            title="Large: 2×2"
            text="Spans two columns and two rows from md up; one column on mobile, in source order."
          />
        </BentoItem>
        <BentoItem hover={hover}>
          <BentoContent icon={<Zap />} title="Fast" text="CSS grid only." />
        </BentoItem>
        <BentoItem size="tall" hover={hover}>
          <BentoContent icon={<TrendingUp />} title="Tall" text="Two rows tall." />
        </BentoItem>
        <BentoItem hover={hover}>
          <BentoContent icon={<Users />} title="Any content" text="Cards, charts, forms." />
        </BentoItem>
        <BentoItem size="full" variant="muted" hover={hover}>
          <BentoContent
            icon={<Layers />}
            title="Full width"
            text="col-span-full row; tab order always matches reading order (no dense packing)."
          />
        </BentoItem>
      </BentoGrid>
    </PreviewFrame>
  );
}

/* 3. Masonry ----------------------------------------------------------------------------------- */

type MasonryMode = "columns" | "min-width";
const masonryModeOptions: readonly SegmentedOption<MasonryMode>[] = [
  { value: "columns", label: "{ base:1, sm:2, lg:3 }" },
  { value: "min-width", label: "minColumnWidth 220" },
];

export function MasonryDemo() {
  const meta = gridVariantMeta("masonry");
  const [count, setCount] = useState<Count>("12");
  const [mode, setMode] = useState<MasonryMode>("columns");
  const [animate, setAnimate] = useState(true);
  const items = generateItems(Number(count));

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="Items" value={count} options={countOptions} onChange={setCount} />
          <Segmented label="Columns" value={mode} options={masonryModeOptions} onChange={setMode} />
          <Switch label="Animate re-layout" checked={animate} onChange={setAnimate} />
        </>
      }
      customizeLabel="columns={4} gap={4} classNames={{ content: 'rounded-none' }}"
      customize={
        <MasonryGrid
          columns={4}
          gap={4}
          className="w-full"
          classNames={{ content: "overflow-hidden rounded-none" }}
        >
          {generateItems(8, 3).map((item) => (
            <div key={item.id} className="bg-muted p-2 text-xs" style={{ height: item.height / 2 }}>
              {item.title}
            </div>
          ))}
        </MasonryGrid>
      }
    >
      <p className="mb-3 text-xs text-muted-foreground">
        Tab order and reading order follow the source (left to right), not the columns. Some images
        are broken on purpose; heights re-balance as images settle.
      </p>
      <RenderProbe label="Masonry renders" className="mb-2 inline-block">
        <MasonryGrid
          aria-label="Gallery"
          animate={animate}
          {...(mode === "min-width"
            ? { minColumnWidth: 220 }
            : { columns: { base: 1, sm: 2, lg: 3 } })}
        >
          {items.map((item) => (
            <ItemCard key={item.id} item={item} ratio={480 / item.height} />
          ))}
        </MasonryGrid>
      </RenderProbe>
    </PreviewFrame>
  );
}

/** Stress test: MasonryGrid with 1,000 generated items. */
export function MasonryStress() {
  const items = generateItems(1000);
  return (
    <PreviewFrame title="Masonry: 1,000 items" previewClassName="block">
      <RenderProbe label="Masonry renders" className="mb-2 inline-block">
        <MasonryGrid aria-label="Stress gallery" minColumnWidth={180} gap={8}>
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-md border border-border bg-card p-3 text-xs text-card-foreground"
              style={{ height: item.height / 2 }}
            >
              {item.title}
            </div>
          ))}
        </MasonryGrid>
      </RenderProbe>
    </PreviewFrame>
  );
}

/* 4. Filterable -------------------------------------------------------------------------------- */

const sortOptions: readonly SortOption<GridDemoItem>[] = [
  {
    value: "price-asc",
    label: "Price: low to high",
    compare: (a, b) => (a.price ?? Infinity) - (b.price ?? Infinity),
  },
  { value: "title", label: "Title A–Z", compare: (a, b) => a.title.localeCompare(b.title) },
];

/** Categories incl. one with no items, to show the empty state. */
const filterCategories = [...CATEGORIES, "Archived"].map((value) => ({ value }));

/** Custom controls built from our Button + Badge (proves the control bar is replaceable). */
function CustomControls({ api }: { api: FilterControlsApi<GridDemoItem> }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
        {api.categories.map((category) => {
          const active = api.filter.includes(category.value);
          return (
            <Button
              key={category.value}
              size="sm"
              variant={active ? "default" : "outline"}
              aria-pressed={active}
              onClick={() => api.toggle(category.value)}
              rightIcon={
                <Badge variant={active ? "secondary" : "outline"} size="sm">
                  {category.count}
                </Badge>
              }
            >
              {category.label ?? category.value}
            </Button>
          );
        })}
      </div>
      <Button size="sm" variant="ghost" onClick={api.clear} disabled={api.filter.length === 0}>
        Clear
      </Button>
      <span className="ms-auto text-sm text-muted-foreground tabular-nums">
        {api.count} / {api.total}
      </span>
    </div>
  );
}

export function FilterableDemo() {
  const meta = gridVariantMeta("filterable");
  const [multiple, setMultiple] = useState(false);
  const [custom, setCustom] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [filter, setFilter] = useState<string[]>([]);
  const items = generateItems(24, 11);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Switch label="Multiple" checked={multiple} onChange={setMultiple} />
          <Switch label="Custom controls (Button + Badge)" checked={custom} onChange={setCustom} />
          <Switch label="Arrow-key navigation" checked={keyboard} onChange={setKeyboard} />
          <span className="text-xs text-muted-foreground">
            controlled filter: [{filter.join(", ")}]
          </span>
        </>
      }
      customizeLabel="uncontrolled, defaultFilter={['Design']}, columns={2}, showCounts"
      customize={
        <FilterableGrid
          className="w-full"
          items={items.slice(0, 8)}
          defaultFilter={["Design"]}
          columns={2}
          showCounts
          renderItem={(item) => <Tile item={item} />}
        />
      }
    >
      <FilterableGrid
        items={items}
        categories={filterCategories}
        filter={filter}
        onFilterChange={setFilter}
        multiple={multiple}
        sortOptions={sortOptions}
        showCounts
        keyboardNavigation={keyboard}
        columns={{ base: 1, sm: 2, lg: 3 }}
        renderControls={custom ? (api) => <CustomControls api={api} /> : undefined}
        renderItem={(item) => <Tile item={item} />}
      />
      <p className="mt-3 text-xs text-muted-foreground">
        "Archived" matches nothing, to show the empty state. Result counts are announced politely.
      </p>
    </PreviewFrame>
  );
}

/* 5. Infinite ---------------------------------------------------------------------------------- */

const PAGE_SIZE = 12;
const MAX_ITEMS = 60;
const BASE_LATENCY = 700;
const SLOW_EXTRA = 2000;

type Source = "all" | Category;
const sourceOptions: readonly SegmentedOption<Source>[] = [
  { value: "all", label: "All" },
  { value: "Design", label: "Design" },
  { value: "Engineering", label: "Engineering" },
];

export function InfiniteDemo() {
  const meta = gridVariantMeta("infinite");
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const [source, setSource] = useState<Source>("all");
  const [items, setItems] = useState<GridDemoItem[]>([]);
  const [autoLoad, setAutoLoad] = useState(true);
  const seed = source === "all" ? 21 : source.length * 97;

  const changeSource = (next: Source) => {
    // New query: reset the list; InfiniteGrid aborts the in-flight request via resetKey.
    setSource(next);
    setItems([]);
  };

  const loadMore = ({ signal }: { signal: AbortSignal }) =>
    new Promise<number>((resolve, reject) => {
      const timer = window.setTimeout(
        () => {
          if (signal.aborted) return;
          if (failNetwork) {
            reject(new Error("Network error (simulated)"));
            return;
          }
          setItems((prev) => [...prev, ...generateItems(PAGE_SIZE, seed, prev.length)]);
          resolve(PAGE_SIZE);
        },
        BASE_LATENCY + (slowNetwork ? SLOW_EXTRA : 0),
      );
      signal.addEventListener("abort", () => window.clearTimeout(timer), { once: true });
    });

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <Segmented label="Query" value={source} options={sourceOptions} onChange={changeSource} />
          <Switch label="Auto-load on scroll" checked={autoLoad} onChange={setAutoLoad} />
          <span className="text-xs text-muted-foreground tabular-nums">
            {items.length} / {MAX_ITEMS} loaded · uses header Slow network / Fail requests
          </span>
        </>
      }
    >
      <div className="max-h-[32rem] overflow-y-auto rounded-lg border border-dashed border-border p-3">
        <InfiniteGrid
          aria-label="Infinite results"
          items={items}
          hasMore={items.length < MAX_ITEMS}
          resetKey={source}
          autoLoad={autoLoad}
          onLoadMore={loadMore}
          columns={{ base: 1, sm: 2, lg: 3 }}
          skeletonCount={3}
          renderSkeleton={() => <SkeletonCard lines={2} />}
          renderItem={(item) => <ItemCard item={item} />}
        />
      </div>
    </PreviewFrame>
  );
}

/* 6. Virtual ----------------------------------------------------------------------------------- */

const VIRTUAL_COUNT = 10000;

export function VirtualDemo() {
  const meta = gridVariantMeta("virtual");
  const [activated, setActivated] = useState<string | null>(null);
  const items = generateItems(VIRTUAL_COUNT, 5);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
      controls={
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {activated
            ? `Activated: ${activated}`
            : "Focus the grid, use arrows / PageUp / PageDown, press Enter."}
        </span>
      }
    >
      <VirtualGrid
        aria-label={`${VIRTUAL_COUNT.toLocaleString()} items`}
        items={items}
        rowHeight={96}
        minItemWidth={200}
        gap={12}
        height="24rem"
        onItemActivate={(item) => setActivated(item.title)}
        renderItem={(item, index, { active }) => (
          <div
            className={cn(
              "flex h-full flex-col justify-between rounded-lg border border-border bg-card p-3 text-sm",
              active && "border-primary ring-2 ring-ring",
            )}
          >
            <span className="truncate font-medium">{item.title}</span>
            <span className="text-xs text-muted-foreground tabular-nums">#{index + 1}</span>
          </div>
        )}
      />
    </PreviewFrame>
  );
}
