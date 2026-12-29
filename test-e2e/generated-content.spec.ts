import { expect, test } from "@playwright/test";

const prose =
  "Among the numerous advantages promised by a well constructed Union, none deserves to be more accurately developed than its tendency to break and control the violence of faction. The careful setting of every line makes the relationship visible. ";

test.beforeEach(async ({ page }) => {
  await page.goto("/test-e2e/fixture.html");
  await page.waitForFunction(() => window.__ready === true);
});

for (const side of ["left", "right"] as const) {
  for (const decorated of [false, true]) {
    test(`generated inline boundaries fit beside a ${side} float (decorated=${decorated})`, async ({
      page,
    }) => {
      const original = await page.evaluate(
        ({ prose, side, decorated }) => {
          const style = document.createElement("style");
          style.textContent = `
          #host #generated { width: 781px; margin: 0; font: italic 24px/37.92px Georgia, serif; text-align: justify; }
          #host #generated > .cap { float: ${side}; width: 68.93px; height: 113.7px; }
          #host #generated a::before { content: "※"; font: normal 20px Georgia, serif; }
          #host #generated a::after { content: "\\2197"; font: normal 24px Georgia, serif; }
          ${decorated ? "#host #generated em { padding: 0 4px; background: #eee; } #host #generated a { padding: 0 3px; border: 1px solid; }" : ""}
        `;
          document.head.append(style);
          const p = document.createElement("p");
          p.id = "generated";
          p.innerHTML =
            '<span class="cap"></span><em><a href="#">' +
            prose.trim() +
            "</a></em> " +
            prose.repeat(3);
          document.getElementById("host")!.replaceChildren(p);
          const html = p.innerHTML;
          const text = p.textContent;
          window.__justif.controller = window.__justif.justify([p], {
            onSkip: (_p: HTMLElement, reason: string) => {
              p.dataset.skip = reason;
            },
          });
          return { html, text };
        },
        { prose, side, decorated },
      );
      await page.evaluate(() => window.__justif.controller!.ready);
      const check = async () => {
        const result = await page.evaluate(() => {
          const p = document.getElementById("generated")!;
          const link = p.querySelector("a")!;
          const cap = p.querySelector(".cap")!.getBoundingClientRect();
          const rect = p.getBoundingClientRect();
          const lines = window.__justifLines(p).lines;
          return {
            enhanced: p.hasAttribute("data-justif"),
            skip: (p as HTMLElement).dataset.skip,
            text: p.textContent,
            html: p.innerHTML,
            links: p.querySelectorAll("a").length,
            before: getComputedStyle(link, "::before").content,
            after: getComputedStyle(link, "::after").content,
            weldStart: link.querySelector(".justif-generated-weld-start") !== null,
            weldEnd: link.querySelector(".justif-generated-weld-end") !== null,
            cap: { top: cap.top, bottom: cap.bottom, left: cap.left, right: cap.right },
            rect: { left: rect.left, right: rect.right },
            lines,
          };
        });
        // Nested decorated boxes can outgrow the corrected float band at a
        // narrow measure. Font metrics vary across engines and platforms;
        // either safe enhancement or exact native restoration is required.
        const nativeFallback = result.skip !== undefined;
        if (nativeFallback) {
          expect(decorated).toBe(true);
          expect(result.skip).toBe("corrected lines do not fit beside the float");
          expect(result.enhanced).toBe(false);
          expect(result.html).toBe(original.html);
        } else {
          expect(result.skip).toBeUndefined();
          expect(result.enhanced).toBe(true);
        }
        expect(result.text?.replace(/\u00a0/g, " ").trim()).toBe(original.text?.trim());
        expect(result.links).toBe(1);
        expect(result.before).toContain("※");
        expect(result.after).toContain("↗");
        expect(result.weldStart).toBe(!nativeFallback);
        expect(result.weldEnd).toBe(!nativeFallback);
        expect(result.lines.length).toBeGreaterThan(4);
        for (const line of result.lines.slice(0, 3)) {
          expect(line.top).toBeLessThan(result.cap.bottom);
          if (side === "left") expect(line.left).toBeGreaterThanOrEqual(result.cap.right - 3);
          else expect(line.right).toBeLessThanOrEqual(result.cap.left + 1);
        }
        expect(result.lines[3]!.top).toBeGreaterThanOrEqual(result.cap.bottom - 1);
        for (const line of result.lines) {
          expect(line.left).toBeGreaterThanOrEqual(result.rect.left - 12);
          expect(line.right).toBeLessThanOrEqual(result.rect.right + 12);
        }
      };
      await check();
      await page.evaluate(async () => {
        document.getElementById("generated")!.style.width = "640px";
        window.__justif.controller!.refresh();
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      });
      await check();
      const restored = await page.evaluate(() => {
        window.__justif.controller!.destroy();
        return document.getElementById("generated")!.innerHTML;
      });
      expect(restored).toBe(original.html);
    });
  }
}

test("unsupported generated content stays native with a reason", async ({ page }) => {
  const results = await page.evaluate(async (prose) => {
    const cases = [
      ["a::after", "content: counter(example)"],
      ["a::after", 'content: "two words"'],
      ["a::before", 'content: "X"; display: inline-block'],
      ["a::before", 'content: ""; background: red'],
      ["p::before", 'content: "X"'],
      ["a::after", 'content: "X"; margin-left: 3px'],
    ];
    const out = [];
    for (const [selector, rule] of cases) {
      const host = document.createElement("div");
      host.id = `generated-case-${out.length}`;
      host.innerHTML = `<style>#${host.id} ${selector} { ${rule} }</style><p style="width:400px"><a title="↗">Union</a> ${prose}</p>`;
      document.body.append(host);
      const p = host.querySelector("p")!;
      const html = p.innerHTML;
      let reason = "";
      const controller = window.__justif.justify([p], {
        onSkip: (_p: HTMLElement, why: string) => {
          reason = why;
        },
      });
      await controller.ready;
      out.push({
        reason,
        enhanced: p.hasAttribute("data-justif"),
        unchanged: html === p.innerHTML,
      });
      controller.destroy();
    }
    return out;
  }, prose);
  for (const result of results) {
    expect(result.reason).toContain("generated");
    expect(result.enhanced).toBe(false);
    expect(result.unchanged).toBe(true);
  }
});

