import { expect, test } from "@playwright/test";
import { enhance, openFixture } from "./helpers/fixture.js";

/**
 * A host changes the content of enhanced paragraphs through `editContent()`:
 * its edit runs on the author DOM, and the lines are set again from the result.
 * An edit that leaves the text as it was leaves each line where it was when
 * the lines still fit.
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

test("an edit that leaves the text as it was leaves every line where it was", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const prose =
      "In olden times when wishing still helped one, there lived a king whose daughters were all " +
      "beautiful; and the youngest was so beautiful that the sun itself, which has seen so much, " +
      "was astonished whenever it shone in her face. Close by the king's castle lay a great dark " +
      "forest, and under an old lime-tree in the forest was a well.";
    const widths = Array.from({ length: 60 }, (_, at) => 240 + at * 7);
    host.innerHTML = widths.map((width) => `<p style="width:${width}px">${prose}</p>`).join("");
    const paragraphs = Array.from(host.querySelectorAll("p"));
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(paragraphs, { hyphenate: j.hyphenateEnUS });
    await j.controller.ready;
    // the words on each line, by the row they stand on
    const linesOf = (p: Element): string => {
      const rows = new Map<number, string[]>();
      const top = p.getBoundingClientRect().top;
      for (const segment of p.querySelectorAll(".justif-seg")) {
        const row = Math.round((segment.getBoundingClientRect().top - top) / 4);
        rows.set(row, [
          ...(rows.get(row) ?? []),
          segment.textContent!.replace(/\u2060/g, "").replace(/\s+/g, " "),
        ]);
      }
      return [...rows.values()].map((words) => words.join("").trim()).join(" / ");
    };
    const before = paragraphs.map(linesOf);
    // a highlight: three words in the middle go into an element whose style sets them a little narrower, so
    // every line still fits, and a breaker asked afresh would still choose other lines at some widths
    j.controller.editContent(paragraphs, () => {
      for (const p of paragraphs) {
        const text = p.firstChild as Text;
        const passage = text.splitText(text.data.indexOf("the youngest"));
        passage.splitText("the youngest was".length);
        const mark = document.createElement("span");
        mark.style.letterSpacing = "-0.2px";
        passage.replaceWith(mark);
        // with a word joiner at each end, as a host's handles bring: no text of the paragraph's
        mark.append("\u2060", passage, "\u2060");
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    const moved = paragraphs
      .map((p, at) => ({
        width: widths[at]!,
        set: p.hasAttribute("data-justif"),
        before: before[at]!,
        after: linesOf(p),
      }))
      .filter(({ set, before, after }) => set && before !== after);
    return {
      set: paragraphs.filter((p) => p.hasAttribute("data-justif")).length,
      moved: moved.slice(0, 2).map(({ width, before, after }) => {
        const [was, is] = [before.split(" / "), after.split(" / ")];
        const at = was.findIndex((line, index) => line !== is[index]);
        return `${width}px line ${at}: "${was[at]}" => "${is[at]}" (${was.length} lines, ${is.length} after)`;
      }),
      movedCount: moved.length,
    };
  });
  expect(result.set).toBeGreaterThan(50);
  expect(result.moved).toEqual([]);
});

test("an edit that makes a line too long for its measure lets the lines be chosen again", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const prose =
      "In olden times when wishing still helped one, there lived a king whose daughters were all " +
      "beautiful; and the youngest was so beautiful that the sun itself, which has seen so much, " +
      "was astonished whenever it shone in her face.";
    const widths = Array.from({ length: 40 }, (_, at) => 240 + at * 9);
    host.innerHTML = widths.map((width) => `<p style="width:${width}px">${prose}</p>`).join("");
    const paragraphs = Array.from(host.querySelectorAll("p"));
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(paragraphs, {});
    await j.controller.ready;
    // five words set much wider: the line they stood on cannot hold them
    j.controller.editContent(paragraphs, () => {
      for (const p of paragraphs) {
        const text = p.firstChild as Text;
        const passage = text.splitText(text.data.indexOf("the youngest"));
        passage.splitText("the youngest was so beautiful".length);
        const wide = document.createElement("span");
        wide.style.letterSpacing = "4px";
        passage.replaceWith(wide);
        wide.append(passage);
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 500));
    const past = paragraphs.flatMap((p, at) => {
      const right = p.getBoundingClientRect().right;
      return Array.from(p.querySelectorAll(".justif-seg"))
        .filter((segment) => segment.getBoundingClientRect().right > right + 6)
        .map((segment) => `${widths[at]}px: "${segment.textContent!.slice(-20)}"`);
    });
    return {
      set: paragraphs.filter((p) => p.hasAttribute("data-justif")).length,
      past: past.slice(0, 3),
    };
  });
  expect(result.set).toBeGreaterThan(30);
  expect(result.past).toEqual([]);
});

test("an icon added after a passage and taken away again leaves no line loose", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const prose =
      "In olden times when wishing still helped one, there lived a king whose daughters were all " +
      "beautiful; and the youngest was so beautiful that the sun itself, which has seen so much, " +
      "was astonished whenever it shone in her face.";
    const widths = Array.from({ length: 60 }, (_, at) => 240 + at * 7);
    host.innerHTML = widths.map((width) => `<p style="width:${width}px">${prose}</p>`).join("");
    const paragraphs = Array.from(host.querySelectorAll("p"));
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(paragraphs, {});
    await j.controller.ready;
    await new Promise((resolve) => setTimeout(resolve, 300));
    const widestSpace = (p: Element): number =>
      Math.max(
        0,
        ...Array.from(
          p.querySelectorAll<HTMLElement>(".justif-seg"),
          (segment) => parseFloat(getComputedStyle(segment).wordSpacing) || 0,
        ),
      );
    const before = paragraphs.map(widestSpace);
    const icons: HTMLElement[] = [];
    j.controller.editContent(paragraphs, () => {
      for (const p of paragraphs) {
        const text = p.firstChild as Text;
        const rest = text.splitText(
          text.data.indexOf("the youngest was") + "the youngest was".length,
        );
        const icon = document.createElement("span");
        icon.style.cssText = "display:inline-block;width:24px;height:10px";
        p.insertBefore(icon, rest);
        icons.push(icon);
      }
    });
    // on its line the icon stands against the word it follows
    const apart = paragraphs.filter((p) => {
      const icon = p.querySelector<HTMLElement>("span[style*=inline-block]");
      const box = icon?.getBoundingClientRect();
      return (
        box !== undefined &&
        p.hasAttribute("data-justif") &&
        box.left - p.getBoundingClientRect().left < 2
      );
    }).length;
    j.controller.editContent(paragraphs, () => {
      for (const icon of icons) {
        const p = icon.parentElement!;
        icon.remove();
        p.normalize();
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    const looser = paragraphs
      .map((p, at) => ({ width: widths[at]!, before: before[at]!, after: widestSpace(p) }))
      .filter(({ before, after }) => after > Math.max(before, 3) + 0.5)
      .map(
        ({ width, before, after }) => `${width}px: ${before.toFixed(1)}px => ${after.toFixed(1)}px`,
      );
    return { apart, looser: looser.slice(0, 4) };
  });
  // a breaker asked afresh starts a line with the icon at one width in sixty
  expect(result.apart).toBeLessThanOrEqual(2);
  expect(result.looser).toEqual([]);
});

test("an edit leaves each inline object on its line, and a refresh after it leaves the lines too", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const words = (
      "In olden times when wishing still helped one, there lived a king whose daughters were all " +
      "beautiful; and the youngest was so beautiful that the sun itself, which has seen so much, " +
      "was astonished whenever it shone in her face."
    ).split(" ");
    // an object after every seventh word, with a space on each side
    const object = `<span class="object" style="display:inline-block;width:16px;height:10px"></span>`;
    const prose = words.map((word, at) => (at % 7 === 6 ? `${word} ${object}` : word)).join(" ");
    const widths = Array.from({ length: 60 }, (_, at) => 240 + at * 7);
    host.innerHTML = widths.map((width) => `<p style="width:${width}px">${prose}</p>`).join("");
    const paragraphs = Array.from(host.querySelectorAll("p"));
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(paragraphs, { hyphenate: j.hyphenateEnUS });
    await j.controller.ready;
    await new Promise((resolve) => setTimeout(resolve, 300));
    // the words and objects (#) on each row
    const linesOf = (p: Element): string => {
      const rows = new Map<number, string[]>();
      const top = p.getBoundingClientRect().top;
      for (const piece of p.querySelectorAll(".justif-seg")) {
        const box = piece.getBoundingClientRect();
        const row = Math.round(((box.top + box.bottom) / 2 - top) / 8);
        const text = piece.querySelector(".object")
          ? "#"
          : piece.textContent!.replace(/[\s⁠]+/g, " ");
        rows.set(row, [...(rows.get(row) ?? []), text]);
      }
      return [...rows.values()].map((row) => row.join("").trim()).join(" / ");
    };
    const moved = (before: string[]): number =>
      paragraphs.filter((p, at) => p.hasAttribute("data-justif") && linesOf(p) !== before[at])
        .length;
    const before = paragraphs.map(linesOf);
    j.controller.editContent(paragraphs, () => {});
    await new Promise((resolve) => setTimeout(resolve, 300));
    const afterAnEdit = moved(before);
    j.controller.editContent(paragraphs, () => {
      for (const p of paragraphs) {
        const text = Array.from(p.childNodes).find(
          (node): node is Text => node instanceof Text && node.data.includes("the youngest"),
        )!;
        const passage = text.splitText(text.data.indexOf("the youngest"));
        passage.splitText("the youngest".length);
        const mark = document.createElement("span");
        mark.style.letterSpacing = "-0.2px";
        passage.replaceWith(mark);
        mark.append(passage);
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    const afterAHighlight = moved(before);
    j.controller.refresh();
    await new Promise((resolve) => setTimeout(resolve, 300));
    return {
      set: paragraphs.filter((p) => p.hasAttribute("data-justif")).length,
      afterAnEdit,
      afterAHighlight,
      afterARefresh: moved(before),
    };
  });
  expect(result.set).toBeGreaterThan(50);
  expect(result.afterAnEdit).toBe(0);
  // at a width or two the narrower passage leaves a kept line too loose, and the lines are chosen again
  expect(result.afterAHighlight).toBeLessThanOrEqual(2);
  expect(result.afterARefresh).toBe(result.afterAHighlight);
});

test("lines an edit kept are chosen again when the layout options change", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const prose =
      "In olden times when wishing still helped one, there lived a king whose daughters were all " +
      "beautiful; and the youngest was so beautiful that the sun itself, which has seen so much, " +
      "was astonished whenever it shone in her face.";
    const widths = Array.from({ length: 40 }, (_, at) => 240 + at * 9);
    // two copies at each width: one is edited, the other never is
    host.innerHTML = ["edited", "plain"]
      .flatMap((name) =>
        widths.map((width) => `<p class="${name}" style="width:${width}px">${prose}</p>`),
      )
      .join("");
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(Array.from(host.querySelectorAll("p")), {
      hyphenate: j.hyphenateEnUS,
    });
    await j.controller.ready;
    const edited = Array.from(host.querySelectorAll("p.edited"));
    const plain = Array.from(host.querySelectorAll("p.plain"));
    j.controller.editContent(edited, () => {});
    j.controller.applyLayoutOptions({ spacing: { stretch: 0.25 } });
    await new Promise((resolve) => setTimeout(resolve, 400));
    const linesOf = (p: Element): string => {
      const rows = new Map<number, string>();
      const top = p.getBoundingClientRect().top;
      for (const segment of p.querySelectorAll(".justif-seg")) {
        const row = Math.round((segment.getBoundingClientRect().top - top) / 4);
        rows.set(row, (rows.get(row) ?? "") + segment.textContent);
      }
      return [...rows.values()].join(" / ");
    };
    return edited.filter((p, at) => linesOf(p) !== linesOf(plain[at]!)).length;
  });
  expect(result).toBe(0);
});

test("one of two highlights that meet at a line's end is taken away, and the lines stay", async ({
  page,
}) => {
  const result = await page.evaluate(async () => {
    const host = document.getElementById("host")!;
    const prose =
      "In olden times when wishing still helped one, there lived a king whose daughters were all " +
      "beautiful; and the youngest was so beautiful that the sun itself, which has seen so much, " +
      "was astonished whenever it shone in her face. Close by the king's castle lay a great dark " +
      "forest, and under an old lime-tree in the forest was a well.";
    const widths = Array.from({ length: 100 }, (_, at) => 240 + at * 4);
    host.innerHTML = widths.map((width) => `<p style="width:${width}px">${prose}</p>`).join("");
    const paragraphs = Array.from(host.querySelectorAll("p"));
    const j = window.__justif;
    j.controller?.destroy();
    j.controller = j.justify(paragraphs, { hyphenate: j.hyphenateEnUS });
    await j.controller.ready;
    await new Promise((resolve) => setTimeout(resolve, 200));
    const rowsOf = (p: Element): string[] => {
      const rows = new Map<number, string>();
      const top = p.getBoundingClientRect().top;
      for (const segment of p.querySelectorAll(".justif-seg")) {
        const box = segment.getBoundingClientRect();
        const row = Math.round(((box.top + box.bottom) / 2 - top) / 8);
        rows.set(row, (rows.get(row) ?? "") + segment.textContent!.replace(/⁠/g, ""));
      }
      return [...rows.values()].map((row) => row.replace(/\s+/g, " ").trim());
    };
    // a highlight as a host writes it: its words between two handles, each a joiner in an element
    const highlight = (text: Text, start: number, end: number, narrow: boolean): HTMLElement => {
      const passage = text.splitText(start);
      passage.splitText(end - start);
      const mark = document.createElement("span");
      if (narrow) mark.style.letterSpacing = "-0.2px";
      passage.replaceWith(mark);
      // the Readwise frame's handle: a joiner each side of an absolutely positioned element
      const handles = [0, 1].map(() => {
        const handle = document.createElement("span");
        handle.style.position = "relative";
        const inner = document.createElement("span");
        inner.style.cssText = "position:absolute;width:20px;height:20px";
        handle.append("\u2060", inner, "\u2060");
        return handle;
      });
      mark.append(handles[0]!, passage, handles[1]!);
      return mark;
    };
    // the first ends on the last word of the third line, the second starts on the first of the fourth
    const plans = paragraphs.map((p) => {
      const rows = rowsOf(p);
      return {
        fourthAt: rows.slice(0, 3).join(" ").length + 1,
        lastWord: rows[2]!.split(" ").at(-1)!,
        usable: !rows[2]!.endsWith("-") && rows.length > 4,
      };
    });
    const firsts: HTMLElement[] = [];
    j.controller.editContent(paragraphs, () => {
      paragraphs.forEach((p, at) => {
        const { fourthAt, lastWord } = plans[at]!;
        const text = p.firstChild as Text;
        // the later one first, so that the offsets of the earlier still hold
        highlight(text, fourthAt, fourthAt + 30, true);
        firsts.push(highlight(text, fourthAt - 1 - lastWord.length, fourthAt - 1, false));
      });
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    const withBoth = paragraphs.map((p) => rowsOf(p).join(" / "));
    j.controller.editContent(paragraphs, () => {
      for (const first of firsts) {
        const p = first.parentElement!;
        first.replaceWith(first.textContent!.replace(/⁠/g, ""));
        p.normalize();
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    const considered = paragraphs.filter(
      (p, at) => plans[at]!.usable && p.hasAttribute("data-justif"),
    );
    return {
      considered: considered.length,
      moved: considered.filter((p) => rowsOf(p).join(" / ") !== withBoth[paragraphs.indexOf(p)])
        .length,
    };
  });
  expect(result.considered).toBeGreaterThan(60);
  expect(result.moved).toBe(0);
});
