import { expect, test } from "@playwright/test";
import { openFixture, waitForQuiescence } from "./helpers/fixture.js";

/**
 * Paragraphs with hard line breaks: the native structure a `<br>` keeps, how
 * each segment between breaks is set, and re-layout that must not lose a
 * break.
 */

test.beforeEach(async ({ page }) => {
  await openFixture(page);
});

test("hard breaks retain native structure, empty lines, and trailing-break height", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const p = document.createElement("p");
    p.style.cssText = "width:520px;line-height:24px;margin:0;text-align-last:center";
    p.innerHTML =
      '<span id="hard-break-inline" style="padding:0 3px;border:1px solid transparent">' +
      'Alpha beta gamma <br data-token="kept"> delta epsilon zeta.</span>' +
      "<br><br>Tail.<br>";
    document.getElementById("host")!.append(p);
    const originalHTML = p.innerHTML;
    const nativeText = p.innerText;
    const nativeHeight = p.getBoundingClientRect().height;

    const ctl = window.__justif.justify(p, {
      expansion: false,
      tracking: false,
      protrusion: false,
      hangingPunctuation: "none",
      lastLineMinWidth: 0,
    });
    await ctl.ready;
    const enhancedHTML = p.innerHTML;
    const enhancedHeight = p.getBoundingClientRect().height;
    const segmentTexts = [...p.querySelectorAll<HTMLElement>(".justif-seg")].map(
      (segment) => segment.textContent ?? "",
    );
    const output = {
      enhanced: p.hasAttribute("data-justif"),
      brCount: p.querySelectorAll("br").length,
      markedNested: p.querySelector("#hard-break-inline > br[data-token=kept]") !== null,
      nativeText,
      enhancedText: p.innerText,
      textAlignLast: getComputedStyle(p).textAlignLast,
      nativeHeight,
      enhancedHeight,
      trailingSpaceInSegment: segmentTexts.some((text) => /\s$/.test(text)),
      enhancedHTML,
    };
    ctl.destroy();
    return {
      ...output,
      restoredHTML: p.innerHTML,
      originalHTML,
    };
  });

  expect(result.enhanced).toBe(true);
  expect(result.brCount).toBe(4);
  expect(result.markedNested).toBe(true);
  expect(result.enhancedText).toBe(result.nativeText);
  expect(result.textAlignLast).toBe("center");
  expect(result.enhancedHeight).toBeCloseTo(result.nativeHeight, 1);
  expect(result.trailingSpaceInSegment).toBe(false);
  expect(result.enhancedHTML).not.toBe(result.originalHTML);
  expect(result.restoredHTML).toBe(result.originalHTML);
});