test("a link whose ::before and ::after are positioned absolutely is set, and its copy keeps them as the author placed them", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const host = document.createElement("div");
    host.id = "out-of-flow-generated";
    host.innerHTML = `<style>
      #out-of-flow-generated p { width: 400px; text-align: justify; font: 18px/1.5 Georgia, serif; }
      #out-of-flow-generated a { position: relative; }
      #out-of-flow-generated a::before, #out-of-flow-generated a::after { content: ""; position: absolute; z-index: -1; }
      #out-of-flow-generated a::before { width: max(100%, 40px); height: max(100%, 40px); left: 50%; top: 50%; transform: translate(-50%, -50%); }
      #out-of-flow-generated a::after { width: 12px; height: 20px; left: -2px; top: -2px; background: rgb(200, 200, 255); }
    </style><p>${prose}<a href="#n1">1</a> ${prose}</p>`;
    document.body.append(host);
    const p = host.querySelector("p")!;
    const html = p.innerHTML;
    const pseudoBoxes = () => {
      const link = p.querySelector("a")!;
      return (["::before", "::after"] as const).map((pseudo) => {
        const style = getComputedStyle(link, pseudo);
        return {
          content: style.content,
          position: style.position,
          width: style.width,
          height: style.height,
          transform: style.transform,
        };
      });
    };
    const authored = pseudoBoxes();
    let reason = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, why: string) => {
        reason = why;
      },
    });
    await controller.ready;
    const set = {
      enhanced: p.hasAttribute("data-justif"),
      reason,
      links: p.querySelectorAll("a").length,
      boxes: pseudoBoxes(),
    };
    controller.destroy();
    return { authored, set, restored: p.innerHTML === html };
  }, prose);
  expect(result.set.reason).toBe("");
  expect(result.set.enhanced).toBe(true);
  expect(result.set.links).toBe(1);
  expect(result.set.boxes).toEqual(result.authored);
  expect(result.restored).toBe(true);
});

test("a paragraph whose own ::before and ::after are blocks or positioned is set, and keeps them as the author drew them", async ({
  page,
}) => {
  const results = await page.evaluate(async (prose) => {
    const cases = [
      "p::before { content: ''; display: block; width: 25%; margin: 0 auto 12px; border-top: 1px solid } p::after { content: ''; display: block; margin-top: 8px; height: 10px; border-bottom: 1px solid }",
      "p { position: relative } p::before { content: ''; position: absolute; left: -12px; top: 0; width: 4px; height: 40px; background: rgb(0, 0, 255) }",
    ];
    const out: Array<Record<string, unknown>> = [];
    for (const rule of cases) {
      const host = document.createElement("div");
      host.id = `paragraph-generated-${out.length}`;
      host.innerHTML = `<style>${rule.replace(/(^|\} )p/g, `$1#${host.id} p`)}</style><p style="width:400px;margin:0;text-align:justify;font:18px/1.5 Georgia,serif">${prose}</p>`;
      document.body.append(host);
      const p = host.querySelector("p")!;
      const boxes = () =>
        (["::before", "::after"] as const).map((pseudo) => {
          const style = getComputedStyle(p, pseudo);
          return [
            style.content,
            style.display,
            style.position,
            style.width,
            style.height,
            style.marginTop,
            style.marginBottom,
            style.marginLeft,
            style.borderTopWidth,
          ].join(" ");
        });
      const authored = boxes();
      const sheet = host.querySelector("style")!;
      const height = () => p.getBoundingClientRect().height;
      // What the pseudo-elements add to the paragraph's height, which justif's own line breaks must not change
      const added = () => {
        const withThem = height();
        sheet.disabled = true;
        const without = height();
        sheet.disabled = false;
        return withThem - without;
      };
      const addedNatively = added();
      let reason = "";
      const controller = window.__justif.justify([p], {
        onSkip: (_p: HTMLElement, why: string) => {
          reason = why;
        },
      });
      await controller.ready;
      out.push({
        reason,
        enhanced: p.hasAttribute("data-justif"),
        sameBoxes: JSON.stringify(boxes()) === JSON.stringify(authored),
        heightDelta: Math.abs(added() - addedNatively),
      });
      controller.destroy();
      out[out.length - 1]!.marksLeft = p
        .getAttributeNames()
        .filter((name) => name.startsWith("data-justif"));
      host.remove();
    }
    return out;
  }, prose);
  for (const result of results) {
    expect(result.reason).toBe("");
    expect(result.enhanced).toBe(true);
    expect(result.sameBoxes).toBe(true);
    expect(result.heightDelta).toBeLessThan(1);
    expect(result.marksLeft).toEqual([]);
  }
});

test("a paragraph's block ::before that a later rule puts into the line restores native layout", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const p = document.createElement("p");
    p.id = "paragraph-block-generated";
    p.style.cssText = "width:400px;margin:0;font:24px/38px Georgia,serif;text-align:justify";
    p.textContent = prose;
    const style = document.createElement("style");
    style.textContent = `
      #paragraph-block-generated::before { content:""; display:block; height:10px }
      #paragraph-block-generated[data-justif]::before { display:inline-block }
    `;
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    const result = { skip, enhanced: p.hasAttribute("data-justif") };
    controller.destroy();
    return result;
  }, prose);
  expect(result).toEqual({ skip: "generated content changed after enhancement", enhanced: false });
});

