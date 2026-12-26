import { expect, test } from "@playwright/test";
import { enhance, openFixture, waitForQuiescence } from "./helpers/fixture.js";
import { readGeometry } from "./helpers/geometry.js";

/**
 * What justification itself produces: segments the browser cannot re-wrap,
 * lines that end at the measure, an indented first line, and how a paragraph's
 * last line, or its only line, is set.
 */

test.beforeEach(async ({ page }) => {
  await openFixture(page);
});

test("enhances paragraphs into inline nowrap segments", async ({ page }) => {
  await enhance(page, { hyphenate: true });
  const segs = await page.locator(".justif-seg").count();
  expect(segs).toBeGreaterThan(10);
  // Inline flow: no block-level wrappers inside the paragraphs.
  const blocks = await page.evaluate(
    () =>
      [...document.querySelectorAll("#host p .justif-seg")].filter(
        (el) => getComputedStyle(el).display !== "inline",
      ).length,
  );
  expect(blocks).toBe(0);
});

test("justified lines end flush within 0.5px (no protrusion/expansion)", async ({ page }) => {
  await enhance(page, {
    hyphenate: true,
    protrusion: false,
    hangingPunctuation: "none",
    expansion: false,
  });
  const paragraphs = await readGeometry(page);
  expect(paragraphs.length).toBe(2);
  for (const para of paragraphs) {
    expect(para.lines.length).toBeGreaterThan(3);
    for (const line of para.lines) {
      if (line.last) continue;
      expect
        .soft(
          Math.abs(line.right - para.contentRight),
          `${para.paragraph}: "${line.text.slice(0, 40)}"`,
        )
        .toBeLessThan(0.5);
    }
  }
});

test("lastLineMinWidth: 1 justifies paragraph endings flush (rectangular paragraphs)", async ({
  page,
}) => {
  // Control: with the option explicitly OFF (it defaults to 0.33 now) at
  // least one fixture ending must be genuinely short, or the flush
  // assertions below would pass vacuously.
  await enhance(page, {
    hyphenate: true,
    protrusion: false,
    hangingPunctuation: "none",
    expansion: false,
    lastLineMinWidth: 0,
  });
  const before = await readGeometry(page);
  const shortEndings = before.filter(
    (p) => p.contentRight - p.lines[p.lines.length - 1]!.right > 20,
  );
  expect(shortEndings.length).toBeGreaterThan(0);

  // A roomier stretch pool keeps the floor REACHABLE for these endings:
  // the render floor is capped at TeX's underfull threshold (~2.15× the
  // glue's stretch), and at default spacing the fixture endings stop just
  // short of flush at that bound (the cap mechanics are unit-tested
  // symbolically; this test proves the flush rendering end to end).
  await enhance(page, {
    hyphenate: true,
    protrusion: false,
    hangingPunctuation: "none",
    expansion: false,
    lastLineMinWidth: 1,
    spacing: { stretch: 1, shrink: 1 / 3 },
  });
  await waitForQuiescence(page);
  const after = await readGeometry(page);
  expect(after.length).toBe(2);
  for (const para of after) {
    for (const line of para.lines) {
      expect
        .soft(
          Math.abs(line.right - para.contentRight),
          `${para.paragraph}: "${line.text.slice(0, 40)}"`,
        )
        .toBeLessThan(0.5);
    }
  }
});

