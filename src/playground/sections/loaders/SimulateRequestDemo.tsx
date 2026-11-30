import { useCallback, useEffect, useRef, useState } from "react";
import { CircleAlert, Play, RotateCcw } from "lucide-react";
import { Button } from "@/registry/ui/button";
import { SpinnerLoader } from "@/registry/ui/loader";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { Segmented, type SegmentedOption } from "@/playground/components/Segmented";
import { usePlaygroundSettings } from "@/playground/lib/settings";
import { SLOW_NETWORK_MS } from "@/playground/lib/mock";

type DurationOption = "100" | "1000" | "5000" | "fail";
type DelayOption = "0" | "300";
type MinOption = "0" | "700";
type RequestStatus = "idle" | "loading" | "success" | "error";

const durationOptions: readonly SegmentedOption<DurationOption>[] = [
  { value: "100", label: "100ms" },
  { value: "1000", label: "1s" },
  { value: "5000", label: "5s" },
  { value: "fail", label: "Fail (1s)", title: "Fails after 1 second" },
];
const delayOptions: readonly SegmentedOption<DelayOption>[] = [
  { value: "0", label: "0" },
  { value: "300", label: "300ms" },
];
const minOptions: readonly SegmentedOption<MinOption>[] = [
  { value: "0", label: "0" },
  { value: "700", label: "700ms" },
];

const FAIL_AFTER_MS = 1000;

type LogKind = "request-start" | "request-end" | "loader-show" | "loader-hide";
interface LogEntry {
  id: number;
  at: number;
  kind: LogKind;
  text: string;
}

/**
 * Shows how `delay` and `minDuration` shape what the user sees: the log records when the
 * request ran and when the loader's DOM node actually mounted / unmounted (via a ref callback).
 */