test("author NBSP indentation stays fixed when a hard-break segment soft-wraps", async ({
  page,
}) => {
  const sourceText = await page.evaluate(async () => {
    await document.fonts.load('16px "Junicode"');
    const p = document.createElement("p");
    p.id = "hard-break-author-nbsp";
    // Keep the first correction parked so the test observes the provisional
    // DOM too. Scrolling it into view below promotes the measured correction.
    p.style.cssText =
      'width:160px;margin:3000px 0 0;font:16px/1.45 "Junicode",Georgia,serif;' +
      "text-align:justify;padding:0;border:0";
    p.innerHTML = "Prelude.<br data-hard>" + "\u00A0\u00A0\u00A0\u00A0With gently smiling jaws!”";
    document.getElementById("host")!.replaceChildren(p);
    const sourceText = p.innerText;
    const j = window.__justif;
    j.controller = j.justify(p, { hyphenate: j.hyphenateEnUS });
    await j.controller.ready;
    return sourceText;
  });

  const readState = () =>
    page.evaluate(() => {
      const p = document.getElementById("hard-break-author-nbsp")!;
      const rectOf = (needle: string): DOMRect => {
        const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
          const at = (node.nodeValue ?? "").indexOf(needle);
          if (at < 0) continue;
          range.setStart(node, at);
          range.setEnd(node, at + needle.length);
          return range.getBoundingClientRect();
        }
        throw new Error(`missing text: ${needle}`);
      };
      const box = p.getBoundingClientRect();
      const cs = getComputedStyle(p);
      const contentLeft = box.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
      const withRect = rectOf("With");
      const jawsRect = rectOf("jaws!”");
      const fixed = [...p.querySelectorAll<HTMLElement>(".justif-seg")].find((segment) =>
        (segment.textContent ?? "").startsWith("\u00A0\u00A0\u00A0\u00A0With"),
      )!;
      const adjustable = [...p.querySelectorAll<HTMLElement>(".justif-seg")].find((segment) =>
        (segment.textContent ?? "").includes("gently smiling"),
      )!;
      return {
        enhanced: p.hasAttribute("data-justif"),
        brCount: p.querySelectorAll("br[data-hard]").length,
        lines: window.__justifLines(p).lines.length,
        renderedText: p.innerText,
        indent: withRect.left - contentLeft,
        nextLineDelta: jawsRect.top - withRect.top,
        fixedText: fixed.textContent,
        fixedWordSpacing: parseFloat(getComputedStyle(fixed).wordSpacing),
        adjustableWordSpacing: parseFloat(getComputedStyle(adjustable).wordSpacing),
      };
    });

  const provisional = await readState();

  await page.locator("#hard-break-author-nbsp").evaluate((p) => p.scrollIntoView());
  await page.waitForFunction(() => {
    const segments = [
      ...document.querySelectorAll<HTMLElement>("#hard-break-author-nbsp .justif-seg"),
    ];
    // Wait for the soft wrap to have happened; the settling itself is what
    // waitForQuiescence below is for. This used to require a zero end margin,
    // which stopped being true once protrusion was measured from the font — a
    // line ending mid-sentence now carries its own small hang.
    return segments.some((segment) => (segment.textContent ?? "").includes("gently smiling"));
  });
  await waitForQuiescence(page, "#hard-break-author-nbsp");

  const settled = await readState();

  for (const state of [provisional, settled]) {
    expect.soft(state.enhanced).toBe(true);
    expect.soft(state.brCount).toBe(1);
    expect.soft(state.lines).toBe(3); // prelude + two internally wrapped verse lines
    expect.soft(state.renderedText).toBe(sourceText);
    expect.soft(state.fixedText).toBe("\u00A0\u00A0\u00A0\u00A0With");
    expect.soft(state.fixedWordSpacing).toBeCloseTo(0, 3);
    expect.soft(state.adjustableWordSpacing).toBeGreaterThan(1);
    expect.soft(state.indent).toBeGreaterThan(12);
    expect.soft(state.indent).toBeLessThan(30);
    expect.soft(state.nextLineDelta).toBeGreaterThan(10);
  }
});

test("hidden hard breaks are ignored while clear behavior stays native", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const hidden = document.createElement("p");
    hidden.style.width = "220px";
    hidden.innerHTML =
      "Alpha beta gamma delta <br data-hidden style='display:none'> epsilon zeta eta theta " +
      "iota kappa lambda mu nu xi omicron pi rho sigma tau.";
    const clear = document.createElement("p");
    clear.style.width = "220px";
    clear.innerHTML = "Alpha beta<br style='clear:both'>gamma delta.";
    document.getElementById("host")!.append(hidden, clear);
    const hiddenText = hidden.innerText;
    const skips = new Map<HTMLElement, string>();
    const ctl = window.__justif.justify([hidden, clear], {
      lastLineMinWidth: 0,
      onSkip: (paragraph: HTMLElement, reason: string) => skips.set(paragraph, reason),
    } as object);
    await ctl.ready;
    const output = {
      hiddenEnhanced: hidden.hasAttribute("data-justif"),
      hiddenBreakCount: hidden.querySelectorAll("br").length,
      hiddenTextPreserved: hidden.innerText === hiddenText,
      hiddenSkip: skips.get(hidden),
      clearEnhanced: clear.hasAttribute("data-justif"),
      clearSkip: skips.get(clear),
    };
    ctl.destroy();
    return output;
  });

  expect(result.hiddenEnhanced).toBe(true);
  expect(result.hiddenBreakCount).toBe(0);
  expect(result.hiddenTextPreserved).toBe(true);
  expect(result.hiddenSkip).toBeUndefined();
  expect(result.clearEnhanced).toBe(false);
  expect(result.clearSkip).toContain("clear");
});

