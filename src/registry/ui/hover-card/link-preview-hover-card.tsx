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

export interface LinkPreview {
  title: string;
  description?: string;
  /** Image URL (decorative). */
  image?: string;
  /** Display domain, e.g. "example.com". Default: derived from the href. */
  domain?: string;
}

export type LinkPreviewHoverCardSlot = "content" | "image" | "title" | "description" | "domain";

export type LinkPreviewHoverCardProps = Omit<HoverCardProps, "children"> & {
  href: string;
  children: React.ReactNode;
  preview?: LinkPreview;
  loadPreview?: (href: string, signal: AbortSignal) => Promise<LinkPreview>;
  cache?: HoverCardCache;
  triggerProps?: Omit<React.ComponentProps<"a">, "href" | "children">;
  /** Props for the card (side, align, arrow, dir, container…). */
  contentProps?: Omit<HoverCardContentProps, "children" | "className" | "classNames">;
  className?: string;
  classNames?: SlotClassNames<LinkPreviewHoverCardSlot>;
};

/** "https://www.example.com/a" → "example.com"; invalid URLs are returned unchanged. */
export function domainOf(href: string) {
  try {
    return new URL(href, "https://placeholder.invalid").hostname.replace(/^www\./, "");
  } catch {
    return href;
  }
}

function PreviewBody({
  href,
  preview,
  classNames,
}: {
  href: string;
  preview: LinkPreview;
  classNames?: SlotClassNames<LinkPreviewHoverCardSlot>;
}) {
  const [failed, setFailed] = React.useState<string | null>(null);
  const showImage = preview.image !== undefined && preview.image !== "" && failed !== preview.image;
  return (
    <div className="flex flex-col gap-2">
      {showImage ? (
        <img
          data-slot="link-preview-hover-card-image"
          src={preview.image}
          alt=""
          className={cn(
            "-mx-(--hover-card-padding) -mt-(--hover-card-padding) mb-1 aspect-[2/1] w-[calc(100%+2*var(--hover-card-padding))] max-w-none rounded-t-lg object-cover",
            classNames?.image,
          )}
          onError={() => setFailed(preview.image ?? null)}
        />
      ) : null}
      <p
        data-slot="link-preview-hover-card-domain"
        className={cn("text-xs text-muted-foreground", classNames?.domain)}
      >
        {preview.domain ?? domainOf(href)}
      </p>
      <p
        data-slot="link-preview-hover-card-title"
        className={cn("font-semibold text-foreground", classNames?.title)}
      >
        {preview.title}
      </p>
      {preview.description ? (
        <p
          data-slot="link-preview-hover-card-description"
          className={cn("line-clamp-3 text-muted-foreground", classNames?.description)}
        >
          {preview.description}
        </p>
      ) : null}
    </div>
  );
}

function LoadedPreview({
  href,
  loadPreview,
  cache,
  classNames,
}: {
  href: string;
  loadPreview: (href: string, signal: AbortSignal) => Promise<LinkPreview>;
  cache?: HoverCardCache;
  classNames?: SlotClassNames<LinkPreviewHoverCardSlot>;
}) {
  const result = useHoverCardData(href, loadPreview, { cache });
  return (
    <HoverCardStatus
      status={result.status}
      onRetry={result.retry}
      lines={2}
      errorMessage="Couldn't load the preview."
    >
      {result.data ? (
        <PreviewBody href={href} preview={result.data} classNames={classNames} />
      ) : null}
    </HoverCardStatus>
  );
}

/** An inline link with a page preview (image, domain, title, description) on hover / focus. */
export function LinkPreviewHoverCard({
  href,
  children,
  preview,
  loadPreview,
  cache,
  triggerProps,
  contentProps,
  className,
  classNames,
  ...cardProps
}: LinkPreviewHoverCardProps) {
  return (
    <HoverCard {...cardProps}>
      <HoverCardTrigger
        {...triggerProps}
        href={href}
        className={cn("text-primary underline underline-offset-4", triggerProps?.className)}
      >
        {children}
      </HoverCardTrigger>
      <HoverCardContent
        {...contentProps}
        className={cn("overflow-hidden", className)}
        classNames={{ content: classNames?.content }}
      >
        {preview ? (
          <PreviewBody href={href} preview={preview} classNames={classNames} />
        ) : loadPreview ? (
          <LoadedPreview
            href={href}
            loadPreview={loadPreview}
            cache={cache}
            classNames={classNames}
          />
        ) : null}
      </HoverCardContent>
    </HoverCard>
  );
}