test("one-line elements stay native unless full-width justification is requested and reachable", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const text = "If you ever feel stuck…";
    const make = (id: string, extraWidth: number, justifyAll = false) => {
      const p = document.createElement("p");
      p.id = id;
      p.textContent = text;
      p.style.cssText = "width: 1000px; text-align: justify;";
      host.append(p);
      const range = document.createRange();
      range.selectNodeContents(p);
      const natural = range.getBoundingClientRect().width;
      p.style.width = `${natural + extraWidth}px`;
      // Applying this before the natural-width read would make the native
      // browser justify the probe line to its temporary 1000px measure.
      if (justifyAll) p.style.textAlignLast = "justify";
      return p;
    };

    // All four fit naturally on one line. Five extra pixels are reachable
    // from their word-space pool; 100px deliberately is not.
    const ordinary = make("single-ordinary", 5);
    const rectangular = make("single-rectangle", 5);
    const nearRectangle = make("single-near-rectangle", 5);
    const unreachable = make("single-unreachable", 100);
    const justifyAll = make("single-justify-all", 5, true);
    const ordinaryBefore = ordinary.outerHTML;
    const nearBefore = nearRectangle.outerHTML;
    const unreachableBefore = unreachable.outerHTML;
    const opts = {
      protrusion: false,
      hangingPunctuation: "none",
      expansion: false,
      tracking: false,
      spacing: { stretch: 1, shrink: 1 / 3 },
    };
    const controllers = [
      window.__justif.justify(ordinary, opts),
      window.__justif.justify(rectangular, { ...opts, lastLineMinWidth: 1 }),
      window.__justif.justify(nearRectangle, { ...opts, lastLineMinWidth: 0.99 }),
      window.__justif.justify(unreachable, { ...opts, lastLineMinWidth: 1 }),
      window.__justif.justify(justifyAll, opts),
    ];
    await Promise.all(controllers.map((c) => c.ready));

    const out = {
      ordinaryNative: !ordinary.hasAttribute("data-justif"),
      ordinaryUntouched: ordinary.outerHTML === ordinaryBefore,
      rectangularEnhanced: rectangular.hasAttribute("data-justif"),
      rectangularLines: rectangular.querySelectorAll(":scope > .justif-seg").length,
      nearRectangleNative: !nearRectangle.hasAttribute("data-justif"),
      nearRectangleUntouched: nearRectangle.outerHTML === nearBefore,
      unreachableNative: !unreachable.hasAttribute("data-justif"),
      unreachableUntouched: unreachable.outerHTML === unreachableBefore,
      justifyAllEnhanced: justifyAll.hasAttribute("data-justif"),
      justifyAllLines: justifyAll.querySelectorAll(":scope > .justif-seg").length,
    };
    for (const controller of controllers) controller.destroy();
    for (const p of [ordinary, rectangular, nearRectangle, unreachable, justifyAll]) p.remove();
    return out;
  });

  expect(result).toEqual({
    ordinaryNative: true,
    ordinaryUntouched: true,
    rectangularEnhanced: true,
    rectangularLines: 1,
    nearRectangleNative: true,
    nearRectangleUntouched: true,
    unreachableNative: true,
    unreachableUntouched: true,
    justifyAllEnhanced: true,
    justifyAllLines: 1,
  });
});

test("a paragraph set on one line by tightening or hanging takes one line on screen", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const make = (text: string, narrowerBy: number) => {
      const p = document.createElement("p");
      p.textContent = text;
      p.style.cssText = "width: 1000px; text-align: justify;";
      host.append(p);
      const range = document.createRange();
      range.selectNodeContents(p);
      const natural = range.getBoundingClientRect();
      p.style.width = `${natural.width - narrowerBy}px`;
      return { p, oneLine: natural.height };
    };
    const lineCount = ({ p, oneLine }: { p: HTMLElement; oneLine: number }) =>
      Math.round(p.getBoundingClientRect().height / oneLine);

    // Three pixels come out of six word spaces; one pixel is less than the period hangs.
    const tightened = make("And that was what made her suspicious.", 3);
    const hung = make("And that was what made her suspicious.", 1);
    const wrapsNatively = { tightened: lineCount(tightened) > 1, hung: lineCount(hung) > 1 };
    const controllers = [
      window.__justif.justify(tightened.p, {
        protrusion: false,
        hangingPunctuation: "none",
        expansion: false,
        tracking: false,
      }),
      window.__justif.justify(hung.p, {
        expansion: false,
        tracking: false,
        spacing: { shrink: 0 },
      }),
    ];
    await Promise.all(controllers.map((c) => c.ready));
    const out = {
      wrapsNatively,
      tightened: lineCount(tightened),
      hung: lineCount(hung),
      tightenedFits: tightened.p.scrollWidth <= tightened.p.clientWidth,
    };
    for (const controller of controllers) controller.destroy();
    tightened.p.remove();
    hung.p.remove();
    return out;
  });

  expect(result).toEqual({
    wrapsNatively: { tightened: true, hung: true },
    tightened: 1,
    hung: 1,
    tightenedFits: true,
  });
});