test("a hard break with a non-inline display sets like a plain one", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName === "firefox",
    "the app runs WebKit and Chromium; Firefox lays some of these out differently",
  );
  const result = await page.evaluate(async () => {
    const style = document.createElement("style");
    style.textContent = ".br-block { display: block; }";
    document.head.append(style);
    const make = (html: string): HTMLParagraphElement => {
      const p = document.createElement("p");
      p.style.cssText = "width:240px;line-height:24px;margin:0;text-align:justify";
      p.innerHTML = html;
      return p;
    };
    const prose =
      "Alpha beta gamma delta epsilon zeta eta<br%>theta iota kappa lambda mu nu xi omicron " +
      "pi rho sigma tau upsilon<br%>phi chi psi omega.";
    const shapes = [
      ...[
        "<br style='display:block'>",
        "<br style='display:block;height:40px;padding:10px;border-top:5px solid'>",
        "<br style='display:flex'>",
        "<br style='display:list-item'>",
      ].map((br) => [prose.replaceAll("<br%>", br), prose.replaceAll("<br%>", "<br>")]),
      // calibre's blank line: `.calibreN { display: block }` on a pair of <br>s
      ...[
        "Stimmler's experiment is as follows:<br%><br%>",
        "Alpha beta gamma.<br%><br%>Delta epsilon zeta eta theta iota kappa lambda.",
        "<br%>Alpha beta gamma delta epsilon zeta eta theta.",
      ].map((html) => [
        html.replaceAll("<br%>", "<br class='br-block'>"),
        html.replaceAll("<br%>", "<br>"),
      ]),
    ];
    const pairs = shapes.map(([block, plain]) => ({ block: make(block!), plain: make(plain!) }));
    const floated = make(prose.replaceAll("<br%>", "<br style='float:left'>"));
    const positioned = make(prose.replaceAll("<br%>", "<br style='position:absolute'>"));
    const all = [...pairs.flatMap(({ block, plain }) => [block, plain]), floated, positioned];
    document.getElementById("host")!.append(...all);
    const native = new Map<HTMLElement, number>(
      all.map((p) => [p, p.getBoundingClientRect().height]),
    );
    const skips = new Map<HTMLElement, string>();
    const ctl = window.__justif.justify(all, {
      lastLineMinWidth: 0,
      onSkip: (paragraph: HTMLElement, reason: string) => skips.set(paragraph, reason),
    } as object);
    await ctl.ready;
    const set = (p: HTMLElement) => ({
      enhanced: p.hasAttribute("data-justif"),
      skip: skips.get(p),
      native: native.get(p),
      height: p.getBoundingClientRect().height,
      lines: p.hasAttribute("data-justif") ? window.__justifLines(p).lines.length : 0,
      segments: [...p.querySelectorAll(".justif-seg")].map((s) => s.textContent).join("|"),
      breaks: p.querySelectorAll("br").length,
    });
    const output = {
      pairs: pairs.map(({ block, plain }) => ({ block: set(block), plain: set(plain) })),
      floatedSkip: skips.get(floated),
      positionedSkip: skips.get(positioned),
    };
    ctl.destroy();
    style.remove();
    return output;
  });

  for (const { block, plain } of result.pairs) {
    expect(plain.enhanced).toBe(true);
    expect(block).toEqual(plain);
  }
  expect(result.floatedSkip).toBe("<br> with float: left");
  expect(result.positionedSkip).toBe("<br> with position: absolute");
});

test("a leading hard break consumes first-line indentation", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const p = document.createElement("p");
    p.style.cssText = "width:200px;text-indent:100px;line-height:24px;margin:0";
    p.innerHTML = "<br>Alpha beta gamma delta";
    document.getElementById("host")!.append(p);
    const nativeHeight = p.getBoundingClientRect().height;
    const ctl = window.__justif.justify(p, {
      expansion: false,
      tracking: false,
      protrusion: false,
      hangingPunctuation: "none",
      lastLineMinWidth: 0,
    });
    await ctl.ready;
    return {
      enhanced: p.hasAttribute("data-justif"),
      brCount: p.querySelectorAll("br").length,
      textLines: window.__justifLines(p).lines.length,
      nativeHeight,
      enhancedHeight: p.getBoundingClientRect().height,
    };
  });

  expect(result.enhanced).toBe(true);
  expect(result.brCount).toBe(1);
  expect(result.textLines).toBe(1);
  expect(result.enhancedHeight).toBeCloseTo(result.nativeHeight, 1);
});

