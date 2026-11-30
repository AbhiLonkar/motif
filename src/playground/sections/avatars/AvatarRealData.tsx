import { CircleAlert, RefreshCw } from "lucide-react";
import { AVATAR_STATUS_LABELS, AvatarGroup } from "@/registry/ui/avatar";
import { Button } from "@/registry/ui/button";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { useMockRequest } from "@/playground/lib/mock";
import { DemoAvatar } from "./DemoAvatar";
import { USERS, type DemoUser } from "./data";

const SKELETON_ROWS = 4;
const GROUP_MAX = 4;

function SkeletonRow() {
  return (
    <li aria-hidden className="flex items-center gap-3 py-2.5">
      <span className="size-10 shrink-0 animate-pulse rounded-full bg-muted motion-reduce:animate-none" />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <span className="h-3.5 w-32 max-w-full animate-pulse rounded-sm bg-muted motion-reduce:animate-none" />
        <span className="h-3 w-20 max-w-full animate-pulse rounded-sm bg-muted motion-reduce:animate-none" />
      </span>
    </li>
  );
}

function UserRow({ user }: { user: DemoUser }) {
  return (
    <li className="flex min-w-0 items-center gap-3 py-2.5">
      <DemoAvatar
        name={user.name}
        image={user.brokenImage ? "broken" : "placeholder"}
        seed={user.seed}
        status={user.status}
        delayMs={300}
      />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium text-foreground">
          {user.name ?? "Unnamed user"}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          {user.role} · {AVATAR_STATUS_LABELS[user.status]}
        </span>
      </span>
    </li>
  );
}

export function AvatarRealData() {
  const { status, data, error, retry } = useMockRequest(() => USERS);
  const users = data ?? [];

  return (
    <PreviewFrame
      title="Real data"
      description="Users from a mock request (honours Slow network and Fail requests), avatars from simulated images: one broken URL (initials), one without a name (icon). The group shows the same users with max=4."
      previewClassName="block"
    >
      <p role="status" className="sr-only">
        {status === "loading"
          ? "Loading team"
          : status === "error"
            ? "Could not load the team"
            : `${users.length} team members loaded`}
      </p>

      <div className="mx-auto grid w-full max-w-3xl gap-6 md:grid-cols-[1fr_auto] md:items-start">
        <div className="min-w-0 rounded-lg border border-border bg-card px-4 py-2 text-card-foreground [--avatar-ring-color:var(--color-card)]">
          {status === "error" ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <CircleAlert aria-hidden className="size-6 text-destructive" />
              <p className="text-sm text-muted-foreground">{error?.message ?? "Request failed"}</p>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<RefreshCw aria-hidden />}
                onClick={retry}
              >
                Retry
              </Button>
            </div>
          ) : (
            <ul
              aria-busy={status === "loading"}
              aria-label="Team"
              className="divide-y divide-border"
            >
              {status === "loading"
                ? Array.from({ length: SKELETON_ROWS }, (_, i) => <SkeletonRow key={i} />)
                : users.map((user) => <UserRow key={user.id} user={user} />)}
            </ul>
          )}
        </div>

        <div className="flex min-w-0 flex-col items-center gap-2 md:pt-3">
          <span className="text-xs text-muted-foreground">AvatarGroup, max={GROUP_MAX}</span>
          {status === "success" ? (
            <AvatarGroup max={GROUP_MAX} aria-label="Team members">
              {users.map((user) => (
                <DemoAvatar
                  key={user.id}
                  name={user.name}
                  image={user.brokenImage ? "broken" : "placeholder"}
                  seed={user.seed}
                />
              ))}
            </AvatarGroup>
          ) : status === "error" ? (
            <span className="text-xs text-muted-foreground">Unavailable</span>
          ) : (
            <span aria-hidden className="flex">
              {Array.from({ length: GROUP_MAX + 1 }, (_, i) => (
                <span
                  key={i}
                  className="-ms-2.5 size-10 animate-pulse rounded-full bg-muted ring-2 ring-background first:ms-0 motion-reduce:animate-none"
                />
              ))}
            </span>
          )}
        </div>
      </div>
    </PreviewFrame>
  );
}