test("a paragraph that fits one line once its opening quote hangs is left to the browser", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const p = document.createElement("p");
    p.textContent = "“Show me some of them” she said";
    p.style.cssText = "width: 1000px; text-align: justify; font: 40px Georgia, serif;";
    document.getElementById("host")!.append(p);
    const range = document.createRange();
    range.selectNodeContents(p);
    const natural = range.getBoundingClientRect();
    p.style.width = `${natural.width - 1}px`;
    const linesBefore = Math.round(p.getBoundingClientRect().height / natural.height);
    const controller = window.__justif.justify(p, {
      expansion: false,
      tracking: false,
      spacing: { shrink: 0 },
    });
    await controller.ready;
    const out = {
      linesBefore,
      lines: Math.round(p.getBoundingClientRect().height / natural.height),
      native: !p.hasAttribute("data-justif"),
      hangs: parseFloat(p.style.textIndent) < -1,
    };
    controller.destroy();
    p.remove();
    return out;
  });

  expect(result).toEqual({ linesBefore: 2, lines: 1, native: true, hangs: true });
});

test("unbreakable text wider than its column is broken inside it, not set on one line", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const p = document.createElement("p");
    p.textContent = "ISBN\u00a09780765377135978076537714297807653771599780765377166";
    p.style.cssText = "width: 200px; text-align: justify; overflow-wrap: break-word;";
    document.getElementById("host")!.append(p);
    const controller = window.__justif.justify(p, { hyphenate: false });
    await controller.ready;
    const range = document.createRange();
    range.selectNodeContents(p);
    const rows = new Set(Array.from(range.getClientRects(), (rect) => Math.round(rect.top)));
    const out = {
      severalLines: rows.size > 1,
      // a set line's last glyph protrudes by under a pixel
      insideColumn: range.getBoundingClientRect().right <= p.getBoundingClientRect().right + 1,
    };
    controller.destroy();
    p.remove();
    return out;
  });

  expect(result).toEqual({ severalLines: true, insideColumn: true });
});

test("one-line native elements promote and demote as their measure changes", async ({ page }) => {
  const initial = await page.evaluate(async () => {
    const wrapper = document.createElement("div");
    wrapper.style.width = "1000px";
    const p = document.createElement("p");
    p.id = "responsive-single-line";
    p.style.textAlign = "justify";
    p.innerHTML =
      "A responsive paragraph stays native while it fits, then uses total-fit breaking " +
      "at a narrow measure.";
    wrapper.append(p);
    document.getElementById("host")!.append(wrapper);
    const before = { html: p.innerHTML, style: p.getAttribute("style") };
    let relayouts = 0;
    const controller = window.__justif.justify(p, {
      protrusion: false,
      hangingPunctuation: "none",
      expansion: false,
      onRelayout: () => relayouts++,
    });
    await controller.ready;
    Object.assign(window, {
      __singleLineCase: { wrapper, p, controller, before, relayouts: () => relayouts },
    });
    return {
      enhanced: p.hasAttribute("data-justif"),
      html: p.innerHTML,
      style: p.getAttribute("style"),
      before,
      relayouts,
    };
  });
  expect(initial.enhanced).toBe(false);
  expect({ html: initial.html, style: initial.style }).toEqual(initial.before);
  expect(initial.relayouts).toBe(0);

  await page.evaluate(() => {
    const c = (window as unknown as { __singleLineCase: { wrapper: HTMLElement } })
      .__singleLineCase;
    c.wrapper.style.width = "230px";
  });
  await page.waitForFunction(() =>
    document.getElementById("responsive-single-line")!.hasAttribute("data-justif"),
  );
  const narrow = await page.evaluate(() => {
    const p = document.getElementById("responsive-single-line")!;
    return {
      lines: window.__justifLines(p).lines.length,
      relayouts: (
        window as unknown as { __singleLineCase: { relayouts(): number } }
      ).__singleLineCase.relayouts(),
    };
  });
  expect(narrow.lines).toBeGreaterThan(1);
  expect(narrow.relayouts).toBe(1);

  await page.evaluate(() => {
    const c = (window as unknown as { __singleLineCase: { wrapper: HTMLElement } })
      .__singleLineCase;
    c.wrapper.style.width = "1000px";
  });
  await page.waitForFunction(
    () => !document.getElementById("responsive-single-line")!.hasAttribute("data-justif"),
  );
  const wideAgain = await page.evaluate(() => {
    const c = (
      window as unknown as {
        __singleLineCase: {
          wrapper: HTMLElement;
          p: HTMLElement;
          controller: { destroy(): void };
          before: { html: string; style: string | null };
          relayouts(): number;
        };
      }
    ).__singleLineCase;
    const out = {
      html: c.p.innerHTML,
      style: c.p.getAttribute("style"),
      before: c.before,
      relayouts: c.relayouts(),
    };
    c.controller.destroy();
    c.wrapper.remove();
    return out;
  });
  expect({ html: wideAgain.html, style: wideAgain.style }).toEqual(wideAgain.before);
  expect(wideAgain.relayouts).toBe(2);
});

