import { describe, expect, it } from "vitest";
import {
  containsMatch,
  foldText,
  fuzzyMatch,
  matchItem,
  mergeRanges,
  normalizeText,
  queryWords,
  rankItems,
  textEquals,
  type MatchRange,
} from "./filter";
import { must } from "@/test/must";

/** Slice the ORIGINAL string by each range, so we prove ranges index visible characters. */
function sliceRanges(text: string, ranges: readonly MatchRange[]): string[] {
  return ranges.map((range) => text.slice(range.start, range.end));
}

describe("normalizeText", () => {
  it("folds diacritics and keeps a map back to the original indexes", () => {
    const { text, map } = normalizeText("Crème");
    expect(text).toBe("creme");
    // "è" is one original character, so the map is 1:1 here.
    expect(map).toEqual([0, 1, 2, 3, 4]);
  });

  it("maps multi-character expansions back to the single original character", () => {
    // "ﬁ" (U+FB01) lower-cases to itself under NFD, but ß → ss expands under toLowerCase.
    const { text, map } = normalizeText("ß");
    expect(text.length).toBeGreaterThanOrEqual(1);
    // Every normalised character points at original index 0.
    expect(new Set(map)).toEqual(new Set([0]));
  });

  it("leaves plain ASCII untouched apart from case", () => {
    expect(normalizeText("Git").text).toBe("git");
  });
});

describe("foldText", () => {
  it("strips diacritics and lower-cases", () => {
    expect(foldText("Crème Brûlée")).toBe("creme brulee");
    expect(foldText("Côte d'Ivoire")).toBe("cote d'ivoire");
  });
});

describe("textEquals", () => {
  it("is case- and diacritic-insensitive", () => {
    expect(textEquals("Cafe", "café")).toBe(true);
    expect(textEquals("CAFÉ", "cafe")).toBe(true);
    expect(textEquals("  café  ", "Cafe")).toBe(true);
  });

  it("still distinguishes genuinely different text", () => {
    expect(textEquals("cafe", "cafes")).toBe(false);
    expect(textEquals("", "cafe")).toBe(false);
  });
});

describe("queryWords", () => {
  it("splits on whitespace, folds, and drops empties", () => {
    expect(queryWords("  Crème   Brûlée ")).toEqual(["creme", "brulee"]);
  });

  it("returns no words for an empty query", () => {
    expect(queryWords("")).toEqual([]);
    expect(queryWords("   ")).toEqual([]);
  });
});

describe("mergeRanges", () => {
  it("sorts and merges overlapping ranges", () => {
    expect(mergeRanges([{ start: 5, end: 8 }, { start: 0, end: 6 }])).toEqual([{ start: 0, end: 8 }]);
  });

  it("merges touching ranges", () => {
    expect(mergeRanges([{ start: 0, end: 3 }, { start: 3, end: 5 }])).toEqual([{ start: 0, end: 5 }]);
  });

  it("keeps disjoint ranges separate and sorted", () => {
    expect(mergeRanges([{ start: 10, end: 12 }, { start: 0, end: 2 }])).toEqual([
      { start: 0, end: 2 },
      { start: 10, end: 12 },
    ]);
  });

  it("handles empty input and does not mutate the caller's ranges", () => {
    expect(mergeRanges([])).toEqual([]);
    const input = [{ start: 0, end: 3 }, { start: 2, end: 6 }];
    mergeRanges(input);
    expect(input).toEqual([{ start: 0, end: 3 }, { start: 2, end: 6 }]);
  });

  it("swallows a range fully contained in another", () => {
    expect(mergeRanges([{ start: 0, end: 10 }, { start: 3, end: 5 }])).toEqual([
      { start: 0, end: 10 },
    ]);
  });
});