test("hard-break paragraphs re-layout on resize without losing their breaks", async ({ page }) => {
  const before = await page.evaluate(async () => {
    const p = document.createElement("p");
    p.id = "hard-break-resize";
    p.style.width = "440px";
    p.innerHTML =
      "The first forced segment contains enough ordinary prose to choose several balanced " +
      "lines when the available measure changes.<br data-hard>" +
      "The second segment independently chooses its lines while the authored break between " +
      "the two passages remains a real element.";
    document.getElementById("host")!.replaceChildren(p);
    const sourceText = p.innerText;
    const j = window.__justif;
    j.controller = j.justify(p, {
      expansion: false,
      tracking: false,
      protrusion: false,
      hangingPunctuation: "none",
      lastLineMinWidth: 0,
    });
    await j.controller.ready;
    return {
      lines: window.__justifLines(p).lines.length,
      sourceText,
    };
  });
  await waitForQuiescence(page, "#hard-break-resize");

  await page.evaluate(() => {
    document.getElementById("hard-break-resize")!.style.width = "230px";
  });
  await page.waitForFunction(
    (previousLines) =>
      window.__justifLines(document.getElementById("hard-break-resize")!).lines.length >
      previousLines,
    before.lines,
  );
  await waitForQuiescence(page, "#hard-break-resize");

  const after = await page.evaluate(() => {
    const p = document.getElementById("hard-break-resize")!;
    const geometry = window.__justifLines(p);
    return {
      enhanced: p.hasAttribute("data-justif"),
      brCount: p.querySelectorAll("br[data-hard]").length,
      text: p.innerText,
      lines: geometry.lines.length,
      maxOverflow: Math.max(...geometry.lines.map((line) => line.right - geometry.contentRight)),
    };
  });

  expect(after.enhanced).toBe(true);
  expect(after.brCount).toBe(1);
  expect(after.text).toBe(before.sourceText);
  expect(after.lines).toBeGreaterThan(before.lines);
  expect(after.maxOverflow).toBeLessThan(0.75);
});

test("hard-break segments keep their global line offset beside a drop cap", async ({ page }) => {
  await page.evaluate(async () => {
    const style = document.createElement("style");
    style.textContent = `
      #dropcap-hard-break {
        width: 356px;
        margin: 0;
        font: 17.6px/24.3px Georgia, serif;
        text-align: justify;
      }
      #dropcap-hard-break::first-letter {
        float: left;
        padding-right: 6px;
        font-size: 70px;
        line-height: 0.8;
      }
    `;
    document.head.append(style);
    const p = document.createElement("p");
    p.id = "dropcap-hard-break";
    p.innerHTML =
      "Among friends,<br data-hard>none deserves to be more accurately developed " +
      "than the tendency to break and control the violence of faction.";
    document.getElementById("host")!.append(p);
    const ctl = window.__justif.justify(p, { lastLineMinWidth: 0 });
    await ctl.ready;
  });
  await waitForQuiescence(page, "#dropcap-hard-break");

  const result = await page.evaluate(() => {
    const p = document.getElementById("dropcap-hard-break")!;
    const box = p.getBoundingClientRect();
    const afterBreak = [...p.querySelectorAll<HTMLElement>(".justif-seg")].find((segment) =>
      (segment.textContent ?? "").trimStart().startsWith("none"),
    );
    return {
      enhanced: p.hasAttribute("data-justif"),
      brCount: p.querySelectorAll("br[data-hard]").length,
      left: box.left,
      afterBreakLeft: afterBreak?.getBoundingClientRect().left,
    };
  });

  expect(result.enhanced).toBe(true);
  expect(result.brCount).toBe(1);
  expect(result.afterBreakLeft).toBeGreaterThan(result.left + 40);
});

test("text-align-last justify sets every hard-terminated segment as a rectangle", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const p = document.createElement("p");
    p.style.cssText = "text-align:justify;text-align-last:justify";
    p.innerHTML = "Alpha beta gamma delta epsilon<br data-hard>Alpha beta gamma delta epsilon";
    document.getElementById("host")!.append(p);
    p.style.textAlignLast = "auto";
    const range = document.createRange();
    range.selectNodeContents(p.firstChild!);
    p.style.width = `${range.getBoundingClientRect().width + 10}px`;
    p.style.textAlignLast = "justify";
    const originalStyle = p.getAttribute("style");
    const ctl = window.__justif.justify(p, {
      expansion: false,
      tracking: false,
      protrusion: false,
      hangingPunctuation: "none",
      lastLineMinWidth: 0,
    });
    await ctl.ready;
    const geometry = window.__justifLines(p);
    const output = {
      enhanced: p.hasAttribute("data-justif"),
      brCount: p.querySelectorAll("br[data-hard]").length,
      textAlignLast: getComputedStyle(p).textAlignLast,
      gaps: geometry.lines.map((line) => geometry.contentRight - line.right),
    };
    ctl.destroy();
    return {
      ...output,
      restoredStyle: p.getAttribute("style"),
      originalStyle,
    };
  });

  expect(result.enhanced).toBe(true);
  expect(result.brCount).toBe(1);
  expect(result.textAlignLast).toBe("left");
  expect(result.gaps).toHaveLength(2);
  for (const gap of result.gaps) expect(Math.abs(gap)).toBeLessThan(0.75);
  expect(result.restoredStyle).toBe(result.originalStyle);
});

