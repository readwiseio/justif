import { expect, test } from "@playwright/test";
import { openFixture } from "./helpers/fixture.js";

/**
 * A line justif set stays on one row. A browser measures a line a fraction of
 * a pixel wider than justif did often enough (another engine version, a
 * device's pixel ratio), and it then looks for a place to break the line
 * again: between two of the line's elements, wherever the text allows a break.
 *
 * Each test sets paragraphs, makes every column one pixel narrower without
 * setting them again, and expects the same words on the same rows.
 */

test.beforeEach(async ({ page, browserName }) => {
  // Firefox takes no wrap at a joint when the next line's first element fits beside the line
  test.skip(
    browserName === "firefox",
    "Firefox does not wrap a nowrap paragraph at its joints alone",
  );
  await openFixture(page);
});

const WORDS =
  "there lived a king whose daughters were all beautiful and the youngest was so lovely that the sun itself was astonished whenever it shone in her face".split(
    " ",
  );

/** Prose where every third word meets an element the way `join` writes it. */
const proseWith = (join: (word: string, next: string) => string): string =>
  WORDS.map((word, at) => (at % 3 === 1 ? join(word, WORDS[(at + 5) % WORDS.length]!) : word)).join(
    " ",
  );

const JUNCTIONS: ReadonlyArray<readonly [name: string, join: (a: string, b: string) => string]> = [
  ["an element after a space", (a, b) => `${a} <i>${b}</i>`],
  ["an element whose quote marks are generated", (a, b) => `${a} <i class="quoted">${b}</i>,`],
  ["an element straight after a letter", (a, b) => `${a}<i>${b}</i>`],
  ["a footnote marker after a letter", (a) => `${a}<a href="#n">[40]</a>`],
  ["a footnote marker after a full stop", (a) => `${a}.<a href="#n">[5]</a>`],
  [
    "a no-break space after a footnote marker",
    (a, b) => `${a}».\uFEFF\uFEFF<a href="#n">[5]</a>\u00A0${b}`,
  ],
  ["an ellipsis before an element", (a, b) => `${a}…<i>${b}</i>`],
  ["a question mark before an element", (a, b) => `${a}?<i>${b}</i>`],
  ["an em dash before an element", (a, b) => `${a}—<i>${b}</i>`],
  ["a hyphen before an element", (a, b) => `${a}-<i>${b}</i>`],
  ["a slash before an element", (a, b) => `${a}/<i>${b}</i>`],
  ["a closing quote before an element", (a, b) => `${a}”<i>${b}</i>`],
  ["an opening quote that starts an element", (a, b) => `${a}<i>“${b}</i>`],
  ["an opening bracket that starts an element", (a, b) => `${a}<i>(${b}</i>)`],
  ["an accent after an element", (a) => `${a} <i>w</i>´<sub>B</sub>`],
  ["a soft hyphen before an element", (a, b) => `${a}\u00AD<i>${b}</i>`],
  ["an emoji before an element", (a, b) => `${a}😀<i>${b}</i>`],
  ["an ideograph before an element", (a, b) => `${a} 日本<i>語</i>の${b}`],
  [
    "marks that draw nothing around an element",
    (a, b) => `${a} <b>\u2060</b><i>${b}</i><b>\u2060</b>`,
  ],
  ["marks that draw nothing before a comma that hangs", (a, b) => `${a} <u>${b}<b>\u2060</b></u>,`],
  [
    "a link that breaks inside its words",
    (a, b) => `${a}<a href="#n" style="word-break:break-all;overflow-wrap:anywhere">${b}</a>`,
  ],
];

/** What the author's stylesheet says about breaking, on the paragraph itself. */
const LICENCES: ReadonlyArray<readonly [name: string, css: string]> = [
  ["", ""],
  [" where the author's CSS breaks inside long words", "overflow-wrap:break-word"],
  [
    " where the author's CSS insists on breaking anywhere",
    "overflow-wrap:anywhere!important;word-break:break-word!important",
  ],
];

