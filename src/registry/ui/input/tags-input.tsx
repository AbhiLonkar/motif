import * as React from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotionConfig } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { duration, ease, spring } from "@/lib/motion";
import { useControllableState } from "@/lib/use-controllable-state";
import { useMergedRefs } from "@/lib/use-merged-refs";
import {
  composeEventHandlers,
  dataAttr,
  inputVariants,
  useComposition,
  useFieldControl,
  type InputSize,
  type SlotClassNames,
} from "./input";
import { warnIfUnlabelled } from "@/lib/use-field";

/* -------------------------------------------------------------------------------------------------
 * Pure helpers
 * -----------------------------------------------------------------------------------------------*/

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Delimiters that are characters (not key names like "Enter" / "Tab"). */
export function delimiterChars(delimiters: readonly string[]) {
  return delimiters.filter((d) => d.length === 1);
}

/**
 * Split text into trimmed, non-empty tags on the character delimiters plus new lines and
 * tabs (so pasting a column from a spreadsheet works).
 */
export function splitTags(text: string, delimiters: readonly string[] = [","]): string[] {
  const chars = [...delimiterChars(delimiters), "\n", "\r", "\t"];
  const pattern = new RegExp(`[${chars.map(escapeRegExp).join("")}]`);
  return text
    .split(pattern)
    .map((part) => part.trim())
    .filter(Boolean);
}

export type TagRejectReason = "duplicate" | "max" | "invalid";

export interface RejectedTag {
  tag: string;
  reason: TagRejectReason;
  /** Message from `validate`, or the default for duplicates / max. */
  message: string;
}

export interface AddTagsOptions {
  /** Maximum number of tags. */
  max?: number;
  /** Keep duplicates. Default false. */
  allowDuplicates?: boolean;
  /** Compare case-insensitively when deduping ("React" = "react"). Default false. */
  caseInsensitive?: boolean;
  /** Return an error message to reject a tag. */
  validate?: (tag: string, tags: readonly string[]) => string | undefined;
  /** Normalise a tag before it is checked and added (e.g. lowercase). */
  transform?: (tag: string) => string;
  /** Message for duplicates. */
  duplicateMessage?: (tag: string) => string;
  /** Message when `max` is reached. */
  maxMessage?: (max: number) => string;
}

export const defaultDuplicateMessage = (tag: string) => `"${tag}" is already added.`;
export const defaultMaxMessage = (max: number) =>
  `Maximum of ${max} ${max === 1 ? "tag" : "tags"} reached.`;

/** Validate a `max` prop: positive integer or Infinity. */
export function normalizeMax(max: number | undefined) {
  return max !== undefined && Number.isFinite(max) && max >= 0 ? Math.floor(max) : Infinity;
}

/**
 * Add candidate tags to a list: trims, transforms, dedupes, validates and enforces `max`.
 * Returns the new list, what was added and what was rejected (with a message), in order.
 */
export function addTags(
  current: readonly string[],
  candidates: readonly string[],
  options: AddTagsOptions = {},
) {
  const max = normalizeMax(options.max);
  const key = (tag: string) => (options.caseInsensitive ? tag.toLocaleLowerCase() : tag);
  const tags = [...current];
  const seen = new Set(tags.map(key));
  const added: string[] = [];
  const rejected: RejectedTag[] = [];
  for (const candidate of candidates) {
    const tag = (options.transform?.(candidate.trim()) ?? candidate.trim()).trim();
    if (!tag) continue;
    if (tags.length >= max) {
      rejected.push({
        tag,
        reason: "max",
        message: (options.maxMessage ?? defaultMaxMessage)(max),
      });
      continue;
    }
    if (!options.allowDuplicates && seen.has(key(tag))) {
      rejected.push({
        tag,
        reason: "duplicate",
        message: (options.duplicateMessage ?? defaultDuplicateMessage)(tag),
      });
      continue;
    }
    const error = options.validate?.(tag, tags);
    if (error) {
      rejected.push({ tag, reason: "invalid", message: error });
      continue;
    }
    tags.push(tag);
    seen.add(key(tag));
    added.push(tag);
  }
  return { tags, added, rejected };
}

/* -------------------------------------------------------------------------------------------------
 * TagsInput
 * -----------------------------------------------------------------------------------------------*/

