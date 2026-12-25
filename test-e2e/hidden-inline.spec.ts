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
    // the left edge of each line's first word, from the column's edge: a drawn space sits inside its segment
    const lineStarts = (id: string) => {
      const p = document.getElementById(id)!;
      const column = p.getBoundingClientRect().left;
      const byTop = new Map<number, number>();
      const range = document.createRange();
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const match of node.textContent!.matchAll(/[^\s\u00a0\u2060]+/g)) {
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          const rect = range.getBoundingClientRect();
          if (rect.width === 0) continue;
          const top = Math.round(rect.top);
          byTop.set(top, Math.min(byTop.get(top) ?? Infinity, rect.left - column));
        }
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
  // a drawn space is 4px or more; a line's first glyph sits within a pixel of the column's edge
  const furthestIn = (starts: number[]): number => Math.max(...starts);
  const plain = furthestIn(lefts.plain);
  expect(plain).toBeLessThan(1.5);
  expect(furthestIn(lefts.opening)).toBeLessThan(plain + 1.5);
  expect(furthestIn(lefts.floated)).toBeLessThan(plain + 1.5);
  expect(furthestIn(lefts.broken)).toBeLessThan(plain + 1.5);
  expect(lefts.opening.length).toBe(lefts.plain.length);
});

test("a hidden element between two spaces sets every word where the paragraph without it does", async ({
  page,
}) => {
  const moved = await page.evaluate(async (prose) => {
    const host = document.getElementById("host")!;
    const words = prose.split(" ");
    // the hidden element after each word in turn, a space on both sides of it
    const hiding = words
      .slice(1)
      .map(
        (_word, at) =>
          `<p class="hiding">${words.slice(0, at + 1).join(" ")} <span class="page" style="display:none">12</span> ${words.slice(at + 1).join(" ")}</p>`,
      );
    host.innerHTML = `<p id="plain">${prose}</p>${hiding.join("")}`;
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(host.querySelectorAll("p"));
    await j.controller.ready;
    // every word's place in its paragraph, whichever segments justif put it in
    type Place = { word: string; left: number; right: number; top: number };
    const placesOf = (p: Element): Place[] => {
      const origin = p.getBoundingClientRect();
      const places: Place[] = [];
      const range = document.createRange();
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement!.closest(".page") !== null) continue;
        for (const match of node.textContent!.matchAll(/[^\s\u00a0\u2060]+/g)) {
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          const rect = range.getBoundingClientRect();
          places.push({
            word: match[0],
            left: rect.left - origin.left,
            right: rect.right - origin.left,
            top: rect.top - origin.top,
          });
        }
      }
      return places;
    };
    const plain = placesOf(document.getElementById("plain")!);
    const isOnTheLineOf = (a: Place, b: Place): boolean => Math.abs(a.top - b.top) < 1.5;
    return Array.from(document.querySelectorAll(".hiding"), (p, at) => {
      const places = placesOf(p);
      const wrong: string[] = [];
      plain.forEach((place, i) => {
        const here = places[i];
        if (here?.word !== place.word || !isOnTheLineOf(here, place)) {
          wrong.push(`${place.word} is not on the line it is on without the element`);
        } else if (place.left < 1.5 && here.left >= 1.5) {
          wrong.push(`the line that starts with ${place.word} starts ${here.left.toFixed(1)}px in`);
        }
      });
      // the words either side of the element, when one line holds both: one word space apart, as without it
      const [before, after] = [places[at], places[at + 1]];
      if (
        before &&
        after &&
        isOnTheLineOf(before, after) &&
        isOnTheLineOf(plain[at]!, plain[at + 1]!)
      ) {
        const gap = after.left - before.right;
        const plainGap = plain[at + 1]!.left - plain[at]!.right;
        if (Math.abs(gap - plainGap) >= 1.5) {
          wrong.push(
            `the gap across the element is ${gap.toFixed(1)}px, ${plainGap.toFixed(1)}px without it`,
          );
        }
      }
      return wrong.length === 0 ? null : `hidden after word ${at}: ${wrong.slice(0, 2).join("; ")}`;
    }).filter((line) => line !== null);
  }, PROSE);
  expect(moved).toEqual([]);
});

test("a hidden element after a space at a paragraph's end adds no line", async ({ page }) => {
  const taller = await page.evaluate(async (prose) => {
    const host = document.getElementById("host")!;
    // every column width in turn, so that some last line fills its measure
    const widths = Array.from({ length: 120 }, (_, at) => 300 + at * 2);
    host.innerHTML = widths
      .map(
        (width) =>
          `<div style="width:${width}px"><p class="plain">${prose}</p>` +
          `<p class="ending">${prose} <span class="page" style="display:none">12</span></p></div>`,
      )
      .join("");
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(host.querySelectorAll("p"));
    await j.controller.ready;
    const heights = (selector: string) =>
      Array.from(host.querySelectorAll(selector), (p) =>
        Math.round(p.getBoundingClientRect().height),
      );
    const plain = heights(".plain");
    return heights(".ending")
      .map((height, at) => ({ width: widths[at]!, height, plain: plain[at]! }))
      .filter(({ height, plain }) => height !== plain);
  }, PROSE);
  expect(taller).toEqual([]);
});

