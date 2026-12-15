import { PROBE_HOST_CSS } from "./measure.js";

const drawsLine = new WeakMap<Document, boolean>();

/** Whether this engine gives a non-inline `<br>` that starts a line the empty line a plain one gets. */
export function nonInlineBreakStartsALine(doc: Document): boolean {
  const known = drawsLine.get(doc);
  if (known !== undefined) return known;
  if (doc.body === null) return false;
  const host = doc.createElement("div");
  host.style.cssText = PROBE_HOST_CSS;
  const twoBreaks = (display: string): HTMLDivElement => {
    const lines = doc.createElement("div");
    lines.style.cssText = "font:10px/10px monospace";
    const breaks = [doc.createElement("br"), doc.createElement("br")];
    for (const br of breaks) br.style.display = display;
    lines.append("x", ...breaks, "x");
    host.append(lines);
    return lines;
  };
  const nonInline = twoBreaks("block");
  const plain = twoBreaks("inline");
  doc.body.append(host);
  try {
    const result =
      Math.abs(nonInline.getBoundingClientRect().height - plain.getBoundingClientRect().height) < 1;
    drawsLine.set(doc, result);
    return result;
  } finally {
    host.remove();
  }
}