test("text after a paragraph's block ::before is laid out as the browser does: no indent, drop cap or hang", async ({
  page,
}) => {
  const results = await page.evaluate(async (prose) => {
    const cases = [
      { rule: "p { text-indent: 3em }", text: prose },
      { rule: "p::first-letter { float: left; font-size: 3em; line-height: 1 }", text: prose },
    ];
    const out = [];
    for (const { rule, text } of cases) {
      const host = document.createElement("div");
      host.id = `text-after-block-${out.length}`;
      host.innerHTML = `<style>#${host.id} ${rule} #${host.id} p::before { content: ''; display: block; width: 25%; margin: 0 auto 12px; border-top: 1px solid }</style><p style="width:400px;margin:0;text-align:justify;font:18px/1.5 Georgia,serif"></p>`;
      document.body.append(host);
      const p = host.querySelector("p")!;
      p.textContent = text;
      const firstLine = () => {
        const range = document.createRange();
        range.setStart(p.firstChild ?? p, 0);
        range.setEnd(p.firstChild ?? p, 1);
        const box = range.getBoundingClientRect();
        return {
          left: Math.abs(Math.round(box.left - p.getBoundingClientRect().left)),
          height: Math.round(box.height),
        };
      };
      const native = firstLine();
      const controller = window.__justif.justify([p]);
      await controller.ready;
      const lines = window.__justifLines(p).lines;
      const rect = p.getBoundingClientRect();
      const first = p.querySelector(".justif-seg") ?? p;
      const firstBox = first.getBoundingClientRect();
      out.push({
        rule,
        nativeFirstLetter: native,
        setFirstLeft: Math.abs(Math.round(firstBox.left - rect.left)),
        firstLineRightGap: lines.length > 1 ? Math.round(rect.right - lines[0]!.right) : 0,
        dropcap: p.hasAttribute("data-justif-dropcap"),
        inlineIndent: p.style.textIndent,
      });
      controller.destroy();
      host.remove();
    }
    return out;
  }, prose);
  for (const result of results) {
    expect(
      result.nativeFirstLetter.left,
      `${result.rule}: the browser starts the text at the edge`,
    ).toBeLessThanOrEqual(1);
    expect(
      result.setFirstLeft,
      `${result.rule}: justif starts the text at the edge`,
    ).toBeLessThanOrEqual(1);
    expect(
      result.firstLineRightGap,
      `${result.rule}: the first line reaches the right edge`,
    ).toBeLessThanOrEqual(1);
    expect(result.dropcap, `${result.rule}: no drop cap`).toBe(false);
    expect(result.inlineIndent, `${result.rule}: no indent written on the paragraph`).toBe("");
  }
});

test("a keyword text-indent after a paragraph's block ::before stays native", async ({ page }) => {
  const results = await page.evaluate(async (prose) => {
    const out = [];
    for (const indent of ["2em hanging", "2em each-line"]) {
      const host = document.createElement("div");
      host.id = `keyword-indent-${out.length}`;
      host.innerHTML = `<style>#${host.id} p { text-indent: ${indent} } #${host.id} p::before { content: ''; display: block; border-top: 1px solid }</style><p style="width:400px;margin:0;text-align:justify;font:18px/1.5 Georgia,serif">${prose}</p>`;
      document.body.append(host);
      const p = host.querySelector("p")!;
      let reason = "";
      const controller = window.__justif.justify([p], {
        onSkip: (_p: HTMLElement, why: string) => {
          reason = why;
        },
      });
      await controller.ready;
      out.push({ indent, reason, enhanced: p.hasAttribute("data-justif") });
      controller.destroy();
      host.remove();
    }
    return out;
  }, prose);
  for (const result of results) {
    expect(result.reason, result.indent).toContain("text-indent");
    expect(result.enhanced, result.indent).toBe(false);
  }
});

test("a paragraph's block ::before that a later rule positions restores native layout", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const p = document.createElement("p");
    p.id = "block-before-positioned-later";
    p.style.cssText =
      "width:400px;margin:0;font:18px/1.5 Georgia,serif;text-align:justify;text-indent:3em";
    p.textContent = prose;
    const style = document.createElement("style");
    style.textContent = `
      #block-before-positioned-later::before { content:""; display:block; border-top:1px solid }
      #block-before-positioned-later[data-justif]::before { position:absolute }
    `;
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    const result = { skip, enhanced: p.hasAttribute("data-justif") };
    controller.destroy();
    return result;
  }, prose);
  expect(result).toEqual({ skip: "generated content changed after enhancement", enhanced: false });
});

test("a paragraph whose own ::before or ::after has text stays native", async ({ page }) => {
  const results = await page.evaluate(async (prose) => {
    const cases = [
      "p::before { content: 'Chapter One'; display: block; text-align: center }",
      "p::before { content: '\\2766'; display: block } p::first-letter { float: left; font-size: 3em }",
      "p::before { content: 'Chapter One'; display: block } p::first-letter { initial-letter: 3; -webkit-initial-letter: 3 }",
      "p::after { content: 'From the Federalist Papers, number ten, as printed in the Daily Advertiser'; display: block }",
      "p { position: relative } p::before { content: '\\00a7'; position: absolute; left: -16px }",
    ];
    const out = [];
    for (const rule of cases) {
      const host = document.createElement("div");
      host.id = `generated-with-text-${out.length}`;
      host.innerHTML = `<style>${rule.replace(/(^|\} )p/g, `$1#${host.id} p`)}</style><p style="width:400px;margin:0;text-align:justify;font:18px/1.5 Georgia,serif">${prose}</p>`;
      document.body.append(host);
      const p = host.querySelector("p")!;
      let reason = "";
      const controller = window.__justif.justify([p], {
        onSkip: (_p: HTMLElement, why: string) => {
          reason = why;
        },
      });
      await controller.ready;
      out.push({ rule, reason, enhanced: p.hasAttribute("data-justif") });
      controller.destroy();
      host.remove();
    }
    return out;
  }, prose);
  for (const result of results) {
    expect(result.reason, result.rule).toMatch(
      /^generated content on the paragraph ::(before|after)$/,
    );
    expect(result.enhanced, result.rule).toBe(false);
  }
});

test("a leading floated element after a paragraph's block ::before stays native", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const host = document.createElement("div");
    host.id = "float-after-block-before";
    host.innerHTML = `<style>#float-after-block-before p::before { content: ''; display: block; height: 60px }</style><p style="width:400px;margin:0;text-align:justify;font:18px/1.5 Georgia,serif"><span style="float:left;width:120px;height:100px"></span>${prose}</p>`;
    document.body.append(host);
    const p = host.querySelector("p")!;
    let reason = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, why: string) => {
        reason = why;
      },
    });
    await controller.ready;
    const out = { reason, enhanced: p.hasAttribute("data-justif") };
    controller.destroy();
    host.remove();
    return out;
  }, prose);
  expect(result.reason).toContain("float");
  expect(result.enhanced).toBe(false);
});

