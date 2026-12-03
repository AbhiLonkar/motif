import { useCallback, useState } from "react";
import {
  HoverCard,
  HoverCardCacheProvider,
  HoverCardContent,
  HoverCardTrigger,
  LinkPreviewHoverCard,
  ProfileHoverCard,
  hoverCardMeta,
  type HoverCardProfile,
  type LinkPreview,
} from "@/registry/ui/hover-card";
import type { RegistryVariant } from "@/registry/types";
import { KeyboardMap } from "@/playground/components/KeyboardMap";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { RenderProbe } from "@/playground/components/RenderProbe";
import { Switch as ToggleSwitch } from "@/playground/components/Switch";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { BASE_LATENCY_MS, SLOW_NETWORK_MS, placeholderImage } from "@/playground/lib/mock";
import { usePortalScope } from "./portal-scope";

function variant(name: string): RegistryVariant {
  const found = hoverCardMeta.variants.find((v) => v.name === name);
  if (!found) throw new Error(`hover-card meta has no variant "${name}"`);
  return found;
}

/** Resolve after the simulated latency (slow network), reject when "Fail requests" is on. */
function useMockFetch() {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  return useCallback(
    <T,>(produce: () => T, signal: AbortSignal) =>
      new Promise<T>((resolve, reject) => {
        const timer = window.setTimeout(
          () =>
            failNetwork ? reject(new Error("Request failed (simulated)")) : resolve(produce()),
          BASE_LATENCY_MS + 400 + (slowNetwork ? SLOW_NETWORK_MS : 0),
        );
        signal.addEventListener("abort", () => {
          window.clearTimeout(timer);
          reject(new DOMException("Aborted", "AbortError"));
        });
      }),
    [slowNetwork, failNetwork],
  );
}

const USERS: (HoverCardProfile & { id: string })[] = [
  {
    id: "ada",
    name: "Ada Lovelace",
    handle: "@ada",
    bio: "Wrote the first algorithm intended for a machine. Poetical science enthusiast.",
    stats: [
      { label: "Followers", value: "12.4k" },
      { label: "Following", value: "128" },
    ],
  },
  {
    id: "grace",
    name: "Grace Hopper",
    handle: "@grace",
    bio: "Compilers, COBOL and a moth in the relay.",
    stats: [{ label: "Followers", value: "9.8k" }],
  },
  {
    id: "alan",
    name: "Alan Turing",
    handle: "@alan",
    bio: "Can machines think? Let's find out.",
    stats: [{ label: "Followers", value: "21k" }],
  },
  {
    id: "katherine",
    name: "Katherine Johnson",
    handle: "@katherine",
    bio: "Trajectories, orbits and getting people home safely.",
    stats: [{ label: "Followers", value: "7.1k" }],
  },
  { id: "noavatar", name: "Edsger Dijkstra", handle: "@ewd", bio: "Go To considered harmful." },
];

/* ---------------------------------------------------------------------------------------------- */

