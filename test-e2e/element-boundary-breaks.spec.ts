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

// A browser also breaks before an accent or a stress mark that follows a letter. Without the rule Chromium and
// Firefox take the break on this page; WebKit does not, and test/segments.test.ts holds the rule for it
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
      // Many elements to a line: each one's width rounds up, and some lines are left no room to spare
      const formula = `internationally <i>w</i>${mark}<sub>B</sub>(<i>X</i>) communication <i>X</i>, <i>K</i>, understandably <i>w</i>${mark}<sub>B</sub>(<i>K</i>) complicated <i>w</i>${mark}s extraordinary <i>w</i>${mark}<sub>B</sub>(<i>X</i>) circumstances, <i>K</i>.`;
      const prose = `${formula} ${formula}`;
      const widths = Array.from({ length: 200 }, (_, at) => 300 + at * 2.5);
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
          if (!after.textContent!.replace(/\u2060/g, "").startsWith(mark)) continue;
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