test("an empty block ::before that a later rule gives text, under a floated ::first-letter, restores native layout", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const p = document.createElement("p");
    p.id = "empty-before-gains-text";
    p.style.cssText = "width:400px;margin:0;font:18px/1.5 Georgia,serif;text-align:justify";
    p.textContent = prose;
    const style = document.createElement("style");
    style.textContent = `
      #empty-before-gains-text::first-letter { float:left; font-size:3em; line-height:1 }
      #empty-before-gains-text::before { content:""; display:block }
      #empty-before-gains-text[data-justif]::before { content:"Chapter One" }
    `;
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    const result = { skip, enhanced: p.hasAttribute("data-justif") };
    controller.destroy();
    return result;
  }, prose);
  expect(result).toEqual({ skip: "generated content changed after enhancement", enhanced: false });
});

test("a content-visibility paragraph with a kept block ::before or ::after gets no size placeholder that leaves it out", async ({
  page,
}) => {
  const results = await page.evaluate(async (prose) => {
    const out = [];
    for (const side of ["before", "after"]) {
      const host = document.createElement("div");
      host.id = `placeholder-block-${side}`;
      host.innerHTML = `<style>#${host.id} p::${side} { content: ''; display: block; height: 48px }</style><p style="width:400px;margin:0;text-align:justify;font:18px/1.5 Georgia,serif;content-visibility:auto">${prose}</p>`;
      document.body.append(host);
      const p = host.querySelector("p")!;
      const controller = window.__justif.justify([p]);
      await controller.ready;
      out.push({
        side,
        enhanced: p.hasAttribute("data-justif"),
        placeholder: p.style.getPropertyValue("contain-intrinsic-block-size"),
      });
      controller.destroy();
      host.remove();
    }
    return out;
  }, prose);
  for (const result of results) {
    expect(result.enhanced, result.side).toBe(true);
    expect(result.placeholder, result.side).toBe("");
  }
});

test("a paragraph whose own ::after is positioned stays native", async ({ page }) => {
  const result = await page.evaluate(async (prose) => {
    const host = document.createElement("div");
    host.id = "positioned-after";
    host.innerHTML = `<style>#positioned-after p { position: relative } #positioned-after p::after { content: '\\00b6'; position: absolute; color: red }</style><p style="width:400px;margin:0;text-align:justify;font:18px/1.5 Georgia,serif">${prose}</p>`;
    document.body.append(host);
    const p = host.querySelector("p")!;
    let reason = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, why: string) => {
        reason = why;
      },
    });
    await controller.ready;
    const out = { reason, enhanced: p.hasAttribute("data-justif") };
    controller.destroy();
    host.remove();
    return out;
  }, prose);
  expect(result).toEqual({ reason: "generated content on the paragraph ::after", enhanced: false });
});

test("a paragraph's block ::after that a later rule positions restores native layout", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const p = document.createElement("p");
    p.id = "block-after-positioned-later";
    p.style.cssText =
      "width:400px;margin:0;font:18px/1.5 Georgia,serif;text-align:justify;position:relative";
    p.textContent = prose;
    const style = document.createElement("style");
    style.textContent = `
      #block-after-positioned-later::after { content:""; display:block; height:10px }
      #block-after-positioned-later[data-justif]::after { position:absolute }
    `;
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    const result = { skip, enhanced: p.hasAttribute("data-justif") };
    controller.destroy();
    return result;
  }, prose);
  expect(result).toEqual({ skip: "generated content changed after enhancement", enhanced: false });
});

test("::first-line styling after a paragraph's block ::before stays native", async ({ page }) => {
  const results = await page.evaluate(async (prose) => {
    const out = [];
    for (const rule of [
      'font-feature-settings: "liga" 0',
      "color: rgb(255, 0, 0)",
      "text-decoration: underline",
    ]) {
      const host = document.createElement("div");
      host.id = `first-line-after-block-before-${out.length}`;
      host.innerHTML = `<style>#${host.id} p::first-line { ${rule} } #${host.id} p::before { content: ''; display: block; border-top: 1px solid }</style><p style="width:400px;margin:0;text-align:justify;font:18px/1.5 Georgia,serif">${prose}</p>`;
      document.body.append(host);
      const p = host.querySelector("p")!;
      let reason = "";
      const controller = window.__justif.justify([p], {
        onSkip: (_p: HTMLElement, why: string) => {
          reason = why;
        },
      });
      await controller.ready;
      out.push({ rule, reason, enhanced: p.hasAttribute("data-justif") });
      controller.destroy();
      host.remove();
    }
    return out;
  }, prose);
  for (const result of results) {
    expect(result.reason, result.rule).toContain("::first-line");
    expect(result.enhanced, result.rule).toBe(false);
  }
});

test("after a paragraph's block ::before, an opening quote hangs alike on one line and on several", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const host = document.createElement("div");
    host.id = "quote-hang-after-block-before";
    host.innerHTML = `<style>#quote-hang-after-block-before p { width: 400px; margin: 0; text-align: justify; font: 18px/1.5 Georgia, serif } #quote-hang-after-block-before p::before { content: ''; display: block; border-top: 1px solid }</style><p>\u201cA short line.\u201d</p><p>\u201c${prose}\u201d</p>`;
    document.body.append(host);
    const [one, several] = Array.from(host.querySelectorAll("p"));
    const controller = window.__justif.justify([one!, several!]);
    await controller.ready;
    const quoteLeft = (p: HTMLElement) => {
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      const node = walker.nextNode()!;
      const range = document.createRange();
      range.setStart(node, 0);
      range.setEnd(node, 1);
      return range.getBoundingClientRect().left - p.getBoundingClientRect().left;
    };
    const out = {
      oneLine: quoteLeft(one!),
      severalLines: quoteLeft(several!),
      inlineIndents: [one!.style.textIndent, several!.style.textIndent],
    };
    controller.destroy();
    host.remove();
    return out;
  }, prose);
  expect(Math.abs(result.oneLine - result.severalLines), JSON.stringify(result)).toBeLessThan(0.5);
  expect(result.inlineIndents).toEqual(["", ""]);
});

