import { describe, expect, it } from "vitest";
import { areKeptLinesGood, keptBreakpoints, lineEndsOf } from "../src/core/kept-breaks.js";
import { ItemType, type Item, type ParagraphItems } from "../src/core/types.js";

/** An inline object: no text, 16px on the line. */
const object = (): Item => ({ type: ItemType.Box, text: "", width: 16, run: 0 }) as Item;
const box = (text: string): Item =>
  ({ type: ItemType.Box, text, width: text.length * 5, run: 0 }) as Item;
const glue = (): Item =>
  ({ type: ItemType.Glue, width: 3, stretch: 1, shrink: 1, stretchFil: 0 }) as Item;
const penalty = (penalty: number, width = 0): Item =>
  ({
    type: ItemType.Penalty,
    penalty,
    width,
    flagged: width > 0,
    hyphen: width > 0,
    rp: 0,
    run: 0,
  }) as Item;
const para = (items: Item[]): ParagraphItems =>
  ({ items: [...items, penalty(-10000)] }) as unknown as ParagraphItems;
const ends = (items: ParagraphItems, breakpoints: number[], ...hyphenated: boolean[]) =>
  lineEndsOf(items, { breakpoints, hyphenated, ratios: [] });

describe("kept line ends", () => {
  // one two-| three four, and a word broken on its hyphen: hyphen-| ated
  const before = para([
    box("one"),
    glue(),
    box("two"),
    glue(),
    box("hy"),
    penalty(50, 4),
    box("phen"),
    glue(),
    box("end"),
  ]);
  const kept = ends(before, [3, 5, 9], false, true, false);

  it("records where each line end stands in the text", () => {
    expect(kept).toEqual({
      text: "onetwohyphenend",
      endingMinWidth: undefined,
      ends: [
        { chars: 6, objectsBefore: 0, objectsAfter: 0, space: true, hyphenated: false, ratio: 0 },
        { chars: 8, objectsBefore: 0, objectsAfter: 0, space: false, hyphenated: true, ratio: 0 },
      ],
    });
  });

  it("keeps an end on its own side of an object with a space each side", () => {
    // one two | [img] three: the line ends before the picture; and one two [img] | three: after it
    const items = [box("one"), glue(), box("two"), glue(), object(), glue(), box("three")];
    for (const breakAt of [3, 5]) {
      const side = ends(para(items), [breakAt, 7], false, false);
      expect(keptBreakpoints(para(items), side)).toEqual([breakAt, 7]);
    }
  });

  it("finds the same ends in the items of the same text split another way", () => {
    // "two" is now in an element of its own, with an object after it
    const after = para([
      box("one"),
      glue(),
      box("t"),
      box("wo"),
      object(),
      glue(),
      box("hy"),
      penalty(50, 4),
      box("phen"),
      glue(),
      box("end"),
    ]);
    expect(keptBreakpoints(after, kept)).toEqual([5, 7, 11]);
  });

  it("ends a line at the space after an object set against its last word", () => {
    // an icon straight after "two": the builder offers a break between the two, and the space after
    const after = para([
      box("one"),
      glue(),
      box("two"),
      penalty(500),
      object(),
      glue(),
      box("hy"),
      penalty(50, 4),
      box("phen"),
      glue(),
      box("end"),
    ]);
    expect(keptBreakpoints(after, kept)).toEqual([5, 7, 11]);
  });

  it("finds the same ends when the edit brought word joiners with it", () => {
    // a highlight's handles: joiners either side of "two", in its boxes and in boxes of their own
    const after = para([
      box("one"),
      glue(),
      box("\u2060\u2060two"),
      box("\u2060\u2060"),
      glue(),
      box("hy"),
      penalty(50, 4),
      box("phen"),
      glue(),
      box("end"),
    ]);
    expect(keptBreakpoints(after, kept)).toEqual([4, 6, 10]);
  });

  it("keeps an icon on the line of a word that ends it at a dash", () => {
    // word— | next: the line ends after the dash, at a break that is no space
    const dashed = para([box("word\u2014"), penalty(50), box("next")]);
    const end = ends(dashed, [1, 3], false, false);
    // an icon now stands against the dash, with a junction either side of it
    const after = para([box("word\u2014"), penalty(500), object(), penalty(500), box("next")]);
    expect(keptBreakpoints(after, end)).toEqual([3, 5]);
  });

  it("finds both ends of a line that holds an object alone, and one with nothing after it", () => {
    // one two | [img] | three four
    const alone = para([
      box("one"),
      glue(),
      box("two"),
      glue(),
      object(),
      glue(),
      box("three"),
      glue(),
      box("four"),
    ]);
    expect(keptBreakpoints(alone, ends(alone, [3, 5, 9], false, false, false))).toEqual([3, 5, 9]);
    // one two | [img]: a picture that wraps onto the last line by itself
    const trailing = para([box("one"), glue(), box("two"), glue(), object()]);
    expect(keptBreakpoints(trailing, ends(trailing, [3, 5], false, false))).toEqual([3, 5]);
  });

  it("finds an end between two highlights again when one of them is taken away", () => {
    // fox] | [jumps: a handle's joiner each side of the space the line ends at
    const both = para([box("fox"), box("\u2060"), glue(), box("\u2060"), box("jumps")]);
    const end = ends(both, [2, 5], false, false);
    expect(keptBreakpoints(both, end)).toEqual([2, 5]);
    const one = para([box("fox"), glue(), box("\u2060"), box("jumps")]);
    expect(keptBreakpoints(one, end)).toEqual([1, 4]);
    const none = para([box("fox"), glue(), box("jumps")]);
    expect(keptBreakpoints(none, end)).toEqual([1, 3]);
  });

  it("does not count an object with no width, such as a handle's positioned element", () => {
    const handle = (): Item[] => [box("\u2060"), { ...object(), width: 0 } as Item, box("\u2060")];
    const both = para([box("fox"), ...handle(), glue(), ...handle(), box("jumps")]);
    const end = ends(both, [4, 9], false, false);
    const one = para([box("fox"), glue(), ...handle(), box("jumps")]);
    expect(keptBreakpoints(one, end)).toEqual([1, 6]);
  });

  it("finds none when the text is another", () => {
    const after = para([
      box("one"),
      glue(),
      box("too"),
      glue(),
      box("hy"),
      penalty(50, 4),
      box("phen"),
      glue(),
      box("end"),
    ]);
    expect(keptBreakpoints(after, kept)).toBeNull();
  });

  it("finds none when a line end is no longer a place to break", () => {
    // the hyphenation point is gone: the word is one box
    const after = para([box("one"), glue(), box("two"), glue(), box("hyphen"), glue(), box("end")]);
    expect(keptBreakpoints(after, kept)).toBeNull();
    // a space a nowrap element forbids breaking at
    const nowrap = para([
      box("one"),
      glue(),
      box("two"),
      penalty(10000),
      glue(),
      box("hy"),
      penalty(50, 4),
      box("phen"),
      glue(),
      box("end"),
    ]);
    expect(keptBreakpoints(nowrap, kept)).toBeNull();
    // and a hyphenated end does not become a plain break
    const spaced = para([
      box("one"),
      glue(),
      box("two"),
      glue(),
      box("hy"),
      glue(),
      box("phen"),
      glue(),
      box("end"),
    ]);
    expect(keptBreakpoints(spaced, kept)).toBeNull();
  });

  it("refuses kept lines one of which became looser than it was, and takes one that was as loose", () => {
    const was = { text: "", ends: [0.2, 2.4].map((ratio) => ({ ...kept.ends[0]!, ratio })) };
    const line = (ratio: number, overfull = false) => ({ ratio, overfull }) as never;
    // the second line was already past what the breaker leaves a line, and is no looser now
    expect(areKeptLinesGood([line(0.3), line(2.5), line(9)], was, 1.26)).toBe(true);
    // the first lost an icon's width
    expect(areKeptLinesGood([line(1.9), line(2.4), line(0)], was, 1.26)).toBe(false);
    // within what the breaker leaves a line, a looser line is still a line
    expect(areKeptLinesGood([line(1.2), line(2.4), line(0)], was, 1.26)).toBe(true);
    expect(areKeptLinesGood([line(0.2, true), line(2.4), line(0)], was, 1.26)).toBe(false);
  });
});
