import { useId, useRef, useState, type FormEvent } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { BadgeList, type BadgeListItem } from "@/registry/ui/badge";
import { Button } from "@/registry/ui/button";
import { PreviewFrame } from "@/playground/components/PreviewFrame";
import { useMockRequest } from "@/playground/lib/mock";

const INITIAL_TAGS: readonly BadgeListItem[] = [
  { id: "a11y", label: "accessibility" },
  { id: "motion", label: "motion" },
  { id: "tokens", label: "design-tokens" },
  { id: "react", label: "react-19" },
  { id: "tailwind", label: "tailwind-v4" },
  {
    id: "long",
    label: "an-unusually-long-tag-name-that-has-to-truncate-gracefully-on-narrow-screens",
  },
];

const MAX_TAG_LENGTH = 80;
const MAX_TAGS = 20;
/** Widths (rem) of the loading placeholders, roughly matching real tags. */
const PLACEHOLDER_WIDTHS = [6.5, 4.5, 7, 5, 6, 9] as const;

export function TagListDemo() {
  const request = useMockRequest(() => INITIAL_TAGS.map((tag) => ({ ...tag })));
  // Local edits belong to one loaded result; a retry / reload starts from fresh data.
  const [edited, setEdited] = useState<{
    source: BadgeListItem[];
    items: BadgeListItem[];
  } | null>(null);
  const items = request.data ? (edited?.source === request.data ? edited.items : request.data) : [];
  const ready = request.status === "success";

  const inputRef = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<{ key: number; text: string } | null>(null);
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();

  const setItems = (next: BadgeListItem[]) => {
    if (request.data) setEdited({ source: request.data, items: next });
  };

  const validate = (label: string) => {
    if (!label) return "Type a tag first.";
    if (label.length > MAX_TAG_LENGTH) return `Tags can be at most ${MAX_TAG_LENGTH} characters.`;
    if (items.some((tag) => tag.label === label)) return `"${label}" is already added.`;
    if (items.length >= MAX_TAGS) return `You can add up to ${MAX_TAGS} tags.`;
    return null;
  };

  const addTag = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const label = draft.trim().replace(/\s+/g, "-").toLowerCase();
    const problem = validate(label);
    if (problem) {
      setError(problem);
      return;
    }
    nextId.current += 1;
    setItems([...items, { id: `new-${nextId.current}`, label }]);
    setDraft("");
    setError(null);
    setAdded((previous) => ({ key: (previous?.key ?? 0) + 1, text: `Added ${label}` }));
  };

  const loadMessage =
    request.status === "loading"
      ? "Loading tags…"
      : request.status === "error"
        ? "Couldn't load tags."
        : "Tags loaded.";

  return (
    <PreviewFrame
      title="Real data: tag input"
      description="Tags load through the mock network (try Slow network and Fail requests in the header). Add tags with the input, remove them with the mouse or keyboard; removing the last one returns focus to the input. The long tag truncates at 375px."
      meta="badge-list.tsx"
      previewClassName="flex-col items-stretch justify-start"
    >
      <div className="mx-auto w-full max-w-xl space-y-4" data-state={request.status}>
        <form onSubmit={addTag} className="space-y-2" noValidate>
          <label htmlFor={inputId} className="block text-sm font-medium text-foreground">
            Add a tag
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              ref={inputRef}
              id={inputId}
              value={draft}
              disabled={!ready}
              onChange={(event) => {
                setDraft(event.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. typography"
              autoComplete="off"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${hintId} ${errorId}` : hintId}
              className="h-10 min-w-0 flex-1 basis-48 rounded-md border border-input bg-background px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive"
            />
            <Button type="submit" disabled={!ready} leftIcon={<Plus aria-hidden />}>
              Add
            </Button>
          </div>
          <p id={hintId} className="text-xs text-muted-foreground">
            Press Enter to add. Focus a tag's × and press Delete, Backspace, Enter or Space to
            remove it.
          </p>
          {error && (
            <p id={errorId} className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>

        {request.status === "loading" && (
          <div aria-hidden className="flex flex-wrap gap-2">
            {PLACEHOLDER_WIDTHS.map((width, i) => (
              <span
                key={i}
                className="h-[1.375rem] animate-pulse rounded-[calc(var(--radius)*2)] bg-muted motion-reduce:animate-none"
                style={{ width: `${width}rem` }}
              />
            ))}
          </div>
        )}

        {request.status === "error" && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted/50 p-3">
            <p className="text-sm text-foreground">
              {request.error?.message ?? "Something went wrong."}
            </p>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<RefreshCw aria-hidden />}
              onClick={request.retry}
            >
              Retry
            </Button>
          </div>
        )}

        {ready && (
          <BadgeList
            aria-label="Tags"
            variant="secondary"
            value={items}
            onValueChange={setItems}
            fallbackFocusRef={inputRef}
            empty="No tags yet. Add one above."
          />
        )}

        <p role="status" aria-live="polite" aria-atomic className="sr-only">
          {loadMessage}
        </p>
        <p role="status" aria-live="polite" aria-atomic className="sr-only">
          {added && <span key={added.key}>{added.text}</span>}
        </p>
      </div>
    </PreviewFrame>
  );
}