test("short lines keep their breaks when the next line would fit beside them", async ({ page }) => {
  const result = await page.evaluate(async () => {
    await document.fonts.load('20px "Junicode"');
    const texts = [
      "By far the most common skin condition you will encounter is the decubitus ulcer, also " +
        "known as a bedsore. If you lie in the same position for too long without moving, " +
        "pressure on the skin prevents adequate blood flow, causing the skin to weaken.",
      "Cicely Saunders founded St. Christopher’s Hospice in London in 1967 and was knighted " +
        "by Queen Elizabeth for her efforts.",
      "practicing, 10–12, 13, 64, 67, 72, 85, 197; chess bots, 11; Chessly, 28, 62, 229",
    ];
    const host = document.getElementById("host")!;
    const paragraphs: HTMLElement[] = [];
    for (let width = 40; width <= 260; width += 1) {
      for (const family of ['"Junicode",serif', "Georgia,serif"]) {
        for (const text of texts) {
          const p = document.createElement("p");
          p.lang = "en-US";
          p.style.cssText = `width:${width}px;margin:0 0 8px;font:20px/1.4 ${family};text-align:justify`;
          p.textContent = text;
          host.append(p);
          paragraphs.push(p);
        }
      }
    }
    const ctl = window.__justif.justify(paragraphs, { hyphenate: window.__justif.hyphenateEnUS });
    await ctl.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rowOf = (node: Node, last: boolean): number => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0);
      const rect = last ? rects[rects.length - 1] : rects[0];
      return rect === undefined ? NaN : Math.round(rect.top + rect.height / 2);
    };
    const merged: string[] = [];
    let set = 0;
    for (const p of paragraphs) {
      if (!p.hasAttribute("data-justif")) continue;
      set++;
      const segments = [...p.querySelectorAll<HTMLElement>(".justif-seg")];
      for (let i = 1; i < segments.length; i++) {
        const before = segments[i - 1]!;
        const after = segments[i]!;
        // a joint between two segments ends a line
        const between = document.createRange();
        between.setStartAfter(before);
        between.setEndBefore(after);
        const gap = between.cloneContents();
        const isJoint =
          gap.querySelector(".justif-break,.justif-hyphen,.justif-soft-break,.justif-joint") !==
            null || /\s/.test(gap.textContent ?? "");
        if (isJoint && rowOf(before, true) === rowOf(after, false)) {
          merged.push(`${p.style.width}: "${before.textContent}" + "${after.textContent}"`);
        }
      }
    }
    ctl.destroy();
    return { set, total: paragraphs.length, merged };
  });

  expect(result.set).toBeGreaterThan(result.total / 2);
  expect(result.merged).toEqual([]);
});

test("a centred text-align-last moves only the paragraph's real last line", async ({ page }) => {
  const shifted = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const paragraphs: HTMLElement[] = [];
    for (let width = 40; width <= 120; width += 2) {
      const p = document.createElement("p");
      p.style.cssText = `width:${width}px;margin:0 0 8px;font:20px/1.4 Georgia,serif;text-align:justify;text-align-last:center`;
      p.textContent =
        "practicing, 10–12, 13, 64, 67, 72, 85, 197; chess bots, 11; Chessly, 28, 62, 229";
      host.append(p);
      paragraphs.push(p);
    }
    const ctl = window.__justif.justify(paragraphs, {});
    await ctl.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const found: string[] = [];
    for (const p of paragraphs) {
      if (!p.hasAttribute("data-justif")) continue;
      const left = p.getBoundingClientRect().left;
      const rows = window.__justifLines(p).lines;
      for (const row of rows.slice(0, -1)) {
        if (row.left - left > 4)
          found.push(`${p.style.width}: row at +${(row.left - left).toFixed(1)}px`);
      }
    }
    ctl.destroy();
    return found;
  });

  expect(shifted).toEqual([]);
});