test("a hidden element beside hanging punctuation leaves the line's edges where they were", async ({
  page,
}) => {
  const moved = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const hidden = `<span class="page" style="display:none">12</span>`;
    const body =
      "there lived a king whose daughters were all beautiful; and the youngest was so " +
      "beautiful that the sun itself, which has seen so much, was astonished whenever it " +
      "shone in her face.";
    // a quote that opens a line after the element, and a period that ends one before it
    const cases = [
      [`“Near the castle,” they said, ${body}`, `${hidden}“Near the castle,” they said, ${body}`],
      // a page number at a paragraph's start, as a converter writes it: with a space after
      [`“Near the castle,” they said, ${body}`, `${hidden} “Near the castle,” they said, ${body}`],
      [`In olden times ${body} “Near.”`, `In olden times ${body}${hidden} “Near.”`],
    ];
    const widths = Array.from({ length: 40 }, (_, at) => 300 + at * 6);
    host.innerHTML = widths
      .flatMap((width) =>
        cases.map(
          ([plain, hiding]) =>
            `<div style="width:${width}px"><p class="plain">${plain}</p><p class="hiding">${hiding}</p></div>`,
        ),
      )
      .join("");
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(host.querySelectorAll("p"));
    await j.controller.ready;
    // each line's left and right edge, from the paragraph's
    const edgesOf = (p: Element): [number, number][] => {
      const box = p.getBoundingClientRect();
      const byTop = new Map<number, [number, number]>();
      const range = document.createRange();
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement!.closest(".page") !== null) continue;
        for (const match of node.textContent!.matchAll(/[^\s\u00a0\u2060]+/g)) {
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          const rect = range.getBoundingClientRect();
          if (rect.width === 0) continue;
          const top = Math.round(rect.top - box.top);
          const [left, right] = byTop.get(top) ?? [Infinity, -Infinity];
          byTop.set(top, [
            Math.min(left, rect.left - box.left),
            Math.max(right, rect.right - box.left),
          ]);
        }
      }
      return [...byTop.values()];
    };
    const plain = Array.from(host.querySelectorAll(".plain"), edgesOf);
    // a lost hang moves an edge by 2px or more; two settings of one line differ by less than one
    const show = (edges: [number, number][]) =>
      edges.map(([l, r]) => `${l.toFixed(1)}..${r.toFixed(1)}`).join(" ");
    return Array.from(host.querySelectorAll(".hiding"), edgesOf)
      .map((edges, at) => ({
        width: widths[Math.floor(at / cases.length)]!,
        edges,
        plain: plain[at]!,
      }))
      .filter(
        ({ edges, plain }) =>
          edges.length !== plain.length ||
          edges.some(
            ([l, r], line) =>
              Math.abs(l - plain[line]![0]) >= 1 || Math.abs(r - plain[line]![1]) >= 1,
          ),
      )
      .map(({ width, edges, plain }) => `${width}px: ${show(edges)} | plain ${show(plain)}`)
      .slice(0, 3);
  });
  expect(moved).toEqual([]);
});

test("a hidden element after a comma beside a drop cap leaves the lines beside the cap", async ({
  page,
}) => {
  const taller = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const style = document.createElement("style");
    style.textContent =
      ".cap::first-letter { float: left; font-size: 70px; line-height: 0.8; padding-right: 6px }";
    document.head.append(style);
    const hidden = `<span class="page" style="display:none">12</span>`;
    const rest =
      " there lived a king whose daughters were all beautiful; and the youngest was so " +
      "beautiful that the sun itself, which has seen so much, was astonished whenever it shone.";
    const widths = Array.from({ length: 60 }, (_, at) => 280 + at * 4);
    host.innerHTML = widths
      .map(
        (width) =>
          `<div style="width:${width}px">` +
          `<p class="cap plain">In olden times when wishing still helped one,${rest}</p>` +
          `<p class="cap hiding">In olden times when wishing still helped one,${hidden}${rest}</p></div>`,
      )
      .join("");
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(host.querySelectorAll("p"));
    await j.controller.ready;
    await new Promise((resolve) => setTimeout(resolve, 500));
    const heights = (selector: string) =>
      Array.from(host.querySelectorAll(selector), (p) => p.getBoundingClientRect().height);
    const plain = heights(".plain");
    const found = heights(".hiding")
      .map((height, at) => ({ width: widths[at]!, height, plain: plain[at]! }))
      .filter(({ height, plain }) => Math.abs(height - plain) > 1);
    style.remove();
    return found;
  });
  expect(taller).toEqual([]);
});