const TAG_SCALE = 0.8;

function tagMotion(reduceMotion: boolean) {
  if (reduceMotion) {
    return {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: duration.fast, ease: ease.out },
    };
  }
  return {
    initial: { opacity: 0, scale: TAG_SCALE },
    animate: { opacity: 1, scale: 1 },
    exit: { opacity: 0, scale: TAG_SCALE },
    transition: { ...spring.snappy, opacity: { duration: duration.fast, ease: ease.out } },
  };
}

type NativeInputProps = Omit<
  React.ComponentProps<"input">,
  "size" | "type" | "value" | "defaultValue" | "children"
>;

export type TagsInputSlot = "input" | "list" | "tag" | "remove" | "message" | "status";

export type TagsInputProps = NativeInputProps &
  Omit<AddTagsOptions, "max"> & {
    value?: string[];
    defaultValue?: string[];
    onValueChange?: (tags: string[]) => void;
    /** Maximum number of tags; at the limit typing is blocked and a message shows. */
    max?: number;
    /**
     * Keys / characters that add the typed tag. Key names ("Enter", "Tab") or single
     * characters (",", ";", " "). Default `["Enter", ","]`. Pasted text is split on the
     * characters plus new lines and tabs.
     */
    delimiters?: string[];
    /** Add the pending text when the input loses focus. Default false. */
    addOnBlur?: boolean;
    /** Accessible name of each remove button. Default `Remove <tag>`. */
    removeLabel?: (tag: string) => string;
    /** Announcements (polite). */
    addedMessage?: (tags: string[]) => string;
    removedMessage?: (tag: string) => string;
    /** Constraint-validation message when `required` and empty. */
    requiredMessage?: string;
    size?: InputSize | null;
    invalid?: boolean;
    /** Class names for parts; `className` goes on the root box. */
    classNames?: SlotClassNames<TagsInputSlot>;
  };

/**
 * Text input that turns entries into removable tags (chips).
 *
 * - Enter or `,` (configurable `delimiters`) adds the typed tag; pasting `"a, b, c"` adds
 *   three. Backspace in an empty input first highlights the last tag, a second Backspace
 *   removes it (Escape cancels).
 * - Duplicates are rejected (optionally case-insensitive), `validate(tag)` can reject with a
 *   message, `max` blocks typing with a message. Messages appear in a polite live region and
 *   the rejected text stays in the input to fix.
 * - Each tag has a real remove button ("Remove react"). After a removal focus moves to the
 *   next tag's button, else the previous one, else the input. Additions and removals are
 *   announced politely.
 * - Value: `string[]` (`value` / `defaultValue` / `onValueChange`).
 * - Forms: one `<input type="hidden" name>` per tag, so `formData.getAll(name)` returns the
 *   tags; the text input itself has no name. React Hook Form: use `Controller` (`value` +
 *   `onValueChange={field.onChange}`, `ref={field.ref}`, `onBlur`). `register()` can't work:
 *   it reads the registered element's `.value`, and a text input only holds one string (the
 *   pending text), not the array.
 * - IME: Enter that confirms a composition never adds a tag.
 *
 * CSS variables: `--tags-input-min-height` (per size), `--tags-input-tag-height` (1.5rem),
 * `--tags-input-tag-radius` (calc(var(--radius) * 2)).
 * Slots: root `tags-input`, `list` (tags-input-list), `tag` (tags-input-tag), `remove`
 * (tags-input-remove), `input` (tags-input-control), `message` (tags-input-message), `status`
 * (tags-input-status). Root: `data-state="empty|filled"`, `data-max`, `data-disabled`.
 */
