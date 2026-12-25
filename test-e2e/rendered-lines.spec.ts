import { expect, test } from "@playwright/test";
import { openFixture } from "./helpers/fixture.js";

/**
 * renderedLines() hands a host the lines a paragraph was set in, element by
 * element, without a layout read.
 */

const PROSE =
  "In olden times when wishing still helped one, there lived a king whose daughters were all " +
  "beautiful; and the youngest was so beautiful that the sun itself, which has seen so much, " +
  "was astonished whenever it shone in her face. Close by the king's castle lay a great dark " +
  "forest, and under an old lime-tree in the forest was a well.";

test.beforeEach(async ({ page }) => {
  await openFixture(page);
});

test("each list holds the elements of one line, in the paragraph's order", async ({ page }) => {
  const wrong = await page.evaluate(async (prose) => {
    const host = document.getElementById("host")!;
    // sub- and superscripts and an emphasised word every few words: the boxes on a line do not share a top
    const marked = prose
      .split(" ")
      .map((word, at) =>
        at % 7 === 3
          ? `<sub>${word}</sub>`
          : at % 7 === 5
            ? `<sup>${word}</sup>`
            : at % 11 === 2
              ? `<em>${word}</em>`
              : word,
      )
      .join(" ");
    const widths = Array.from({ length: 40 }, (_, at) => 240 + at * 9);
    host.innerHTML = widths
      .map((width) => `<p style="width:${width}px;line-height:30px">${marked}</p>`)
      .join("");
    // so that every row is 30px whatever stands on it
    const style = host.appendChild(document.createElement("style"));
    style.textContent = "sub,sup{line-height:0}";
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(host.querySelectorAll("p"));
    await j.controller.ready;
    const found: string[] = [];
    for (const [at, p] of Array.from(host.querySelectorAll("p")).entries()) {
      const lines = j.renderedLines(p);
      if (lines === null) {
        found.push(`${widths[at]}px: not set`);
        continue;
      }
      const rows = Math.round(p.getBoundingClientRect().height / 30);
      if (lines.length !== rows)
        found.push(`${widths[at]}px: ${lines.length} lists for ${rows} lines`);
      const listed = lines.flat();
      const own = Array.from(p.querySelectorAll<HTMLElement>(".justif-seg, .justif-hyphen"));
      if (listed.length !== own.length || listed.some((element, index) => element !== own[index])) {
        found.push(`${widths[at]}px: the lists are not the paragraph's segments in order`);
      }
      // a line's elements stand on its 30px row, whatever their own boxes are
      const top = p.getBoundingClientRect().top;
      lines.forEach((line, row) => {
        for (const element of line) {
          const box = element.getBoundingClientRect();
          const middle = (box.top + box.bottom) / 2 - top;
          if (Math.floor(middle / 30) !== row) {
            found.push(`${widths[at]}px: "${element.textContent}" is listed on line ${row}`);
          }
        }
      });
    }
    return found.slice(0, 4);
  }, PROSE);
  expect(wrong).toEqual([]);
});

test("a blank line between two hard breaks is not listed, and the lines around it are", async ({
  page,
}) => {
  const lines = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    host.innerHTML = `<p style="width:400px">One line of verse here,<br><br>and after the blank line another.</p>`;
    const p = host.querySelector("p")!;
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify([p]);
    await j.controller.ready;
    return (
      j.renderedLines(p)?.map((line) => line.map((element) => element.textContent).join("")) ?? null
    );
  });
  expect(lines).toEqual(["One line of verse here,", "and after the blank line another."]);
});

test("a paragraph that is not set, or no longer set, has no lines", async ({ page }) => {
  const result = await page.evaluate(async (prose) => {
    const host = document.getElementById("host")!;
    host.innerHTML = `<p style="width:320px">${prose}</p><p style="width:320px">${prose}</p>`;
    const [set, never] = Array.from(host.querySelectorAll("p"));
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify([set!]);
    await j.controller.ready;
    const whileSet = j.renderedLines(set!)?.length ?? null;
    j.controller.destroy();
    j.controller = null;
    return { whileSet, after: j.renderedLines(set!), never: j.renderedLines(never!) };
  }, PROSE);
  expect(result.whileSet).toBeGreaterThan(3);
  expect(result.after).toBeNull();
  expect(result.never).toBeNull();
});
