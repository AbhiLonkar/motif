import type { ReactNode } from "react";
import { useImageStatus } from "@/lib/use-image-status";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "@/registry/ui/avatar";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { useSimulatedImageSrc } from "@/playground/lib/mock";
import { DemoAvatar } from "./DemoAvatar";
import { INITIALS_CASES, SHAPES, SIZES, STATUSES, demoImageSrc, type DemoImage } from "./data";

function Cell({
  label,
  detail,
  children,
}: {
  label: string;
  detail?: string;
  children: ReactNode;
}) {
  return (
    <figure className="flex min-w-0 flex-col items-center gap-2">
      <div className="flex min-h-16 items-center justify-center">{children}</div>
      <figcaption className="text-center text-xs text-muted-foreground">
        {label}
        {detail !== undefined && (
          <code className="mt-0.5 block font-mono text-[11px] break-all">{detail}</code>
        )}
      </figcaption>
    </figure>
  );
}

interface StateCellProps {
  label: string;
  image: DemoImage;
  seed?: number;
  name?: string;
  colorize?: boolean;
}

/** One avatar plus the data-state its root reports (mirrored with the same hook). */
function StateCell({ label, image, seed = 0, name, colorize = true }: StateCellProps) {
  const src = useSimulatedImageSrc(demoImageSrc(image, seed));
  const status = useImageStatus(src);
  const state =
    image === "none" ? "error (no image)" : src === undefined ? "error (src pending)" : status;

  return (
    <Cell label={label} detail={`data-state=${state}`}>
      <Avatar name={name} size="lg">
        {image !== "none" && <AvatarImage src={src} />}
        <AvatarFallback colorize={colorize} />
      </Avatar>
    </Cell>
  );
}

export function AvatarStateMatrix() {
  return (
    <PreviewFrame
      title="State matrix"
      description="Turn on Slow network: the image src is withheld for 2s (fallback shows), then loads without a stale frame. Fail requests swaps every simulated image for a broken URL."
      meta="avatar.tsx"
      previewClassName="block p-0 sm:p-2"
    >
      <div className="space-y-8">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-5">
          <StateCell label="Loading → loaded" image="placeholder" seed={0} name="Ada Lovelace" />
          <StateCell label="Loaded" image="placeholder" seed={4} name="Katherine Johnson" />
          <StateCell label="Error: broken URL" image="broken" name="Grace Hopper" />
          <StateCell label="No name: icon" image="broken" />
          <StateCell
            label="No image, not colorized"
            image="none"
            name="Alan Turing"
            colorize={false}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="mx-auto border-separate border-spacing-x-6 border-spacing-y-4 text-left">
            <caption className="pb-2 text-xs text-muted-foreground">
              Every size × shape, with status (image and initials alternate)
            </caption>
            <thead>
              <tr>
                <th scope="col" className="sr-only">
                  Size
                </th>
                {SHAPES.map((shape) => (
                  <th key={shape} scope="col" className="text-xs font-medium text-muted-foreground">
                    {shape}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SIZES.map((size, row) => (
                <tr key={size}>
                  <th scope="row" className="pr-2 text-xs font-medium text-muted-foreground">
                    {size}
                  </th>
                  {SHAPES.map((shape, col) => {
                    const index = row * SHAPES.length + col;
                    return (
                      <td key={shape}>
                        <DemoAvatar
                          name={index % 2 === 0 ? "Margaret Hamilton" : "Linus Torvalds"}
                          image={index % 2 === 0 ? "placeholder" : "none"}
                          seed={index}
                          size={size}
                          shape={shape}
                          status={STATUSES[index % STATUSES.length]}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PreviewFrame>
  );
}

export function AvatarInitialsCases() {
  return (
    <PreviewFrame
      title="Initials edge cases"
      description="getInitials() uses grapheme segmentation (Intl.Segmenter, falling back to Array.from): extra spaces, hyphenated and single names, non-Latin scripts, emoji and empty input. Colour is a stable hash of the name."
      meta="avatar.tsx"
      previewClassName="grid w-full grid-cols-2 gap-6 sm:grid-cols-4"
    >
      {INITIALS_CASES.map((name, index) => {
        const input = name === undefined ? "undefined" : JSON.stringify(name);
        const output = getInitials(name);
        return (
          <Cell key={index} label={input} detail={`→ ${output ? `"${output}"` : "icon"}`}>
            <Avatar name={name} size="lg">
              <AvatarFallback colorize />
            </Avatar>
          </Cell>
        );
      })}
    </PreviewFrame>
  );
}
