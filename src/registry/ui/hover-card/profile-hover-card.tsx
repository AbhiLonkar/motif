import * as React from "react";
import { cn } from "@/lib/utils";
import { type SlotClassNames } from "@/lib/compose";
import {
  HoverCard,
  HoverCardContent,
  HoverCardStatus,
  HoverCardTrigger,
  useHoverCardData,
  type HoverCardCache,
  type HoverCardContentProps,
  type HoverCardProps,
} from "./hover-card";

export interface HoverCardProfile {
  name: string;
  handle?: string;
  avatarSrc?: string;
  bio?: React.ReactNode;
  /** Short stats, e.g. [{ label: "Followers", value: "1.2k" }]. */
  stats?: { label: string; value: React.ReactNode }[];
  /** Optional interactive content (e.g. a Follow button). Reachable with Tab from the link. */
  action?: React.ReactNode;
}

export type ProfileHoverCardSlot = "content" | "avatar" | "name" | "handle" | "bio" | "stats";

export type ProfileHoverCardProps = Omit<HoverCardProps, "children"> & {
  /** Where the link goes (it still navigates on click / Enter). */
  href: string;
  /** Link text (the accessible name), e.g. "@ada". */
  children: React.ReactNode;
  /** Static profile, or… */
  profile?: HoverCardProfile;
  /** …load it on open (cached by `profileKey`, stale loads ignored). */
  loadProfile?: (key: string, signal: AbortSignal) => Promise<HoverCardProfile>;
  /** Cache key for `loadProfile`. Default `href`. */
  profileKey?: string;
  cache?: HoverCardCache;
  triggerProps?: Omit<React.ComponentProps<"a">, "href" | "children">;
  /** Props for the card (side, align, arrow, dir, container…). */
  contentProps?: Omit<HoverCardContentProps, "children" | "className" | "classNames">;
  className?: string;
  classNames?: SlotClassNames<ProfileHoverCardSlot>;
};

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

/** Inline avatar: image with an initials fallback when it is missing or fails to load. */
function ProfileAvatar({
  src,
  name,
  className,
}: {
  src?: string;
  name: string;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = React.useState<string | null>(null);
  const showImage = src !== undefined && src !== "" && failedSrc !== src;
  return (
    <span
      data-slot="profile-hover-card-avatar"
      aria-hidden
      className={cn(
        "relative inline-flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-sm font-semibold text-muted-foreground",
        className,
      )}
    >
      {initialsOf(name)}
      {showImage ? (
        <img
          src={src}
          alt=""
          className="absolute inset-0 size-full object-cover"
          onError={() => setFailedSrc(src)}
        />
      ) : null}
    </span>
  );
}

function ProfileBody({
  profile,
  classNames,
}: {
  profile: HoverCardProfile;
  classNames?: SlotClassNames<ProfileHoverCardSlot>;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <ProfileAvatar src={profile.avatarSrc} name={profile.name} className={classNames?.avatar} />
        <div className="min-w-0 flex-1">
          <p
            data-slot="profile-hover-card-name"
            className={cn("truncate font-semibold text-foreground", classNames?.name)}
          >
            {profile.name}
          </p>
          {profile.handle ? (
            <p
              data-slot="profile-hover-card-handle"
              className={cn("truncate text-muted-foreground", classNames?.handle)}
            >
              {profile.handle}
            </p>
          ) : null}
        </div>
        {profile.action}
      </div>
      {profile.bio ? (
        <p data-slot="profile-hover-card-bio" className={cn("text-foreground", classNames?.bio)}>
          {profile.bio}
        </p>
      ) : null}
      {profile.stats && profile.stats.length > 0 ? (
        <dl
          data-slot="profile-hover-card-stats"
          className={cn("flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground", classNames?.stats)}
        >
          {profile.stats.map((stat) => (
            <div key={stat.label} className="flex gap-1">
              <dt className="sr-only">{stat.label}</dt>
              <dd className="font-semibold text-foreground">{stat.value}</dd>
              <span aria-hidden>{stat.label}</span>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

function LoadedProfile({
  profileKey,
  loadProfile,
  cache,
  classNames,
}: {
  profileKey: string;
  loadProfile: (key: string, signal: AbortSignal) => Promise<HoverCardProfile>;
  cache?: HoverCardCache;
  classNames?: SlotClassNames<ProfileHoverCardSlot>;
}) {
  const result = useHoverCardData(profileKey, loadProfile, { cache });
  return (
    <HoverCardStatus
      status={result.status}
      onRetry={result.retry}
      errorMessage="Couldn't load this profile."
    >
      {result.data ? <ProfileBody profile={result.data} classNames={classNames} /> : null}
    </HoverCardStatus>
  );
}

/**
 * A username link with a profile preview: avatar (initials fallback), name, handle, bio, stats
 * and an optional action. Static `profile` or async `loadProfile` with skeleton, cache and retry.
 */
export function ProfileHoverCard({
  href,
  children,
  profile,
  loadProfile,
  profileKey,
  cache,
  triggerProps,
  contentProps,
  className,
  classNames,
  ...cardProps
}: ProfileHoverCardProps) {
  return (
    <HoverCard {...cardProps}>
      <HoverCardTrigger
        {...triggerProps}
        href={href}
        className={cn(
          "font-medium text-primary underline-offset-4 hover:underline",
          triggerProps?.className,
        )}
      >
        {children}
      </HoverCardTrigger>
      <HoverCardContent
        {...contentProps}
        className={className}
        classNames={{ content: classNames?.content }}
      >
        {profile ? (
          <ProfileBody profile={profile} classNames={classNames} />
        ) : loadProfile ? (
          <LoadedProfile
            profileKey={profileKey ?? href}
            loadProfile={loadProfile}
            cache={cache}
            classNames={classNames}
          />
        ) : null}
      </HoverCardContent>
    </HoverCard>
  );
}
