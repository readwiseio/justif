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
 * Both trees hold the same characters and the same objects (an image, an
 * inline SVG) in the same order. They differ only in what layout owns: how
 * whitespace collapsed, where a soft hyphen or a zero-width space sits, the
 * word joiners and joints the lines add. A point is therefore carried across
 * by the count of the shared marks before it. Nothing is recorded per layout;
 * a lookup walks one paragraph's content.
 */

import { SCAFFOLD_EMPTY_CLASSES, SCAFFOLD_WRAPPER_CLASSES } from "./clipboard.js";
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
export function renderedParagraph(node: Node): HTMLElement | null {
  const el = node instanceof Element ? node : node.parentElement;
  const p = el?.closest("[data-justif]");
  return p instanceof HTMLElement && authorContent(p) !== null ? p : null;
}

/** Whitespace, soft hyphen, zero-width space, word joiner. */
const LAYOUT_OWNED = /[\s\u00ad\u200b\u2060]/;

/** Whitespace that parts two marks. U+FEFF is in `\s` and is not one: like
 * the word joiner it glues what it stands between. */
const PARTING = /[^\S\ufeff]/;

/** Elements that stand in the text as one thing, whatever they hold: an image
 * has no character to count, yet a range can cover it alone. */
const OBJECTS = "img,svg,math,video,canvas,iframe,object,embed";

/**
 * Walks what the two trees share, in order: each character layout does not
 * own, and each object. `visit` gets the points on either side of one, and
 * ends the walk by returning true.
 */
function eachMark(node: Node, visit: (before: DomPoint, after: DomPoint) => boolean): boolean {
  let index = 0;
  for (let child = node.firstChild; child !== null; child = child.nextSibling, index++) {
    if (child.nodeType === Node.TEXT_NODE) {
      const { data } = child as Text;
      for (let i = 0; i < data.length; i++) {
        if (LAYOUT_OWNED.test(data[i]!)) continue;
        if (visit({ node: child, offset: i }, { node: child, offset: i + 1 })) return true;
      }
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const done = (child as Element).matches(OBJECTS)
        ? visit({ node, offset: index }, { node, offset: index + 1 })
        : eachMark(child, visit);
      if (done) return true;
    }
  }
  return false;
}

/** Which neighbour a point between two touching marks stays with when the
 * other tree parts them, as a line break parts a hyphenated word: the one
 * after it, as the start of a range does, or the one before it, as an end. */
export type PointSide = "start" | "end";

interface Place {
  /** Marks before the point. */
  count: number;
  /** No parting whitespace lies between the point and the mark before it, and
   * the mark after it: joiners and soft hyphens may. */
  touchesBefore: boolean;
  touchesAfter: boolean;
}

function placeOf(root: Node, point: DomPoint): Place {
  const doc = root.ownerDocument!;
  const upTo = doc.createRange();
  upTo.setStart(root, 0);
  upTo.setEnd(point.node, point.offset);
  let count = 0;
  let last: DomPoint | null = null;
  let next: DomPoint | null = null;
  eachMark(root, (before, after) => {
    if (upTo.comparePoint(after.node, after.offset) > 0) {
      next = before;
      return true;
    }
    count++;
    last = after;
    return false;
  });
  // Between two marks there is only what layout owns. A word joiner glues what
  // it stands between; any whitespace parts it.
  const touches = (from: DomPoint, to: DomPoint): boolean => {
    const between = doc.createRange();
    between.setStart(from.node, from.offset);
    between.setEnd(to.node, to.offset);
    return !PARTING.test(between.toString());
  };
  return {
    count,
    touchesBefore: last !== null && touches(last, point),
    touchesAfter: next !== null && touches(point, next),
  };
}

/** The end of the layout-owned run after `point`, within the first text node
 * that holds whitespace of it: where a range's end rests after a space. An
 * object met first ends the search, since the point stays before it. */
