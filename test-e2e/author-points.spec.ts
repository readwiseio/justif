import { expect, test } from "@playwright/test";
import { enhance, openFixture } from "./helpers/fixture.js";

/**
 * A host addresses content by the author's nodes, which an enhanced paragraph
 * parks: a point has to cross between those nodes and the lines both ways.
 */

test.beforeEach(async ({ page }) => {
  await openFixture(page);
  await enhance(page, { hyphenate: true });
});

test("every character of the author's text is found on the lines, and leads back", async ({
  page,
}) => {
  const result = await page.evaluate(() => {
    const { authorContent, authorPoint, renderedPoint } = window.__justif;
    const failures: string[] = [];
    let characters = 0;
    for (const p of document.querySelectorAll("#host p")) {
      const content = authorContent(p)!;
      const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
      for (let t = walker.nextNode() as Text | null; t; t = walker.nextNode() as Text | null) {
        for (let i = 0; i < t.data.length; i++) {
          if (/\s/.test(t.data[i]!)) continue;
          characters++;
          const rendered = renderedPoint({ node: t, offset: i });
          const shown = rendered === null ? null : (rendered.node as Text).data[rendered.offset];
          const back = rendered === null ? null : authorPoint(rendered);
          if (shown !== t.data[i] || back?.node !== t || back.offset !== i) {
            failures.push(`${p.id} "${t.data.slice(i, i + 12)}" shows ${shown}`);
          }
        }
      }
    }
    return { characters, failures: failures.slice(0, 5) };
  });
  expect(result.characters).toBeGreaterThan(500);
  expect(result.failures).toEqual([]);
});

test("a range over an author's element covers the same words on the lines", async ({ page }) => {
  const texts = await page.evaluate(() => {
    const { authorContent, renderedPoint } = window.__justif;
    const words = (text: string) => text.replace(/[\s⁠]+/g, " ").trim();
    const content = authorContent(document.getElementById("p2")!)!;
    return Array.from(content.querySelectorAll("em, a"), (el) => {
      const start = renderedPoint({ node: el, offset: 0 })!;
      const end = renderedPoint({ node: el, offset: el.childNodes.length }, "end")!;
      const range = document.createRange();
      range.setStart(start.node, start.offset);
      range.setEnd(end.node, end.offset);
      return { author: words(el.textContent!), rendered: words(range.toString()) };
    });
  });
  expect(texts).toHaveLength(3);
  for (const { author, rendered } of texts) expect(rendered).toBe(author);
});

test("a point inside a word hyphenated over two lines stays with the side asked for", async ({
  page,
}) => {
  await page.evaluate(() => (document.getElementById("host")!.style.width = "180px"));
  await enhance(page, { hyphenate: true });
  const result = await page.evaluate(() => {
    const { authorPoint, renderedPoint } = window.__justif;
    const p = document.getElementById("p1")!;
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    walker.currentNode = p.querySelector(".justif-hyphen")!;
    const firstHalf = walker.previousNode() as Text;
    const topOf = (point: { node: Node }) => point.node.parentElement!.getBoundingClientRect().top;
    const inWord = authorPoint({ node: firstHalf, offset: firstHalf.data.length })!;
    const start = renderedPoint(inWord, "start")!;
    const end = renderedPoint(inWord, "end")!;
    return { end: end.node === firstHalf, startIsOnTheNextLine: topOf(start) > topOf(end) };
  });
  expect(result).toEqual({ end: true, startIsOnTheNextLine: true });
});

