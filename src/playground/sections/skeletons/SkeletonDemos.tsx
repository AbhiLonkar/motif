import { useState, type CSSProperties } from "react";
import { Mail, MapPin } from "lucide-react";
import { Avatar, AvatarFallback } from "@/registry/ui/avatar";
import { Button } from "@/registry/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardMedia,
  CardTitle,
} from "@/registry/ui/card";
import {
  Skeleton,
  SkeletonAvatar,
  SkeletonCard,
  SkeletonCircle,
  SkeletonForm,
  SkeletonListItem,
  SkeletonRect,
  SkeletonTable,
  SkeletonText,
  type SkeletonAnimation,
  type SkeletonAvatarShape,
} from "@/registry/ui/skeleton";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { placeholderImage } from "@/playground/lib/mock";
import { animationOptions, numberOptions, skeletonVariantMeta } from "./shared";

const COVER = placeholderImage(2, 640, 360, "Atlas");
const PRIMARY_BASE = "[--skeleton-base:color-mix(in_oklab,var(--color-primary)_18%,transparent)]";

function AnimationControls({
  animation,
  onAnimationChange,
  sync,
  onSyncChange,
}: {
  animation: SkeletonAnimation;
  onAnimationChange: (value: SkeletonAnimation) => void;
  sync: boolean;
  onSyncChange: (value: boolean) => void;
}) {
  return (
    <>
      <Segmented
        label="Animation"
        value={animation}
        options={animationOptions}
        onChange={onAnimationChange}
      />
      <Switch label="Sync (shimmer)" checked={sync} onChange={onSyncChange} />
    </>
  );
}

function useAnimationState(initial: SkeletonAnimation = "pulse") {
  const [animation, setAnimation] = useState<SkeletonAnimation>(initial);
  const [sync, setSync] = useState(false);
  const controls = (
    <AnimationControls
      animation={animation}
      onAnimationChange={setAnimation}
      sync={sync}
      onSyncChange={setSync}
    />
  );
  return { animation, sync, controls };
}

/* ---------------------------------------------------------------------------------------------- */

