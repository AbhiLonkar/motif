import { describe, expect, it } from "vitest";
import { countChars, splitText } from "./split-text";

const words = (text: string) =>
  splitText(text)
    .filter((t) => t.type === "word")
    .map((t) => t.text);

describe("splitText", () => {
  it("splits words and keeps punctuation attached", () => {
    expect(words("Hello, world!")).toEqual(["Hello,", "world!"]);
  });

  it("keeps hyphenated words whole", () => {
    expect(words("Jean-Luc Picard")).toEqual(["Jean-Luc", "Picard"]);
  });

  it("preserves whitespace exactly (so copy / paste gives the original string)", () => {
    const text = "  two   spaces\tand tab ";
    expect(
      splitText(text)
        .map((t) => t.text)
        .join(""),
    ).toBe(text);
    expect(
      splitText(text)
        .filter((t) => t.type === "space")
        .map((t) => t.text),
    ).toEqual(["  ", "   ", "\t", " ", " "]);
  });

  it("keeps multi-codepoint emoji as one character", () => {
    const tokens = splitText("Hi 👩‍👩‍👧 🇺🇳");
    const family = tokens.find((t) => t.text === "👩‍👩‍👧");
    expect(family?.chars).toEqual(["👩‍👩‍👧"]);
    const flag = tokens.find((t) => t.text === "🇺🇳");
    expect(flag?.chars).toEqual(["🇺🇳"]);
  });

  it("keeps combining marks with their base letter", () => {
    const tokens = splitText("Zoë"); // e + combining diaeresis
    expect(tokens[0]?.chars).toHaveLength(3);
  });

  it("handles RTL (Arabic) text as words in logical order", () => {
    expect(words("مرحبا بالعالم")).toEqual(["مرحبا", "بالعالم"]);
  });

  it("gives CJK text wrap opportunities without spaces", () => {
    expect(words("你好，世界").length).toBeGreaterThan(1);
  });

  it("indexes words and characters for staggering", () => {
    const tokens = splitText("ab cd");
    expect(tokens.map((t) => [t.type, t.wordIndex, t.charIndex])).toEqual([
      ["word", 0, 0],
      ["space", 1, 2],
      ["word", 1, 2],
    ]);
    expect(countChars(tokens)).toBe(4);
  });

  it("returns nothing for an empty string", () => {
    expect(splitText("")).toEqual([]);
  });
});