test("the end of a range after a space inside an author's element stays inside it", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const j = window.__justif;
    j.controller?.destroy();
    const p = document.getElementById("p2")!;
    const em = p.querySelector("em")!;
    em.lastChild!.textContent += " ";
    em.nextSibling!.textContent = em.nextSibling!.textContent!.trimStart();
    const spaced = em.lastChild as Text;
    j.controller = j.justify([p], {});
    await j.controller.ready;
    const author = { node: spaced, offset: spaced.data.length };
    const rendered = j.renderedPoint(author, "end")!;
    const back = j.authorPoint(rendered, "end")!;
    const before = document.createRange();
    before.setStart(p, 0);
    before.setEnd(rendered.node, rendered.offset);
    return {
      afterTheSpace: /princess's golden\s+ball\s$/.test(before.toString().replace(/\u2060/g, "")),
      back: back.node === spaced && back.offset === spaced.data.length,
    };
  });
  expect(result).toEqual({ afterTheSpace: true, back: true });
});

test("a range over an inline object alone covers the object on the lines, and leads back", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const j = window.__justif;
    j.controller?.destroy();
    const p = document.getElementById("p1")!;
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("width", "14");
    icon.setAttribute("height", "10");
    const text = p.firstChild as Text;
    p.insertBefore(icon, text.splitText(text.data.indexOf("there")));
    const at = Array.prototype.indexOf.call(p.childNodes, icon) as number;
    j.controller = j.justify([p], {});
    await j.controller.ready;
    const content = j.authorContent(p)!;
    const start = j.renderedPoint({ node: content, offset: at }, "start")!;
    const end = j.renderedPoint({ node: content, offset: at + 1 }, "end")!;
    const rendered = document.createRange();
    rendered.setStart(start.node, start.offset);
    rendered.setEnd(end.node, end.offset);
    const covered = rendered.cloneContents();
    const backStart = j.authorPoint(start, "start")!;
    const backEnd = j.authorPoint(end, "end")!;
    return {
      enhanced: p.hasAttribute("data-justif"),
      objects: covered.querySelectorAll("svg").length,
      text: covered.textContent!.replace(/[\s\u2060]/g, ""),
      back:
        backStart.node === content &&
        backStart.offset === at &&
        backEnd.node === content &&
        backEnd.offset === at + 1,
    };
  });
  expect(result).toEqual({ enhanced: true, objects: 1, text: "", back: true });
});

test("the end of a range before an object glued to a word stays before the object", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const j = window.__justif;
    j.controller?.destroy();
    const p = document.getElementById("p1")!;
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("width", "14");
    icon.setAttribute("height", "10");
    const label = document.createElementNS("http://www.w3.org/2000/svg", "text");
    label.textContent = "Fig";
    icon.append(label);
    const text = p.firstChild as Text;
    // straight after a word, with no space between
    p.insertBefore(icon, text.splitText(text.data.indexOf(" there")));
    j.controller = j.justify([p], {});
    await j.controller.ready;
    const clone = p.querySelector("svg")!;
    const at = Array.prototype.indexOf.call(clone.parentNode!.childNodes, clone) as number;
    const beforeTheObject = j.authorPoint({ node: clone.parentNode!, offset: at }, "end")!;
    const content = j.authorContent(p)!;
    const upTo = document.createRange();
    upTo.setStart(content, 0);
    upTo.setEnd(beforeTheObject.node, beforeTheObject.offset);
    const copy = upTo.cloneContents();
    const insideTheObject = j.authorPoint(
      { node: clone.querySelector("text")!.firstChild!, offset: 1 },
      "end",
    )!;
    const through = document.createRange();
    through.setStart(content, 0);
    through.setEnd(insideTheObject.node, insideTheObject.offset);
    return {
      objectsBefore: copy.querySelectorAll("svg").length,
      endsOnTheWord: /\S$/.test(copy.textContent!),
      objectsWhenTheEndIsInside: through.cloneContents().querySelectorAll("svg").length,
    };
  });
  expect(result).toEqual({ objectsBefore: 0, endsOnTheWord: true, objectsWhenTheEndIsInside: 1 });
});

