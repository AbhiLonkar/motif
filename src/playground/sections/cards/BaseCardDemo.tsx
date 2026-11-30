import { useState } from "react";
import { MoreHorizontal, Share2 } from "lucide-react";
import { Button } from "@/registry/ui/button";
import {
  Card,
  CardAction,
  CardBody,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardMedia,
  CardTitle,
  type CardOrientation,
  type CardSize,
  type CardVariant,
} from "@/registry/ui/card";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { placeholderImage } from "@/playground/lib/mock";
import { variantMeta } from "./variant-meta";

const variantOptions: readonly SegmentedOption<CardVariant>[] = [
  { value: "default", label: "Default" },
  { value: "outline", label: "Outline" },
  { value: "elevated", label: "Elevated" },
  { value: "ghost", label: "Ghost" },
];
const sizeOptions: readonly SegmentedOption<CardSize>[] = [
  { value: "sm", label: "sm" },
  { value: "md", label: "md" },
  { value: "lg", label: "lg" },
];
const orientationOptions: readonly SegmentedOption<CardOrientation>[] = [
  { value: "vertical", label: "Vertical" },
  { value: "horizontal", label: "Horizontal" },
];

const COVER = placeholderImage(0, 640, 360, "Aurora");

export function BaseCardDemo() {
  const meta = variantMeta("default");
  const [variant, setVariant] = useState<CardVariant>("default");
  const [size, setSize] = useState<CardSize>("md");
  const [orientation, setOrientation] = useState<CardOrientation>("vertical");
  const [media, setMedia] = useState(true);
  const [disabled, setDisabled] = useState(false);
  const [loading, setLoading] = useState(false);

  const controls = (
    <>
      <Segmented label="Variant" value={variant} options={variantOptions} onChange={setVariant} />
      <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
      <Segmented
        label="Orientation"
        value={orientation}
        options={orientationOptions}
        onChange={setOrientation}
      />
      <Switch label="Media" checked={media} onChange={setMedia} />
      <Switch label="Disabled" checked={disabled} onChange={setDisabled} />
      <Switch label="Loading" checked={loading} onChange={setLoading} />
    </>
  );

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={controls}
      customize={
        <Card className="w-full max-w-sm rounded-none border-2 border-primary [--card-gap:0.75rem] [--card-padding:1rem]">
          <CardHeader>
            <CardTitle>Compact, square, primary border</CardTitle>
            <CardDescription>
              Only className overrides; the default above is untouched.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm">
            Padding and gap come from <code>--card-padding</code> / <code>--card-gap</code>.
          </CardContent>
        </Card>
      }
      customizeLabel="rounded-none border-2 border-primary [--card-padding:1rem] [--card-gap:0.75rem]"
    >
      <Card
        variant={variant}
        size={size}
        orientation={orientation}
        disabled={disabled}
        loading={loading}
        className={orientation === "horizontal" ? "w-full max-w-2xl" : "w-full max-w-sm"}
      >
        {media && <CardMedia src={COVER} alt="Aurora workspace cover" />}
        <CardBody>
          <CardHeader>
            <CardTitle>Aurora workspace</CardTitle>
            <CardDescription>Design system · updated 2 hours ago</CardDescription>
            <CardAction>
              <Button variant="ghost" size="icon" aria-label="More options" disabled={disabled}>
                <MoreHorizontal />
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent className="text-sm leading-relaxed">
            Tokens, components and motion guidelines for every product surface. Twelve contributors,
            84 components, and a long title that wraps without overflowing.
          </CardContent>
          <CardFooter>
            <Button size="sm" disabled={disabled}>
              Open
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={disabled}
              leftIcon={<Share2 aria-hidden />}
            >
              Share
            </Button>
          </CardFooter>
        </CardBody>
      </Card>
    </PreviewFrame>
  );
}