export function BaseSkeletonDemo() {
  const meta = skeletonVariantMeta("default");
  const { animation, sync, controls } = useAnimationState("shimmer");

  return (
    <PreviewFrame
      title={meta.title}
      description="Blocks sized with classes; a block with children sizes itself to the (invisible) text. Turn on Sync with shimmer: every synced block on the page shares one viewport-wide band, so they sweep in phase. Reduce motion makes them static."
      meta={meta.file}
      controls={controls}
      customizeLabel='className="[--skeleton-base:primary/18%] [--skeleton-radius:9999px]" · style={{ "--skeleton-speed": "0.8s" }}'
      customize={
        <div className="flex w-full max-w-md flex-col gap-3">
          <Skeleton
            animation={animation}
            sync={sync}
            className={`h-4 w-3/4 ${PRIMARY_BASE} [--skeleton-radius:9999px]`}
          />
          <Skeleton
            animation={animation}
            sync={sync}
            className="h-10 w-full"
            style={{ "--skeleton-speed": "0.8s" } as CSSProperties}
          />
        </div>
      }
    >
      <div className="flex w-full max-w-md flex-col gap-4">
        <div className="flex items-center gap-3">
          <SkeletonCircle animation={animation} sync={sync} size={48} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <Skeleton animation={animation} sync={sync} className="h-4 w-1/2" />
            <Skeleton animation={animation} sync={sync} className="h-3 w-1/3" />
          </div>
        </div>
        <Skeleton animation={animation} sync={sync} className="h-32 w-full" />
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          Sized by text:
          <Skeleton animation={animation} sync={sync} className="inline-block">
            Twelve characters
          </Skeleton>
        </div>
      </div>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

type TextSize = "text-sm" | "text-base" | "text-xl";
const textSizeOptions: readonly SegmentedOption<TextSize>[] = [
  { value: "text-sm", label: "sm" },
  { value: "text-base", label: "base" },
  { value: "text-xl", label: "xl" },
];

const SAMPLE =
  "Skeleton rows are exactly one line box tall (1lh) and bars are 0.7em, so a SkeletonText with the same font classes as the paragraph it replaces has the same height, in any font. Toggle the size and the font in the toolbar to compare.";

export function SkeletonTextDemo() {
  const { animation, sync, controls } = useAnimationState("wave");
  const [lines, setLines] = useState("3");
  const [size, setSize] = useState<TextSize>("text-base");
  const count = Number(lines);

  return (
    <PreviewFrame
      title="SkeletonText"
      description="Real paragraph (clamped to the same number of lines) next to SkeletonText with the same classes: the heights match. The last line is shorter (lastLineWidth). Wave staggers the lines."
      meta="skeleton.tsx"
      controls={
        <>
          {controls}
          <Segmented
            label="Lines"
            value={lines}
            options={numberOptions([1, 2, 3, 5])}
            onChange={setLines}
          />
          <Segmented label="Size" value={size} options={textSizeOptions} onChange={setSize} />
        </>
      }
      customizeLabel='lastLineWidth="30%" className="leading-loose [--skeleton-text-height:0.45em]" classNames={{ line: "rounded-full" }}'
      customize={
        <SkeletonText
          animation={animation}
          sync={sync}
          lines={count}
          lastLineWidth="30%"
          className={`max-w-md leading-loose [--skeleton-text-height:0.45em] ${size}`}
          classNames={{ line: "rounded-full" }}
        />
      }
    >
      <div className="grid w-full max-w-3xl gap-6 sm:grid-cols-2">
        <p
          className={`${size} overflow-hidden`}
          style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: count }}
        >
          {SAMPLE}
        </p>
        <SkeletonText animation={animation} sync={sync} lines={count} className={size} />
      </div>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const avatarShapeOptions: readonly SegmentedOption<SkeletonAvatarShape>[] = [
  { value: "circle", label: "circle" },
  { value: "rounded", label: "rounded" },
  { value: "square", label: "square" },
];

export function SkeletonShapesDemo() {
  const { animation, sync, controls } = useAnimationState();
  const [shape, setShape] = useState<SkeletonAvatarShape>("circle");

  return (
    <PreviewFrame
      title="Shapes: SkeletonCircle, SkeletonRect, SkeletonAvatar"
      description="SkeletonCircle takes a size (px or CSS length), SkeletonRect width / height / ratio (invalid values fall back), SkeletonAvatar uses Avatar's size scale and shapes."
      meta="skeleton.tsx"
      previewClassName="flex-col"
      controls={
        <>
          {controls}
          <Segmented
            label="Avatar shape"
            value={shape}
            options={avatarShapeOptions}
            onChange={setShape}
          />
        </>
      }
      customizeLabel='SkeletonCircle className="[--skeleton-size:5rem]" · SkeletonRect ratio={1} width="6rem" · SkeletonAvatar className="[--avatar-size:3.5rem] rounded-lg"'
      customize={
        <>
          <SkeletonCircle animation={animation} sync={sync} className="[--skeleton-size:5rem]" />
          <SkeletonRect animation={animation} sync={sync} ratio={1} width="6rem" />
          <SkeletonAvatar
            animation={animation}
            sync={sync}
            className="rounded-lg [--avatar-size:3.5rem]"
          />
        </>
      }
    >
      <div className="flex flex-wrap items-center justify-center gap-4">
        <SkeletonCircle animation={animation} sync={sync} size={24} />
        <SkeletonCircle animation={animation} sync={sync} />
        <SkeletonCircle animation={animation} sync={sync} size="4rem" />
        <SkeletonCircle animation={animation} sync={sync} size={Number.NaN} />
      </div>
      <div className="flex w-full max-w-xl flex-wrap items-center justify-center gap-4">
        <SkeletonRect animation={animation} sync={sync} width="12rem" ratio={16 / 9} />
        <SkeletonRect animation={animation} sync={sync} width={120} height={80} />
        <SkeletonRect animation={animation} sync={sync} width="8rem" ratio={-1} height="3rem" />
      </div>
      <div className="flex flex-wrap items-end justify-center gap-3">
        {(["xs", "sm", "md", "lg", "xl"] as const).map((size) => (
          <SkeletonAvatar key={size} animation={animation} sync={sync} size={size} shape={shape} />
        ))}
      </div>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

function ProfileCard() {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 text-card-foreground">
      <div className="flex items-center gap-3">
        <Avatar name="Ada Lovelace" size="lg">
          <AvatarFallback colorize />
        </Avatar>
        <div className="min-w-0">
          <p className="truncate font-semibold">Ada Lovelace</p>
          <p className="truncate text-sm text-muted-foreground">Analyst · Analytical Engine</p>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Wrote the first published algorithm for a machine. Tab here while loading: the button below
        is inert until the content shows.
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <MapPin aria-hidden className="size-3.5" /> London
        </span>
        <span className="inline-flex items-center gap-1">
          <Mail aria-hidden className="size-3.5" /> ada@example.com
        </span>
      </div>
      <Button size="sm" className="self-start">
        Follow
      </Button>
    </div>
  );
}

function ProfileFallback() {
  return (
    <div className="flex h-full flex-col gap-4 rounded-xl border border-border bg-card p-5">
      <div className="flex items-center gap-3">
        <SkeletonAvatar size="lg" />
        <div className="flex min-w-0 flex-1 flex-col">
          <SkeletonText lines={1} className="w-32" />
          <SkeletonText lines={1} className="w-44 text-sm" />
        </div>
      </div>
      <SkeletonText lines={3} className="text-sm" />
      <SkeletonText lines={1} className="w-40 text-xs" />
      <Skeleton className="h-8 w-20" />
    </div>
  );
}

type FallbackMode = "auto" | "custom";
const fallbackOptions: readonly SegmentedOption<FallbackMode>[] = [
  { value: "custom", label: "custom fallback" },
  { value: "auto", label: "auto (one block)" },
];

export function SkeletonWrapperDemo() {
  const { animation, sync, controls } = useAnimationState("shimmer");
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<FallbackMode>("custom");

  return (
    <PreviewFrame
      title="Wrapper mode: <Skeleton loading label>"
      description='The children render invisibly (and inert) to reserve their size; the skeleton is overlaid in the same grid cell. Turning loading off crossfades with opacity only, so nothing moves (instant with reduced motion). One polite status per wrapper announces "Loading profile" / "Profile loaded".'
      meta="skeleton.tsx"
      controls={
        <>
          <Switch label="Loading" checked={loading} onChange={setLoading} />
          <Segmented label="Fallback" value={mode} options={fallbackOptions} onChange={setMode} />
          {controls}
        </>
      }
      customizeLabel='className="[--skeleton-base:primary/18%] [--skeleton-radius:0.75rem]" on the wrapper (inherited by every block) · classNames={{ content: "rounded-xl" }}'
      customize={
        <Skeleton
          loading={loading}
          label="profile"
          animation={animation}
          sync={sync}
          className={`w-full max-w-sm ${PRIMARY_BASE} [--skeleton-radius:0.75rem]`}
          classNames={{ content: "rounded-xl" }}
        >
          <ProfileCard />
        </Skeleton>
      }
    >
      <Skeleton
        loading={loading}
        label="profile"
        loadedLabel="Profile loaded"
        animation={animation}
        sync={sync}
        fallback={mode === "custom" ? <ProfileFallback /> : undefined}
        className="w-full max-w-sm"
      >
        <ProfileCard />
      </Skeleton>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function SkeletonCardDemo() {
  const meta = skeletonVariantMeta("card");
  const { animation, sync, controls } = useAnimationState("shimmer");
  const [lines, setLines] = useState("2");
  const [media, setMedia] = useState(true);
  const [avatar, setAvatar] = useState(false);
  const [footer, setFooter] = useState(true);

  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Shown next to the real Card it stands in for.`}
      meta={meta.file}
      controls={
        <>
          {controls}
          <Segmented
            label="Lines"
            value={lines}
            options={numberOptions([0, 1, 2, 3])}
            onChange={setLines}
          />
          <Switch label="Media" checked={media} onChange={setMedia} />
          <Switch label="Avatar" checked={avatar} onChange={setAvatar} />
          <Switch label="Footer" checked={footer} onChange={setFooter} />
        </>
      }
      customizeLabel='className="[--card-padding:1rem] [--card-gap:1rem] [--card-media-ratio:1]" · <Card loading skeleton={<SkeletonCard bare avatar />}>'
      customize={
        <div className="grid w-full max-w-2xl gap-4 sm:grid-cols-2">
          <SkeletonCard
            animation={animation}
            sync={sync}
            lines={Number(lines)}
            className="[--card-gap:1rem] [--card-media-ratio:1] [--card-padding:1rem]"
          />
          <Card
            loading
            loadingLabel="Loading article"
            skeleton={<SkeletonCard bare avatar animation={animation} sync={sync} />}
          />
        </div>
      }
    >
      <div className="grid w-full max-w-2xl items-start gap-4 sm:grid-cols-2">
        <SkeletonCard
          animation={animation}
          sync={sync}
          lines={Number(lines)}
          media={media}
          avatar={avatar}
          footer={footer}
        />
        <Card>
          {media && <CardMedia src={COVER} alt="Atlas cover" />}
          <CardHeader>
            <CardTitle>Atlas research notes</CardTitle>
            <CardDescription>Shared with 4 people</CardDescription>
          </CardHeader>
          {Number(lines) > 0 && (
            <CardContent className="text-sm">
              Field notes, maps and references for the coastal survey, kept in one place.
            </CardContent>
          )}
          {footer && (
            <CardFooter>
              <Button size="sm">Open</Button>
              <Button size="sm" variant="outline">
                Share
              </Button>
            </CardFooter>
          )}
        </Card>
      </div>
    </PreviewFrame>
  );
}

export function SkeletonListItemDemo() {
  const meta = skeletonVariantMeta("list-item");
  const { animation, sync, controls } = useAnimationState("wave");
  const [lines, setLines] = useState("2");
  const [avatar, setAvatar] = useState(true);
  const [action, setAction] = useState(false);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          {controls}
          <Segmented
            label="Lines"
            value={lines}
            options={numberOptions([1, 2, 3])}
            onChange={setLines}
          />
          <Switch label="Avatar" checked={avatar} onChange={setAvatar} />
          <Switch label="Action" checked={action} onChange={setAction} />
        </>
      }
      customizeLabel='avatarShape="rounded" avatarSize="lg" className="py-4 [--skeleton-stagger:300ms]"'
      customize={
        <SkeletonListItem
          animation={animation}
          sync={sync}
          avatarShape="rounded"
          avatarSize="lg"
          lines={Number(lines)}
          className="max-w-md py-4 [--skeleton-stagger:300ms]"
        />
      }
    >
      <ul className="w-full max-w-md divide-y divide-border rounded-lg border border-border bg-card px-4">
        {[0, 1, 2].map((i) => (
          <li key={i}>
            <SkeletonListItem
              animation={animation}
              sync={sync}
              lines={Number(lines)}
              avatar={avatar}
              action={action}
            />
          </li>
        ))}
      </ul>
    </PreviewFrame>
  );
}

export function SkeletonTableDemo() {
  const meta = skeletonVariantMeta("table");
  const { animation, sync, controls } = useAnimationState("wave");
  const [rows, setRows] = useState("5");
  const [columns, setColumns] = useState("4");
  const [header, setHeader] = useState(true);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          {controls}
          <Segmented
            label="Rows"
            value={rows}
            options={numberOptions([1, 3, 5, 8])}
            onChange={setRows}
          />
          <Segmented
            label="Columns"
            value={columns}
            options={numberOptions([2, 3, 4, 6])}
            onChange={setColumns}
          />
          <Switch label="Header" checked={header} onChange={setHeader} />
        </>
      }
      customizeLabel='rows={3} columns={99} (clamped to 12) className="rounded-none border-2 [--skeleton-radius:0]"'
      customize={
        <SkeletonTable
          animation={animation}
          sync={sync}
          rows={3}
          columns={99}
          className="max-w-3xl rounded-none border-2 [--skeleton-radius:0]"
        />
      }
    >
      <SkeletonTable
        animation={animation}
        sync={sync}
        rows={Number(rows)}
        columns={Number(columns)}
        header={header}
        className="max-w-3xl"
      />
    </PreviewFrame>
  );
}

export function SkeletonFormDemo() {
  const meta = skeletonVariantMeta("form");
  const { animation, sync, controls } = useAnimationState();
  const [fields, setFields] = useState("3");
  const [submit, setSubmit] = useState(true);

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          {controls}
          <Segmented
            label="Fields"
            value={fields}
            options={numberOptions([1, 2, 3, 5])}
            onChange={setFields}
          />
          <Switch label="Submit" checked={submit} onChange={setSubmit} />
        </>
      }
      customizeLabel='fields={2} className="gap-8 [--skeleton-radius:9999px]"'
      customize={
        <SkeletonForm
          animation={animation}
          sync={sync}
          fields={2}
          className="max-w-sm gap-8 [--skeleton-radius:9999px]"
        />
      }
    >
      <SkeletonForm
        animation={animation}
        sync={sync}
        fields={Number(fields)}
        submit={submit}
        className="max-w-sm"
      />
    </PreviewFrame>
  );
}
