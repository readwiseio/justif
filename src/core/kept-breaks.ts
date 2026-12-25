/**
 * Line ends that survive a change to a paragraph's markup. A host that wraps
 * words in an element (a highlight) has not changed the text, and a reader
 * expects the lines to stay where they are. The ends are kept as counts of
 * text characters, which the new item stream can be asked for again.
 */
import { INF_PENALTY } from "./badness.js";
import { type BreakResult, ItemType, type Line, type ParagraphItems } from "./types.js";

/** Where one part's lines ended: after how many characters of its text, and
 * whether on a hyphen. The last line's end is the part's, and is not listed. */
export interface LineEnds {
  readonly text: string;
  readonly ends: readonly { readonly chars: number; readonly hyphenated: boolean }[];
}

/** The line ends of a part as it was just broken. */
export function lineEndsOf(
  para: ParagraphItems,
  result: BreakResult,
  lines: readonly Line[],
): LineEnds {
  const { items } = para;
  const ends: { chars: number; hyphenated: boolean }[] = [];
  let text = "";
  let next = 0;
  for (let i = 0; i < items.length; i++) {
    if (next < result.breakpoints.length - 1 && result.breakpoints[next] === i) {
      ends.push({ chars: text.length, hyphenated: lines[next]?.hyphenated === true });
      next++;
    }
    const it = items[i]!;
    if (it.type === ItemType.Box) text += it.text;
  }
  return { text, ends };
}

/**
 * The breakpoints that end this part's lines where `kept` says they ended, or
 * null when its text is another, or when a line end is no longer a place the
 * part may break at.
 */
export function keptBreakpoints(para: ParagraphItems, kept: LineEnds): number[] | null {
  const { items } = para;
  const breakpoints: number[] = [];
  let chars = 0;
  let text = "";
  let end = 0;
  /** The first legal break at the pending line end, or -1. */
  let found = -1;
  const take = (): boolean => {
    if (found === -1) return false;
    breakpoints.push(found);
    found = -1;
    end++;
    return true;
  };
  for (let i = 0; i < items.length - 1; i++) {
    const it = items[i]!;
    const wanted = kept.ends[end];
    if (it.type === ItemType.Box) {
      if (it.text.length === 0) continue;
      // text follows the wanted end: the break has to be among what came before it
      if (wanted !== undefined && chars === wanted.chars && !take()) return null;
      chars += it.text.length;
      text += it.text;
      continue;
    }
    if (wanted === undefined || chars !== wanted.chars || found !== -1) continue;
    // What may be broken at is the breaker's rule (`attempt` in breaker.ts):
    // change one, change both.
    if (it.type === ItemType.Penalty) {
      // a hyphenated end is a penalty that draws a hyphen; any other is the first break offered
      if (it.penalty < INF_PENALTY && it.width > 0 === wanted.hyphenated) found = i;
    } else if (!wanted.hyphenated && items[i - 1]?.type === ItemType.Box) {
      found = i;
    }
  }
  if (end !== kept.ends.length || text !== kept.text) return null;
  breakpoints.push(items.length - 1);
  return breakpoints;
}
