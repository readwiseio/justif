import { expect, test } from "@playwright/test";
import { openFixture } from "./helpers/fixture.js";

/**
 * An inline element with `display: none` has no box: the paragraph is set as
 * if it were not there, and the element stays in the output.
 */

const PROSE =
  "In olden times when wishing still helped one, there lived a king whose daughters were all " +
  "beautiful; and the youngest was so beautiful that the sun itself, which has seen so much, " +
  "was astonished whenever it shone in her face.";

test.beforeEach(async ({ page }) => {
  await openFixture(page);
});

test("a paragraph holding a hidden inline element is set like the same paragraph without it", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const host = document.getElementById("host")!;
    const [head, tail] = [prose.slice(0, 96), prose.slice(96)];
    host.innerHTML =
      `<p id="plain">${prose}</p>` +
      `<p id="hiding">${head}<span class="page" style="display:none">page 12</span>${tail}</p>`;
    const skipped: string[] = [];
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(host.querySelectorAll("p"), {
      onSkip: (_p: Element, reason: string) => skipped.push(reason),
    });
    await j.controller.ready;
    // each line's top and the words on it: a hidden element adds a segment to its line, not a line
    const lines = (id: string) => {
      const byTop = new Map<number, string>();
      for (const seg of document.querySelectorAll(`#${id} .justif-seg`)) {
        const rect = seg.getBoundingClientRect();
        if (rect.width === 0 || seg.closest(".page") !== null) continue;
        const top = Math.round(rect.top - seg.closest("p")!.getBoundingClientRect().top);
        byTop.set(top, (byTop.get(top) ?? "") + seg.textContent!.replace(/[\s\u2060]/g, ""));
      }
      return JSON.stringify([...byTop]);
    };
    const hiding = document.getElementById("hiding")!;
    const hidden = hiding.querySelectorAll(".page");
    return {
      skipped,
      enhanced: hiding.hasAttribute("data-justif"),
      hidden: hidden.length,
      stillHidden: getComputedStyle(hidden[0]!).display,
      sameLines: lines("hiding") === lines("plain"),
      lines: (JSON.parse(lines("plain")) as unknown[]).length,
    };
  }, PROSE);
  expect(result.skipped).toEqual([]);
  expect(result.enhanced).toBe(true);
  expect(result.hidden).toBe(1);
  expect(result.stillHidden).toBe("none");
  expect(result.lines).toBeGreaterThan(2);
  expect(result.sameLines).toBe(true);
});

test("a hidden element followed by a space leaves no space at the start of its line", async ({
  page,
}) => {
  const lefts = await page.evaluate(async (prose) => {
    const host = document.getElementById("host")!;
    const [first, second] = [prose.slice(0, 96), prose.slice(96)];
    host.innerHTML =
      `<p id="plain">${prose}</p>` +
      `<p id="opening"><span style="display:none">12</span> ${prose}</p>` +
      `<p id="broken">${first}<br><span style="display:none">13</span> ${second}</p>` +
      `<p id="floated"><span style="display:none;float:left">14</span>${prose}</p>`;
    const skipped: string[] = [];
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(host.querySelectorAll("p"), {
      onSkip: (_p: Element, reason: string) => skipped.push(reason),
    });
    await j.controller.ready;
    // the left edge of each line's first drawn segment, from the column's edge
    const lineStarts = (id: string) => {
      const column = document.getElementById(id)!.getBoundingClientRect().left;
      const byTop = new Map<number, number>();
      for (const seg of document.querySelectorAll(`#${id} .justif-seg`)) {
        const rect = seg.getBoundingClientRect();
        if (rect.width === 0) continue;
        const top = Math.round(rect.top);
        byTop.set(top, Math.min(byTop.get(top) ?? Infinity, Math.round(rect.left - column) + 0));
      }
      return [...byTop.values()];
    };
    return {
      skipped,
      plain: lineStarts("plain"),
      opening: lineStarts("opening"),
      broken: lineStarts("broken"),
      floated: lineStarts("floated"),
    };
  }, PROSE);
  expect(lefts.skipped).toEqual([]);
  expect(new Set(lefts.plain).size).toBe(1);
  expect(lefts.opening).toEqual(lefts.plain);
  expect(lefts.floated).toEqual(lefts.plain);
  expect(new Set(lefts.broken)).toEqual(new Set(lefts.plain));
});

test("destroy() puts the hidden element back where the author had it", async ({ page }) => {
  const restored = await page.evaluate(async (prose) => {
    const host = document.getElementById("host")!;
    const html = `${prose.slice(0, 96)}<span style="display:none">page 12</span>${prose.slice(96)}`;
    host.innerHTML = `<p id="hiding">${html}</p>`;
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(host.querySelectorAll("p"), {});
    await j.controller.ready;
    j.controller.destroy();
    return document.getElementById("hiding")!.innerHTML === html;
  }, PROSE);
  expect(restored).toBe(true);
});