test("lastLineMinWidth never renders a shorter ending than OFF (real-text sweep)", async ({
  page,
}) => {
  // Regression for the bounded-fallback plateau inversion: capped ending
  // costs tie, and before the compare-and-pick fallback the tie resolved
  // against a different candidate set than OFF's, sometimes choosing
  // strictly shorter endings (found by review at exactly these widths —
  // mock-measure unit sweeps never reproduced it, real fonts required).
  const results = await page.evaluate(async () => {
    const text = document.querySelectorAll("#host p")[1]!.textContent!;
    const host = document.getElementById("host")!;
    const endingWidth = async (widthPx: number, opts: object) => {
      const p = document.createElement("p");
      p.textContent = text;
      p.style.cssText = `width: ${widthPx}px; text-align: justify;`;
      host.append(p);
      const ctl = window.__justif.justify(p, {
        hyphenate: window.__justif.hyphenateEnUS,
        protrusion: false,
        hangingPunctuation: "none",
        expansion: false,
        ...opts,
      });
      await ctl.ready;
      const g = window.__justifLines(p);
      const last = g.lines[g.lines.length - 1]!;
      const w = last.right - last.left;
      ctl.destroy();
      p.remove();
      return w;
    };
    const out: Array<{ label: string; off: number; on: number }> = [];
    for (const { w, tracking } of [
      { w: 340, tracking: true },
      { w: 460, tracking: false },
      { w: 520, tracking: false },
    ]) {
      for (const v of [0.5, 0.75, 1]) {
        // Explicit 0: the option now DEFAULTS to 0.33, so an empty options
        // object is not an off baseline.
        const off = await endingWidth(w, { tracking, lastLineMinWidth: 0 });
        const on = await endingWidth(w, { tracking, lastLineMinWidth: v });
        out.push({ label: `w=${w} tracking=${tracking} v=${v}`, off, on });
      }
    }
    return out;
  });
  for (const { label, off, on } of results) {
    expect.soft(on, label).toBeGreaterThanOrEqual(off - 0.5);
  }
});

test("a max() text-indent re-resolves against the new measure on resize", async ({ page }) => {
  const text =
    "the quick brown fox jumps over the lazy dog while the small grey cat " +
    "watches from the garden wall and the old man walks slowly down the long " +
    "dusty road toward the quiet village where the children play beside the river.";
  await page.evaluate(async (content) => {
    const p = document.createElement("p");
    p.id = "capped-indent";
    p.setAttribute(
      "style",
      "width:300px; text-indent: max(-40px, -10%); padding-left: 40px; font-family: Georgia, serif",
    );
    p.textContent = content;
    document.body.append(p);
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(p, { expansion: false });
    await j.controller.ready;
  }, text);
  await waitForQuiescence(page, "#capped-indent");
  const hang = () =>
    page.evaluate(() => {
      const p = document.getElementById("capped-indent")!;
      const g = window.__justifLines(p);
      return {
        enhanced: p.hasAttribute("data-justif"),
        indent: g.lines[0]!.left - g.lines[1]!.left,
        overflow: Math.max(
          ...g.lines.slice(0, -1).map((line) => Math.abs(line.right - g.contentRight)),
        ),
      };
    });

  const narrow = await hang();
  await page.evaluate(() => {
    document.getElementById("capped-indent")!.style.width = "500px";
  });
  await page.waitForFunction(() => {
    const p = document.getElementById("capped-indent")!;
    const g = window.__justifLines(p);
    return g.lines[0]!.left - g.lines[1]!.left < -35;
  });
  await waitForQuiescence(page, "#capped-indent");
  const wide = await hang();
  await page.evaluate(() => {
    window.__justif.controller!.destroy();
    window.__justif.controller = null;
    document.getElementById("capped-indent")!.remove();
  });

  expect(narrow.enhanced).toBe(true);
  expect(narrow.indent).toBeCloseTo(-30, 0);
  expect(narrow.overflow).toBeLessThan(1.5);
  expect(wide.enhanced).toBe(true);
  expect(wide.indent).toBeCloseTo(-40, 0);
  expect(wide.overflow).toBeLessThan(1.5);
});