describe("containsMatch", () => {
  it("matches across diacritics: 'creme' finds 'Crème Brûlée'", () => {
    const match = must(containsMatch("Crème Brûlée", "creme"));
    // The range indexes the ORIGINAL accented string, so slicing gives the visible word.
    expect(sliceRanges("Crème Brûlée", match.ranges)).toEqual(["Crème"]);
  });

  it("matches across diacritics: 'cote' finds \"Côte d'Ivoire\"", () => {
    const match = must(containsMatch("Côte d'Ivoire", "cote"));
    expect(sliceRanges("Côte d'Ivoire", match.ranges)).toEqual(["Côte"]);
  });

  it("is case-insensitive", () => {
    expect(containsMatch("Crème Brûlée", "CRÈME")).not.toBeNull();
    expect(containsMatch("crème brûlée", "Creme")).not.toBeNull();
  });

  it("matches multiple words in any order", () => {
    const match = must(containsMatch("Crème Brûlée", "brulee creme"));
    // Ranges come back sorted/merged, so both visible words are marked in document order.
    expect(sliceRanges("Crème Brûlée", match.ranges)).toEqual(["Crème", "Brûlée"]);
  });

  it("returns null when one of several words is absent", () => {
    expect(containsMatch("Crème Brûlée", "brulee tart")).toBeNull();
  });

  it("returns null when the single word is absent", () => {
    expect(containsMatch("Crème Brûlée", "zzz")).toBeNull();
  });

  it("matches everything with an empty query, and marks nothing", () => {
    const match = must(containsMatch("Anything", ""));
    expect(match.ranges).toEqual([]);
    expect(match.score).toBeGreaterThan(0);
  });

  it("scores a prefix above a mid-string match", () => {
    const prefix = must(containsMatch("Git repo", "git"));
    const middle = must(containsMatch("My git repo", "git"));
    expect(prefix.score).toBeGreaterThan(middle.score);
  });

  it("scores an exact match above a prefix match", () => {
    const exact = must(containsMatch("git", "git"));
    const prefix = must(containsMatch("git repo", "git"));
    expect(exact.score).toBeGreaterThan(prefix.score);
  });
});

describe("fuzzyMatch", () => {
  it("matches a subsequence and reports the matched characters", () => {
    // The backward pass pulls each character as LATE as it can go, so the final "t" is the
    // "T" of "Tag" rather than the "t" of "Git": matched runs sit as close together as possible.
    const match = must(fuzzyMatch("Git: Jump to Tag", "gjt"));
    expect(sliceRanges("Git: Jump to Tag", match.ranges)).toEqual(["G", "J", "T"]);
  });

  it("returns null when a character is missing", () => {
    expect(fuzzyMatch("Git", "gix")).toBeNull();
  });

  it("returns null when the query is longer than the text", () => {
    expect(fuzzyMatch("Git", "gitgit")).toBeNull();
  });

  it("returns null when characters are present but out of order", () => {
    expect(fuzzyMatch("Git", "tig")).toBeNull();
  });

  it("matches everything with an empty query, and marks nothing", () => {
    const match = must(fuzzyMatch("Git", ""));
    expect(match.ranges).toEqual([]);
  });

  it("folds diacritics, with ranges indexing the original accented string", () => {
    // "crm" has only one possible placement, so the middle range must land on the accented
    // "è" — proving the index map points back at the visible character, not the folded one.
    const match = must(fuzzyMatch("Crème", "crm"));
    expect(sliceRanges("Crème", match.ranges)).toEqual(["Cr", "m"]);
    // And a query ending in the accented character itself resolves to "Crè".
    const accented = must(fuzzyMatch("Crème", "cre"));
    expect(accented.ranges.every((range) => range.end <= "Crème".length)).toBe(true);
    expect(sliceRanges("Crème", accented.ranges).join("")).toContain("Cr");
  });

  it("collapses a contiguous run into a single range", () => {
    const match = must(fuzzyMatch("Gitlab", "git"));
    expect(match.ranges).toHaveLength(1);
    expect(sliceRanges("Gitlab", match.ranges)).toEqual(["Git"]);
  });

  it("prefers the contiguous run over scattered earlier letters", () => {
    // "abc" exists scattered at 0,2,4 and contiguously at 4..6; the backward pass must pick
    // the late, contiguous run so the highlight marks the word the user recognises.
    const match = must(fuzzyMatch("a-b-abc", "abc"));
    expect(sliceRanges("a-b-abc", match.ranges)).toEqual(["abc"]);
  });

  describe("ranking order: prefix > word-start > contiguous > scattered", () => {
    // Position is held constant (all four start at index 0) so ONLY contiguity varies.
    // Mixing start positions would let the prefix bonus mask the contiguity ordering.
    it("ranks exact > contiguous-prefix > scattered-at-word-starts > scattered-mid-word", () => {
      const ranked = rankItems(
        // Deliberately supplied worst-first, so a passing order proves real sorting.
        [
          { label: "Gxixt" }, // scattered mid-word (worst)
          { label: "Go Init Tool" }, // scattered, but across word starts
          { label: "Gitlab" }, // contiguous prefix
          { label: "Git" }, // exact
        ],
        "git",
        (item) => item,
        { mode: "fuzzy" },
      );
      expect(ranked.map((entry) => entry.item.label)).toEqual([
        "Git",
        "Gitlab",
        "Go Init Tool",
        "Gxixt",
      ]);
    });

    it("ranks contiguous above scattered within the word-start tier", () => {
      // Both match starting at index 3 (after "My "), so the prefix/word-start bonus is
      // identical and contiguity alone decides. This is what the capped word-boundary gap
      // bonus guarantees: a match spread over many words cannot out-score a tight run.
      const contiguous = must(fuzzyMatch("My Git Repo", "git"));
      const scattered = must(fuzzyMatch("My Go Init Tool", "git"));
      expect(contiguous.score).toBeGreaterThan(scattered.score);
    });

    it("ranks a prefix match above the same text matched later", () => {
      const prefix = must(fuzzyMatch("Git Repo", "git"));
      const later = must(fuzzyMatch("My Git Repo", "git"));
      expect(prefix.score).toBeGreaterThan(later.score);
    });
  });
});

