/**
 * Line ends that survive a change to a paragraph's markup. A host that wraps
 * words in an element (a highlight) has not changed the text, and a reader
 * expects the lines to stay where they are. The ends are kept as places in
 * the text, which the new item stream can be asked for again.
 */
import { INF_PENALTY } from "./badness.js";
import { type Item, ItemType, type Line, type ParagraphItems } from "./types.js";

/**
 * Where a line ended: after `chars` characters of the part's text, with
 * `objectsBefore` of the objects that stand between those characters and the
 * next ahead of the break and `objectsAfter` behind it; at a word space or at
 * another break; on a hyphen or not. `ratio` is the adjustment ratio the line
 * was set at.
 */
export interface LineEnd {
  readonly chars: number;
  readonly objectsBefore: number;
  readonly objectsAfter: number;
  readonly space: boolean;
  readonly hyphenated: boolean;
  readonly ratio: number;
}

/** Where one part's lines ended. The last line's end is the part's, and is not listed. */
export interface LineEnds {
  readonly text: string;
  readonly ends: readonly LineEnd[];
  /** The ending threshold the part's last line was set under. */
  readonly endingMinWidth?: number;
}

/** A box's text as a reader counts it: a host's markup may bring word joiners
 * and zero-width no-break spaces with it, which are no text of the paragraph's. */
const textOf = (it: Item): string =>
  it.type === ItemType.Box ? it.text.replace(/[\u2060\ufeff]/g, "") : "";
const isText = (it: Item): boolean => textOf(it).length > 0;
/** An inline object: a box that draws no text and takes room on the line. A
 * box of joiners alone and an object with no width (one out of flow, or not
 * displayed) are neither text nor an object, and no gap counts them: a host's
 * handle is both, a joiner around an absolutely positioned element. */
const isObject = (it: Item): boolean =>
  it.type === ItemType.Box && it.text.length === 0 && it.width > 0;

/** A part's breaks as a patch leaves them: cheap to keep, and enough to say
 * where its lines ended if an edit asks. */
export interface PartBreaks {
  readonly breakpoints: readonly number[];
  readonly hyphenated: readonly boolean[];
  readonly ratios: readonly number[];
  readonly endingMinWidth?: number;
}

/** The line ends of a part broken at `breaks`. */
export function lineEndsOf(para: ParagraphItems, breaks: PartBreaks): LineEnds {
  const { items } = para;
  const ends: LineEnd[] = [];
  let text = "";
  let objects = 0;
  let next = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i]!;
    if (next < breaks.breakpoints.length - 1 && breaks.breakpoints[next] === i) {
      let objectsAfter = 0;
      for (let j = i + 1; j < items.length && !isText(items[j]!); j++) {
        if (isObject(items[j]!)) objectsAfter++;
      }
      ends.push({
        chars: text.length,
        objectsBefore: objects,
        objectsAfter,
        space: it.type === ItemType.Glue,
        hyphenated: breaks.hyphenated[next] === true,
        ratio: breaks.ratios[next] ?? 0,
      });
      next++;
    }
    if (isText(it)) {
      text += textOf(it);
      objects = 0;
    } else if (isObject(it)) objects++;
  }
  return { text, ends, endingMinWidth: breaks.endingMinWidth };
}

/** A place the gap after some text may break at, and the objects ahead of it there. */
interface Candidate {
  readonly at: number;
  readonly space: boolean;
  readonly hyphen: boolean;
  readonly objectsBefore: number;
}

/**
 * Which of a gap's breaks, past `after`, is the kept end. With the objects
 * the gap had, it is the one with as many ahead of it, of the kind it was if
 * there is one. With others (the edit put an object there, or took one away)
 * it is the break of its kind that keeps what stood on the line's side of it:
 * the last when nothing followed the break, the first when nothing preceded it.
 */
function chosen(all: readonly Candidate[], objects: number, end: LineEnd, after: number): number {
  // a hyphenated end is a break that draws a hyphen, and no other is
  const candidates = all.filter(
    (candidate) => candidate.at > after && candidate.hyphen === end.hyphenated,
  );
  if (objects === end.objectsBefore + end.objectsAfter) {
    const there = candidates.filter((candidate) => candidate.objectsBefore === end.objectsBefore);
    return (there.find((candidate) => candidate.space === end.space) ?? there[0])?.at ?? -1;
  }
  const kind = candidates.filter((candidate) => candidate.space === end.space);
  if (end.objectsAfter === 0) return kind[kind.length - 1]?.at ?? -1;
  if (end.objectsBefore === 0) return kind[0]?.at ?? -1;
  return -1;
}

/**
 * The breakpoints that end this part's lines where `kept` says they ended, or
 * null when its text is another, or when a line end is no longer a place the
 * part may break at.
 */
export function keptBreakpoints(para: ParagraphItems, kept: LineEnds): number[] | null {
  const { items } = para;
  const last = items.length - 1;
  const breakpoints: number[] = [];
  let text = "";
  let end = 0;
  let candidates: Candidate[] = [];
  let objects = 0;
  /** The ends that fall in the gap just read: a line of objects alone has one at each side of it. */
  const closeGap = (): boolean => {
    let after = -1;
    for (let wanted = kept.ends[end]; wanted?.chars === text.length; wanted = kept.ends[++end]) {
      after = chosen(candidates, objects, wanted, after);
      if (after === -1) return false;
      breakpoints.push(after);
    }
    candidates = [];
    objects = 0;
    return true;
  };
  for (let i = 0; i < last; i++) {
    const it = items[i]!;
    if (isText(it)) {
      if (!closeGap()) return null;
      text += textOf(it);
    } else if (isObject(it)) {
      objects++;
    } else if (it.type === ItemType.Penalty) {
      // What may be broken at is the breaker's rule (`attempt` in breaker.ts):
      // change one, change both.
      if (it.penalty < INF_PENALTY) {
        candidates.push({ at: i, space: false, hyphen: it.width > 0, objectsBefore: objects });
      }
    } else if (it.type === ItemType.Glue && items[i - 1]?.type === ItemType.Box) {
      candidates.push({ at: i, space: true, hyphen: false, objectsBefore: objects });
    }
  }
  if (!closeGap() || end !== kept.ends.length || text !== kept.text) return null;
  breakpoints.push(last);
  return breakpoints;
}

/** How much looser a kept line may be than it was before the edit: what an
 * element's own kerning and style take off a line, not an object's width. */
const KEPT_LINE_SLACK = 0.25;

/**
 * Whether the lines an edit kept are still lines to set: every one fits, and
 * none but the last is looser than it was before the edit, unless it is
 * still within what the breaker leaves a line (`tolerableRatio`). An edit
 * that took width off a line, such as an icon removed, fails this, and the
 * lines are chosen again.
 */
export function areKeptLinesGood(
  lines: readonly Line[],
  kept: LineEnds,
  tolerableRatio: number,
): boolean {
  return lines.every(
    (line, index) =>
      line.overfull !== true &&
      (index === lines.length - 1 ||
        line.ratio <= Math.max(tolerableRatio, (kept.ends[index]?.ratio ?? 0) + KEPT_LINE_SLACK)),
  );
}
