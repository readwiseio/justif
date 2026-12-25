import { describe, expect, it } from "vitest";
import { keptBreakpoints, lineEndsOf } from "../src/core/kept-breaks.js";
import { ItemType, type Item, type Line, type ParagraphItems } from "../src/core/types.js";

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
const lines = (...hyphenated: boolean[]): Line[] =>
  hyphenated.map((h) => ({ hyphenated: h, ratio: 0 }) as Line);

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
  const ends = lineEndsOf(before, { breakpoints: [3, 5, 9] } as never, lines(false, true, false));

  it("counts the text ahead of each line end", () => {
    expect(ends).toEqual({
      text: "onetwohyphenend",
      ends: [
        { chars: 6, hyphenated: false },
        { chars: 8, hyphenated: true },
      ],
    });
  });

  it("finds the same ends in the items of the same text split another way", () => {
    // "two" is now in an element of its own, with an object after it
    const after = para([
      box("one"),
      glue(),
      box("t"),
      box("wo"),
      box(""),
      glue(),
      box("hy"),
      penalty(50, 4),
      box("phen"),
      glue(),
      box("end"),
    ]);
    expect(keptBreakpoints(after, ends)).toEqual([5, 7, 11]);
  });

  it("ends a line at the space after an object set against its last word", () => {
    // an icon straight after "two": the builder offers a break between the two, and the space after
    const after = para([
      box("one"),
      glue(),
      box("two"),
      penalty(500),
      box(""),
      glue(),
      box("hy"),
      penalty(50, 4),
      box("phen"),
      glue(),
      box("end"),
    ]);
    expect(keptBreakpoints(after, ends)).toEqual([5, 7, 11]);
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
    expect(keptBreakpoints(after, ends)).toBeNull();
  });

  it("finds none when a line end is no longer a place to break", () => {
    // the hyphenation point is gone: the word is one box
    const after = para([box("one"), glue(), box("two"), glue(), box("hyphen"), glue(), box("end")]);
    expect(keptBreakpoints(after, ends)).toBeNull();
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
    expect(keptBreakpoints(nowrap, ends)).toBeNull();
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
    expect(keptBreakpoints(spaced, ends)).toBeNull();
  });
});