test("text-indent paragraphs: indented first line, all lines flush", async ({ page }) => {
  // Regression: the wrap-guarantee corrections compared an indented first
  // line against the full paragraph measure — positive indents left first
  // lines unprotected, and negative ones were "corrected" by roughly the
  // indent amount, so the browser re-wrapped them mid-line.
  // Body-level paragraph (not #host): default 16px font-SIZE, so 2em =
  // 32px — but the font FACE is pinned: on Linux WebKit the generic
  // `serif` resolves differently in canvas than in DOM rendering, which
  // sets every line a few px short (CI-only failure; macOS agrees with
  // itself). A deterministic face keeps this a text-indent test.
  const text =
    "the quick brown fox jumps over the lazy dog while the small grey cat " +
    "watches from the garden wall and the old man walks slowly down the long " +
    "dusty road toward the quiet village where the children play beside the " +
    "river under the tall green trees until the evening sun drops behind the " +
    "far hills and the fields grow dark and still and the last light fades " +
    "from the evening sky.";
  for (const c of [
    {
      name: "positive indent",
      style: "width:416px; text-indent: 2em; font-family: Georgia, serif",
      delta: 32,
    },
    // The classic hanging-indent idiom — padding-left gives the negative
    // indent room to start left of the other lines' edge.
    {
      name: "hanging indent",
      style: "width:416px; text-indent: -24px; padding-left: 24px; font-family: Georgia, serif",
      delta: -24,
    },
    // A reader caps an oversized hanging indent at a share of the measure: 6% of 416px.
    {
      name: "capped hanging indent",
      style:
        "width:416px; text-indent: max(-200px, -6%); padding-left: 30px; font-family: Georgia, serif",
      delta: -24.96,
    },
  ]) {
    await page.evaluate(
      async ([style, content]) => {
        const p = document.createElement("p");
        p.id = "indented";
        p.setAttribute("style", style!);
        p.textContent = content!;
        document.body.append(p);
        const j = window.__justif;
        j.controller?.destroy();
        j.controller = j.justify(p, { expansion: false });
        await j.controller.ready;
      },
      [c.style, text],
    );
    await waitForQuiescence(page, "#indented");
    const g = await page.evaluate(() => {
      const p = document.getElementById("indented")!;
      const lines = window.__justifLines(p);
      window.__justif.controller!.destroy();
      window.__justif.controller = null;
      p.remove();
      return lines;
    });
    expect(g.lines.length, c.name).toBeGreaterThan(3);
    const indent = g.lines[0]!.left - g.lines[1]!.left;
    expect(indent, `${c.name}: first line vs second line left`).toBeGreaterThan(c.delta - 2);
    expect(indent, `${c.name}: first line vs second line left`).toBeLessThan(c.delta + 2);
    for (const [i, line] of g.lines.entries()) {
      if (i === g.lines.length - 1) continue;
      expect
        .soft(
          Math.abs(line.right - g.contentRight),
          `${c.name}: line ${i} "${line.texts.slice(0, 5).join(" ")}"`,
        )
        .toBeLessThan(1.5);
    }
  }
});