describe("matchItem", () => {
  it("matches the label directly and reports viaKeyword false", () => {
    const match = must(matchItem({ label: "Dark mode" }, "dark"));
    expect(match.viaKeyword).toBe(false);
    expect(sliceRanges("Dark mode", match.ranges)).toEqual(["Dark"]);
  });

  it("falls back to keywords, with viaKeyword true and EMPTY ranges", () => {
    // Ranges would index the keyword, not the label, so they must not be returned.
    const match = must(matchItem({ label: "Appearance", keywords: ["dark", "theme"] }, "dark"));
    expect(match.viaKeyword).toBe(true);
    expect(match.ranges).toEqual([]);
  });

  it("scores a keyword hit below a direct label hit", () => {
    // Regression guard: the keyword is an EXACT match ("dark" === "dark") while the label hit
    // is only a prefix. Scaling a score that still contained SCORE.exact let the synonym win.
    const viaKeyword = must(matchItem({ label: "Appearance", keywords: ["dark"] }, "dark"));
    const direct = must(matchItem({ label: "Dark mode" }, "dark"));
    expect(viaKeyword.score).toBeLessThan(direct.score);
  });

  it("sorts a direct label hit above a keyword hit in a real ranking", () => {
    const ranked = rankItems(
      [{ label: "Appearance", keywords: ["dark"] }, { label: "Dark mode" }],
      "dark",
      (item) => item,
    );
    expect(ranked.map((entry) => entry.item.label)).toEqual(["Dark mode", "Appearance"]);
  });

  it("returns null when neither the label nor any keyword matches", () => {
    expect(matchItem({ label: "Appearance", keywords: ["dark"] }, "zzz")).toBeNull();
  });

  it("handles a missing keywords array", () => {
    expect(matchItem({ label: "Appearance" }, "zzz")).toBeNull();
  });

  it("supports fuzzy mode", () => {
    expect(matchItem({ label: "Git: Jump to Tag" }, "gjt", "fuzzy")).not.toBeNull();
    expect(matchItem({ label: "Git: Jump to Tag" }, "gjt", "contains")).toBeNull();
  });
});

