import { describe, expect, it } from "vitest";
import { distributeAdjustment } from "../src/dom/line-measure.js";

type Entry = Parameters<typeof distributeAdjustment>[0][number];

/** A text segment as the correction pass sees it: its record and its written spacing. */
function entry(
  text: string,
  wordSpacingPx: number,
  letterSpacingPx: number,
  spaceGlyphPx: number,
): Entry {
  const spaces = text.split(" ").length - 1;
  const el = {
    style: { wordSpacing: `${wordSpacingPx}px`, letterSpacing: `${letterSpacingPx}px` },
    ownerDocument: {
      defaultView: { getComputedStyle: () => ({ letterSpacing: `${letterSpacingPx}px` }) },
    },
  };
  return {
    el,
    seg: {
      text,
      adjustableSpaceCount: spaces,
      edgeTrim: { lead: 0, trail: 0 },
      allowLetterCorrection: true,
      wordSpacingPx,
      letterSpacingPx: letterSpacingPx === 0 ? null : letterSpacingPx,
      resolvedLetterSpacingPx: letterSpacingPx,
      spaceGlyphPx: spaces > 0 ? spaceGlyphPx : 0,
    },
  } as unknown as Entry;
}

/** What one space is left with: its glyph, the word spacing and the letter spacing it takes too. */
function spaceAfter(entries: Entry[], adjustmentPx: number, glyphPx: number): number {
  const spacing = distributeAdjustment(entries, adjustmentPx);
  const last = entries[entries.length - 1]!;
  const of = (property: string, written: string): number =>
    spacing.find((one) => one.el === last.el && one.property === property)?.px ??
    parseFloat(written);
  return (
    glyphPx +
    of("word-spacing", last.el.style.wordSpacing) +
    of("letter-spacing", last.el.style.letterSpacing)
  );
}

describe("a correction's share for the spaces", () => {
  // "tion:—Wind Clockwork": a 4.66px space the plan set to 2.72px, on a line read back 1.36px too wide
  const line = (): Entry[] => [
    entry("tion", -1.097, -0.323, 4.66),
    entry(":﻿—Wind Clockwork", -1.66, -0.28, 4.66),
  ];

  it("leaves the one space of a tight line half of its font's space", () => {
    expect(spaceAfter(line(), 1.36, 4.66)).toBeCloseTo(4.66 / 2, 3);
  });

  it("still takes the whole adjustment off the line", () => {
    const entries = line();
    const spacing = distributeAdjustment(entries, 1.36);
    let taken = 0;
    for (const one of spacing) {
      const at = entries.find((candidate) => candidate.el === one.el)!;
      const text = Array.from(at.seg.text);
      const before = parseFloat(
        one.property === "word-spacing" ? at.el.style.wordSpacing : at.el.style.letterSpacing,
      );
      const count = one.property === "word-spacing" ? at.seg.adjustableSpaceCount : text.length;
      taken += (before - one.px) * count;
    }
    expect(taken).toBeCloseTo(1.36, 3);
  });

  it("takes it all from the spaces when they stay above that", () => {
    const entries = [entry("one two three four", 0.5, 0, 4.66)];
    expect(distributeAdjustment(entries, 1.2)).toEqual([
      { el: entries[0]!.el, property: "word-spacing", px: 0.5 - 1.2 / 3 },
    ]);
  });

  it("takes it all from the spaces of a line the plan did not track", () => {
    const entries = [entry("Wind Clockwork", -1.66, 0, 4.66)];
    expect(distributeAdjustment(entries, 1.36)).toEqual([
      { el: entries[0]!.el, property: "word-spacing", px: -1.66 - 1.36 },
    ]);
  });

  it("widens a space freely", () => {
    const entries = [entry("one two", -2.9, 0, 4.66)];
    expect(distributeAdjustment(entries, -1)).toEqual([
      { el: entries[0]!.el, property: "word-spacing", px: -1.9 },
    ]);
  });
});