test("a tinted or underlined paragraph with a block ::before and no ::first-line rule is set", async ({
  page,
}) => {
  const results = await page.evaluate(async (prose) => {
    const out = [];
    for (const rule of [
      "background-color: rgb(245, 245, 245)",
      "text-decoration: underline",
      "vertical-align: middle",
    ]) {
      const host = document.createElement("div");
      host.id = `tinted-block-before-${out.length}`;
      host.innerHTML = `<style>#${host.id} p { ${rule} } #${host.id} p::before { content: ''; display: block; width: 25%; margin: 0 auto 12px; border-top: 1px solid }</style><p style="width:400px;margin:0;text-align:justify;font:18px/1.5 Georgia,serif">${prose}</p>`;
      document.body.append(host);
      const p = host.querySelector("p")!;
      let reason = "";
      const controller = window.__justif.justify([p], {
        onSkip: (_p: HTMLElement, why: string) => {
          reason = why;
        },
      });
      await controller.ready;
      out.push({ rule, reason, enhanced: p.hasAttribute("data-justif") });
      controller.destroy();
      host.remove();
    }
    return out;
  }, prose);
  for (const result of results) {
    expect(result.reason, result.rule).toBe("");
    expect(result.enhanced, result.rule).toBe(true);
  }
});

test("a positioned ::before sits alike on a one-line and a multi-line paragraph that hang an opening quote", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const host = document.createElement("div");
    host.id = "positioned-before-hang";
    host.innerHTML = `<style>#positioned-before-hang p { position: relative; width: 400px; margin: 0; text-align: justify; font: 18px/1.5 Georgia, serif } #positioned-before-hang p::before { content: ''; position: absolute; width: 6px; height: 6px; background: red }</style><p>\u201cA short line.\u201d</p><p>\u201c${prose}\u201d</p>`;
    document.body.append(host);
    const [one, several] = Array.from(host.querySelectorAll("p"));
    const controller = window.__justif.justify([one!, several!]);
    await controller.ready;
    const out = {
      oneLine: getComputedStyle(one!, "::before").left,
      severalLines: getComputedStyle(several!, "::before").left,
    };
    controller.destroy();
    host.remove();
    return out;
  }, prose);
  expect(result.oneLine).toBe(result.severalLines);
});

test("a kept block ::before that a class toggle hides is re-read on rescan", async ({ page }) => {
  const result = await page.evaluate(async (prose) => {
    const host = document.createElement("div");
    host.id = "kept-before-toggled";
    host.innerHTML = `<style>#kept-before-toggled p { text-indent: 3em } #kept-before-toggled p::before { content: ''; display: block; height: 20px; border-top: 1px solid } #kept-before-toggled.plain p::before { display: none }</style><p style="width:400px;margin:0;text-align:justify;font:18px/1.5 Georgia,serif">${prose}</p>`;
    document.body.append(host);
    const p = host.querySelector("p")!;
    const controller = window.__justif.justify([p]);
    await controller.ready;
    const keptBefore = p.hasAttribute("data-justif-keep-before");
    host.classList.add("plain");
    controller.rescan();
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    const lines = window.__justifLines(p).lines;
    const right = p.getBoundingClientRect().right;
    const out = {
      keptBefore,
      markAfterToggle: p.getAttribute("data-justif-keep-before"),
      overflow: Math.max(0, ...lines.map((line) => line.right - right)),
    };
    controller.destroy();
    host.remove();
    return out;
  }, prose);
  expect(result.keptBefore).toBe(true);
  expect(result.markAfterToggle).toBe("hidden");
  expect(result.overflow).toBeLessThanOrEqual(1);
});

test("a kept block ::before hidden and shown again by a class toggle is drawn after rescan", async ({
  page,
}) => {
  const results = await page.evaluate(async (prose) => {
    const out = [];
    for (const hide of ["display: none", "content: none"]) {
      const host = document.createElement("div");
      host.id = `kept-before-hidden-shown-${out.length}`;
      host.innerHTML = `<style>#${host.id} p { text-indent: 3em } #${host.id} p::before { content: ''; display: block; height: 20px; border-top: 1px solid } #${host.id}.plain p::before { ${hide} }</style><p style="width:400px;margin:0;text-align:justify;font:18px/1.5 Georgia,serif">${prose}</p>`;
      document.body.append(host);
      const p = host.querySelector("p")!;
      const controller = window.__justif.justify([p]);
      await controller.ready;
      const settle = () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      host.classList.add("plain");
      controller.rescan();
      await settle();
      host.classList.remove("plain");
      controller.rescan();
      await settle();
      out.push({
        hide,
        content: getComputedStyle(p, "::before").content,
        mark: p.getAttribute("data-justif-keep-before"),
      });
      controller.destroy();
      host.remove();
    }
    return out;
  }, prose);
  for (const result of results) {
    expect(result.content, result.hide).toBe('""');
    expect(result.mark, result.hide).toBe("in-flow");
  }
});

test("a hidden ::before that a later rule shows restores native layout", async ({ page }) => {
  const results = await page.evaluate(async (prose) => {
    const out = [];
    for (const [hidden, shown] of [
      ['content:""; display:none; height:20px', "display:block"],
      ["content:none; display:block; height:20px", 'content:""'],
    ]) {
      const p = document.createElement("p");
      p.id = `hidden-before-shown-later-${out.length}`;
      p.style.cssText =
        "width:400px;margin:0;font:18px/1.5 Georgia,serif;text-align:justify;text-indent:3em";
      p.textContent = prose;
      const style = document.createElement("style");
      style.textContent = `#${p.id}::before { ${hidden} } #${p.id}[data-justif]::before { ${shown} }`;
      document.head.append(style);
      document.getElementById("host")!.replaceChildren(p);
      let skip = "";
      const controller = window.__justif.justify([p], {
        onSkip: (_p: HTMLElement, reason: string) => {
          skip = reason;
        },
      });
      await controller.ready;
      out.push({ hidden, skip, enhanced: p.hasAttribute("data-justif") });
      controller.destroy();
      style.remove();
    }
    return out;
  }, prose);
  for (const result of results) {
    expect(result.skip, result.hidden).toBe("generated content changed after enhancement");
    expect(result.enhanced, result.hidden).toBe(false);
  }
});

