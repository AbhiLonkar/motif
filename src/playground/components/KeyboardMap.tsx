import { Keyboard } from "lucide-react";

export interface KeyBinding {
  keys: string[];
  action: string;
}

interface KeyboardMapProps {
  title: string;
  /** Link to the WAI-ARIA APG pattern. */
  source?: string;
  bindings: readonly KeyBinding[];
}

/** Manual-testing aid: the expected keyboard behaviour for a pattern (from the APG). */
export function KeyboardMap({ title, source, bindings }: KeyboardMapProps) {
  return (
    <aside
      aria-label={`${title} keyboard map`}
      className="rounded-xl border border-dashed border-border bg-muted/40 p-4"
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Keyboard aria-hidden className="size-4 text-primary" />
        <h3 className="text-sm font-semibold">{title}: expected keys</h3>
        {source && (
          <a
            href={source}
            target="_blank"
            rel="noreferrer"
            className="ms-auto text-xs text-primary underline-offset-4 hover:underline"
          >
            WAI-ARIA APG pattern
          </a>
        )}
      </div>
      <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[max-content_1fr]">
        {bindings.map((binding) => (
          <div key={binding.action} className="contents">
            <dt className="flex flex-wrap gap-1">
              {binding.keys.map((key) => (
                <kbd
                  key={key}
                  className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-xs text-foreground"
                >
                  {key}
                </kbd>
              ))}
            </dt>
            <dd className="text-muted-foreground">{binding.action}</dd>
          </div>
        ))}
      </dl>
    </aside>
  );
}
