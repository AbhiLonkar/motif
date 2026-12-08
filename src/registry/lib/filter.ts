/**
 * Text matching for comboboxes, command palettes and any filtered list.
 *
 * Two strategies, both diacritic-insensitive and case-insensitive:
 *  - `containsMatch`  every query word must appear somewhere, in any order ("default").
 *  - `fuzzyMatch`     subsequence matching with a score, so "gjt" finds "Git: Jump to Tag".
 *
 * Both return the matched character ranges, so `<Highlight>` can mark them.
 */

/* -------------------------------------------------------------------------------------------------
 * Normalisation
 * -----------------------------------------------------------------------------------------------*/

/** A half-open `[start, end)` range of character indexes into the ORIGINAL string. */
export interface MatchRange {
  start: number;
  end: number;
}

export interface NormalizedText {
  /** Lower-cased, diacritic-free text. */
  text: string;
  /** `map[i]` = index in the original string that `text[i]` came from. */
  map: number[];
}

const COMBINING_MARKS = /\p{M}/gu;

/**
 * Fold a string for comparison: NFD-decompose, drop combining marks, lower-case.
 * "Crème Brûlée" → "creme brulee", so "creme" matches.
 *
 * Normalisation can change a character's length (ﬁ → fi, ß → ss), so we keep an index map
 * back to the original string: highlight ranges must point at characters the user can see.
 */
export function normalizeText(input: string): NormalizedText {
  // Fast path for the overwhelmingly common case: plain ASCII, where folding is just
  // lower-casing and every character maps 1:1 back to its own index. The per-character path
  // below calls normalize() + a regex replace + toLowerCase() for EVERY character, which over
  // a few thousand items per keystroke is the difference between ~2ms and ~100ms.
  if (isAsciiOnly(input)) {
    const text = input.toLowerCase();
    // toLowerCase() on ASCII never changes the length, so the map is the identity.
    const map = new Array<number>(text.length);
    for (let i = 0; i < text.length; i++) map[i] = i;
    return { text, map };
  }

  let text = "";
  const map: number[] = [];
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === undefined) continue;
    const folded = char.normalize("NFD").replace(COMBINING_MARKS, "").toLowerCase();
    for (const piece of folded) {
      text += piece;
      map.push(i);
    }
  }
  return { text, map };
}

/**
 * True for strings made only of printable ASCII, where case folding is a plain `toLowerCase()`
 * that never changes the length. Checked with char codes rather than a regex, because this
 * runs once per item per keystroke.
 */
function isAsciiOnly(input: string): boolean {
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code > 0x7f) return false;
  }
  return true;
}

/** Quick fold without the index map (sorting, equality, dedupe). */
export function foldText(input: string): string {
  return input.normalize("NFD").replace(COMBINING_MARKS, "").toLowerCase();
}

/**
 * Case- and diacritic-insensitive equality, used to stop `creatable` offering a duplicate.
 * Locale-aware via Intl.Collator when available (so "ß" equals "ss" in German).
 */
export function textEquals(a: string, b: string, locales?: string | string[]): boolean {
  const left = foldText(a).trim();
  const right = foldText(b).trim();
  if (left === right) return true;
  try {
    return new Intl.Collator(locales, { sensitivity: "base", usage: "search" }).compare(a, b) === 0;
  } catch {
    return false;
  }
}

/** Split a query into words; empty query → no words (matches everything). */
export function queryWords(query: string): string[] {
  return foldText(query)
    .split(/\s+/)
    .filter((word) => word !== "");
}

/* -------------------------------------------------------------------------------------------------
 * Ranges
 * -----------------------------------------------------------------------------------------------*/

/** Merge overlapping / touching ranges and sort them. Needed when words match out of order. */
export function mergeRanges(ranges: readonly MatchRange[]): MatchRange[] {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) => a.start - b.start || a.end - b.end);
  const out: MatchRange[] = [];
  for (const range of sorted) {
    const last = out[out.length - 1];
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else out.push({ ...range });
  }
  return out;
}

/** Map a range in normalised space back to original-string indexes. */
function toOriginal(map: readonly number[], start: number, end: number): MatchRange | null {
  const first = map[start];
  const last = map[end - 1];
  if (first === undefined || last === undefined) return null;
  return { start: first, end: last + 1 };
}

/* -------------------------------------------------------------------------------------------------
 * Match results
 * -----------------------------------------------------------------------------------------------*/

export interface MatchResult {
  /** Higher is better. Always > 0 for a match. */
  score: number;
  ranges: MatchRange[];
}

/** Scores are tuned so the ordering is prefix > word start > contiguous > scattered. */
const SCORE = {
  /** The whole text equals the query. */
  exact: 1000,
  /** The match starts at character 0. */
  prefix: 400,
  /** The match starts at a word boundary. */
  wordStart: 200,
  /** Every query character was contiguous. */
  contiguous: 100,
  /** Per matched character. */
  char: 10,
  /** Subtracted per gap between matched characters (capped). */
  gapPenalty: 2,
  /** Subtracted per leading character before the match starts (capped). */
  offsetPenalty: 1,
  /** Multiplier applied to a match found in keywords rather than the label. */
  keywordFactor: 0.6,
} as const;