export function TagsInput({
  value: valueProp,
  defaultValue,
  onValueChange,
  max: maxProp,
  allowDuplicates,
  caseInsensitive,
  validate,
  transform,
  duplicateMessage,
  maxMessage = defaultMaxMessage,
  delimiters = ["Enter", ","],
  addOnBlur = false,
  removeLabel = (tag) => `Remove ${tag}`,
  addedMessage = (tags) => (tags.length === 1 ? `Added ${tags[0]}` : `Added ${tags.length} tags`),
  removedMessage = (tag) => `Removed ${tag}`,
  requiredMessage = "Add at least one item.",
  size,
  invalid,
  className,
  classNames,
  style,
  ref,
  name,
  placeholder,
  onChange,
  onKeyDown,
  onPaste,
  onFocus,
  onBlur,
  onCompositionStart,
  onCompositionEnd,
  ...rest
}: TagsInputProps) {
  const reduceMotion = Boolean(useReducedMotionConfig());
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [highlighted, setHighlighted] = React.useState(false);
  const [status, setStatus] = React.useState<{ key: number; text: string } | null>(null);
  const baseId = React.useId();
  const messageId = `${baseId}-message`;

  const { field, props: fieldProps } = useFieldControl({
    ...rest,
    name,
    onFocus,
    onBlur,
    "aria-invalid": rest["aria-invalid"] ?? (invalid || error ? true : undefined),
  });
  const { name: hiddenName, required, ...inputProps } = fieldProps;
  const disabled = Boolean(inputProps.disabled);
  const readOnly = Boolean(inputProps.readOnly);

  const control = field?.control ?? null;
  const bound =
    control && valueProp === undefined && defaultValue === undefined && onValueChange === undefined
      ? control
      : null;
  const [tags, setTags] = useControllableState<string[]>({
    value: bound
      ? Array.isArray(bound.value)
        ? bound.value.filter((t): t is string => typeof t === "string")
        : []
      : valueProp,
    defaultValue: defaultValue ?? [],
    onChange: bound ? (next) => bound.setValue(next) : onValueChange,
  });

  const max = normalizeMax(maxProp);
  const atMax = tags.length >= max;
  const message = error ?? (atMax && Number.isFinite(max) ? maxMessage(max) : null);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const mergedRef = useMergedRefs<HTMLInputElement>(inputRef, ref, bound?.ref);
  const composition = useComposition({ onCompositionStart, onCompositionEnd });

  React.useEffect(() => {
    warnIfUnlabelled(inputRef.current, "TagsInput");
  }, []);

  // `required` can't sit on the text input (it would demand pending text), so the input
  // reports the tag list's validity instead and the form blocks submission while empty.
  React.useEffect(() => {
    inputRef.current?.setCustomValidity(required && tags.length === 0 ? requiredMessage : "");
  }, [required, tags.length, requiredMessage]);

  const announce = (message: string) =>
    setStatus((previous) => ({ key: (previous?.key ?? 0) + 1, text: message }));

  const options: AddTagsOptions = {
    max,
    allowDuplicates,
    caseInsensitive,
    validate,
    transform,
    duplicateMessage,
    maxMessage,
  };

  /** Add candidates; returns true when nothing was rejected. */
  const commit = (candidates: string[]) => {
    const result = addTags(tags, candidates, options);
    if (result.added.length > 0) {
      setTags(result.tags);
      announce(addedMessage(result.added));
    }
    setError(result.rejected[0]?.message ?? null);
    return result.rejected.length === 0;
  };

  const removeAt = (index: number, focus: "next" | "input") => {
    if (disabled || readOnly) return;
    const tag = tags[index];
    if (tag === undefined) return;
    const next = tags.filter((_, i) => i !== index);
    setTags(next);
    setHighlighted(false);
    setError(null);
    announce(removedMessage(tag));
    if (focus === "input") return;
    // Next tag's button (now at the same index), else the previous one, else the input.
    const buttons = Array.from(
      rootRef.current?.querySelectorAll<HTMLButtonElement>(
        '[data-slot="tags-input-remove"]:not(:disabled)',
      ) ?? [],
    ).filter((button) => !button.closest("[inert]"));
    const remaining = buttons.filter((_, i) => i !== index);
    const target = remaining[index] ?? remaining[index - 1];
    if (target) target.focus();
    else inputRef.current?.focus();
  };

  const charDelims = delimiterChars(delimiters);
  const keyDelims = delimiters.filter((d) => d.length > 1);
  const occurrences = new Map<string, number>();

  return (
    <>
      <div
        ref={rootRef}
        data-slot="tags-input"
        data-state={tags.length === 0 ? "empty" : "filled"}
        data-max={dataAttr(atMax)}
        data-disabled={dataAttr(disabled)}
        data-readonly={dataAttr(readOnly)}
        className={cn(
          "[--tags-input-min-height:2.5rem] [--tags-input-tag-height:1.5rem] [--tags-input-tag-radius:calc(var(--radius)*2)]",
          inputVariants({ size }),
          size === "sm" && "[--tags-input-min-height:2rem] [--tags-input-tag-height:1.25rem]",
          size === "lg" && "[--tags-input-min-height:3rem] [--tags-input-tag-height:1.75rem]",
          "h-auto min-h-(--tags-input-min-height) cursor-text flex-wrap items-center gap-1.5 py-1 read-only:bg-background",
          "focus-within:border-ring focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background",
          "has-[input[aria-invalid=true]]:border-destructive has-[input[aria-invalid=true]]:focus-within:ring-destructive",
          "data-disabled:cursor-not-allowed data-disabled:opacity-50 data-readonly:bg-muted/50",
          className,
        )}
        style={style}
        onPointerDown={(event) => {
          // Clicking the box (not a tag button) focuses the input.
          const target = event.target as HTMLElement;
          if (target.closest("button, input")) return;
          if (inputRef.current && !disabled) {
            event.preventDefault();
            inputRef.current.focus();
          }
        }}
      >
        {tags.length > 0 && (
          <ul
            role="list"
            data-slot="tags-input-list"
            className={cn(
              "flex max-w-full min-w-0 flex-wrap items-center gap-1.5",
              classNames?.list,
            )}
          >
            <AnimatePresence initial={false} mode="popLayout">
              {tags.map((tag, index) => {
                const seen = occurrences.get(tag) ?? 0;
                occurrences.set(tag, seen + 1);
                return (
                  <TagChip
                    key={seen === 0 ? tag : `${tag}\u0000${seen}`}
                    tag={tag}
                    reduceMotion={reduceMotion}
                    highlighted={highlighted && index === tags.length - 1}
                    removable={!readOnly}
                    disabled={disabled}
                    removeLabel={removeLabel(tag)}
                    onRemove={() => removeAt(index, "next")}
                    classNames={classNames}
                  />
                );
              })}
            </AnimatePresence>
          </ul>
        )}
        <input
          ref={mergedRef}
          type="text"
          autoComplete="off"
          enterKeyHint="enter"
          data-slot="tags-input-control"
          placeholder={tags.length === 0 ? placeholder : undefined}
          aria-required={required || undefined}
          className={cn(
            "h-(--tags-input-tag-height) min-w-[6rem] flex-1 border-0 bg-transparent p-0 text-inherit outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed",
            classNames?.input,
          )}
          {...inputProps}
          aria-describedby={
            [inputProps["aria-describedby"], message ? messageId : undefined]
              .filter(Boolean)
              .join(" ") || undefined
          }
          {...composition.handlers}
          value={text}
          onChange={(event) => {
            onChange?.(event);
            const next = event.target.value;
            setHighlighted(false);
            if (error) setError(null);
            if (composition.isComposing(event)) {
              setText(next);
              return;
            }
            if (atMax && next.trim() !== "") return;
            // Delimiter characters typed without a keydown we could catch (mobile keyboards).
            if (charDelims.some((d) => next.includes(d))) {
              const parts = next.split(new RegExp(`[${charDelims.map(escapeRegExp).join("")}]`));
              const pending = parts.pop() ?? "";
              const ok = commit(parts);
              setText(ok ? pending : next);
              return;
            }
            setText(next);
          }}
          onKeyDown={composeEventHandlers(onKeyDown, (event) => {
            if (composition.isComposing(event) || event.key === "Process") return;
            const input = event.currentTarget;
            const { key } = event;

            if (key === "Backspace" && input.selectionStart === 0 && input.selectionEnd === 0) {
              if (tags.length === 0 || disabled || readOnly) return;
              event.preventDefault();
              if (highlighted) {
                removeAt(tags.length - 1, "input");
              } else {
                setHighlighted(true);
                const last = tags[tags.length - 1] ?? "";
                announce(`${last} selected. Press Backspace again to remove it.`);
              }
              return;
            }
            if (key === "Escape" && highlighted) {
              // Handled here: don't also close a surrounding dialog / popover (layer stack).
              event.preventDefault();
              setHighlighted(false);
              return;
            }
            setHighlighted(false);

            const isDelimiter =
              (keyDelims.includes(key) && key !== "Unidentified") || charDelims.includes(key);
            if (!isDelimiter) return;
            const pending = text.trim();
            // Enter on an empty input submits the form as usual; Tab moves on as usual.
            if (!pending) {
              if (charDelims.includes(key)) event.preventDefault();
              return;
            }
            if (key !== "Tab") event.preventDefault();
            if (readOnly || disabled) return;
            if (commit([pending])) setText("");
          })}
          onPaste={composeEventHandlers(onPaste, (event) => {
            if (readOnly || disabled) return;
            const pasted = event.clipboardData.getData("text");
            const parts = splitTags(pasted, delimiters);
            const hasDelimiter = parts.length > 1 || /[\n\r\t]/.test(pasted.trim());
            if (!hasDelimiter && !charDelims.some((d) => pasted.includes(d))) return;
            event.preventDefault();
            commit(parts);
          })}
          onBlur={(event: React.FocusEvent<HTMLElement>) => {
            inputProps.onBlur?.(event);
            setHighlighted(false);
            if (addOnBlur && text.trim() && !readOnly && !disabled) {
              if (commit([text])) setText("");
            }
          }}
        />
        {hiddenName &&
          tags.map((tag, index) => (
            <input key={index} type="hidden" name={hiddenName} value={tag} disabled={disabled} />
          ))}
      </div>
      <div
        id={messageId}
        aria-live="polite"
        aria-atomic
        data-slot="tags-input-message"
        data-state={error ? "error" : message ? "max" : undefined}
        className={cn(
          "mt-1.5 text-sm empty:hidden data-[state=error]:font-medium data-[state=error]:text-destructive data-[state=max]:text-muted-foreground",
          classNames?.message,
        )}
      >
        {message}
      </div>
      <span
        role="status"
        aria-live="polite"
        aria-atomic
        data-slot="tags-input-status"
        className={cn("sr-only", classNames?.status)}
      >
        {status && <span key={status.key}>{status.text}</span>}
      </span>
    </>
  );
}