for (const [licenceName, licence] of LICENCES) {
  for (const [name, join] of JUNCTIONS) {
    test(`a set line keeps its row with ${name}${licenceName}`, async ({ page }) => {
      const result = await page.evaluate(
        async ({ prose, licence }) => {
          const host = document.getElementById("host")!;
          const LINE_HEIGHT = 26;
          const widths = Array.from({ length: 40 }, (_, at) => 250 + at * 4.5);
          // in a stylesheet: justif writes its own values over a style attribute's
          const sheet = document.createElement("style");
          sheet.textContent =
            `#host p.author{${licence}}` +
            '#host .quoted::before{content:"\\201C"}#host .quoted::after{content:"\\201D"}';
          document.head.append(sheet);
          host.innerHTML = widths
            .map(
              (width) =>
                `<p class="author" style="width:${width}px;font:17px/${LINE_HEIGHT}px Georgia,serif">${prose} ${prose}</p>`,
            )
            .join("");
          const paragraphs = Array.from(host.querySelectorAll("p"));
          const j = window.__justif;
          j.controller?.destroy();
          j.controller = j.justify(paragraphs, {
            observeResize: false,
            deferOffscreenCorrections: false,
          });
          await j.controller.ready;
          const settle = (): Promise<void> =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            );
          await settle();

          /** The paragraph's text, row by row. */
          const rowsOf = (p: HTMLElement): string[] => {
            const top = p.getBoundingClientRect().top;
            const rows: string[] = [];
            const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
            const range = document.createRange();
            for (let node = walker.nextNode(); node; node = walker.nextNode()) {
              const text = (node.nodeValue ?? "").replace(/[\s\u2060\uFEFF\u00AD]/g, "");
              if (text === "") continue;
              range.selectNodeContents(node);
              // one piece of text on two rows shows as two rects, and counts for both
              const seen = new Set<number>();
              for (const rect of range.getClientRects()) {
                if (rect.width === 0) continue;
                seen.add(Math.floor((rect.top + rect.height / 2 - top) / LINE_HEIGHT));
              }
              for (const row of seen) rows[row] = `${rows[row] ?? ""}${text}|`;
            }
            return Array.from(rows, (row) => row ?? "");
          };

          const moved: string[] = [];
          let set = 0;
          let lines = 0;
          const before = paragraphs.map((p) =>
            p.hasAttribute("data-justif")
              ? { rows: rowsOf(p), height: p.getBoundingClientRect().height }
              : null,
          );
          for (const [at, p] of paragraphs.entries()) {
            if (before[at] !== null) p.style.width = `${widths[at]! - 1}px`;
          }
          await settle();
          for (const [at, p] of paragraphs.entries()) {
            const was = before[at];
            if (was === null || was === undefined) continue;
            set++;
            lines += was.rows.length;
            const now = rowsOf(p);
            const row = now.findIndex((text, index) => text !== was.rows[index]);
            if (row !== -1 || now.length !== was.rows.length) {
              moved.push(
                `${widths[at]}px, row ${row + 1}: "${was.rows[row]}" became "${now[row]}"`,
              );
            } else if (p.getBoundingClientRect().height !== was.height) {
              moved.push(`${widths[at]}px: the paragraph is taller`);
            }
          }
          return { moved: moved.slice(0, 5), movedCount: moved.length, set, lines };
        },
        { prose: proseWith(join), licence },
      );
      expect(result.set, "paragraphs justif set").toBeGreaterThan(20);
      expect(result.lines, "lines justif set").toBeGreaterThan(200);
      expect(result.moved, `${result.movedCount} paragraphs whose words changed rows`).toEqual([]);
    });
  }
}