const MAX_GAP_PENALTY = 40;
const MAX_OFFSET_PENALTY = 30;
/** Cap on the total word-boundary gap bonus, so scattered matches stay below contiguous ones. */
const MAX_WORD_START_GAP_BONUS = SCORE.wordStart / 4;

function isWordBoundary(text: string, index: number): boolean {
  if (index === 0) return true;
  const previous = text[index - 1];
  if (previous === undefined) return true;
  return /[\s\-_/.,:;([{]/.test(previous);
}

/* -------------------------------------------------------------------------------------------------
 * contains
 * -----------------------------------------------------------------------------------------------*/

/**
 * Every word of the query must appear somewhere in the text, in any order.
 * "ivo coast" matches "Côte d'Ivoire" — no, but "cote ivoire" does; word order is free.
 */
export function containsMatch(text: string, query: string): MatchResult | null {
  return containsMatchPrepared(text, prepareQuery(query));
}

/**
 * The query, folded once. Ranking thousands of items re-folds the SAME query for every one of
 * them otherwise, which dominates the cost of a filter pass.
 */
interface PreparedQuery {
  /** Lower-cased, diacritic-free, trimmed. */
  folded: string;
  /** Non-empty whitespace-separated words of `folded`. */
  words: string[];
  /** `folded` with all whitespace removed (the fuzzy needle). */
  needle: string;
}

function prepareQuery(query: string): PreparedQuery {
  const folded = foldText(query);
  return {
    folded: folded.trim(),
    words: folded.split(/\s+/).filter((word) => word !== ""),
    needle: folded.replace(/\s+/g, ""),
  };
}

function containsMatchPrepared(text: string, query: PreparedQuery): MatchResult | null {
  const words = query.words;
  const { text: haystack, map } = normalizeText(text);
  if (words.length === 0) return { score: 1, ranges: [] };

  const ranges: MatchRange[] = [];
  let score = 0;
  for (const word of words) {
    const index = haystack.indexOf(word);
    if (index === -1) return null;
    const range = toOriginal(map, index, index + word.length);
    if (range) ranges.push(range);
    score += SCORE.char * word.length;
    if (index === 0) score += SCORE.prefix;
    else if (isWordBoundary(haystack, index)) score += SCORE.wordStart;
    score -= Math.min(MAX_OFFSET_PENALTY, index * SCORE.offsetPenalty);
  }
  if (haystack === query.folded) score += SCORE.exact;
  return { score: Math.max(1, score), ranges: mergeRanges(ranges) };
}

/* -------------------------------------------------------------------------------------------------
 * fuzzy
 * -----------------------------------------------------------------------------------------------*/

/**
 * Subsequence match: every query character appears in order, not necessarily adjacent.
 * Ranks prefix > word-start > contiguous > scattered.
 *
 * Greedy forward scan with one refinement: after finding a match we re-scan right-to-left to
 * pull the characters as late (and therefore as close together) as possible, so "abc" in
 * "a-b-abc" highlights the contiguous "abc" rather than the scattered first letters. That keeps
 * it O(text + query) per item, which is what makes 5,000 items affordable per keystroke.
 */
export function fuzzyMatch(text: string, query: string): MatchResult | null {
  return fuzzyMatchPrepared(text, prepareQuery(query));
}

function fuzzyMatchPrepared(text: string, query: PreparedQuery): MatchResult | null {
  const needle = query.needle;
  const { text: haystack, map } = normalizeText(text);
  if (needle === "") return { score: 1, ranges: [] };
  if (needle.length > haystack.length) return null;

  // Forward pass: earliest possible match, and an early-out when a character is missing.
  const forward: number[] = [];
  let at = 0;
  for (const char of needle) {
    const found = haystack.indexOf(char, at);
    if (found === -1) return null;
    forward.push(found);
    at = found + 1;
  }

  // Backward pass from the forward end: pull each character as late as it can go. This keeps
  // contiguous runs together without a full dynamic-programming table.
  const positions = [...forward];
  let limit = haystack.length;
  for (let i = needle.length - 1; i >= 0; i--) {
    const char = needle[i];
    const earliest = i === 0 ? 0 : (forward[i - 1] ?? 0) + 1;
    if (char === undefined) continue;
    let best = positions[i] ?? 0;
    for (let j = limit - 1; j >= earliest; j--) {
      if (haystack[j] === char) {
        best = j;
        break;
      }
    }
    positions[i] = best;
    limit = best;
  }

  const first = positions[0] ?? 0;
  let score = SCORE.char * needle.length;
  let gaps = 0;
  let contiguous = true;
  let wordStartGapBonus = 0;
  for (let i = 1; i < positions.length; i++) {
    const previous = positions[i - 1] ?? 0;
    const current = positions[i] ?? 0;
    const gap = current - previous - 1;
    if (gap > 0) {
      contiguous = false;
      gaps += gap;
      // A gap at a word boundary is cheap: "gjt" → "Git: Jump to Tag" should rank well.
      // The total is capped, so a match scattered across many words can never out-score a
      // contiguous run; the documented order is prefix > word start > contiguous > scattered.
      if (isWordBoundary(haystack, current)) {
        wordStartGapBonus = Math.min(MAX_WORD_START_GAP_BONUS, wordStartGapBonus + SCORE.wordStart / 4);
      }
    }
  }
  score += wordStartGapBonus;
  if (contiguous) score += SCORE.contiguous;
  if (first === 0) score += SCORE.prefix;
  else if (isWordBoundary(haystack, first)) score += SCORE.wordStart;
  score -= Math.min(MAX_GAP_PENALTY, gaps * SCORE.gapPenalty);
  score -= Math.min(MAX_OFFSET_PENALTY, first * SCORE.offsetPenalty);
  if (haystack === needle) score += SCORE.exact;

  // Contiguous positions collapse into one range, so highlighting marks whole runs.
  const ranges: MatchRange[] = [];
  let start = positions[0] ?? 0;
  let end = start + 1;
  for (let i = 1; i < positions.length; i++) {
    const current = positions[i] ?? 0;
    if (current === end) {
      end = current + 1;
      continue;
    }
    const range = toOriginal(map, start, end);
    if (range) ranges.push(range);
    start = current;
    end = current + 1;
  }
  const tail = toOriginal(map, start, end);
  if (tail) ranges.push(tail);

  return { score: Math.max(1, score), ranges: mergeRanges(ranges) };
}

/* -------------------------------------------------------------------------------------------------
 * Item matching
 * -----------------------------------------------------------------------------------------------*/

export type FilterMode = "contains" | "fuzzy";

/** What a filter needs to know about one item. */
export interface FilterableItem {
  /** The visible text, which is what gets highlighted. */
  label: string;
  /** Aliases and synonyms that also match but are never highlighted. */
  keywords?: readonly string[] | undefined;
}

export interface ItemMatch extends MatchResult {
  /** True when the match came from `keywords` rather than the label. */
  viaKeyword: boolean;
}

/**
 * Match an item by its label, falling back to its keywords. A keyword hit scores lower than a
 * label hit, so "Dark mode" beats an item that merely lists "dark" as a synonym.
 */
export function matchItem(
  item: FilterableItem,
  query: string,
  mode: FilterMode = "contains",
): ItemMatch | null {
  return matchItemPrepared(item, prepareQuery(query), mode);
}

function matchItemPrepared(
  item: FilterableItem,
  query: PreparedQuery,
  mode: FilterMode,
): ItemMatch | null {
  const match = mode === "fuzzy" ? fuzzyMatchPrepared : containsMatchPrepared;
  const direct = match(item.label, query);
  if (direct) return { ...direct, viaKeyword: false };
  for (const keyword of item.keywords ?? []) {
    const hit = match(keyword, query);
    // Keyword hits never produce highlight ranges: the ranges index the keyword, not the label.
    if (hit) {
      // Drop the exact-match bonus first. A keyword is usually typed in full ("dark" for an
      // item labelled "Appearance"), so scaling a score that already includes SCORE.exact
      // would let a synonym out-rank a real label hit — the opposite of what we promise.
      const base = Math.max(1, hit.score - (hit.score >= SCORE.exact ? SCORE.exact : 0));
      return { score: Math.max(1, base * SCORE.keywordFactor), ranges: [], viaKeyword: true };
    }
  }
  return null;
}

export interface RankedItem<T> {
  item: T;
  score: number;
  ranges: MatchRange[];
  viaKeyword: boolean;
  /** Position in the input array, used to keep the original order stable. */
  index: number;
}

export interface RankItemsOptions<T> {
  mode?: FilterMode;
  /** Replace matching entirely (server-side filtering, custom scorers). */
  filter?: ((item: T, query: string) => number | boolean) | null;
  /** Keep the input order instead of sorting by score. */
  preserveOrder?: boolean;
}

/**
 * Filter and rank items for a query. An empty query keeps everything in its original order.
 * Ties break on the original index, so equal matches never reshuffle between keystrokes.
 */
export function rankItems<T>(
  items: readonly T[],
  query: string,
  toFilterable: (item: T) => FilterableItem,
  { mode = "contains", filter, preserveOrder = false }: RankItemsOptions<T> = {},
): RankedItem<T>[] {
  const trimmed = query.trim();
  if (trimmed === "" && !filter) {
    return items.map((item, index) => ({ item, score: 1, ranges: [], viaKeyword: false, index }));
  }

  // Fold the query ONCE for the whole pass, not once per item.
  const prepared = prepareQuery(trimmed);

  const out: RankedItem<T>[] = [];
  items.forEach((item, index) => {
    if (filter) {
      const result = filter(item, trimmed);
      const score = typeof result === "number" ? result : result ? 1 : 0;
      if (score > 0) out.push({ item, score, ranges: [], viaKeyword: false, index });
      return;
    }
    const match = matchItemPrepared(toFilterable(item), prepared, mode);
    if (match) {
      out.push({ item, score: match.score, ranges: match.ranges, viaKeyword: match.viaKeyword, index });
    }
  });

  if (!preserveOrder) out.sort((a, b) => b.score - a.score || a.index - b.index);
  return out;
}