test("a range over a marker that opens with zero-width no-break spaces stays inside the marker", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const j = window.__justif;
    j.controller?.destroy();
    const p = document.getElementById("p1")!;
    const marker = document.createElement("sup");
    // glued to the word before it, as a host marks a footnote reference
    marker.textContent = "\ufeff\ufeff[9]";
    const text = p.firstChild as Text;
    p.insertBefore(marker, text.splitText(text.data.indexOf(" there")));
    j.controller = j.justify([p], {});
    await j.controller.ready;
    const own = j.authorContent(p)!.querySelector("sup")!.firstChild as Text;
    const start = j.renderedPoint({ node: own, offset: 0 }, "start")!;
    const end = j.renderedPoint({ node: own, offset: own.data.length }, "end")!;
    const onTheLines = document.createRange();
    onTheLines.setStart(start.node, start.offset);
    onTheLines.setEnd(end.node, end.offset);
    const backStart = j.authorPoint(start, "start")!;
    const backEnd = j.authorPoint(end, "end")!;
    return {
      enhanced: p.hasAttribute("data-justif"),
      shown: onTheLines.toString().replace(/[\ufeff\u2060]/g, ""),
      startsInTheMarker: backStart.node === own && backStart.offset === 0,
      endsInTheMarker: backEnd.node === own && backEnd.offset === own.data.length,
    };
  });
  expect(result).toEqual({
    enhanced: true,
    shown: "[9]",
    startsInTheMarker: true,
    endsInTheMarker: true,
  });
});

test("a start before a word that opens with a zero-width space stays after the space", async ({
  page,
}) => {
  const offset = await page.evaluate(async () => {
    const j = window.__justif;
    j.controller?.destroy();
    const p = document.getElementById("p1")!;
    const link = document.createElement("a");
    link.textContent = "\u200bNeural networks";
    const text = p.firstChild as Text;
    p.insertBefore(link, text.splitText(text.data.indexOf(" there") + 1));
    p.insertBefore(document.createTextNode(" "), link.nextSibling);
    j.controller = j.justify([p], {});
    await j.controller.ready;
    const own = j.authorContent(p)!.querySelector("a")!.firstChild as Text;
    const onTheLines = j.renderedPoint({ node: own, offset: 1 }, "start")!;
    const back = j.authorPoint(onTheLines, "start")!;
    return back.node === own ? back.offset : -1;
  });
  expect(offset).toBe(1);
});

test("authorFragment takes justif's own styling off a one-line paragraph too", async ({ page }) => {
  const html = await page.evaluate(async () => {
    const j = window.__justif;
    j.controller?.destroy();
    const host = document.getElementById("host")!;
    const short = document.createElement("p");
    short.id = "short";
    short.textContent = "\u201cYes,\u201d he said.";
    host.append(short);
    j.controller = j.justify(host.querySelectorAll("p"), { protrusion: j.hangingPunctuation });
    await j.controller.ready;
    const range = document.createRange();
    range.setStart(document.getElementById("p2")!, 0);
    range.setEnd(short, short.childNodes.length);
    const holder = document.createElement("div");
    holder.append(j.authorFragment(range));
    const copy = holder.querySelector("#short")!;
    return { native: !short.hasAttribute("data-justif"), style: copy.getAttribute("style") };
  });
  expect(html).toEqual({ native: true, style: null });
});

test("a paragraph's own start and end stay its start and end", async ({ page }) => {
  const result = await page.evaluate(() => {
    const { authorContent, authorPoint, renderedPoint } = window.__justif;
    const p = document.getElementById("p2")!;
    const content = authorContent(p)!;
    const start = authorPoint({ node: p, offset: 0 })!;
    const end = authorPoint({ node: p, offset: p.childNodes.length })!;
    const back = renderedPoint({ node: content, offset: content.childNodes.length })!;
    return {
      start: start.node === content && start.offset === 0,
      end: end.node === content && end.offset === content.childNodes.length,
      back: back.node === p && back.offset === p.childNodes.length,
    };
  });
  expect(result).toEqual({ start: true, end: true, back: true });
});