test("a line that ends where a painted inline closes is set to its measure", async ({ page }) => {
  // The inline's bounding rect is the union of the lines it crosses. When an
  // earlier one ends in a comma that hangs past the measure, the union ends
  // past the measure too, and read as the closing line's painted end it set
  // that line short by the hang.
  await openFixture(page);
  const result = await page.evaluate(async () => {
    const words =
      "the lovely, palace had, no other, occupant for, the king, had left, her at, the entrance, " +
      "which closed, behind her, and in, all the, magnificent rooms, there appeared, to be no other";
    // a host's highlight: a painted inline with a zero-width handle at each end
    const handle =
      '<span style="position:relative">\u2060<span style="position:absolute"></span>\u2060</span>';
    const set = async (width: number, html: string) => {
      const p = document.createElement("p");
      p.style.cssText = `width:${width}px;font:17px/1.5 Georgia,serif;margin:0`;
      p.innerHTML = html;
      document.getElementById("host")!.replaceChildren(p);
      p.scrollIntoView({ block: "center" });
      const controller = window.__justif.justify(p, { hyphenate: window.__justif.hyphenateEnUS });
      await controller.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const geometry = window.__justifLines(p);
      controller.destroy();
      p.remove();
      return geometry;
    };
    const out: { width: number; plain: number; painted: number }[] = [];
    for (let width = 280; width <= 440; width += 4) {
      const plain = await set(width, words);
      const [first, second] = plain.lines.map((line) => line.texts.join(" "));
      // the painted inline crosses a line that ends in a hung comma and closes on one that ends in a letter
      if (plain.lines.length < 4 || !first!.endsWith(",") || /[,-]$/.test(second!)) continue;
      const marked = `${first} ${second}`;
      const painted = await set(
        width,
        words.replace(marked, `<span style="background:#fe8">${handle}${marked}${handle}</span>`),
      );
      out.push({
        width,
        plain: plain.lines[1]!.right - plain.contentRight,
        painted: painted.lines[1]!.right - painted.contentRight,
      });
    }
    return out;
  });

  expect(result.length, "widths where the inline crosses a hung comma").toBeGreaterThan(3);
  for (const measure of result) {
    expect(
      Math.abs(measure.painted - measure.plain),
      `the closing line's end at ${measure.width}px, against the same line unpainted`,
    ).toBeLessThan(1);
  }
});

test("a URL wider than the line is broken inside it where the author's CSS breaks inside words", async ({
  page,
}) => {
  await openFixture(page);
  const result = await page.evaluate(async () => {
    const prose =
      "Some background on his story was taken from his online biography, " +
      "http://mentalathlete.wordpress.com/about/in-melbourne-memory-athletes-open-up-shop/, and the rest of it from " +
      "personal correspondence over several years.";
    const set = async (css: string, width: number) => {
      const p = document.createElement("p");
      p.style.cssText = `width:${width}px;font:17px/1.5 Georgia,serif;margin:0;${css}`;
      p.textContent = prose;
      document.getElementById("host")!.replaceChildren(p);
      const controller = window.__justif.justify(p, { hyphenate: window.__justif.hyphenateEnUS });
      await controller.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const range = document.createRange();
      range.selectNodeContents(p);
      const inkEnd = Math.max(...Array.from(range.getClientRects(), (rect) => rect.right));
      // rows that end short of the column: only a paragraph's last line may
      const rows = new Map<number, number>();
      for (const rect of range.getClientRects()) {
        if (rect.width > 0) {
          const top = Math.round(rect.top);
          rows.set(top, Math.max(rows.get(top) ?? 0, rect.right));
        }
      }
      const edge = p.getBoundingClientRect().right;
      const read = () => ({
        over: inkEnd - edge,
        set: p.hasAttribute("data-justif"),
        shortRows: Array.from(rows.values()).filter((right) => edge - right > 8).length,
        rows: rows.size,
      });
      const narrow = read();
      // widened until the word fits, the paragraph is justif's again
      p.style.width = "900px";
      await new Promise((resolve) => setTimeout(resolve, 300));
      const wide = p.hasAttribute("data-justif");
      controller.destroy();
      p.remove();
      return { ...narrow, wide };
    };
    return {
      breaking: await set("overflow-wrap:break-word", 260),
      anywhere: await set("overflow-wrap:anywhere", 260),
      breakAll: await set("word-break:break-all", 260),
      plain: await set("", 260),
      // every word fits this measure, so the licence to break inside one changes nothing
      roomy: await set("overflow-wrap:break-word", 620),
    };
  });

  // justif broke the URL itself: nothing runs past the column but a hung mark, and every line but the last is full
  for (const narrow of [result.breaking, result.anywhere]) {
    expect(narrow.set).toBe(true);
    expect(narrow.over).toBeLessThan(8);
    expect(narrow.rows).toBeGreaterThan(5);
    expect(narrow.shortRows).toBeLessThanOrEqual(1);
  }
  expect(result.breaking.wide).toBe(true);
  // break-all breaks every word between any two letters, which is the browser's to lay out
  expect(result.breakAll.over).toBeLessThan(1);
  expect(result.breakAll.set).toBe(false);
  expect(result.roomy.set).toBe(true);
  // with no licence to break inside a word, the word overflows natively too and the paragraph stays set
  expect(result.plain.set).toBe(true);
  expect(result.plain.over).toBeGreaterThan(20);
});