test("a footnote marker stays on its word's row when the word is the whole of a short line", async ({
  page,
}) => {
  // "Mishter Lusk[40]" is too wide for one line and the marker is welded to "Lusk", so the
  // first line is "Mishter" alone, with room for "Lusk" beside it.
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const probe = document.createElement("span");
    probe.style.cssText = "font:27px/1.4 Georgia,serif;white-space:nowrap";
    probe.textContent = "Mishter Lusk";
    host.replaceChildren(probe);
    const twoWords = probe.getBoundingClientRect().width;
    const out: { width: number; rows: number; markerRow: number; wordRow: number }[] = [];
    for (let width = Math.ceil(twoWords) + 2; width <= Math.ceil(twoWords) + 40; width += 4) {
      const p = document.createElement("p");
      p.style.cssText = `width:${width}px;font:27px/1.4 Georgia,serif;margin:0`;
      p.innerHTML = 'Mishter Lusk<a href="#n">[40]</a>';
      host.replaceChildren(p);
      const controller = window.__justif.justify(p, {
        hyphenate: window.__justif.hyphenateEnUS,
        observeResize: false,
      });
      await controller.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      // as narrow as a browser that measures the line a little wider would see it
      p.style.width = `${width - 1}px`;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const rowOf = (text: string): number => {
        const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!(node.nodeValue ?? "").includes(text)) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          return Math.round(range.getBoundingClientRect().top - p.getBoundingClientRect().top);
        }
        return NaN;
      };
      if (p.hasAttribute("data-justif")) {
        out.push({
          width,
          rows: Math.round(p.getBoundingClientRect().height / (27 * 1.4)),
          wordRow: rowOf("Lusk"),
          markerRow: rowOf("[40]"),
        });
      }
      controller.destroy();
      p.remove();
    }
    return out;
  });
  expect(result.length, "widths where justif set the paragraph").toBeGreaterThan(1);
  for (const measure of result) {
    const at = `at ${measure.width}px`;
    expect(measure.rows, `rows ${at}`).toBe(2);
    expect(measure.markerRow, `the marker sits on its word's row ${at}`).toBe(measure.wordRow);
  }
});

test("marks that draw nothing add no row to a paragraph, wherever they stand", async ({ page }) => {
  // A highlight opens with elements that hold a word joiner alone
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const words =
      "what it should have cost and the engine was not much faster one of the first duties " +
      "of a programmer would be to rebuild the code that supported it while others made it lighter";
    const marks = "<b>\u2060</b><i>\u2060\u2060</i><b>\u2060</b>";
    const heightOf = async (html: string, width: number): Promise<number> => {
      const p = document.createElement("p");
      p.style.cssText = `width:${width}px;font:20px/28px Georgia,serif;margin:0`;
      p.innerHTML = html;
      host.replaceChildren(p);
      const controller = window.__justif.justify(p, { hyphenate: () => [] } as object);
      await controller.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const { height } = p.getBoundingClientRect();
      controller.destroy();
      p.remove();
      return height;
    };
    const taller: string[] = [];
    let checked = 0;
    const all = words.split(" ");
    for (let width = 300; width <= 420; width += 8) {
      const plain = await heightOf(words, width);
      // the marks before each word in turn: at some of them they open a line
      for (let at = 4; at < all.length - 4; at += 1) {
        const marked = `${all.slice(0, at).join(" ")} ${marks}${all.slice(at).join(" ")}`;
        const height = await heightOf(marked, width);
        checked++;
        if (height !== plain) {
          taller.push(`${width}px, before "${all[at]}": ${height}px against ${plain}px`);
        }
      }
    }
    return { taller: taller.slice(0, 5), checked };
  });
  expect(result.checked).toBeGreaterThan(300);
  expect(result.taller, "paragraphs whose height changed with the marks in them").toEqual([]);
});