test("the text copied across a hidden element leaves the element's text out", async ({ page }) => {
  const copied = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    host.innerHTML = `<p style="width:320px">In olden times when wishing still helped one, there lived a king <span style="display:none">page 12</span> whose daughters were all beautiful; and the youngest was so beautiful that the sun itself was astonished.</p>`;
    const p = host.querySelector("p")!;
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify([p]);
    await j.controller.ready;
    getSelection()!.selectAllChildren(p);
    const data = new DataTransfer();
    document.dispatchEvent(
      new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }),
    );
    return { text: data.getData("text/plain"), set: p.hasAttribute("data-justif") };
  });
  expect(copied.set).toBe(true);
  expect(copied.text).toContain("a king whose daughters");
  expect(copied.text).not.toContain("page 12");
});

test("punctuation that closes a painted inline before a hidden element stays inside the paint", async ({
  page,
}) => {
  const moved = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const hidden = `<span class="page" style="display:none">12</span>`;
    const words =
      "there lived a king, whose daughters, were all beautiful; and the youngest, was so beautiful, that the sun itself, which has seen, so much, was astonished.";
    // every clause is a painted inline that closes on its punctuation, then on a hidden element
    const prose = (close: string, padding: string) =>
      words.replace(
        /([^,;.]+[,;.])/g,
        `<mark style="background:#ff0;${padding}">$1${close}</mark>`,
      );
    const widths = Array.from({ length: 40 }, (_, at) => 280 + at * 6);
    const paddings = ["", "padding:0 3px"];
    host.innerHTML = widths
      .flatMap((width) =>
        paddings.map(
          (padding) =>
            `<div style="width:${width}px"><p class="plain">${prose("", padding)}</p><p class="hiding">${prose(hidden, padding)}</p></div>`,
        ),
      )
      .join("");
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(host.querySelectorAll("p"));
    await j.controller.ready;
    await new Promise((resolve) => setTimeout(resolve, 500));
    // the right edge of the text on each line, from the paragraph's left
    const endsOf = (p: Element): number[] => {
      const box = p.getBoundingClientRect();
      const byTop = new Map<number, number>();
      const range = document.createRange();
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement!.closest(".page") !== null) continue;
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          if (rect.width === 0) continue;
          const top = Math.round(rect.top - box.top);
          byTop.set(top, Math.max(byTop.get(top) ?? -Infinity, rect.right - box.left));
        }
      }
      return [...byTop.values()];
    };
    const plain = Array.from(host.querySelectorAll(".plain"), endsOf);
    return Array.from(host.querySelectorAll(".hiding"), endsOf)
      .map((ends, at) => ({ at, ends, plain: plain[at]! }))
      .filter(
        ({ ends, plain }) =>
          ends.length !== plain.length ||
          ends.some((end, line) => Math.abs(end - plain[line]!) >= 1),
      )
      .map(
        ({ at, ends, plain }) =>
          `${widths[Math.floor(at / 2)]}px ${paddings[at % 2]}: ${ends.map((e) => e.toFixed(1)).join(" ")} | plain ${plain.map((e) => e.toFixed(1)).join(" ")}`,
      )
      .slice(0, 3);
  });
  expect(moved).toEqual([]);
});

test("an inline-block with no width keeps the space on each side of it", async ({ page }) => {
  const gaps = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    host.innerHTML =
      `<p style="width:400px">alpha <span style="display:inline-block"></span> beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega</p>`.repeat(
        2,
      );
    const [set, native] = Array.from(host.querySelectorAll("p"));
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify([set!]);
    await j.controller.ready;
    const gapOf = (p: Element): number => {
      const range = document.createRange();
      const rectOf = (word: string): DOMRect => {
        const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const at = node.textContent!.indexOf(word);
          if (at < 0) continue;
          range.setStart(node, at);
          range.setEnd(node, at + word.length);
          return range.getBoundingClientRect();
        }
        throw new Error(`no ${word}`);
      };
      return rectOf("beta").left - rectOf("alpha").right;
    };
    return { set: gapOf(set!), native: gapOf(native!), enhanced: set!.hasAttribute("data-justif") };
  });
  expect(gaps.enhanced).toBe(true);
  // two word spaces, as the browser sets them; one would be about half that
  expect(gaps.set).toBeGreaterThan(gaps.native * 0.75);
});

test("an element hidden by a rule on its parent stays hidden in the lines", async ({ page }) => {
  const result = await page.evaluate(async (prose) => {
    const host = document.getElementById("host")!;
    const sheet = document.createElement("style");
    sheet.textContent = "#host > p > span.page { display: none; }";
    document.head.append(sheet);
    const words = prose.split(" ");
    host.innerHTML = `<p>${words.slice(0, 12).join(" ")} <span class="page">page 12</span> ${words.slice(12).join(" ")}</p>`;
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(host.querySelectorAll("p"));
    await j.controller.ready;
    const p = host.querySelector("p")!;
    const shown = [...p.querySelectorAll(".page")].filter(
      (el) => getComputedStyle(el).display !== "none",
    );
    const enhanced = p.hasAttribute("data-justif");
    j.controller.destroy();
    const back = p.querySelector(".page")!;
    sheet.remove();
    return { enhanced, shown: shown.length, styleAfterDestroy: back.getAttribute("style") };
  }, PROSE);
  expect(result.enhanced).toBe(true);
  expect(result.shown).toBe(0);
  expect(result.styleAfterDestroy).toBeNull();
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