function TagChip({
  tag,
  reduceMotion,
  highlighted,
  removable,
  disabled,
  removeLabel,
  onRemove,
  classNames,
}: {
  tag: string;
  reduceMotion: boolean;
  highlighted: boolean;
  removable: boolean;
  disabled: boolean;
  removeLabel: string;
  onRemove: () => void;
  classNames?: SlotClassNames<TagsInputSlot>;
}) {
  // Exiting chips are inert so focus never lands on a disappearing button.
  const exiting = !useIsPresent();
  return (
    <motion.li
      layout={reduceMotion ? false : "position"}
      inert={exiting || undefined}
      data-slot="tags-input-tag"
      data-highlighted={dataAttr(highlighted)}
      className={cn(
        "inline-flex h-(--tags-input-tag-height) max-w-full min-w-0 items-center gap-1 rounded-(--tags-input-tag-radius) bg-secondary ps-2 text-xs font-medium text-secondary-foreground",
        removable ? "pe-0.5" : "pe-2",
        "transition-shadow duration-motion-fast ease-motion-out data-highlighted:ring-2 data-highlighted:ring-ring data-highlighted:ring-offset-1 data-highlighted:ring-offset-background",
        exiting && "pointer-events-none",
        classNames?.tag,
      )}
      {...tagMotion(reduceMotion)}
    >
      <span className="min-w-0 truncate" title={tag}>
        {tag}
      </span>
      {removable && (
        <button
          type="button"
          data-slot="tags-input-remove"
          aria-label={removeLabel}
          disabled={disabled}
          onClick={onRemove}
          onKeyDown={(event) => {
            if ((event.key === "Delete" || event.key === "Backspace") && !event.repeat) {
              event.preventDefault();
              onRemove();
            }
          }}
          className={cn(
            "relative inline-flex size-[calc(var(--tags-input-tag-height)-0.375rem)] shrink-0 cursor-pointer items-center justify-center rounded-full",
            "after:absolute after:-inset-1.5 after:content-['']",
            "transition-colors duration-motion-fast ease-motion-out hover:bg-current/15",
            "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background",
            "disabled:pointer-events-none disabled:cursor-not-allowed",
            classNames?.remove,
          )}
        >
          <X aria-hidden className="size-[0.875em]" />
        </button>
      )}
    </motion.li>
  );
}
