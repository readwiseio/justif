/**
 * Where a point in an enhanced paragraph sits in the author's own nodes, and
 * back.
 *
 * An enhanced paragraph shows justif's lines. The nodes the author wrote are
 * parked in a fragment until the paragraph is restored, and they are the ones
 * a host addresses content by: a saved reading position, a link target, a
 * highlight. So a host reads the parked nodes, and asks here for the rendered
 * point when it needs geometry, or for the author's point when it has a tap
 * or a selection on the lines. The parked nodes are read-only while the
 * paragraph is enhanced: nothing re-reads them, so an edit there is not shown.
 *
 * Both trees hold the same characters in the same order. They differ only in
 * what layout owns: how whitespace collapsed, where a soft hyphen or a
 * zero-width space sits, the word joiners and joints the lines add. A point
 * is therefore carried across by the count of the other characters before it.
 * Nothing is recorded per layout; a lookup walks one paragraph's text.
 */

import { authorParagraphs, states } from "./paragraph-state.js";

export interface DomPoint {
  node: Node;
  offset: number;
}

/** The author's own nodes of an enhanced paragraph, or null while the
 * paragraph renders them itself. */
export function authorContent(paragraph: Element): DocumentFragment | null {
  const state = paragraph instanceof HTMLElement ? states.get(paragraph) : undefined;
  return state?.enhanced === true ? state.original : null;
}

/** The enhanced paragraph whose parked author nodes hold `node`. */
export function authorParagraph(node: Node): HTMLElement | null {
  const root = node.getRootNode();
  const p = authorParagraphs.get(root);
  return p !== undefined && authorContent(p) === root ? p : null;
}

/** The enhanced paragraph whose rendered lines hold `node`. */
function renderedParagraph(node: Node): HTMLElement | null {
  const el = node instanceof Element ? node : node.parentElement;
  const p = el?.closest("[data-justif]");
  return p instanceof HTMLElement && authorContent(p) !== null ? p : null;
}

/** Whitespace, soft hyphen, zero-width space, word joiner. */
const LAYOUT_OWNED = /[\s\u00ad\u200b\u2060]/;

/** Which neighbour a point between two touching characters stays with when
 * the other tree parts them, as a line break parts a hyphenated word: the one
 * after it, as the start of a range does, or the one before it, as an end. */
export type PointSide = "start" | "end";

interface Place {
  /** Characters layout does not own before the point. */
  count: number;
  /** The point touches the character before it, and the one after it. */
  touchesBefore: boolean;
  touchesAfter: boolean;
}

function placeOf(root: Node, point: DomPoint): Place {
  const doc = root.ownerDocument!;
  const before = doc.createRange();
  before.setStart(root, 0);
  before.setEnd(point.node, point.offset);
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const place: Place = { count: 0, touchesBefore: false, touchesAfter: false };
  for (let t = walker.nextNode() as Text | null; t !== null; t = walker.nextNode() as Text | null) {
    const end =
      t === point.node
        ? point.offset
        : before.comparePoint(t, t.data.length) === 0
          ? t.data.length
          : 0;
    for (let i = 0; i < end; i++) {
      place.touchesBefore = !LAYOUT_OWNED.test(t.data[i]!);
      if (place.touchesBefore) place.count++;
    }
    if (end < t.data.length) {
      place.touchesAfter = !LAYOUT_OWNED.test(t.data[end]!);
      break;
    }
  }
  return place;
}

/** The end of the layout-owned run after `point`, within the first text node
 * that holds whitespace of it: where a range's end rests after a space. */
function pastSpace(walker: TreeWalker, point: DomPoint): DomPoint {
  let { offset } = point;
  for (let t = point.node as Text | null; t !== null; t = walker.nextNode() as Text | null) {
    let spaced = false;
    for (; offset < t.data.length && LAYOUT_OWNED.test(t.data[offset]!); offset++) {
      spaced ||= /\s/.test(t.data[offset]!);
    }
    if (spaced || offset < t.data.length) return spaced ? { node: t, offset } : point;
    offset = 0;
  }
  return point;
}

function pointAt(root: Node, place: Place, side: PointSide): DomPoint {
  // An end stays with what it follows, a start goes to what it precedes; a point touching one side only has no choice
  const afterLast =
    place.count > 0 && (side === "end" || (place.touchesBefore && !place.touchesAfter));
  const target = afterLast ? place.count : place.count + 1;
  const walker = root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let seen = 0;
  let last: DomPoint = { node: root, offset: 0 };
  for (let t = walker.nextNode() as Text | null; t !== null; t = walker.nextNode() as Text | null) {
    for (let i = 0; i < t.data.length; i++) {
      if (LAYOUT_OWNED.test(t.data[i]!)) continue;
      if (++seen < target) {
        last = { node: t, offset: i + 1 };
        continue;
      }
      if (!afterLast) return { node: t, offset: i };
      const after = { node: t, offset: i + 1 };
      return place.touchesBefore ? after : pastSpace(walker, after);
    }
  }
  return last;
}

/** A paragraph's own start and end are its content's in either tree, and
 * stay element points: neither is a place in the text. */
function edgeOf(from: Node, to: Node, point: DomPoint): DomPoint | null {
  if (point.node !== from) return null;
  if (point.offset === 0) return { node: to, offset: 0 };
  return point.offset >= from.childNodes.length ? { node: to, offset: to.childNodes.length } : null;
}

/** The point in the author's nodes that a point on an enhanced paragraph's
 * lines renders; null when `point` is on no such lines. */
export function authorPoint(point: DomPoint, side: PointSide = "start"): DomPoint | null {
  const p = renderedParagraph(point.node);
  const content = p === null ? null : authorContent(p);
  if (p === null || content === null) return null;
  return edgeOf(p, content, point) ?? pointAt(content, placeOf(p, point), side);
}

/** The point on the lines that renders a point in an enhanced paragraph's
 * parked author nodes; null when `point` is in no such nodes. */
export function renderedPoint(point: DomPoint, side: PointSide = "start"): DomPoint | null {
  const p = authorParagraph(point.node);
  if (p === null) return null;
  const content = point.node.getRootNode();
  return edgeOf(content, p, point) ?? pointAt(p, placeOf(content, point), side);
}

/** The classes of the spans justif makes for layout. A clone of the author's
 * element keeps the author's classes and gains at most a `justif-generated-*`
 * one for its pseudo-elements. */
const LAYOUT_CLASSES = new Set([
  "justif-seg",
  "justif-joint",
  "justif-joint-void",
  "justif-break",
  "justif-soft-break",
  "justif-hyphen",
  "justif-hanging-end",
  "justif-weld-end",
  "justif-float-source",
  "justif-float-fragment",
  "justif-generated-weld-start",
  "justif-generated-weld-end",
  "justif-generated-outer-weld",
]);

/** Whether justif made this element for layout: a line segment, a joint, a
 * hyphen. */
export function isLayoutElement(el: Element): boolean {
  if (el.localName !== "span" || el.classList.length === 0) return false;
  for (const name of el.classList) if (!LAYOUT_CLASSES.has(name)) return false;
  return true;
}