test("a floated note at the start of a paragraph wraps its own text as it did before", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const p = document.createElement("p");
    p.style.cssText = "width:420px;font:17px/26px Georgia,serif;margin:0";
    p.innerHTML =
      '<span style="float:left;width:120px;margin-right:12px;font-size:13px;line-height:18px">' +
      "A note in the margin that runs over several lines of its own</span>" +
      "there lived a king whose daughters were all beautiful and the youngest was so lovely that the sun " +
      "itself was astonished whenever it shone in her face, and close by the castle lay a great dark forest.";
    host.replaceChildren(p);
    const sizeOf = (): { height: number; scrollWidth: number } => {
      const note = p.querySelector<HTMLElement>("span[style*=float]")!;
      return { height: note.getBoundingClientRect().height, scrollWidth: note.scrollWidth };
    };
    const before = sizeOf();
    const controller = window.__justif.justify(p, {});
    await controller.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const result = { before, after: sizeOf(), set: p.hasAttribute("data-justif") };
    controller.destroy();
    return result;
  });
  expect(result.set, "the paragraph is set").toBe(true);
  expect(result.before.height, "the note takes several lines").toBeGreaterThan(40);
  expect(result.after).toEqual(result.before);
});

for (const last of ["center", "right"] as const) {
  test(`two short words keep the space between them where the last line is set ${last}`, async ({
    page,
  }) => {
    // "Mishter" alone, then "Lusk": both fit one row once the space between them takes no room
    const result = await page.evaluate(async (last) => {
      const host = document.getElementById("host")!;
      const probe = document.createElement("span");
      probe.style.cssText = "font:27px/1.4 Georgia,serif;white-space:nowrap";
      probe.textContent = "Mishter Lusk";
      host.replaceChildren(probe);
      const twoWords = probe.getBoundingClientRect().width;
      const out: { width: number; rows: number; firstLeft: number; gap: number; wider: number }[] =
        [];
      /** The two words' boxes in a paragraph of that width, with that last-line alignment. */
      const setAt = async (
        width: number,
        alignLast: string,
      ): Promise<[DOMRect, DOMRect, DOMRect]> => {
        const p = document.createElement("p");
        p.style.cssText = `width:${width}px;font:27px/1.4 Georgia,serif;margin:0;text-align:justify;text-align-last:${alignLast}`;
        p.textContent = "Mishter Lusk";
        host.replaceChildren(p);
        const controller = window.__justif.justify(p, { hyphenate: () => [] } as object);
        await controller.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const rectOf = (word: string): DOMRect => {
          const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const at = (node.nodeValue ?? "").indexOf(word);
            if (at === -1) continue;
            range.setStart(node, at);
            range.setEnd(node, at + word.length);
            break;
          }
          return range.getBoundingClientRect();
        };
        const rects: [DOMRect, DOMRect, DOMRect] = [
          rectOf("Mishter"),
          rectOf("Lusk"),
          p.getBoundingClientRect(),
        ];
        controller.destroy();
        return rects;
      };
      for (let width = twoWords - 12; width < twoWords - 1; width += 0.75) {
        // the same paragraph with an ordinary last line: its first line is set the same
        const [plainFirst] = await setAt(width, "auto");
        const [first, second, box] = await setAt(width, last);
        out.push({
          width,
          rows: Math.abs(first.top - second.top) > 10 ? 2 : 1,
          firstLeft: first.left - box.left,
          gap: second.left - first.right,
          wider: first.width - plainFirst.width,
        });
      }
      return out;
    }, last);
    for (const measure of result) {
      const at = `at ${measure.width.toFixed(2)}px`;
      if (measure.rows === 1) {
        // both words on one row is a line justif set tight: its space is still there
        expect(measure.gap, `the space between the words ${at}`).toBeGreaterThan(2);
      } else {
        // a line that is not the last keeps to the start edge, at its own width
        expect(measure.firstLeft, `where the first line starts ${at}`).toBeLessThan(2);
        expect(
          Math.abs(measure.wider),
          `the first word against an ordinary last line ${at}`,
        ).toBeLessThan(0.5);
      }
    }
  });
}