test("the author's nodes are reachable only while the paragraph is enhanced", async ({ page }) => {
  const result = await page.evaluate(() => {
    const { authorContent, authorParagraph, authorPoint, renderedPoint, controller } =
      window.__justif;
    const p = document.getElementById("p1")!;
    const content = authorContent(p)!;
    const text = content.firstChild!;
    const seg = p.querySelector(".justif-seg")!;
    const enhanced = {
      paragraph: authorParagraph(text) === p,
      onLines: authorPoint({ node: seg.firstChild!, offset: 0 })?.node === text,
    };
    controller!.destroy();
    return {
      enhanced,
      restored: {
        content: authorContent(p),
        paragraph: authorParagraph(text),
        fragment: authorParagraph(content),
        author: authorPoint({ node: text, offset: 0 }),
        rendered: renderedPoint({ node: text, offset: 0 }),
      },
    };
  });
  expect(result.enhanced).toEqual({ paragraph: true, onLines: true });
  expect(result.restored).toEqual({
    content: null,
    paragraph: null,
    fragment: null,
    author: null,
    rendered: null,
  });
});

test("justif's own spans are told apart from clones of the author's elements", async ({ page }) => {
  const result = await page.evaluate(() => {
    const { isLayoutElement } = window.__justif;
    const p = document.getElementById("p2")!;
    const names = (elements: Iterable<Element>) =>
      Array.from(new Set(Array.from(elements, (el) => el.localName + "." + el.className))).sort();
    const all = Array.from(p.querySelectorAll("*"));
    return {
      layout: names(all.filter(isLayoutElement)).every((name) => name.startsWith("span.justif-")),
      authors: names(all.filter((el) => !isLayoutElement(el))).map((name) => name.split(".")[0]),
    };
  });
  expect(result.layout).toBe(true);
  expect(new Set(result.authors)).toEqual(new Set(["em", "a"]));
});

test("a selection's content comes back as the author wrote it", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const j = window.__justif;
    j.controller?.destroy();
    const [p1, p2] = [document.getElementById("p1")!, document.getElementById("p2")!];
    (p1.firstChild as Text).data = (p1.firstChild as Text).data.replace("wishing", "wish\u00ading");
    // the same range on the author's own markup, before any line is set
    const authored = document.createRange();
    authored.setStart(p1.firstChild!, 3);
    authored.setEnd(p2.querySelector("a")!.firstChild!, 6);
    const expected = { text: authored.toString(), html: "" };
    const holder = document.createElement("div");
    holder.append(authored.cloneContents());
    expected.html = holder.innerHTML;
    const inOne = document.createRange();
    inOne.setStart(p1.firstChild!, 3);
    inOne.setEnd(p1.firstChild!, 160);
    const expectedInOne = inOne.toString();

    j.controller = j.justify([p1, p2], { hyphenate: j.hyphenateEnUS });
    await j.controller.ready;
    const onLines = (node: Node, offset: number, side: "start" | "end") =>
      j.renderedPoint({ node, offset }, side)!;
    const content1 = j.authorContent(p1)!;
    const content2 = j.authorContent(p2)!;
    const selected = (from: [Node, number], to: [Node, number]) => {
      const range = document.createRange();
      const start = onLines(from[0], from[1], "start");
      const end = onLines(to[0], to[1], "end");
      range.setStart(start.node, start.offset);
      range.setEnd(end.node, end.offset);
      const out = document.createElement("div");
      out.append(j.authorFragment(range));
      return out;
    };
    const across = selected(
      [content1.firstChild!, 3],
      [content2.querySelector("a")!.firstChild!, 6],
    );
    const one = selected([content1.firstChild!, 3], [content1.firstChild!, 160]);
    return {
      acrossText: across.textContent === expected.text,
      acrossHtml: across.innerHTML === expected.html,
      justifLeft: across.querySelectorAll("[class*=justif-], [data-justif]").length,
      inOne: one.textContent === expectedInOne,
      softHyphenKept: one.textContent!.includes("wish\u00ading"),
    };
  });
  expect(result).toEqual({
    acrossText: true,
    acrossHtml: true,
    justifLeft: 0,
    inOne: true,
    softHyphenKept: true,
  });
});
