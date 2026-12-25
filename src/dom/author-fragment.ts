/**
 * What a range on the page holds, as the author wrote it.
 *
 * A selection over enhanced paragraphs covers justif's lines: the author's
 * whitespace has collapsed, soft hyphens are gone, and the markup is line
 * segments. A host that saves what the reader selected, as a highlight's text
 * and HTML, wants the author's own. This gives it a copy of the range's
 * contents in which every enhanced paragraph shows its own nodes.
 */

import { authorContent, authorPoint, renderedParagraph } from "./author-points.js";
import { clampTo, pairClones, restoreParagraphAttributes } from "./clipboard.js";
import { states } from "./paragraph-state.js";

/** The author's nodes that the part of `p`'s lines inside `share` renders. */
function ownPiece(share: Range): DocumentFragment {
  const start = authorPoint({ node: share.startContainer, offset: share.startOffset }, "start");
  const end = authorPoint({ node: share.endContainer, offset: share.endOffset }, "end");
  const own = share.cloneRange();
  if (start === null || end === null) return own.cloneContents();
  own.setStart(start.node, start.offset);
  own.setEnd(end.node, end.offset);
  return own.cloneContents();
}

/**
 * A copy of `range`'s contents with the author's nodes in place of justif's
 * lines. Outside enhanced paragraphs it is `range.cloneContents()`.
 */
export function authorFragment(range: Range): DocumentFragment {
  if (range.collapsed) return range.cloneContents();
  // Wholly on one paragraph's lines: the copy is that paragraph's piece alone.
  if (renderedParagraph(range.commonAncestorContainer) !== null) return ownPiece(range);
  const copy = range.cloneContents();
  const pairs = pairClones(range, copy);
  if (pairs === null) return copy;
  for (const [element, live] of pairs) {
    if (!(live instanceof HTMLElement) || !states.has(live)) continue;
    // A managed paragraph in native one-line layout shows its own nodes
    // already, and still carries what justif wrote on it.
    if (authorContent(live) !== null) element.replaceChildren(ownPiece(clampTo(range, live)));
    restoreParagraphAttributes(element, live);
  }
  return copy;
}