export function HoverCardDemo() {
  const meta = variant("default");
  const scope = usePortalScope();
  const [disabled, setDisabled] = useState(false);
  const [arrow, setArrow] = useState(true);
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block space-y-4"
      controls={
        <>
          <ToggleSwitch label="arrow" checked={arrow} onChange={setArrow} />
          <ToggleSwitch label="disabled" checked={disabled} onChange={setDisabled} />
        </>
      }
      customize={
        <HoverCard>
          <HoverCardTrigger href="#customized">Customized card</HoverCardTrigger>
          <HoverCardContent
            {...scope}
            className={`${scope.className ?? ""} [--hover-card-padding:0.5rem] [--hover-card-width:12rem]`}
          >
            Narrow card with less padding.
          </HoverCardContent>
        </HoverCard>
      }
      customizeLabel="[--hover-card-width:12rem] [--hover-card-padding:0.5rem]"
    >
      <KeyboardMap
        title="Hover card"
        bindings={[
          { keys: ["Tab"], action: "Focus the link: the card opens after the delay" },
          { keys: ["Tab"], action: "From the link: into interactive card content, then on" },
          { keys: ["Shift", "Tab"], action: "From the first card control: back to the link" },
          { keys: ["Esc"], action: "Close only the card (focus returns to the link)" },
          { keys: ["Enter"], action: "Follow the link (it still navigates)" },
        ]}
      />
      <p className="max-w-prose text-sm">
        Hover or Tab to{" "}
        <HoverCard disabled={disabled}>
          <HoverCardTrigger href="#ada" className="font-medium text-primary underline">
            @ada
          </HoverCardTrigger>
          <HoverCardContent {...scope} arrow={arrow}>
            <div className="flex flex-col gap-3">
              <div>
                <p className="font-semibold">Ada Lovelace</p>
                <p className="text-muted-foreground">Mathematician · London</p>
              </div>
              <button
                type="button"
                className="h-8 w-fit rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
              >
                Follow
              </button>
            </div>
          </HoverCardContent>
        </HoverCard>
        . Move the pointer diagonally to the card: the safe triangle keeps it open. Touch devices
        don&apos;t open it (the link just navigates).
      </p>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

export function ProfileHoverCardDemo() {
  const meta = variant("profile");
  const scope = usePortalScope();
  const mockFetch = useMockFetch();
  const [shared, setShared] = useState(true);
  const [cacheKey, setCacheKey] = useState(0);
  const loadProfile = useCallback(
    (key: string, signal: AbortSignal) =>
      mockFetch(() => {
        const user = USERS.find((u) => u.id === key);
        if (!user) throw new Error("Unknown user");
        return {
          ...user,
          avatarSrc: key === "noavatar" ? undefined : placeholderImage(key, 96, 96),
        };
      }, signal),
    [mockFetch],
  );

  const list = (
    <ul className="grid gap-2 text-sm">
      {USERS.map((user) => (
        <li key={user.id} className="flex items-center gap-2">
          <span className="text-muted-foreground">Comment by</span>
          <ProfileHoverCard
            href={`#user-${user.id}`}
            profileKey={user.id}
            loadProfile={loadProfile}
            openDelay={300}
            contentProps={{ dir: scope.dir }}
            className={scope.className}
          >
            {user.handle}
          </ProfileHoverCard>
        </li>
      ))}
    </ul>
  );

  return (
    <PreviewFrame
      title={meta.title}
      description={`${meta.description} Profiles load on open (Slow network / Fail requests apply); move quickly across the names: stale loads are ignored. With the shared cache a profile loads once.`}
      meta={meta.file}
      previewClassName="block"
      controls={
        <>
          <ToggleSwitch label="shared cache" checked={shared} onChange={setShared} />
          <button
            type="button"
            className="rounded-md border border-border px-2 py-1 text-xs"
            onClick={() => setCacheKey((k) => k + 1)}
          >
            Clear cache
          </button>
        </>
      }
    >
      <RenderProbe>
        {shared ? <HoverCardCacheProvider key={cacheKey}>{list}</HoverCardCacheProvider> : list}
      </RenderProbe>
    </PreviewFrame>
  );
}

/* ---------------------------------------------------------------------------------------------- */

const PREVIEWS: Record<string, LinkPreview> = {
  "https://www.example.com/motion": {
    title: "Designing with motion",
    description:
      "Why durations, easings and reduced-motion fallbacks matter more than the animation itself.",
    image: placeholderImage("motion", 400, 200, "Motion"),
  },
  "https://docs.example.org/a11y": {
    title: "Accessible overlays, explained",
    description: "Focus traps, inert backgrounds and the layer stack.",
  },
};

export function LinkPreviewHoverCardDemo() {
  const meta = variant("link-preview");
  const scope = usePortalScope();
  const mockFetch = useMockFetch();
  const loadPreview = useCallback(
    (href: string, signal: AbortSignal) =>
      mockFetch(() => {
        const preview = PREVIEWS[href];
        if (!preview) throw new Error("No preview");
        return preview;
      }, signal),
    [mockFetch],
  );
  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      previewClassName="block"
    >
      <p className="max-w-prose text-sm leading-relaxed">
        Read{" "}
        <LinkPreviewHoverCard
          href="https://www.example.com/motion"
          loadPreview={loadPreview}
          contentProps={{ dir: scope.dir, side: "top" }}
          className={scope.className}
        >
          designing with motion
        </LinkPreviewHoverCard>{" "}
        and{" "}
        <LinkPreviewHoverCard
          href="https://docs.example.org/a11y"
          preview={PREVIEWS["https://docs.example.org/a11y"]}
          contentProps={{ dir: scope.dir }}
          className={scope.className}
        >
          accessible overlays
        </LinkPreviewHoverCard>{" "}
        before building your own.
      </p>
    </PreviewFrame>
  );
}