test("a short line is closed with a forced break when the next line's first run would fit beside it", async ({
  page,
}) => {
  // "Mishter Lusk[40]" is too wide for one line and the marker is welded to
  // "Lusk", so the first line is "Mishter" alone. Chromium 133 (the Android
  // WebView's) breaks a line where an element starts with no space before it:
  // "Lusk" fits beside "Mishter", so it pulled "Lusk" up and left the marker
  // on a row of its own.
  await openFixture(page);
  const result = await page.evaluate(async () => {
    const out: {
      width: number;
      forced: boolean;
      rows: number;
      markerRow: number;
      wordRow: number;
    }[] = [];
    // how wide the two words are on one row, set natively
    const probe = document.createElement("span");
    probe.style.cssText = "font:27px/1.4 Georgia,serif;white-space:nowrap";
    probe.textContent = "Mishter Lusk";
    document.getElementById("host")!.replaceChildren(probe);
    const twoWords = probe.getBoundingClientRect().width;
    for (let width = Math.ceil(twoWords) + 2; width <= Math.ceil(twoWords) + 40; width += 4) {
      const p = document.createElement("p");
      p.style.cssText = `width:${width}px;font:27px/1.4 Georgia,serif;margin:0`;
      p.innerHTML = 'Mishter Lusk<a href="#n">[40]</a>';
      document.getElementById("host")!.replaceChildren(p);
      const controller = window.__justif.justify(p, { hyphenate: window.__justif.hyphenateEnUS });
      await controller.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const segments = [...p.querySelectorAll<HTMLElement>(".justif-seg")];
      const rowOf = (text: string): number =>
        Math.round(
          (segments.find((segment) => segment.textContent?.includes(text))?.getBoundingClientRect()
            .top ?? NaN) - p.getBoundingClientRect().top,
        );
      // the model's own lines: "Mishter" alone, then the word with its marker
      if (p.hasAttribute("data-justif") && segments[0]?.textContent?.trim() === "Mishter") {
        out.push({
          width,
          forced: p.querySelector(".justif-soft-break") !== null,
          rows: new Set(segments.map((segment) => Math.round(segment.getBoundingClientRect().top)))
            .size,
          wordRow: rowOf("Lusk"),
          markerRow: rowOf("[40]"),
        });
      }
      controller.destroy();
      p.remove();
    }
    // too narrow for the second word to stand beside the first: nothing could be pulled up
    const narrow = document.createElement("p");
    narrow.style.cssText = `width:${Math.floor(twoWords) - 12}px;font:27px/1.4 Georgia,serif;margin:0`;
    narrow.innerHTML = 'Mishter Lusk<a href="#n">[40]</a>';
    document.getElementById("host")!.replaceChildren(narrow);
    const narrowController = window.__justif.justify(narrow, {
      hyphenate: () => [],
    } as object);
    await narrowController.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const forcedWhenNarrow = narrow.querySelector(".justif-soft-break") !== null;
    const narrowIsSet =
      narrow.hasAttribute("data-justif") &&
      narrow.querySelector(".justif-seg")?.textContent?.trim() === "Mishter";
    narrowController.destroy();
    narrow.remove();
    return { out, forcedWhenNarrow, narrowIsSet };
  });

  expect(result.narrowIsSet, "the narrow paragraph is set, its first word alone").toBe(true);
  expect(
    result.forcedWhenNarrow,
    "a forced break where the second word does not fit beside the first",
  ).toBe(false);
  expect(result.out.length, "widths where the first line is the first word alone").toBeGreaterThan(
    1,
  );
  for (const measure of result.out) {
    const at = `at ${measure.width}px`;
    expect(measure.forced, `the break after the first line is forced ${at}`).toBe(true);
    expect(measure.rows, `rows ${at}`).toBe(2);
    expect(measure.markerRow, `the marker sits on its word's row ${at}`).toBe(measure.wordRow);
  }
});

