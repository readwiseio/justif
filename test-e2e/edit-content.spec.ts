import { expect, test } from "@playwright/test";
import { enhance, openFixture } from "./helpers/fixture.js";

/**
 * A host changes the content of enhanced paragraphs through `editContent()`:
 * its edit runs on the author DOM, and the lines are set again from the result.
 */

test.beforeEach(async ({ page }) => {
  await openFixture(page);
  await enhance(page, { hyphenate: true });
});

test("an element wrapped around a passage during the edit is on the lines after it", async ({
  page,
}) => {
  const result = await page.evaluate(() => {
    const words = (el: Element) => el.textContent!.replace(/[\s⁠]+/g, " ").trim();
    const p2 = document.getElementById("p2")!;
    const mark = document.createElement("mark");
    let duringEdit = { justifMarkup: 0, emphasis: 0 };
    let author = "";
    window.__justif.controller!.editContent([p2], () => {
      const emphasis = p2.querySelectorAll("em");
      duringEdit = {
        justifMarkup:
          p2.querySelectorAll("[class^=justif-]").length + Number(p2.hasAttribute("data-justif")),
        emphasis: emphasis.length,
      };
      mark.append(...emphasis[0]!.childNodes);
      emphasis[0]!.append(mark);
      author = words(mark);
    });
    const shown = Array.from(p2.querySelectorAll("em mark"), words).join(" ");
    const enhanced = p2.hasAttribute("data-justif");
    window.__justif.controller!.destroy();
    return {
      duringEdit,
      enhanced,
      shown: shown === author && author.length > 0,
      restored: p2.querySelector("em > mark") === mark && p2.querySelectorAll("mark").length === 1,
    };
  });
  expect(result).toEqual({
    duringEdit: { justifMarkup: 0, emphasis: 1 },
    enhanced: true,
    shown: true,
    restored: true,
  });
});

test("a range from one target into the next is whole during the edit", async ({ page }) => {
  const text = await page.evaluate(() => {
    const [p1, p2] = [document.getElementById("p1")!, document.getElementById("p2")!];
    let selected = "";
    window.__justif.controller!.editContent([p1, p2], () => {
      const range = document.createRange();
      range.setStart(p1.lastChild!, (p1.lastChild as Text).data.lastIndexOf("cool"));
      range.setEnd(p2.firstChild!, "Now it so".length);
      selected = range.toString().replace(/\s+/g, " ");
    });
    return selected;
  });
  expect(text).toBe("cool fountain. Now it so");
});

test("an inline-block element added during the edit is set on a line", async ({ page }) => {
  const result = await page.evaluate(() => {
    const p1 = document.getElementById("p1")!;
    window.__justif.controller!.editContent([p1], () => {
      const icon = document.createElement("span");
      icon.id = "icon";
      icon.style.cssText = "display:inline-block;width:18px;height:10px";
      p1.insertBefore(icon, (p1.firstChild as Text).splitText(20));
    });
    const icon = p1.querySelector("#icon")!.getBoundingClientRect();
    const column = p1.getBoundingClientRect();
    return {
      enhanced: p1.hasAttribute("data-justif"),
      inColumn: icon.width === 18 && icon.left >= column.left && icon.right <= column.right + 0.5,
    };
  });
  expect(result).toEqual({ enhanced: true, inColumn: true });
});

test("a style the edit writes on a target is the author's from then on", async ({ page }) => {
  const result = await page.evaluate(() => {
    const p2 = document.getElementById("p2")!;
    p2.setAttribute("style", "margin-top: 3px");
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(document.querySelectorAll("#host p"), {});
    j.controller.editContent([p2], () => {
      p2.style.color = "red";
    });
    const enhanced = p2.hasAttribute("data-justif");
    j.controller.destroy();
    return { enhanced, color: p2.style.color, marginTop: p2.style.marginTop };
  });
  expect(result).toEqual({ enhanced: true, color: "red", marginTop: "3px" });
});

test("a paragraph that is not a target keeps its lines exactly as they were", async ({ page }) => {
  const kept = await page.evaluate(() => {
    const line = document.querySelector("#p1 .justif-seg")!;
    window.__justif.controller!.editContent([document.getElementById("p2")!], () => {});
    return line.isConnected;
  });
  expect(kept).toBe(true);
});

test("a one-line paragraph keeps its edit when a narrower column sets it", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const p = document.createElement("p");
    p.textContent = "A short line here.";
    host.append(p);
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify([p], {});
    await j.controller.ready;
    const wasNative = !p.hasAttribute("data-justif");
    j.controller.editContent([p], () => {
      const word = (p.firstChild as Text).splitText(2);
      word.splitText(5);
      const mark = document.createElement("mark");
      word.replaceWith(mark);
      mark.append(word);
    });
    host.style.width = "70px";
    j.controller.refresh();
    return {
      wasNative,
      enhanced: p.hasAttribute("data-justif"),
      marked: p.querySelector("mark")?.textContent,
    };
  });
  expect(result).toEqual({ wasNative: true, enhanced: true, marked: "short" });
});

test("an edit that throws leaves its targets set, and the error reaches the caller", async ({
  page,
}) => {
  const result = await page.evaluate(() => {
    const p1 = document.getElementById("p1")!;
    let thrown = "";
    try {
      window.__justif.controller!.editContent([p1], () => {
        throw new Error("edit failed");
      });
    } catch (error) {
      thrown = (error as Error).message;
    }
    return { thrown, enhanced: p1.hasAttribute("data-justif") };
  });
  expect(result).toEqual({ thrown: "edit failed", enhanced: true });
});

test("a paragraph released by unjustify() stays released, and the edit still runs", async ({
  page,
}) => {
  const result = await page.evaluate(() => {
    const p1 = document.getElementById("p1")!;
    window.__justif.unjustify([p1]);
    let ran = false;
    window.__justif.controller!.editContent([p1], () => {
      ran = true;
    });
    return { ran, enhanced: p1.hasAttribute("data-justif") };
  });
  expect(result).toEqual({ ran: true, enhanced: false });
});
