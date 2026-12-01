import type { CSSProperties } from "react";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  AvatarStatus,
  type AvatarPresence,
  type AvatarShape,
  type AvatarSize,
} from "@/registry/ui/avatar";
import { useSimulatedImageSrc } from "@/playground/lib/mock";
import { demoImageSrc, type DemoImage } from "./data";

export interface DemoAvatarProps {
  /** Also read by AvatarGroup for its list of hidden names. */
  name?: string;
  image?: DemoImage;
  seed?: number;
  size?: AvatarSize;
  shape?: AvatarShape;
  status?: AvatarPresence;
  colorize?: boolean;
  delayMs?: number;
  className?: string;
  style?: CSSProperties;
}

/** AvatarImage with a simulated placeholder src (honours the network toggles). */
export function SimulatedAvatarImage({
  seed = 0,
  image = "placeholder",
}: {
  seed?: number;
  image?: DemoImage;
}) {
  const src = useSimulatedImageSrc(demoImageSrc(image, seed));
  return <AvatarImage src={src} />;
}

/** Avatar whose image honours the Slow network / Fail toggles. */
export function DemoAvatar({
  name,
  image = "placeholder",
  seed = 0,
  size,
  shape,
  status,
  colorize = true,
  delayMs,
  className,
  style,
}: DemoAvatarProps) {
  const src = useSimulatedImageSrc(demoImageSrc(image, seed));
  return (
    <Avatar name={name} size={size} shape={shape} className={className} style={style}>
      {image !== "none" && <AvatarImage src={src} />}
      <AvatarFallback colorize={colorize} delayMs={delayMs} />
      {status && <AvatarStatus status={status} />}
    </Avatar>
  );
}