test("a line is not closed with a forced break for a next line that opens with marks that draw nothing", async ({
  page,
}) => {
  // A highlight opens with elements that hold a word joiner alone. They take no
  // room, so they "fit" beside any line: a full line then got a forced break,
  // which the browser wraps to a row of its own.
  await openFixture(page);
  const result = await page.evaluate(async () => {
    const words =
      "what it should have cost and the engine was not much faster one of the first duties " +
      "of a programmer would be to rebuild the code that supported it while others made it lighter";
    const marks = "<b>⁠</b><i>⁠⁠</i><b>⁠</b>";
    const forcedAt = async (html: string, width: number): Promise<number> => {
      const p = document.createElement("p");
      p.style.cssText = `width:${width}px;font:20px/28px Georgia,serif;margin:0`;
      p.innerHTML = html;
      document.getElementById("host")!.replaceChildren(p);
      const controller = window.__justif.justify(p, { hyphenate: () => [] } as object);
      await controller.ready;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const forced = p.querySelectorAll(".justif-soft-break").length;
      controller.destroy();
      p.remove();
      return forced;
    };
    const out: { width: number; before: string; plain: number; marked: number }[] = [];
    const all = words.split(" ");
    for (let width = 300; width <= 420; width += 8) {
      // the marks before each word in turn: at some of them they open a line
      for (let at = 4; at < all.length - 4; at += 1) {
        const marked = `${all.slice(0, at).join(" ")} ${marks}${all.slice(at).join(" ")}`;
        const plain = await forcedAt(words, width);
        const withMarks = await forcedAt(marked, width);
        if (withMarks !== plain) out.push({ width, before: all[at]!, plain, marked: withMarks });
      }
    }
    return out;
  });
  expect(result, "paragraphs that gained a forced break from the marks").toEqual([]);
});

const SHRINK_TO_FIT_BOXES = [
  {
    name: "alone in it",
    open: '<figcaption style="display:inline-block">',
    close: "</figcaption>",
  },
  {
    name: "above a credit line",
    open: '<figcaption style="display:inline-block">',
    close:
      '<p style="font:12px/18px Georgia,serif;margin:0">Photo: Tacoma Public Library</p></figcaption>',
  },
  {
    name: "under a picture",
    open: '<div style="display:inline-block"><div style="width:120px;height:40px;background:#ccc"></div>',
    close: "</div>",
  },
];

for (const box of SHRINK_TO_FIT_BOXES) {
  test(`a caption in a shrink-to-fit box stays as wide as its column, ${box.name}`, async ({
    page,
  }) => {
    // `figcaption{display:inline-block}` is as wide as its content needs, up to
    // the column. Set lines do not wrap, so they raise what the content needs.
    await openFixture(page);
    const result = await page.evaluate(async ({ open, close }) => {
      const out: { width: number; caption: number; rows: number; nativeRows: number }[] = [];
      const text =
        "An early photograph of the American Smelting and Refining Company’s Tacoma smelter " +
        "before a series of ever-higher smokestacks was constructed. The caption, from a 1906 " +
        "promotional book, reads “Tacoma Smelter by moonlight—the fires are never extinguished.”";
      for (let width = 300; width <= 420; width += 5) {
        const figure = document.createElement("figure");
        figure.style.cssText = `width:${width}px;margin:0;text-align:center`;
        figure.innerHTML = `${open}<p class="caption" style="font:15px/22px Georgia,serif;margin:0;text-align:justify">${text}</p>${close}`;
        document.getElementById("host")!.replaceChildren(figure);
        const p = figure.querySelector<HTMLElement>("p.caption")!;
        const nativeRows = Math.round(p.getBoundingClientRect().height / 22);
        const controller = window.__justif.justify(p, {
          hyphenate: window.__justif.hyphenateEnUS,
          protrusion: {},
          deferOffscreenCorrections: false,
        } as object);
        await controller.ready;
        for (let frames = 0; frames < 6; frames++) await new Promise(requestAnimationFrame);
        const caption = figure.firstElementChild!.getBoundingClientRect().width;
        if (caption > width + 0.5) {
          out.push({
            width,
            caption,
            rows: Math.round(p.getBoundingClientRect().height / 22),
            nativeRows,
          });
        }
        controller.destroy();
        figure.remove();
      }
      return out;
    }, box);
    expect(result, "captions wider than their column").toEqual([]);
  });
}
