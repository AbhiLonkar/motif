import { useEffect, useRef, useState } from "react";
import { Bell, Inbox, Minus, Plus, RotateCcw } from "lucide-react";
import { CountBadge, normalizeCount, type BadgeSize, type BadgeVariant } from "@/registry/ui/badge";
import { Button } from "@/registry/ui/button";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { Switch } from "@/playground/components/Switch";
import { badgeVariantMeta, sizeOptions, variantOptions } from "./shared";

type MaxOption = "9" | "99" | "999";

const maxOptions: readonly SegmentedOption<MaxOption>[] = [
  { value: "9", label: "9" },
  { value: "99", label: "99" },
  { value: "999", label: "999" },
];

/** Burst of increments to show that the live region announces once, after it settles. */
const BURST_STEPS = 6;
const BURST_INTERVAL_MS = 90;

export function CountBadgeDemo() {
  const meta = badgeVariantMeta("count");
  const [variant, setVariant] = useState<BadgeVariant>("destructive");
  const [size, setSize] = useState<BadgeSize>("md");
  const [max, setMax] = useState<MaxOption>("99");
  const [showZero, setShowZero] = useState(false);
  const [count, setCount] = useState(3);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const pending = timers;
    return () => {
      for (const id of pending.current) window.clearTimeout(id);
    };
  }, []);

  const add = (delta: number) => setCount((c) => Math.max(0, normalizeCount(c) + delta));

  const burst = () => {
    for (let step = 1; step <= BURST_STEPS; step++) {
      timers.current.push(window.setTimeout(() => add(1), step * BURST_INTERVAL_MS));
    }
  };

  const common = { value: count, variant, size, max: Number(max), showZero } as const;

  return (
    <PreviewFrame
      title={meta.title}
      description={meta.description}
      meta={meta.file}
      controls={
        <>
          <Segmented
            label="Variant"
            value={variant}
            options={variantOptions}
            onChange={setVariant}
          />
          <Segmented label="Size" value={size} options={sizeOptions} onChange={setSize} />
          <Segmented label="Max" value={max} options={maxOptions} onChange={setMax} />
          <Switch label="Show zero" checked={showZero} onChange={setShowZero} />
        </>
      }
      customize={
        <CountBadge
          {...common}
          variant="info"
          label="new"
          className="[--badge-height:1.75rem] [--badge-radius:0.375rem]"
          classNames={{ value: "font-semibold" }}
        />
      }
      customizeLabel="[--badge-height:1.75rem] [--badge-radius:0.375rem] classNames.value"
    >
      <div className="flex w-full flex-col items-center gap-5">
        <div className="flex flex-wrap items-center justify-center gap-6">
          <span className="relative inline-flex size-10 items-center justify-center rounded-md border border-border bg-card text-card-foreground">
            <Bell aria-hidden className="size-5" />
            <span className="sr-only">Notifications:</span>
            <CountBadge
              {...common}
              label={(n, display) => (n === 0 ? "none" : `${display} notifications`)}
              className="absolute -top-2 -right-2"
            />
          </span>
          <span className="inline-flex items-center gap-2 text-sm text-foreground">
            <Inbox aria-hidden className="size-4" />
            Inbox
            <CountBadge {...common} label="unread" />
          </span>
        </div>

        <div
          role="group"
          aria-label="Change the count"
          className="flex flex-wrap items-center justify-center gap-2"
        >
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Plus aria-hidden />}
            onClick={() => add(1)}
          >
            Increment
          </Button>
          <Button variant="outline" size="sm" onClick={() => add(25)}>
            +25
          </Button>
          <Button variant="outline" size="sm" onClick={burst}>
            Burst ×{BURST_STEPS}
          </Button>
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Minus aria-hidden />}
            onClick={() => add(-1)}
          >
            Decrement
          </Button>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<RotateCcw aria-hidden />}
            onClick={() => setCount(0)}
          >
            Reset
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setCount(Number.NaN)}>
            NaN
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setCount(-4)}>
            −4
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setCount(7.8)}>
            7.8
          </Button>
        </div>
        <p className="font-mono text-xs text-muted-foreground">value={String(count)}</p>
      </div>
    </PreviewFrame>
  );
}
