import { expect, test } from "@playwright/test";
import { enhance, openFixture } from "./helpers/fixture.js";

/**
 * A host edits an enhanced paragraph's author nodes, which are parked off the
 * page: `rereadContent()` is what shows the edit on the lines.
 */

test.beforeEach(async ({ page }) => {
  await openFixture(page);
});

test("an element wrapped around parked text is on the lines after a re-read", async ({ page }) => {
  // the author's nodes are the same objects once parked, so a reference taken before reaches them
  await page.evaluate(() => {
    (window as unknown as { emphasis: Element }).emphasis = document.querySelector("#p2 em")!;
  });
  await enhance(page, { hyphenate: true });
  const result = await page.evaluate(() => {
    const { emphasis } = window as unknown as { emphasis: Element };
    const words = (el: Element) => el.textContent!.replace(/[\s⁠]+/g, " ").trim();
    const p2 = document.getElementById("p2")!;
    const mark = document.createElement("mark");
    mark.append(...emphasis.childNodes);
    emphasis.append(mark);
    const beforeReread = p2.querySelectorAll("mark").length;
    const reread = window.__justif.controller!.rereadContent([p2]);
    const marks = Array.from(p2.querySelectorAll("em mark"));
    const stillEnhanced = p2.hasAttribute("data-justif") && marks.length > 0;
    const shown = marks.map(words).join(" ");
    window.__justif.controller!.destroy();
    return {
      beforeReread,
      reread: reread.length === 1 && reread[0] === p2,
      stillEnhanced,
      shown,
      author: words(emphasis),
      restored: p2.querySelector("em > mark") === mark && p2.querySelectorAll("mark").length === 1,
    };
  });
  expect(result.beforeReread).toBe(0);
  expect(result.reread).toBe(true);
  expect(result.stillEnhanced).toBe(true);
  expect(result.shown).toBe(result.author);
  expect(result.restored).toBe(true);
});

test("a re-read leaves the paragraphs it was not given exactly as they were", async ({ page }) => {
  await enhance(page, { hyphenate: true });
  const kept = await page.evaluate(() => {
    const line = document.querySelector("#p1 .justif-seg")!;
    window.__justif.controller!.rereadContent([document.getElementById("p2")!]);
    return line.isConnected;
  });
  expect(kept).toBe(true);
});

test("text edited in the parked nodes is set on the lines, and a release keeps it", async ({
  page,
}) => {
  await page.evaluate(() => {
    (window as unknown as { first: Text }).first = document.getElementById("p1")!
      .firstChild as Text;
  });
  await enhance(page, { hyphenate: true });
  const result = await page.evaluate(() => {
    const { first } = window as unknown as { first: Text };
    const p1 = document.getElementById("p1")!;
    first.data = `Rewritten. ${first.data}`;
    const stale = p1.textContent!.includes("Rewritten.");
    window.__justif.controller!.rereadContent([p1]);
    const shown = p1.textContent!.includes("Rewritten.") && p1.hasAttribute("data-justif");
    window.__justif.controller!.destroy();
    return { stale, shown, restored: p1.firstChild === first };
  });
  expect(result).toEqual({ stale: false, shown: true, restored: true });
});

test("a one-line paragraph edited in the page keeps the edit when a narrower column sets it", async ({
  page,
}) => {
  const marks = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const p = document.createElement("p");
    p.textContent = "A short line here.";
    host.append(p);
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify([p], {});
    await j.controller.ready;
    const text = p.firstChild as Text;
    const mark = document.createElement("mark");
    const word = text.splitText(2);
    word.splitText(5);
    word.replaceWith(mark);
    mark.append(word);
    const wasNative = !p.hasAttribute("data-justif");
    j.controller.rereadContent([p]);
    host.style.width = "70px";
    j.controller.refresh();
    return {
      wasNative,
      enhanced: p.hasAttribute("data-justif"),
      marks: p.querySelectorAll("mark").length,
    };
  });
  expect(marks.wasNative).toBe(true);
  expect(marks.enhanced).toBe(true);
  expect(marks.marks).toBeGreaterThan(0);
});

test("a paragraph released by unjustify() stays released", async ({ page }) => {
  await enhance(page, { hyphenate: true });
  const result = await page.evaluate(() => {
    const p1 = document.getElementById("p1")!;
    window.__justif.unjustify([p1]);
    const reread = window.__justif.controller!.rereadContent([p1]);
    return { reread: reread.length, enhanced: p1.hasAttribute("data-justif") };
  });
  expect(result).toEqual({ reread: 0, enhanced: false });
});