export function SimulateRequestDemo() {
  const { slowNetwork, failNetwork } = usePlaygroundSettings();
  const [duration, setDuration] = useState<DurationOption>("1000");
  const [delay, setDelay] = useState<DelayOption>("300");
  const [minDuration, setMinDuration] = useState<MinOption>("700");
  const [status, setStatus] = useState<RequestStatus>("idle");
  const [log, setLog] = useState<LogEntry[]>([]);

  const startedAt = useRef(0);
  const nextId = useRef(0);
  const requestTimer = useRef<number | undefined>(undefined);
  const hideTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const request = requestTimer;
    const hide = hideTimer;
    return () => {
      window.clearTimeout(request.current);
      window.clearTimeout(hide.current);
    };
  }, []);

  const addLog = useCallback((kind: LogKind, text: string) => {
    const entry: LogEntry = {
      id: nextId.current++,
      at: Math.round(performance.now() - startedAt.current),
      kind,
      text,
    };
    setLog((prev) => [...prev, entry]);
  }, []);

  // Fires when the loader's root node mounts / unmounts. The unmount log is deferred one tick so
  // StrictMode's dev-only ref detach + re-attach doesn't show up as a disappear / reappear.
  const loaderRef = useCallback(
    (node: HTMLSpanElement | null) => {
      if (!node) return;
      if (hideTimer.current !== undefined) {
        window.clearTimeout(hideTimer.current);
        hideTimer.current = undefined;
      } else {
        addLog("loader-show", "Loader appeared");
      }
      return () => {
        hideTimer.current = window.setTimeout(() => {
          hideTimer.current = undefined;
          addLog("loader-hide", "Loader disappeared");
        }, 0);
      };
    },
    [addLog],
  );

  const run = () => {
    window.clearTimeout(requestTimer.current);
    const fails = duration === "fail" || failNetwork;
    const ms =
      (duration === "fail" ? FAIL_AFTER_MS : Number(duration)) +
      (slowNetwork ? SLOW_NETWORK_MS : 0);
    startedAt.current = performance.now();
    setLog([{ id: nextId.current++, at: 0, kind: "request-start", text: "Request started" }]);
    setStatus("loading");
    requestTimer.current = window.setTimeout(() => {
      addLog("request-end", fails ? "Request failed" : "Request finished");
      setStatus(fails ? "error" : "success");
    }, ms);
  };

  const at = (kind: LogKind) => log.find((entry) => entry.kind === kind)?.at;
  const requestEnd = at("request-end");
  const shownAt = at("loader-show");
  const hiddenAt = at("loader-hide");
  const total = Math.max(requestEnd ?? 0, hiddenAt ?? 0, 1);

  return (
    <PreviewFrame
      title="Simulated request: delay + minDuration"
      description="Fast requests never flash a loader (delay); a loader that does appear stays long enough to read (minDuration). The log comes from the loader's real mount / unmount. Honours the header's Slow network and Fail toggles."
      controls={
        <>
          <Segmented
            label="Request"
            value={duration}
            options={durationOptions}
            onChange={setDuration}
          />
          <Segmented label="delay" value={delay} options={delayOptions} onChange={setDelay} />
          <Segmented
            label="minDuration"
            value={minDuration}
            options={minOptions}
            onChange={setMinDuration}
          />
        </>
      }
      previewClassName="flex-col items-stretch"
    >
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={run} leftIcon={<Play aria-hidden />}>
          Send request
        </Button>
        <div className="flex h-10 min-w-40 items-center gap-2 text-sm text-muted-foreground">
          <SpinnerLoader
            ref={loaderRef}
            loading={status === "loading"}
            delay={Number(delay)}
            minDuration={Number(minDuration)}
            label="Loading results"
            className="text-primary"
          />
          {status === "success" && <span className="text-foreground">Results loaded.</span>}
          {status === "error" && (
            <span role="alert" className="inline-flex items-center gap-1.5 text-destructive">
              <CircleAlert aria-hidden className="size-4" />
              Request failed.
              <Button
                size="sm"
                variant="outline"
                onClick={run}
                leftIcon={<RotateCcw aria-hidden />}
              >
                Retry
              </Button>
            </span>
          )}
        </div>
      </div>

      {log.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <ol className="space-y-1 font-mono text-xs" aria-label="Event log">
            {log.map((entry) => (
              <li key={entry.id} className="flex gap-3">
                <span className="w-16 text-end text-muted-foreground tabular-nums">
                  +{entry.at}ms
                </span>
                <span className={entry.kind.startsWith("loader") ? "text-primary" : undefined}>
                  {entry.text}
                </span>
              </li>
            ))}
          </ol>
          <div className="space-y-2 text-xs" aria-hidden>
            <TimelineRow label="Request" from={0} to={requestEnd} total={total} tone="request" />
            <TimelineRow label="Loader" from={shownAt} to={hiddenAt} total={total} tone="loader" />
            {requestEnd !== undefined && shownAt === undefined && hiddenAt === undefined && (
              <p className="text-muted-foreground">Loader never appeared: finished inside delay.</p>
            )}
          </div>
        </div>
      )}
    </PreviewFrame>
  );
}

function TimelineRow({
  label,
  from,
  to,
  total,
  tone,
}: {
  label: string;
  from: number | undefined;
  to: number | undefined;
  total: number;
  tone: "request" | "loader";
}) {
  const start = from === undefined ? 0 : (from / total) * 100;
  // Still running: draw to the end of the scale.
  const end = to === undefined ? 100 : (to / total) * 100;
  return (
    <div className="flex items-center gap-2">
      <span className="w-14 shrink-0 text-muted-foreground">{label}</span>
      <div className="relative h-3 flex-1 overflow-hidden rounded-sm bg-muted">
        {from !== undefined && (
          <div
            className={
              tone === "request"
                ? "absolute inset-y-0 rounded-sm bg-muted-foreground/50"
                : "absolute inset-y-0 rounded-sm bg-primary"
            }
            style={{ insetInlineStart: `${start}%`, width: `${Math.max(end - start, 0.5)}%` }}
          />
        )}
      </div>
    </div>
  );
}