test("a paragraph whose own ::before shares the first line stays native", async ({ page }) => {
  const results = await page.evaluate(async (prose) => {
    const out = [];
    for (const rule of [
      "content: 'Note: '",
      "content: ''; display: inline-block; width: 20px",
      "content: 'X'; float: left",
    ]) {
      const host = document.createElement("div");
      host.id = `paragraph-inline-generated-${out.length}`;
      host.innerHTML = `<style>#${host.id} p::before { ${rule} }</style><p style="width:400px;margin:0;text-align:justify">${prose}</p>`;
      document.body.append(host);
      const p = host.querySelector("p")!;
      let reason = "";
      const controller = window.__justif.justify([p], {
        onSkip: (_p: HTMLElement, why: string) => {
          reason = why;
        },
      });
      await controller.ready;
      out.push({ reason, enhanced: p.hasAttribute("data-justif") });
      controller.destroy();
      host.remove();
    }
    return out;
  }, prose);
  for (const result of results) {
    expect(result.reason).toBe("generated content on the paragraph ::before");
    expect(result.enhanced).toBe(false);
  }
});

test("single-character break opportunities are welded to their source text", async ({ page }) => {
  const result = await page.evaluate(async (prose) => {
    const p = document.createElement("p");
    p.id = "generated-weld";
    p.style.cssText = "width:400px;margin:0;font:24px/38px Georgia,serif;text-align:justify";
    p.innerHTML = `<a>Boundary</a> ${prose}`;
    const style = document.createElement("style");
    style.textContent =
      '#generated-weld a::before { content:"-" } #generated-weld a::after { content:"—" }';
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    const link = p.querySelector("a")!;
    const start = link.querySelector(".justif-generated-weld-start");
    const end = link.querySelector(".justif-generated-weld-end");
    const result = {
      skip,
      enhanced: p.hasAttribute("data-justif"),
      start: start !== null && getComputedStyle(start, "::before").content.includes("\u2060"),
      end: end !== null && getComputedStyle(end, "::after").content.includes("\u2060"),
    };
    controller.destroy();
    return result;
  }, prose);
  expect(result).toEqual({ skip: "", enhanced: true, start: true, end: true });
});

test("generated boundaries stay welded through nested inline owners", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const p = document.createElement("p");
    p.id = "nested-generated";
    p.style.cssText = "width:80px;margin:0;font:24px/32px monospace;text-align:justify";
    p.innerHTML =
      'MMM<span class="outer"><span class="inner">WORD</span></span> tail words for another line';
    const style = document.createElement("style");
    style.textContent = `
      #nested-generated .outer::before { content:"/" }
      #nested-generated .inner::before { content:"A" }
    `;
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    const outer = p.querySelector<HTMLElement>(".outer")!;
    const inner = p.querySelector<HTMLElement>(".inner")!;
    const first = p.firstChild!;
    const firstRange = document.createRange();
    firstRange.selectNode(first);
    const wordRange = document.createRange();
    wordRange.selectNodeContents(inner.querySelector(".justif-seg")!);
    const welds = [...p.querySelectorAll<HTMLElement>(".justif-generated-outer-weld")];
    const result = {
      skip,
      enhanced: p.hasAttribute("data-justif"),
      welds: welds.length,
      welded: welds.every((weld) => getComputedStyle(weld, "::before").content.includes("\u2060")),
      sameLine:
        Math.abs(firstRange.getBoundingClientRect().top - wordRange.getBoundingClientRect().top) <
        1,
      before:
        getComputedStyle(outer, "::before").content + getComputedStyle(inner, "::before").content,
    };
    controller.destroy();
    return result;
  });
  expect(result).toEqual({
    skip: "",
    enhanced: true,
    welds: 2,
    welded: true,
    sameLine: true,
    before: '"/""A"',
  });
});

test("generated content is pinned to the state measured by the scan", async ({ page }) => {
  const result = await page.evaluate(async (prose) => {
    const p = document.createElement("p");
    p.id = "dynamic-generated";
    p.style.cssText = "width:400px;margin:0;font:24px/38px Georgia,serif;text-align:justify";
    p.innerHTML = `<a class="present">Boundary</a> <a class="absent">Stable</a> ${prose}`;
    const style = document.createElement("style");
    style.textContent = `
      #dynamic-generated a.present::before { content:"A"; font-size:18px }
      #dynamic-generated[data-justif] a.present::before { content:"XXXXXXXX"; font-size:60px }
      #dynamic-generated[data-justif] a.absent::before { content:"XXXXXXXX" }
      #dynamic-generated[data-justif]::after { content:"XXXXXXXX" }
    `;
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    const present = getComputedStyle(p.querySelector(".present")!, "::before");
    const absent = getComputedStyle(p.querySelector(".absent")!, "::before");
    const result = {
      skip,
      enhanced: p.hasAttribute("data-justif"),
      present: present.content,
      size: present.fontSize,
      absent: absent.content,
      paragraph: getComputedStyle(p, "::after").content,
    };
    controller.destroy();
    return result;
  }, prose);
  expect(result).toEqual({
    skip: "",
    enhanced: true,
    present: '"A"',
    size: "18px",
    absent: "none",
    paragraph: "none",
  });
});

test("an overriding important pseudo rule restores native layout", async ({ page }) => {
  const result = await page.evaluate(async (prose) => {
    const p = document.createElement("p");
    p.id = "important-generated";
    p.style.cssText = "width:400px;margin:0;font:24px/38px Georgia,serif;text-align:justify";
    p.innerHTML = `<a>Boundary</a> ${prose}`;
    const style = document.createElement("style");
    style.textContent = `
      #important-generated a::before { content:"A" }
      #important-generated[data-justif] a::before { content:"XXXXXXXX"!important }
    `;
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    const html = p.innerHTML;
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    const result = {
      skip,
      enhanced: p.hasAttribute("data-justif"),
      restored: p.innerHTML === html,
    };
    controller.destroy();
    return result;
  }, prose);
  expect(result).toEqual({
    skip: "generated content changed after enhancement",
    enhanced: false,
    restored: true,
  });
});

