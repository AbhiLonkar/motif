import { useState } from "react";
import { Button } from "@/registry/ui/button";
import { cn } from "@/lib/utils";

const fieldClass = cn(
  "mt-1 block w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm text-foreground",
  "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
);

/**
 * What every pointer demo area contains: links, buttons with click counters, form fields and
 * selectable text, to confirm clicks still work, the text cursor shows over fields, selection
 * works and focus rings stay visible. The click counters re-render on click (expected); the
 * render count must not grow on pointer move.
 */
export function DemoContent() {
  const [clicks, setClicks] = useState(0);
  const [linkClicks, setLinkClicks] = useState(0);

  return (
    <div className="grid w-full min-w-0 gap-4 text-start sm:grid-cols-2">
      <div className="min-w-0 space-y-3">
        <p className="text-sm text-foreground">
          Select this sentence to check that the custom pointer never blocks text selection. Then
          Tab through the controls: the pointer hides while the keyboard moves focus.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" data-cursor-label="Click" onClick={() => setClicks((n) => n + 1)}>
            Clicked {clicks}×
          </Button>
          <Button
            size="sm"
            variant="outline"
            data-cursor-label="Reset"
            onClick={() => setClicks(0)}
          >
            Reset
          </Button>
          <a
            href="#pointers"
            data-cursor-label="View"
            onClick={(event) => {
              event.preventDefault();
              setLinkClicks((n) => n + 1);
            }}
            className="rounded-sm text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Link ({linkClicks})
          </a>
          <span
            data-cursor
            data-cursor-label="Drag"
            className="rounded-md border border-dashed border-border px-2.5 py-1 text-xs text-muted-foreground"
          >
            data-cursor
          </span>
        </div>
      </div>
      <div className="min-w-0 space-y-2">
        <label className="block text-xs text-muted-foreground">
          Input (native text cursor)
          <input type="text" placeholder="Type here" className={fieldClass} />
        </label>
        <label className="block text-xs text-muted-foreground">
          Textarea
          <textarea rows={2} placeholder="Notes" className={cn(fieldClass, "resize-y")} />
        </label>
      </div>
    </div>
  );
}