function pastSpace(root: Node, point: DomPoint): DomPoint {
  if (point.node.nodeType !== Node.TEXT_NODE) return point;
  const walker = root.ownerDocument!.createTreeWalker(
    root,
    NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
  );
  walker.currentNode = point.node;
  let { offset } = point;
  for (let node: Node | null = point.node; node !== null; node = walker.nextNode()) {
    if (node.nodeType !== Node.TEXT_NODE) {
      if ((node as Element).matches(OBJECTS)) return point;
      continue;
    }
    const t = node as Text;
    let spaced = false;
    for (; offset < t.data.length && LAYOUT_OWNED.test(t.data[offset]!); offset++) {
      spaced ||= PARTING.test(t.data[offset]!);
    }
    if (spaced || offset < t.data.length) return spaced ? { node: t, offset } : point;
    offset = 0;
  }
  return point;
}

/** A point inside an object is one beside it: before it for a start, after it
 * for an end. Both trees hold the object whole, so nothing inside it is a
 * place the other tree could tell apart. */
function outOfObject(root: Node, point: DomPoint, side: PointSide): DomPoint {
  let object: Element | null = null;
  for (let n: Node | null = point.node; n !== null && n !== root; n = n.parentNode) {
    if (n.nodeType === Node.ELEMENT_NODE && (n as Element).matches(OBJECTS)) object = n as Element;
  }
  if (object === null || object.parentNode === null) return point;
  const index = Array.prototype.indexOf.call(object.parentNode!.childNodes, object) as number;
  return { node: object.parentNode!, offset: side === "end" ? index + 1 : index };
}

/** The two characters that glue what they stand between. A zero-width space
 * and a soft hyphen are layout's too, but they are places to break. */
const JOINER = /[\u2060\ufeff]/;

/** A start before a mark takes in the joiners that lead it in its own text
 * node: they are glued to it, and a range that starts there starts with them. */
function beforeJoiners(point: DomPoint): DomPoint {
  if (point.node.nodeType !== Node.TEXT_NODE) return point;
  const { data } = point.node as Text;
  let { offset } = point;
  while (offset > 0 && JOINER.test(data[offset - 1]!)) offset--;
  return { node: point.node, offset };
}

function pointAt(root: Node, place: Place, side: PointSide): DomPoint {
  // An end stays with what it follows, a start goes to what it precedes; a point touching one side only has no choice
  const afterLast =
    place.count > 0 && (side === "end" || (place.touchesBefore && !place.touchesAfter));
  const target = afterLast ? place.count : place.count + 1;
  let seen = 0;
  let found: DomPoint | null = null;
  let last: DomPoint = { node: root, offset: 0 };
  eachMark(root, (before, after) => {
    if (++seen < target) {
      last = after;
      return false;
    }
    found = afterLast ? after : before;
    return true;
  });
  if (found === null) return last;
  if (!afterLast) return beforeJoiners(found);
  return place.touchesBefore ? found : pastSpace(root, found);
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
  const beside = outOfObject(p, point, side);
  return edgeOf(p, content, beside) ?? pointAt(content, placeOf(p, beside), side);
}

/** The point on the lines that renders a point in an enhanced paragraph's
 * parked author nodes; null when `point` is in no such nodes. */
export function renderedPoint(point: DomPoint, side: PointSide = "start"): DomPoint | null {
  const p = authorParagraph(point.node);
  if (p === null) return null;
  const content = point.node.getRootNode();
  const beside = outOfObject(content, point, side);
  return edgeOf(content, p, beside) ?? pointAt(p, placeOf(content, beside), side);
}

/** The classes of the spans justif makes for layout: the ones a copy strips
 * (clipboard.ts), and the modifiers a segment or joint can carry beside its
 * own. A clone of the author's element keeps the author's classes and gains
 * at most a `justif-generated-*` one for its pseudo-elements. */
const LAYOUT_CLASSES: ReadonlySet<string> = new Set([
  ...SCAFFOLD_EMPTY_CLASSES,
  ...SCAFFOLD_WRAPPER_CLASSES,
  "justif-joint-void",
  "justif-weld-end",
  "justif-generated-weld-start",
  "justif-generated-weld-end",
]);

/** Whether justif made this element for layout: a line segment, a joint, a
 * hyphen. */
export function isLayoutElement(el: Element): boolean {
  if (el.localName !== "span" || el.classList.length === 0) return false;
  for (const name of el.classList) if (!LAYOUT_CLASSES.has(name)) return false;
  return true;
}
