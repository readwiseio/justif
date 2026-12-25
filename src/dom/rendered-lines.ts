/**
 * The lines each set paragraph was last written with, for a host that works
 * line by line.
 */

/** Per paragraph, the elements of each line of its last write. */
const writtenLines = new WeakMap<Element, readonly (readonly { el: HTMLElement }[])[]>();

export function noteWrittenLines(
  paragraph: Element,
  lines: readonly (readonly { el: HTMLElement }[])[],
): void {
  writtenLines.set(paragraph, lines);
}

/** A paragraph handed back to the browser: its lines are gone, and nothing
 * should keep their elements alive. */
export function forgetWrittenLines(paragraph: Element): void {
  writtenLines.delete(paragraph);
}

/**
 * The lines a set paragraph is on the page with, top to bottom: for each, its
 * elements in order (line segments, and the hyphen that ends a hyphenated
 * line). A blank line a hard break leaves is not listed. Null for a paragraph
 * that is not set. The lists are read from the last write, with no layout
 * read: a host that needs each line asks here, and does not infer lines from
 * boxes, which a subscript or a tall inline misleads.
 */
export function renderedLines(paragraph: Element): HTMLElement[][] | null {
  const lines = writtenLines.get(paragraph)?.filter((line) => line.length > 0);
  if (lines === undefined || lines.length === 0) return null;
  return lines.map((line) => line.map((entry) => entry.el));
}