test("a link with a positioned ::after keeps one box when a line ends after it", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const style = document.createElement("style");
    style.textContent = `
      .line-end-marker a { position: relative }
      .line-end-marker a::before, .line-end-marker a::after { content: ""; position: absolute; z-index: -1 }
      .line-end-marker a::before { width: max(100%, 40px); height: max(100%, 40px); left: 50%; top: 50%; transform: translate(-50%, -50%) }
      .line-end-marker a::after { width: 10px; height: 10px; left: 0; top: 0 }
    `;
    document.head.append(style);
    let html = "";
    prose
      .trim()
      .split(" ")
      .forEach((word, index) => {
        html += word + (index % 3 === 2 ? `<a href="#n${index}">${index}</a>` : "") + " ";
      });
    let set = 0;
    let lineEnds = 0;
    const split: string[] = [];
    for (let width = 260; width <= 440; width += 4) {
      const host = document.createElement("div");
      host.className = "line-end-marker";
      host.innerHTML = `<p style="width:${width}px;margin:0;text-align:justify;font:18px/1.5 Georgia,serif">${html}${html}</p>`;
      document.body.append(host);
      const p = host.querySelector("p")!;
      const controller = window.__justif.justify([p]);
      await controller.ready;
      if (p.hasAttribute("data-justif")) set++;
      const right = p.getBoundingClientRect().right;
      for (const link of p.querySelectorAll("a")) {
        const boxes = link.getClientRects();
        if (Math.abs(boxes[0]!.right - right) < 2) lineEnds++;
        if (boxes.length !== 1) split.push(`${link.textContent} at ${width}px`);
      }
      controller.destroy();
      host.remove();
    }
    return { set, lineEnds, split: split.slice(0, 5), splitCount: split.length };
  }, prose);
  expect(result.set, "paragraphs set").toBeGreaterThan(0);
  expect(result.lineEnds, "links ending a line").toBeGreaterThan(0);
  expect(result.split, "links split into more than one box").toEqual([]);
});

test("an element drawn only by a positioned pseudo-element stays native", async ({ page }) => {
  const results = await page.evaluate(async (prose) => {
    const out = [];
    for (const inner of ["", "<b></b>", " ", "\u00ad"]) {
      const host = document.createElement("div");
      host.id = `icon-case-${out.length}`;
      host.innerHTML = `<style>#${host.id} .icon { position: relative } #${host.id} .icon::before { content: ""; position: absolute; width: 16px; height: 16px; background: red }</style><p style="width:400px;text-align:justify">${prose}<span class="icon">${inner}</span> ${prose}</p>`;
      document.body.append(host);
      const p = host.querySelector("p")!;
      const html = p.innerHTML;
      let reason = "";
      const controller = window.__justif.justify([p], {
        onSkip: (_p: HTMLElement, why: string) => {
          reason = why;
        },
      });
      await controller.ready;
      out.push({
        reason,
        enhanced: p.hasAttribute("data-justif"),
        icons: p.querySelectorAll(".icon").length,
        unchanged: html === p.innerHTML,
      });
      controller.destroy();
      host.remove();
    }
    return out;
  }, prose);
  for (const result of results) {
    expect(result.reason).toContain("generated");
    expect(result.enhanced).toBe(false);
    expect(result.icons).toBe(1);
    expect(result.unchanged).toBe(true);
  }
});

test("a positioned pseudo-element that a later rule puts back in flow restores native layout", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const p = document.createElement("p");
    p.id = "positioned-generated";
    p.style.cssText = "width:400px;margin:0;font:24px/38px Georgia,serif;text-align:justify";
    p.innerHTML = `<a>Boundary</a> ${prose}`;
    const style = document.createElement("style");
    style.textContent = `
      #positioned-generated a::before { content:"XXXX"; position:absolute }
      #positioned-generated[data-justif] a::before { position:static }
    `;
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    const html = p.innerHTML;
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    const result = {
      skip,
      enhanced: p.hasAttribute("data-justif"),
      restored: p.innerHTML === html,
    };
    controller.destroy();
    return result;
  }, prose);
  expect(result).toEqual({
    skip: "generated content changed after enhancement",
    enhanced: false,
    restored: true,
  });
});

test("generated welds do not inherit author letter spacing", async ({ page }) => {
  const result = await page.evaluate(async (prose) => {
    const p = document.createElement("p");
    p.id = "spaced-generated";
    p.style.cssText =
      "width:500px;margin:0;font:24px/38px Georgia,serif;letter-spacing:10px;text-align:justify";
    p.innerHTML = `<a>Boundary</a> ${prose}`;
    const style = document.createElement("style");
    style.textContent = '#spaced-generated a::after { content:"↗" }';
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    const controller = window.__justif.justify([p]);
    await controller.ready;
    const source = p.querySelector<HTMLElement>(".justif-generated-weld-end")!;
    const outer = p.querySelector<HTMLElement>(".justif-generated-outer-weld")!;
    const result = {
      enhanced: p.hasAttribute("data-justif"),
      source: getComputedStyle(source, "::after").letterSpacing,
      outer: getComputedStyle(outer, "::before").letterSpacing,
    };
    controller.destroy();
    return result;
  }, prose);
  expect(result.enhanced).toBe(true);
  expect(result.source).not.toBe("10px");
  expect(result.outer).not.toBe("10px");
});