test("a positioned ::after on a link wraps its own text as it did before", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const sheet = document.createElement("style");
    sheet.textContent =
      "#host a.tip{position:relative}" +
      '#host a.tip::after{content:"a note that takes several lines of its own";position:absolute;left:0;top:100%;width:120px;font-size:13px;line-height:18px}';
    document.head.append(sheet);
    const p = document.createElement("p");
    p.style.cssText = "width:420px;font:17px/26px Georgia,serif;margin:0";
    p.innerHTML =
      'there lived a king whose <a class="tip" href="#n">daughters were all beautiful and the youngest ' +
      "was so lovely that the sun itself</a> was astonished whenever it shone in her face.";
    host.replaceChildren(p);
    const noteHeight = (): number =>
      parseFloat(getComputedStyle(p.querySelector("a.tip")!, "::after").height);
    const before = noteHeight();
    const controller = window.__justif.justify(p, {});
    await controller.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const result = { before, after: noteHeight(), set: p.hasAttribute("data-justif") };
    controller.destroy();
    sheet.remove();
    return result;
  });
  expect(result.set, "the paragraph is set").toBe(true);
  expect(result.before, "the note takes several lines").toBeGreaterThan(30);
  expect(result.after).toBe(result.before);
});

test("an author's line height on spans leaves a set paragraph as tall as it was", async ({
  page,
}) => {
  // books write `span{line-height:inherit}` and the like; a joint is a span too
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const prose =
      "there lived a king whose daughters were all beautiful and the youngest was so lovely that the sun " +
      "itself was astonished whenever it shone in her face, and close by the castle lay a great dark forest " +
      "where an old lime-tree stood over a well that was deeper than anyone had ever seen.";
    const heightWith = async (css: string): Promise<number> => {
      const sheet = document.createElement("style");
      sheet.textContent = css;
      document.head.append(sheet);
      const p = document.createElement("p");
      p.style.cssText = "width:330px;font:17px/26px Georgia,serif;margin:0";
      p.textContent = prose;
      host.replaceChildren(p);
      const controller = window.__justif.justify(p, { hyphenate: window.__justif.hyphenateEnUS });
      await controller.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const { height } = p.getBoundingClientRect();
      const set = p.hasAttribute("data-justif");
      controller.destroy();
      sheet.remove();
      return set ? height : NaN;
    };
    return {
      plain: await heightWith(""),
      withRule: await heightWith("#host p span{line-height:26px}"),
    };
  });
  expect(result.plain, "the paragraph is set over several lines").toBeGreaterThan(100);
  expect(result.withRule).toBe(result.plain);
});

test("a right-to-left line ends at its column's edge under an author's word and letter spacing", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const p = document.getElementById("rtl-he")!;
    p.style.wordSpacing = "3px";
    p.style.letterSpacing = "0.5px";
    const controller = window.__justif.justify(p, {
      protrusion: false,
      hangingPunctuation: "none",
      expansion: false,
      deferOffscreenCorrections: false,
    } as object);
    await controller.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const box = p.getBoundingClientRect();
    // each row's ink, from its segments
    const rows = new Map<number, { left: number; right: number }>();
    for (const segment of p.querySelectorAll<HTMLElement>(".justif-seg")) {
      const rect = segment.getBoundingClientRect();
      const row = rows.get(Math.round(rect.top)) ?? { left: Infinity, right: -Infinity };
      rows.set(Math.round(rect.top), {
        left: Math.min(row.left, rect.left),
        right: Math.max(row.right, rect.right),
      });
    }
    const off = Array.from(rows.values())
      .slice(0, -1)
      .map((row) => Math.max(Math.abs(row.left - box.left), Math.abs(box.right - row.right)));
    const set = p.hasAttribute("data-justif");
    controller.destroy();
    return { set, rows: rows.size, worst: Math.max(...off) };
  });
  expect(result.set, "the paragraph is set").toBe(true);
  expect(result.rows, "rows").toBeGreaterThan(3);
  expect(result.worst, "how far a full line's ink stands from an edge of its column").toBeLessThan(
    0.5,
  );
});