describe("rankItems", () => {
  const items = [{ label: "Banana" }, { label: "Apple" }, { label: "Cherry" }];

  it("keeps the original order for an empty query", () => {
    const ranked = rankItems(items, "", (item) => item);
    expect(ranked.map((entry) => entry.item.label)).toEqual(["Banana", "Apple", "Cherry"]);
    expect(ranked.map((entry) => entry.index)).toEqual([0, 1, 2]);
  });

  it("treats a whitespace-only query as empty", () => {
    const ranked = rankItems(items, "   ", (item) => item);
    expect(ranked).toHaveLength(3);
    expect(ranked.map((entry) => entry.item.label)).toEqual(["Banana", "Apple", "Cherry"]);
  });

  it("filters out non-matching items", () => {
    const ranked = rankItems(items, "an", (item) => item);
    expect(ranked.map((entry) => entry.item.label)).toEqual(["Banana"]);
  });

  it("breaks ties on the original index, so equal matches never reshuffle", () => {
    // Three identical labels score identically; only the input order can order them.
    const tied = [{ label: "Same", id: "a" }, { label: "Same", id: "b" }, { label: "Same", id: "c" }];
    const ranked = rankItems(tied, "same", (item) => item);
    expect(ranked.map((entry) => entry.item.id)).toEqual(["a", "b", "c"]);
    expect(ranked.map((entry) => entry.index)).toEqual([0, 1, 2]);
  });

  it("reports the original index even after sorting reorders items", () => {
    const ranked = rankItems([{ label: "My git" }, { label: "Git" }], "git", (item) => item);
    expect(ranked.map((entry) => entry.item.label)).toEqual(["Git", "My git"]);
    // "Git" was at input index 1, and that is preserved for the caller.
    expect(ranked.map((entry) => entry.index)).toEqual([1, 0]);
  });

  it("preserveOrder keeps the input order despite differing scores", () => {
    const ranked = rankItems([{ label: "My git" }, { label: "Git" }], "git", (item) => item, {
      preserveOrder: true,
    });
    expect(ranked.map((entry) => entry.item.label)).toEqual(["My git", "Git"]);
  });

  it("a custom filter overrides matching entirely", () => {
    // "zzz" matches no label, yet the custom filter keeps Cherry.
    const ranked = rankItems(items, "zzz", (item) => item, {
      filter: (item) => item.label === "Cherry",
    });
    expect(ranked.map((entry) => entry.item.label)).toEqual(["Cherry"]);
  });

  it("a custom filter may return a numeric score that drives the order", () => {
    const ranked = rankItems(items, "x", (item) => item, {
      filter: (item) => item.label.length,
    });
    expect(ranked.map((entry) => entry.item.label)).toEqual(["Banana", "Cherry", "Apple"]);
  });

  it("a custom filter runs even for an empty query", () => {
    const seen: string[] = [];
    rankItems(items, "", (item) => item, {
      filter: (item) => {
        seen.push(item.label);
        return true;
      },
    });
    expect(seen).toEqual(["Banana", "Apple", "Cherry"]);
  });

  it("a filter returning 0 or false drops the item", () => {
    expect(rankItems(items, "q", (item) => item, { filter: () => false })).toEqual([]);
    expect(rankItems(items, "q", (item) => item, { filter: () => 0 })).toEqual([]);
  });

  it("carries ranges through for highlighting", () => {
    const ranked = rankItems([{ label: "Crème Brûlée" }], "creme", (item) => item);
    const first = must(ranked[0]);
    expect(sliceRanges("Crème Brûlée", first.ranges)).toEqual(["Crème"]);
  });

  it("handles an empty item list", () => {
    expect(rankItems([], "git", (item: { label: string }) => item)).toEqual([]);
  });
});

describe("normalizeText ASCII fast path", () => {
  // normalizeText takes a shortcut for pure-ASCII strings (plain toLowerCase, identity map)
  // because the per-character NFD path dominated the cost of ranking thousands of items.
  // These pin the shortcut to the same results as the general path.
  const CASES = [
    "",
    "Command 1234",
    "ALL CAPS",
    "mixed-Case_with.punctuation!",
    "digits 0123456789",
    "\tleading and trailing  ",
    "Café", // not ASCII: takes the general path
    "Münster",
    "Việt Nam",
    "ﬁle", // a ligature: folding CHANGES the length, so the map is not the identity
    "Straße",
  ];

  it("produces the same text as folding each character individually", () => {
    for (const input of CASES) {
      const slow = Array.from(input)
        .map((char) => char.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase())
        .join("");
      expect(normalizeText(input).text).toBe(slow);
    }
  });

  it("maps every normalized index back to a real index in the original", () => {
    for (const input of CASES) {
      const { text, map } = normalizeText(input);
      expect(map).toHaveLength(text.length);
      for (const index of map) {
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(Math.max(1, input.length));
      }
      // The map is non-decreasing: normalization never reorders characters.
      for (let i = 1; i < map.length; i++) {
        expect(must(map[i])).toBeGreaterThanOrEqual(must(map[i - 1]));
      }
    }
  });

  it("matches ASCII and accented text identically through containsMatch", () => {
    expect(containsMatch("Command 1234", "command")).not.toBeNull();
    expect(containsMatch("Café Münster", "cafe munster")).not.toBeNull();
    // An ASCII query still finds an accented label, and vice versa.
    expect(containsMatch("Crème Brûlée", "creme")).not.toBeNull();
    expect(containsMatch("Plain", "PLAIN")).not.toBeNull();
  });

  it("highlight ranges point at the ORIGINAL characters for both paths", () => {
    const ascii = must(containsMatch("Command 1234", "1234"));
    expect("Command 1234".slice(must(ascii.ranges[0]).start, must(ascii.ranges[0]).end)).toBe("1234");

    const accented = must(containsMatch("Crème Brûlée", "creme"));
    expect("Crème Brûlée".slice(must(accented.ranges[0]).start, must(accented.ranges[0]).end)).toBe(
      "Crème",
    );
  });
});
