import { expect, test } from "@playwright/test";
import { openFixture } from "./helpers/fixture.js";

/**
 * A browser breaks after an ellipsis, a question mark or an interrobang when
 * a letter follows with no space. Inside a line segment nothing breaks; at a
 * boundary between two elements the line has to forbid it.
 *
 * WebKit also breaks after a closing double quote. No paragraph here makes it
 * take that break: test/segments.test.ts holds the rule on every engine.
 */

test.beforeEach(async ({ page }) => {
  await openFixture(page);
});

for (const [name, mark] of [
  ["an ellipsis", "…"],
  ["a question mark", "?"],
  ["an interrobang", "‽"],
] as const) {
  test(`a set line does not break after ${name} where an element starts with no space`, async ({
    page,
  }) => {
    const broken = await page.evaluate(async (mark) => {
      const host = document.getElementById("host")!;
      const words =
        "there lived a king whose daughters were all beautiful and the youngest was so".split(" ");
      // Every third word is followed by the mark and an element, with no space between. The commas hang at a
      // line's end, and a line that hangs is the one a browser breaks early when it can
      const prose = words
        .map((word, at) =>
          at % 3 === 1 ? `${word}${mark}<i>${words[(at + 5) % words.length]}</i>` : word,
        )
        .join(", ");
      const widths = Array.from({ length: 80 }, (_, at) => 220 + at * 3);
      host.innerHTML = widths
        .map((width) => `<p style="width:${width}px">${prose} ${prose}</p>`)
        .join("");
      const j = window.__justif;
      j.controller?.destroy();
      j.controller = j.justify(host.querySelectorAll("p"));
      await j.controller.ready;
      await new Promise((resolve) => setTimeout(resolve, 500));
      const found: string[] = [];
      let checked = 0;
      for (const [at, p] of Array.from(host.querySelectorAll("p")).entries()) {
        if (!p.hasAttribute("data-justif")) continue;
        for (const element of p.querySelectorAll("i")) {
          const before = element.previousSibling;
          // a joint or a break between them is a place justif itself broke the line
          if (!(before instanceof HTMLElement) || !before.classList.contains("justif-seg"))
            continue;
          checked++;
          const [last, first] = [before.getBoundingClientRect(), element.getBoundingClientRect()];
          if (Math.abs(last.top - first.top) > 4) {
            found.push(
              `${widths[at]}px: "${before.textContent!.slice(-18)}" | "${element.textContent}"`,
            );
          }
        }
      }
      return { found: found.slice(0, 4), checked };
    }, mark);
    expect(broken.checked).toBeGreaterThan(100);
    expect(broken.found).toEqual([]);
  });
}

// A browser also breaks before an accent or a stress mark that follows a letter. Without the rule Firefox takes
// the break on this page; Chromium and WebKit take it only on a line with no room to spare
for (const [name, mark] of [
  ["an acute accent", "\u00B4"],
  ["a primary stress mark", "\u02C8"],
  ["a secondary stress mark", "\u02CC"],
] as const) {
  test(`a set line does not break before ${name} where an element ends on a letter`, async ({
    page,
  }) => {
    const broken = await page.evaluate(async (mark) => {
      const host = document.getElementById("host")!;
      // Long words end many lines on a hyphen, and a hyphen that hangs leaves its line no room to spare
      const words =
        "international communication was understandably complicated by extraordinary circumstances".split(
          " ",
        );
      const prose = words
        .map((word, at) => (at % 3 === 1 ? `<i>is</i>${mark}s ${word}` : word))
        .join(" ");
      const widths = Array.from({ length: 80 }, (_, at) => 220 + at * 3);
      host.innerHTML = widths
        .map((width) => `<p style="width:${width}px">${prose} ${prose}</p>`)
        .join("");
      const j = window.__justif;
      j.controller?.destroy();
      j.controller = j.justify(host.querySelectorAll("p"));
      await j.controller.ready;
      await new Promise((resolve) => setTimeout(resolve, 500));
      const found: string[] = [];
      let checked = 0;
      for (const [at, p] of Array.from(host.querySelectorAll("p")).entries()) {
        if (!p.hasAttribute("data-justif")) continue;
        for (const element of p.querySelectorAll("i")) {
          const after = element.nextSibling;
          if (!(after instanceof HTMLElement) || !after.classList.contains("justif-seg")) continue;
          checked++;
          const [last, first] = [element.getBoundingClientRect(), after.getClientRects()[0]!];
          if (Math.abs(last.top - first.top) > 4) {
            found.push(
              `${widths[at]}px: "${element.textContent}" | "${after.textContent!.slice(0, 18)}"`,
            );
          }
        }
      }
      return { found: found.slice(0, 4), checked };
    }, mark);
    expect(broken.checked).toBeGreaterThan(100);
    expect(broken.found).toEqual([]);
  });
}