test("a web address beside a floated picture stays inside its column", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const out: { share: number; height: number; past: number }[] = [];
    const sizes = [40, 46, 50, 60, 66].flatMap((share) =>
      [70, 95, 140, 165].map((height) => [share, height] as const),
    );
    for (const [share, height] of sizes) {
      const p = document.createElement("p");
      p.style.cssText = "width:345px;font:18px/28px Georgia,serif;margin:0";
      p.innerHTML =
        `<img alt="" style="float:left;width:${share}%;height:${height}px;margin:0 12px 6px 0" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==">` +
        "Read the announcement at www.neighbourhood-association.example.org before the meeting on Tuesday, " +
        "where the plans for the new library will be shown to everybody who lives in the street and wants to see them.";
      host.replaceChildren(p);
      const controller = window.__justif.justify(p, {});
      await controller.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const edge = p.getBoundingClientRect().right;
      let past = 0;
      const range = document.createRange();
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) past = Math.max(past, rect.right - edge);
      }
      out.push({ share, height, past });
      controller.destroy();
    }
    return out;
  });
  for (const { share, height, past } of result) {
    // a hung mark may stand a few pixels out; a word does not
    expect(past, `ink past the column beside a ${share}% picture ${height}px tall`).toBeLessThan(6);
  }
});

test("beside a floated picture or a dropped capital of any height, no words overlap and no line leaves the column", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const prose =
      "There lived a king whose daughters were all beautiful, and the youngest was so lovely that the sun " +
      "itself, which has seen so much, was astonished whenever it shone in her face. Close by the castle " +
      "lay a great dark forest, and under an old lime-tree in the forest was a well, and when the day was " +
      "very warm the child went out into the forest and sat down by the side of the cool fountain.";
    const bad: string[] = [];
    let set = 0;
    const floats: [name: string, html: string][] = [];
    for (let height = 60; height <= 180; height += 3) {
      floats.push([
        `${height}px picture`,
        `<img alt="" style="float:left;width:42%;height:${height}px;margin:0 12px 6px 0" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==">`,
      ]);
    }
    for (let size = 40; size <= 100; size += 3) {
      floats.push([
        `${size}px capital`,
        `<span style="float:left;font-size:${size}px;line-height:0.85;margin:2px 6px 0 0">W</span>`,
      ]);
    }
    for (const width of [345, 560]) {
      for (const [name, float] of floats) {
        const p = document.createElement("p");
        p.style.cssText = `width:${width}px;font:18px/28px Georgia,serif;margin:0`;
        p.innerHTML = float + prose;
        host.replaceChildren(p);
        const controller = window.__justif.justify(p, { hyphenate: window.__justif.hyphenateEnUS });
        await controller.ready;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        if (p.hasAttribute("data-justif")) set++;
        // every word's box, row by row
        const box = p.getBoundingClientRect();
        const rows = new Map<number, DOMRect[]>();
        const range = document.createRange();
        const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          // the float's own letter is no word of a line
          if (node.parentElement?.closest("[style*=float]")) continue;
          for (const word of (node.nodeValue ?? "").matchAll(/\S+/g)) {
            range.setStart(node, word.index);
            range.setEnd(node, word.index + word[0].length);
            const rect = range.getBoundingClientRect();
            const row = Math.round((rect.top - box.top) / 28);
            rows.set(row, [...(rows.get(row) ?? []), rect]);
          }
        }
        for (const [row, words] of rows) {
          words.sort((a, b) => a.left - b.left);
          const overlap = words.some((word, at) => at > 0 && word.left < words[at - 1]!.right - 1);
          const past = words[words.length - 1]!.right - box.right;
          if (overlap) bad.push(`${width}px column, ${name}, row ${row + 1}: words overlap`);
          else if (past > 6) {
            bad.push(`${width}px column, ${name}, row ${row + 1}: ${past.toFixed(1)}px past`);
          }
        }
        controller.destroy();
      }
    }
    return { bad: bad.slice(0, 6), count: bad.length, set };
  });
  expect(result.set, "paragraphs justif set").toBeGreaterThan(80);
  expect(result.bad, `${result.count} rows`).toEqual([]);
});
