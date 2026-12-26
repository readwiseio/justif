import { describe, expect, it } from "vitest";
import { endMarginMirror, type LineEntry } from "../src/dom/write.js";

// Only what the scan reads: a segment's text, whether it is an object and in the flow, and who carries what.
const el = (name: string) => ({ name }) as unknown as HTMLElement;
const text = (value: string, extra: Partial<LineEntry> = {}): LineEntry => {
  const own = el(value);
  return { el: own, seg: { text: value } as LineEntry["seg"], marginEndEl: own, ...extra };
};
const object = (inFlow: boolean): LineEntry => {
  const own = el("object");
  return {
    el: own,
    seg: { text: "", atomic: { box: { inFlow } } } as unknown as LineEntry["seg"],
    marginEndEl: own,
  };
};
const JOINER = "⁠";

describe("the segment that repeats a line's end margin", () => {
  it("is the last text when only a handle's joiners and its positioned child follow it", () => {
    const words = text("mouth,");
    const line = [text("the sweet "), words, text(JOINER), object(false), text(JOINER)];
    expect(endMarginMirror(line)).toBe(words.el);
  });

  it("is none when the text itself ends the line and carries the margin", () => {
    expect(endMarginMirror([text("the sweet "), text("mouth,")])).toBeUndefined();
  });

  it("is none when an object in the flow, such as a note icon, stands between the text and the handle", () => {
    const line = [text("mouth,"), object(true), text(JOINER), object(false), text(JOINER)];
    expect(endMarginMirror(line)).toBeUndefined();
  });

  it("is none when the text closes a padded inline, whose box a margin inside would pinch", () => {
    const padded = text("foo()", { paintEndEl: el("code") });
    expect(endMarginMirror([text("use "), padded, text(JOINER)])).toBeUndefined();
  });

  it("is none when the line's end is a decorated inline's own edge", () => {
    const line = [text("mouth,"), text(JOINER, { paintEndEl: el("chip") })];
    expect(endMarginMirror(line)).toBeUndefined();
  });

  it("is none after a hyphen carrier, which holds its own margin", () => {
    const hyphen: LineEntry = { el: el("hyphen"), seg: null, marginEndEl: el("hyphen") };
    expect(endMarginMirror([text("wed"), hyphen])).toBeUndefined();
  });
});