for (const pseudo of ["before", "after"]) {
  test(`a first-line link's ::${pseudo} stays beside a leading float`, async ({ page }) => {
    const result = await page.evaluate(
      async ({ prose, pseudo }) => {
        const p = document.createElement("p");
        p.id = "first-line-generated";
        p.style.cssText = "width:781px;margin:0;font:24px/37.92px Georgia,serif;text-align:justify";
        p.innerHTML =
          '<span style="float:left;width:68.93px;height:113.7px"></span>Among the <a>numerous</a> ' +
          prose.repeat(3);
        const style = document.createElement("style");
        style.textContent = `#first-line-generated a::${pseudo} { content: "↗"; font-size: 28px; padding: 0 2px; }`;
        document.head.append(style);
        document.getElementById("host")!.replaceChildren(p);
        let skip = "";
        const controller = window.__justif.justify([p], {
          onSkip: (_p: HTMLElement, reason: string) => {
            skip = reason;
          },
        });
        await controller.ready;
        const cap = p.firstElementChild!.getBoundingClientRect();
        const lines = window.__justifLines(p).lines;
        const link = p.querySelector("a")!.getBoundingClientRect();
        const result = {
          skip,
          enhanced: p.hasAttribute("data-justif"),
          tops: lines.slice(0, 3).map((line) => line.top),
          bottom: cap.bottom,
          linkLeft: link.left,
          floatRight: cap.right,
        };
        controller.destroy();
        return result;
      },
      { prose, pseudo },
    );
    expect(result.skip).toBe("");
    expect(result.enhanced).toBe(true);
    for (const top of result.tops) expect(top).toBeLessThan(result.bottom);
    expect(result.linkLeft).toBeGreaterThan(result.floatRight);
  });
}

test("a failed float placement restores native DOM instead of keeping displaced lines", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const p = document.createElement("p");
    p.id = "displaced-generated";
    p.style.cssText = "width:500px;font:24px/38px Georgia,serif";
    p.innerHTML = '<span style="float:left;width:70px;height:114px"></span>' + prose.repeat(2);
    const style = document.createElement("style");
    style.textContent =
      "#displaced-generated[data-justif] .justif-seg { display:inline-block!important; min-width:600px!important }";
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    const html = p.innerHTML;
    const originalStyle = p.getAttribute("style");
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    controller.refresh();
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    const result = {
      skip,
      enhanced: p.hasAttribute("data-justif"),
      html: p.innerHTML === html,
      style: p.getAttribute("style") === originalStyle,
    };
    controller.destroy();
    return result;
  }, prose);
  expect(result).toEqual({
    skip: "corrected lines do not fit beside the float",
    enhanced: false,
    html: true,
    style: true,
  });
});

test("a nested first-letter float source participates in placement validation", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const p = document.createElement("p");
    p.id = "nested-dropcap-displaced";
    p.style.cssText = "width:500px;margin:0;font:24px/38px Georgia,serif;text-align:justify";
    p.innerHTML = `<em>${prose.repeat(2)}</em>`;
    const style = document.createElement("style");
    style.textContent = `
      #nested-dropcap-displaced::first-letter { float:left; font-size:72px; line-height:.8 }
      #nested-dropcap-displaced[data-justif] .justif-seg { display:inline-block!important; min-width:600px!important }
    `;
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    const html = p.innerHTML;
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    controller.refresh();
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
    const result = {
      skip,
      enhanced: p.hasAttribute("data-justif"),
      restored: p.innerHTML === html,
    };
    controller.destroy();
    return result;
  }, prose);
  expect(result).toEqual({
    skip: "corrected lines do not fit beside the float",
    enhanced: false,
    restored: true,
  });
});

test("generated symbols preserve RTL float placement", async ({ page }) => {
  const result = await page.evaluate(async () => {
    const p = document.createElement("p");
    p.id = "rtl-generated";
    p.dir = "rtl";
    p.style.cssText = "width:600px;margin:0;font:24px/38px Arial,sans-serif;text-align:justify";
    const text =
      "זהו טקסט ארוך בעברית אשר מתאר את הדרך שבה מילים מופיעות בתוך שורות שונות של פסקה ";
    p.innerHTML =
      '<span style="float:right;width:70px;height:113.7px"></span><a>זהו טקסט</a> ' +
      text.repeat(6);
    const style = document.createElement("style");
    style.textContent = '#rtl-generated a::after { content:"↗" }';
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    const cap = p.firstElementChild!.getBoundingClientRect();
    const result = {
      skip,
      enhanced: p.hasAttribute("data-justif"),
      lines: window.__justifLines(p).lines.slice(0, 3),
      bottom: cap.bottom,
      left: cap.left,
    };
    controller.destroy();
    return result;
  });
  expect(result.skip).toBe("");
  expect(result.enhanced).toBe(true);
  expect(result.lines).toHaveLength(3);
  for (const line of result.lines) {
    expect(line.top).toBeLessThan(result.bottom);
    expect(line.right).toBeLessThanOrEqual(result.left + 3);
  }
});

test("a font used only by generated text participates in readiness and measurement", async ({
  page,
}) => {
  const result = await page.evaluate(async (prose) => {
    const face = new FontFace("GeneratedEdge", 'url("/demo/fonts/Junicode-Roman.ttf")', {
      unicodeRange: "U+0057",
    });
    document.fonts.add(face);
    const p = document.createElement("p");
    p.id = "generated-font";
    p.style.cssText = "width:600px;margin:0;font:24px/38px Georgia,serif;text-align:justify";
    p.innerHTML =
      '<span style="float:left;width:70px;height:113.7px"></span><a>Among</a> ' + prose.repeat(4);
    const style = document.createElement("style");
    style.textContent =
      '#generated-font a::after { content:"WW"; font-family:GeneratedEdge,monospace }';
    document.head.append(style);
    document.getElementById("host")!.replaceChildren(p);
    let skip = "";
    const controller = window.__justif.justify([p], {
      onSkip: (_p: HTMLElement, reason: string) => {
        skip = reason;
      },
    });
    await controller.ready;
    const result = {
      skip,
      status: face.status,
      enhanced: p.hasAttribute("data-justif"),
      top: p.querySelector(".justif-seg")?.getBoundingClientRect().top,
      bottom: p.firstElementChild!.getBoundingClientRect().bottom,
    };
    controller.destroy();
    document.fonts.delete(face);
    return result;
  }, prose);
  expect(result.skip).toBe("");
  expect(result.status).toBe("loaded");
  expect(result.enhanced).toBe(true);
  expect(result.top).toBeLessThan(result.bottom);
});
