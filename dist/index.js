import { defaultBreakOptions, hangingCharacters, composeProtrusion, latinProtrusion, defaultBuildOptions, normalizeHangingPunctuation, textMakesBox, graphemes, breakParagraph, fontProtrusion, buildItems, ItemType, layoutLines, INF_PENALTY, breakEndBox, CJK_CHAR, caseTransformedText } from './chunk-ZWBCUNGS.js';
export { composeProtrusion, fontProtrusion, hangingCharacters, hangingPunctuation, kinsokuNotAtLineEnd, kinsokuNotAtLineStart, latinProtrusion } from './chunk-ZWBCUNGS.js';

// src/core/errors.ts
function describeError(error) {
  return error instanceof Error ? error.message : String(error);
}

// src/dom/measure.ts
function spacingPx(value) {
  if (value === "" || value === "normal") return 0;
  return /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?(?:px)?$/i.test(value) ? parseFloat(value) : null;
}
function localeOf(value) {
  const tag = value.replace(/^["']|["']$/g, "").toLowerCase();
  return tag === "auto" ? "" : tag;
}
function shapingLocale(style, el) {
  const computed = style.getPropertyValue("-webkit-locale").trim();
  if (computed !== "") return localeOf(computed);
  return (el?.closest("[lang]")?.getAttribute("lang") ?? "").trim().toLowerCase();
}
function fontSpecOf(style, el) {
  const letterSpacing = spacingPx(style.letterSpacing);
  const wordSpacing = spacingPx(style.wordSpacing);
  const computed = function (property, fallback) {
    if (fallback === void 0) {
      fallback = "normal";
    }
    return style.getPropertyValue(property).trim() || fallback;
  };
  const spec = {
    style: style.fontStyle,
    weight: style.fontWeight,
    sizePx: parseFloat(style.fontSize) || 16,
    family: style.fontFamily,
    letterSpacingPx: letterSpacing ?? 0,
    wordSpacingPx: wordSpacing ?? 0,
    unresolvedSpacing: letterSpacing === null ? `letter-spacing: ${style.letterSpacing}` : wordSpacing === null ? `word-spacing: ${style.wordSpacing}` : "",
    stretch: style.fontStretch || "100%",
    // Unsupported engines compute nothing, and render unadjusted too.
    sizeAdjust: computed("font-size-adjust", "none"),
    variationSettings: style.fontVariationSettings || "normal",
    variantAlternates: computed("font-variant-alternates"),
    variantCaps: computed("font-variant-caps"),
    variantEastAsian: computed("font-variant-east-asian"),
    // font-variant-emoji is newer than the other longhands and is absent
    // from older CSSStyleDeclaration typings/engines. An unsupported
    // property computes to the same effective initial value.
    variantEmoji: computed("font-variant-emoji"),
    hyphens: style.hyphens || style.webkitHyphens || "manual",
    ligatures: computed("font-variant-ligatures"),
    featureSettings: computed("font-feature-settings"),
    numeric: computed("font-variant-numeric"),
    variantPosition: computed("font-variant-position"),
    textTransform: computed("text-transform", "none"),
    lang: null,
    kerning: computed("font-kerning", "auto"),
    textRendering: computed("text-rendering", "auto").toLowerCase(),
    direction: style.direction === "rtl" ? "rtl" : "ltr",
    locale: shapingLocale(style, el),
    key: "",
    needsDomMeasurement: false
  };
  if (spec.textTransform !== "none" && el !== void 0) {
    spec.lang = el.closest("[lang]")?.getAttribute("lang") ?? null;
  }
  spec.key = [spec.style, spec.weight, spec.sizePx, spec.family, spec.letterSpacingPx, spec.wordSpacingPx, spec.unresolvedSpacing, spec.stretch, spec.sizeAdjust, spec.variationSettings, spec.variantAlternates, spec.variantCaps, spec.variantEastAsian, spec.variantEmoji, spec.ligatures, spec.featureSettings, spec.numeric, spec.variantPosition, spec.textTransform,
  // `lang=""` (declared unknown) is not the same as no attribute at all.
  spec.lang === null ? "" : `lang=${spec.lang}`, spec.kerning, spec.textRendering, spec.locale].join("|");
  spec.needsDomMeasurement = spec.kerning !== "auto" && !canvasHas("fontKerning") || spec.textRendering === "optimizespeed" && !canvasHas("textRendering") || spec.textTransform !== "none" || spec.sizeAdjust !== "none" || spec.variantCaps !== "normal" || spec.variantAlternates !== "normal" || spec.variantEastAsian !== "normal" || spec.variantEmoji !== "normal" || spec.ligatures !== "normal" || spec.featureSettings !== "normal" || spec.numeric !== "normal" || spec.variantPosition !== "normal";
  return spec;
}
function ctxFontOf(spec) {
  const style = spec.style === "normal" ? "" : spec.style + " ";
  const weight = spec.weight === "400" || spec.weight === "normal" ? "" : spec.weight + " ";
  return `${style}${weight}${spec.sizePx}px ${spec.family}`;
}
var sharedCtx = null;
var contextSpecs = /* @__PURE__ */new WeakMap();
var localeContexts = /* @__PURE__ */new Map();
var MAX_LOCALE_CONTEXTS = 32;
function contextFor(spec) {
  const shared2 = getCtx();
  const body = typeof document === "undefined" ? null : document.body;
  if (spec.locale === "" || "lang" in shared2 || body === null) {
    setFont(shared2, spec);
    return shared2;
  }
  const font = ctxFontOf(spec);
  const id = `${spec.locale}|${font}`;
  let ctx = localeContexts.get(id);
  if (ctx === void 0) {
    if (localeContexts.size >= MAX_LOCALE_CONTEXTS) {
      localeContexts.delete(localeContexts.keys().next().value);
    }
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 0;
    canvas.lang = spec.locale;
    canvas.style.cssText = "position:absolute;visibility:hidden;pointer-events:none";
    const created = canvas.getContext("2d");
    if (created === null) throw new Error("justif: no 2d canvas context");
    ctx = created;
    body.append(canvas);
    try {
      ctx.font = font;
    } finally {
      canvas.remove();
    }
    localeContexts.set(id, ctx);
  }
  setFont(ctx, spec);
  return ctx;
}
function getCtx() {
  if (sharedCtx === null) {
    const canvas = typeof document !== "undefined" ? document.createElement("canvas") : new OffscreenCanvas(0, 0);
    sharedCtx = canvas.getContext("2d");
    if (sharedCtx === null) throw new Error("justif: no 2d canvas context");
  }
  return sharedCtx;
}
var canvasSupport = /* @__PURE__ */new Map();
function canvasHas(property) {
  let has = canvasSupport.get(property);
  if (has === void 0) {
    has = property in getCtx();
    canvasSupport.set(property, has);
  }
  return has;
}
var CANVAS_TEXT_RENDERING = {
  auto: "auto",
  optimizespeed: "optimizeSpeed",
  optimizelegibility: "optimizeLegibility",
  geometricprecision: "geometricPrecision"
};
var probeCtx = null;
function probeAdvance(font, text) {
  if (probeCtx === null) {
    const canvas = typeof document !== "undefined" ? document.createElement("canvas") : new OffscreenCanvas(0, 0);
    probeCtx = canvas.getContext("2d");
    if (probeCtx === null) throw new Error("justif: no 2d canvas context");
  }
  probeCtx.font = font;
  let width = 0;
  for (let at = 0; at < text.length;) {
    let end = Math.min(text.length, at + 2048);
    const code = text.charCodeAt(end - 1);
    if (code >= 55296 && code <= 56319 && end < text.length) end++;
    width += probeCtx.measureText(text.slice(at, end)).width;
    at = end;
  }
  return width;
}
function setFont(ctx, spec) {
  const setup = `${spec.key}|${spec.direction}`;
  if (contextSpecs.get(ctx) === setup) return;
  if ("direction" in ctx) ctx.direction = spec.direction;
  if ("lang" in ctx) ctx.lang = spec.locale || "inherit";
  ctx.font = ctxFontOf(spec);
  if ("letterSpacing" in ctx) ctx.letterSpacing = spec.letterSpacingPx + "px";
  if ("wordSpacing" in ctx) ctx.wordSpacing = spec.wordSpacingPx + "px";
  if ("fontKerning" in ctx) ctx.fontKerning = spec.kerning;
  if ("textRendering" in ctx) {
    ctx.textRendering = CANVAS_TEXT_RENDERING[spec.textRendering] ?? "auto";
  }
  if ("fontVariantCaps" in ctx) {
    ctx.fontVariantCaps = "normal";
  }
  contextSpecs.set(ctx, setup);
}
function applyFontSpec(el, spec) {
  el.style.fontStyle = spec.style;
  el.style.fontWeight = spec.weight;
  el.style.fontSize = spec.sizePx + "px";
  el.style.fontFamily = spec.family;
  el.style.letterSpacing = spec.letterSpacingPx + "px";
  el.style.wordSpacing = spec.wordSpacingPx + "px";
  el.style.direction = spec.direction;
  if (spec.locale !== "") el.lang = spec.locale;
  el.style.fontStretch = spec.stretch;
  el.style.setProperty("font-size-adjust", spec.sizeAdjust);
  el.style.setProperty("font-kerning", spec.kerning);
  el.style.setProperty("text-rendering", spec.textRendering);
  el.style.fontVariationSettings = spec.variationSettings;
  el.style.setProperty("text-transform", spec.textTransform);
  if (spec.lang !== null) el.lang = spec.lang;
  el.style.setProperty("font-variant-alternates", spec.variantAlternates);
  el.style.setProperty("font-variant-caps", spec.variantCaps);
  el.style.setProperty("font-variant-east-asian", spec.variantEastAsian);
  el.style.setProperty("font-variant-emoji", spec.variantEmoji);
  el.style.setProperty("font-variant-ligatures", spec.ligatures);
  el.style.setProperty("font-variant-numeric", spec.numeric);
  el.style.setProperty("font-variant-position", spec.variantPosition);
  el.style.setProperty("font-feature-settings", spec.featureSettings);
}
function requiresDomMeasurement(spec) {
  return spec.needsDomMeasurement;
}
var widthCache = /* @__PURE__ */new Map();
var domWidthCache = /* @__PURE__ */new Map();
var MAX_CACHED_WIDTHS = 15e4;
var cachedWidths = 0;
var trimDeferred = false;
function trimWidthCaches() {
  for (const cache3 of [widthCache, domWidthCache]) {
    for (const _ref of cache3) {
      const key = _ref[0];
      const perFont = _ref[1];
      const drop = perFont.size >> 1;
      if (drop === 0) {
        if (perFont.size === 0) cache3.delete(key);
        continue;
      }
      let dropped = 0;
      for (const text of perFont.keys()) {
        if (dropped >= drop) break;
        perFont.delete(text);
        dropped++;
      }
      cachedWidths -= dropped;
    }
  }
}
function noteCachedWidth() {
  if (++cachedWidths > MAX_CACHED_WIDTHS && !trimDeferred) trimWidthCaches();
}
var pendingDomWidths = /* @__PURE__ */new Map();
var collectingDomWidths = false;
var segmenter;
function graphemeCount(text) {
  if (segmenter === void 0) {
    segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter() : null;
  }
  if (segmenter === null) return Array.from(text).length;
  let n = 0;
  for (const _ of segmenter.segment(text)) n++;
  return n;
}
function measureCanvasWidth(text, spec) {
  let perFont = widthCache.get(spec.key);
  if (perFont === void 0) {
    perFont = /* @__PURE__ */new Map();
    widthCache.set(spec.key, perFont);
  }
  const hit = perFont.get(text);
  if (hit !== void 0) return hit;
  const ctx = contextFor(spec);
  let width = ctx.measureText(text).width;
  if (!("letterSpacing" in ctx)) {
    if (spec.letterSpacingPx !== 0) width += spec.letterSpacingPx * graphemeCount(text);
    if (spec.wordSpacingPx !== 0) {
      let spaces = 0;
      for (const ch of text) if (ch === " " || ch === "\xA0") spaces++;
      width += spec.wordSpacingPx * spaces;
    }
  }
  perFont.set(text, width);
  noteCachedWidth();
  return width;
}
function cachedDomWidth(text, spec) {
  return domWidthCache.get(spec.key)?.get(text);
}
function queueDomWidth(text, spec) {
  let pending = pendingDomWidths.get(spec.key);
  if (pending === void 0) {
    pending = {
      spec,
      texts: /* @__PURE__ */new Set()
    };
    pendingDomWidths.set(spec.key, pending);
  }
  pending.texts.add(text);
}
var PROBE_HOST_CSS = "position:absolute;left:-100000px;top:0;visibility:hidden;pointer-events:none;white-space:pre;width:max-content;contain:layout style paint;text-indent:0;hanging-punctuation:none;writing-mode:horizontal-tb;";
function flushDomWidths() {
  if (pendingDomWidths.size === 0) return;
  if (typeof document === "undefined" || document.body === null) {
    pendingDomWidths.clear();
    return;
  }
  const host = document.createElement("div");
  host.style.cssText = PROBE_HOST_CSS;
  const probes = [];
  trimDeferred = true;
  try {
    for (const _ref2 of pendingDomWidths.values()) {
      const spec = _ref2.spec;
      const texts = _ref2.texts;
      let perFont = domWidthCache.get(spec.key);
      if (perFont === void 0) {
        perFont = /* @__PURE__ */new Map();
        domWidthCache.set(spec.key, perFont);
      }
      for (const text of texts) {
        if (perFont.has(text)) continue;
        if (text.length === 0) {
          perFont.set(text, 0);
          noteCachedWidth();
          continue;
        }
        const span = document.createElement("span");
        applyFontSpec(span, spec);
        span.style.display = "block";
        span.style.width = "max-content";
        span.style.whiteSpace = "pre";
        span.textContent = text;
        host.append(span);
        probes.push({
          span,
          text,
          perFont
        });
      }
    }
    pendingDomWidths.clear();
    document.body.append(host);
    try {
      for (const _ref3 of probes) {
        const span = _ref3.span;
        const text = _ref3.text;
        const perFont = _ref3.perFont;
        perFont.set(text, span.getBoundingClientRect().width);
        noteCachedWidth();
      }
    } finally {
      host.remove();
    }
  } finally {
    trimDeferred = false;
  }
  if (cachedWidths > MAX_CACHED_WIDTHS) trimWidthCaches();
}
function collectDomMeasurements(work) {
  if (collectingDomWidths) return work();
  collectingDomWidths = true;
  try {
    return work();
  } finally {
    collectingDomWidths = false;
    flushDomWidths();
  }
}
var domTextLog = null;
var servedEstimate = false;
function measureExactly(work) {
  const outer = domTextLog;
  const texts = /* @__PURE__ */new Map();
  domTextLog = texts;
  try {
    if (collectingDomWidths) return {
      result: work(),
      texts
    };
    servedEstimate = false;
    const first = collectDomMeasurements(work);
    if (!servedEstimate) return {
      result: first,
      texts
    };
    texts.clear();
    return {
      result: work(),
      texts
    };
  } finally {
    domTextLog = outer;
  }
}
function queueDomTexts(texts) {
  for (const _ref4 of texts) {
    const spec = _ref4[0];
    const strings = _ref4[1];
    for (const text of strings) {
      if (cachedDomWidth(text, spec) === void 0) queueDomWidth(text, spec);
    }
  }
}
function measureWidth(text, spec) {
  if (!requiresDomMeasurement(spec)) return measureCanvasWidth(text, spec);
  if (domTextLog !== null) {
    let strings = domTextLog.get(spec);
    if (strings === void 0) {
      strings = /* @__PURE__ */new Set();
      domTextLog.set(spec, strings);
    }
    strings.add(text);
  }
  const hit = cachedDomWidth(text, spec);
  if (hit !== void 0) return hit;
  queueDomWidth(text, spec);
  if (collectingDomWidths) {
    servedEstimate = true;
    return measureCanvasWidth(text, spec);
  }
  flushDomWidths();
  return cachedDomWidth(text, spec) ?? measureCanvasWidth(text, spec);
}
var bearingCache = /* @__PURE__ */new Map();
function transformedText(text, spec) {
  return caseTransformedText(text, spec.textTransform, spec.lang);
}
function measureInkBearings(ch, spec) {
  let perFont = bearingCache.get(spec.key);
  if (perFont === void 0) {
    perFont = /* @__PURE__ */new Map();
    bearingCache.set(spec.key, perFont);
  }
  const hit = perFont.get(ch);
  if (hit !== void 0) return hit;
  const ctx = contextFor(spec);
  const m = ctx.measureText(transformedText(ch, spec));
  let bearings = {
    l: Math.max(0, -m.actualBoundingBoxLeft),
    r: Math.max(0, m.width - m.actualBoundingBoxRight)
  };
  if (spec.sizeAdjust !== "none") {
    const rendered = measureWidth(ch, spec);
    if (cachedDomWidth(ch, spec) === void 0) return bearings;
    const tracking = "letterSpacing" in ctx ? spec.letterSpacingPx : 0;
    const glyph = m.width - tracking;
    if (glyph > 0) {
      const scale = (rendered - spec.letterSpacingPx) / glyph;
      bearings = {
        l: bearings.l * scale,
        r: Math.max(0, (bearings.r - tracking) * scale + tracking)
      };
    }
  }
  perFont.set(ch, bearings);
  return bearings;
}
function isMonospace(spec) {
  return Math.abs(measureWidth("i", spec) - measureWidth("M", spec)) < 0.01;
}
function clearMeasureCache() {
  widthCache.clear();
  domWidthCache.clear();
  cachedWidths = 0;
  pendingDomWidths.clear();
  bearingCache.clear();
  contextSpecs = /* @__PURE__ */new WeakMap();
  localeContexts.clear();
}

// src/dom/calibrate.ts
var NO_EXPANSION = {
  ratioAtMax: 1,
  ratioAtMin: 1
};
var CALIBRATION_STRING = "Sphinx of black quartz, judge my vow; 0123456789 flavors of justified text.";
var RESPONSE_EPSILON = 0.05;
var HEBREW_SAMPLE = "\u05D0\u05D1\u05D2\u05D3\u05D4\u05D5\u05D6\u05D7\u05D8\u05D9\u05DB\u05DC\u05DE\u05E0\u05E1\u05E2\u05E4\u05E6\u05E7\u05E8\u05E9\u05EA";
var ARABIC_SAMPLE = "\u0627\u0644\u062D\u0645\u062F\u0644\u0644\u0647\u0631\u0628\u0627\u0644\u0639\u0627\u0644\u0645\u064A\u0646\u0648\u0628\u0647\u0646\u0633\u062A\u0639\u064A\u0646";
var CJK_SAMPLE = "\u6C38\u56FD\u916C\u9DF9\u91B8\u3042\u304B\u3059\u306A\u306E\u306F\u305F\u307E\u30A2\u30AB\u30CA\u30BF\u30DE\uAC00\uB098\uB2E4\uB77C\uB9C8\uBC14\uC0AC";
function calibrationTextFor(runText) {
  let text = "";
  let tag = "";
  if (runText !== void 0) {
    if (/\p{Script=Hebrew}/u.test(runText)) {
      text = HEBREW_SAMPLE;
      tag = "he";
    }
    if (/\p{Script=Arabic}/u.test(runText)) {
      text += ARABIC_SAMPLE;
      tag += "ar";
    }
    if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(runText)) {
      text += CJK_SAMPLE;
      tag += "cjk";
    }
  }
  return text === "" ? {
    text: CALIBRATION_STRING,
    tag: ""
  } : {
    text,
    tag
  };
}
var cache = /* @__PURE__ */new Map();
function calibrateStretch(spec, maxPct, minPct, samplePcts, runText) {
  if (samplePcts === void 0) {
    samplePcts = [];
  }
  const _calibrationTextFor = calibrationTextFor(runText),
    calibrationText = _calibrationTextFor.text,
    tag = _calibrationTextFor.tag;
  const cacheKey = `${spec.key}|${maxPct}|${minPct}|${samplePcts.join(",")}|${tag}`;
  const hit = cache.get(cacheKey);
  if (hit !== void 0) return hit;
  if (spec.variationSettings.includes('"wdth"') || spec.stretch !== "100%" && spec.stretch !== "normal") {
    cache.set(cacheKey, NO_EXPANSION);
    return NO_EXPANSION;
  }
  if (typeof document === "undefined" || document.body === null) return NO_EXPANSION;
  const host = document.createElement("div");
  host.style.cssText = PROBE_HOST_CSS;
  const span = document.createElement("span");
  applyFontSpec(span, spec);
  span.textContent = calibrationText;
  host.append(span);
  document.body.append(host);
  const widthAt = stretch => {
    span.style.fontStretch = stretch;
    return span.getBoundingClientRect().width;
  };
  let result;
  try {
    const base = widthAt("100%");
    const wide = widthAt(maxPct + "%");
    const narrow = widthAt(minPct + "%");
    const ratioAtMax = base > 0 && Math.abs(wide - base) > RESPONSE_EPSILON ? wide / base : 1;
    const ratioAtMin = base > 0 && Math.abs(narrow - base) > RESPONSE_EPSILON ? narrow / base : 1;
    let ratios;
    if (base > 0 && (ratioAtMax !== 1 || ratioAtMin !== 1) && samplePcts.length > 0) {
      ratios = /* @__PURE__ */new Map();
      for (const pct of samplePcts) {
        if (pct > 100 && ratioAtMax === 1) ratios.set(pct, 1);else if (pct < 100 && ratioAtMin === 1) ratios.set(pct, 1);else ratios.set(pct, widthAt(pct + "%") / base);
      }
    }
    result = {
      ratioAtMax,
      ratioAtMin,
      ratios
    };
  } finally {
    host.remove();
  }
  cache.set(cacheKey, result);
  return result;
}
function clearCalibrationCache() {
  cache.clear();
}

// src/dom/optical.ts
var LAMBDA_EM = 0.45;
var NOISE_K = 1;
var ALLOW_EM = 0.05;
var HEFT_K = 0.3;
var RASTER_PX = 32;
var RASTER_COLUMNS = 8;
var INK_PRESENT = 0.2;
var INK_BYTE_MIN = (() => {
  let byte = 0;
  while (byte < 255 && byte / 255 < INK_PRESENT) byte++;
  return byte;
})();
var INK_BYTE_OVER = (() => {
  let byte = INK_BYTE_MIN;
  while (byte < 255 && byte / 255 <= INK_PRESENT) byte++;
  return byte;
})();
var CAPS_PROBE = "handgloves";
var TAILS = ["nono", "aese"];
var HEADS = ["onon", "esea"];
var STEM_REFERENCE = {
  l: ["n", "h", "m", "u", "r", "b", "p", "k"],
  r: ["d", "h", "n", "m", "u", "l", "k", "q"]
};
var POPULATION = {
  l: ["t", "a", "s", "w", "o", "c", "n", "h", "d", "r", "i", "l", "f", "m", "p", "b", "e", "g"],
  r: ["e", "s", "d", "t", "n", "y", "r", "o", "l", "f", "h", "m", "a", "g", "k", "w", "p", "x"]
};
var CANDIDATES = [...`\u201C\u201D\u2018\u2019"'.,;:!?-\u2013\u2014\u2010()[]{}\xAB\xBB\u2039\u203A\xA1\xBF*/@%~_+\u201A\u201E<>\\|=&`, ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", ..."abcdefghijklmnopqrstuvwxyz", ..."0123456789"];
var opticalCandidates = CANDIDATES;
var shared = null;
var unavailable = false;
function context() {
  if (unavailable) return null;
  if (shared !== null) return shared;
  try {
    const ctx = document.createElement("canvas").getContext("2d", {
      willReadFrequently: true
    });
    if (ctx === null) {
      unavailable = true;
      return null;
    }
    shared = ctx;
    return shared;
  } catch {
    unavailable = true;
    return null;
  }
}
var cache2 = /* @__PURE__ */new Map();
function clearOpticalCache() {
  cache2.clear();
}
function opticalFontKey(spec) {
  return `${spec.style} ${spec.weight} ${RASTER_PX}px ${spec.family}|${spec.variantCaps}`;
}
function fullSpec(spec) {
  return {
    style: "normal",
    weight: "400",
    stretch: "100%",
    variationSettings: "normal",
    variantCaps: "normal",
    variantAlternates: "normal",
    variantEastAsian: "normal",
    variantPosition: "normal",
    numeric: "normal",
    ligatures: "normal",
    featureSettings: "normal",
    ...spec
  };
}
function opticalProtrusion(input) {
  const spec = fullSpec(input);
  const key = opticalFontKey(spec);
  const hit = cache2.get(key);
  if (hit !== void 0 || cache2.has(key)) return hit;
  const table = measure(spec);
  cache2.set(key, table);
  return table;
}
function measure(spec) {
  const draw = context();
  if (draw === null) return void 0;
  const font = `${spec.style} ${spec.weight} ${RASTER_PX}px ${spec.family}`;
  const applyFont = () => {
    draw.font = font;
    draw.textBaseline = "alphabetic";
    draw.fontVariantCaps = spec.variantCaps;
  };
  applyFont();
  const metricsMemo = /* @__PURE__ */new Map();
  const metricsOf = text => {
    let box = metricsMemo.get(text);
    if (box === void 0) {
      box = draw.measureText(text);
      metricsMemo.set(text, box);
    }
    return box;
  };
  const advance = text => metricsOf(text).width;
  if (advance("n") <= 0) return void 0;
  if (spec.variantCaps !== "normal") {
    const variantWidth = draw.measureText(CAPS_PROBE).width;
    draw.font = `${spec.style} ${spec.weight} ${RASTER_PX}px ${spec.family}`;
    draw.fontVariantCaps = "normal";
    if (draw.measureText(CAPS_PROBE).width === variantWidth) return void 0;
    applyFont();
  }
  const monoAdvances = ["i", "W", ".", "m"].map(advance);
  const monospace = Math.max(...monoAdvances) - Math.min(...monoAdvances) <= 0.01;
  const pad = Math.round(RASTER_PX * 0.5);
  const win = Math.round(RASTER_PX * 1.6);
  const strip = pad + win;
  const asc = Math.round(RASTER_PX * 1.05);
  const cellH = asc + Math.round(RASTER_PX * 0.4);
  const gridFor = count => {
    const columns = Math.min(RASTER_COLUMNS, Math.max(1, count));
    return {
      columns,
      width: strip * columns,
      height: cellH * Math.ceil(Math.max(1, count) / columns)
    };
  };
  const fillClippedToColumn = (text, x, y, cellX, canvasHeight) => {
    draw.save();
    draw.beginPath();
    draw.rect(cellX, 0, strip, canvasHeight);
    draw.clip();
    draw.fillText(text, x, y);
    draw.restore();
  };
  let geometry;
  let bandTop = cellH;
  let bandBottom = -1;
  try {
    const glyphs = [...CANDIDATES, "n"];
    const grid = gridFor(glyphs.length);
    draw.canvas.width = grid.width;
    draw.canvas.height = grid.height;
    applyFont();
    draw.clearRect(0, 0, grid.width, grid.height);
    draw.fillStyle = "#000";
    glyphs.forEach((g, i) => {
      const cellX = i % grid.columns * strip;
      const cellY = Math.floor(i / grid.columns) * cellH;
      fillClippedToColumn(g, cellX + pad, cellY + asc, cellX, grid.height);
    });
    const img = draw.getImageData(0, 0, grid.width, grid.height);
    const data = img.data;
    const measured = glyphs.map((_, i) => {
      let mass = 0;
      let moment = 0;
      const cellX = i % grid.columns * strip;
      const cellY = Math.floor(i / grid.columns) * cellH;
      for (let dy = 0; dy < cellH; dy++) {
        let at = ((cellY + dy) * grid.width + cellX) * 4 + 3;
        for (let x = 0; x < strip; x++, at += 4) {
          const raw = data[at];
          if (raw >= INK_BYTE_MIN) {
            const a = raw / 255;
            mass += a;
            moment += a * (x + 0.5 - pad);
            if (dy < bandTop) bandTop = dy;
            if (dy > bandBottom) bandBottom = dy;
          }
        }
      }
      return mass > 0 ? {
        mass,
        centre: moment / mass
      } : null;
    });
    const nMass = measured[glyphs.length - 1]?.mass ?? 0;
    if (nMass <= 0) return void 0;
    geometry = new Map(glyphs.flatMap((g, i) => {
      const m = measured[i];
      return m === null || m === void 0 ? [] : [[g, {
        centre: m.centre,
        mass: m.mass / nMass
      }]];
    }));
  } catch {
    unavailable = true;
    return void 0;
  }
  const centroids = (strings, side) => {
    const grid = gridFor(strings.length);
    draw.canvas.width = grid.width;
    draw.canvas.height = grid.height;
    applyFont();
    draw.clearRect(0, 0, grid.width, grid.height);
    draw.fillStyle = "#000";
    strings.forEach((s, i) => {
      const cellX = i % grid.columns * strip;
      const cellY = Math.floor(i / grid.columns) * cellH;
      const x = side === "l" ? cellX + pad : cellX + strip - pad - advance(s);
      fillClippedToColumn(s, x, cellY + asc, cellX, grid.height);
    });
    const img = draw.getImageData(0, 0, grid.width, grid.height);
    const data = img.data;
    const noBand = bandBottom < bandTop;
    const dy0 = noBand ? 0 : Math.max(0, bandTop - 1);
    const dy1 = noBand ? cellH - 1 : Math.min(cellH - 1, bandBottom + 1);
    const cols = new Float64Array(strip);
    return strings.map((_, i) => {
      let sum = 0;
      let moment = 0;
      const cellX = i % grid.columns * strip;
      const cellY = Math.floor(i / grid.columns) * cellH;
      cols.fill(0);
      for (let dy = dy0; dy <= dy1; dy++) {
        let at = ((cellY + dy) * grid.width + cellX) * 4 + 3;
        for (let x = 0; x < strip; x++, at += 4) {
          const raw = data[at];
          if (raw >= INK_BYTE_OVER) cols[x] = cols[x] + (raw / 255 - INK_PRESENT);
        }
      }
      for (let x = 0; x < strip; x++) {
        const d = side === "l" ? x - pad : strip - pad - 1 - x;
        const w = cols[x] * Math.exp(-Math.max(0, d) / RASTER_PX / LAMBDA_EM);
        sum += w;
        moment += w * (d + 0.5);
      }
      return sum > 0 ? moment / sum : null;
    });
  };
  const table = {};
  for (const side of ["l", "r"]) {
    const contexts = side === "l" ? TAILS : HEADS;
    const refSet = STEM_REFERENCE[side];
    const popSet = POPULATION[side];
    const measuredAsReference = [... /* @__PURE__ */new Set([...refSet, ...popSet])].map(r => ` ${r}`);
    const strings = [];
    const owner = [];
    for (const ch of [...CANDIDATES, ...measuredAsReference]) {
      const glyph = ch.startsWith(" ") ? ch.slice(1) : ch;
      for (const t of contexts) {
        strings.push(side === "l" ? glyph + t : t + glyph);
        owner.push(ch);
      }
    }
    let cells;
    try {
      cells = centroids(strings, side);
    } catch {
      unavailable = true;
      return void 0;
    }
    const sums = /* @__PURE__ */new Map();
    cells.forEach((v, i) => {
      if (v === null) return;
      const rec = sums.get(owner[i]) ?? [];
      rec.push(v);
      sums.set(owner[i], rec);
    });
    const meanOf = k => {
      const rec = sums.get(k);
      if (rec === void 0 || rec.length === 0) return null;
      return rec.reduce((a, b) => a + b, 0) / rec.length;
    };
    const refs = refSet.map(r => meanOf(` ${r}`)).filter(v => v !== null);
    if (refs.length === 0) return void 0;
    const reference = refs.reduce((a, b) => a + b, 0) / refs.length;
    applyFont();
    const bearingOf = ch => {
      const box = metricsOf(ch);
      return side === "l" ? -box.actualBoundingBoxLeft : advance(ch) - box.actualBoundingBoxRight;
    };
    const stemBearing = refSet.reduce((a, r) => a + bearingOf(r), 0) / refSet.length;
    const pop = popSet.map(r => meanOf(` ${r}`)).filter(v => v !== null);
    const popMean = pop.length > 0 ? pop.reduce((a, b) => a + b, 0) / pop.length : reference;
    const noise = pop.length < 2 ? 0 : NOISE_K * Math.sqrt(pop.reduce((sum, v) => sum + (v - popMean) ** 2, 0) / (pop.length - 1));
    for (const ch of CANDIDATES) {
      const mu = meanOf(ch);
      if (mu === null) continue;
      const adv = advance(ch);
      if (adv <= 0) continue;
      const geo = geometry.get(ch);
      if (geo === void 0) continue;
      const raw = mu - reference;
      const read = raw * Math.max(0, 1 - (noise / (Math.abs(raw) || 1e-9)) ** 2);
      const bearing = bearingOf(ch);
      const inkLine = bearing - stemBearing;
      const centre = side === "l" ? geo.centre : adv - geo.centre;
      const light = Math.exp(-((geo.mass / HEFT_K) ** 2));
      const ceiling = Math.max(0, (1 - light) * inkLine + light * centre + RASTER_PX * ALLOW_EM);
      const floor = Math.min(inkLine, ceiling);
      const permille = Math.round(Math.min(Math.max(read, floor), ceiling) / adv * 1e3);
      if (monospace && permille < 0) continue;
      if (Math.abs(permille) < 15) continue;
      (table[ch] ?? (table[ch] = {}))[side] = permille;
    }
  }
  return Object.keys(table).length > 0 ? table : void 0;
}

// src/dom/rendered-lines.ts
var writtenLines = /* @__PURE__ */new WeakMap();
function noteWrittenLines(paragraph, lines) {
  writtenLines.set(paragraph, lines);
}
function forgetWrittenLines(paragraph) {
  writtenLines.delete(paragraph);
}
function renderedLines(paragraph) {
  const lines = writtenLines.get(paragraph)?.filter(line => line.length > 0);
  if (lines === void 0 || lines.length === 0) return null;
  return lines.map(line => line.map(entry => entry.el));
}

// src/core/kept-breaks.ts
var textOf = it => it.type === ItemType.Box ? it.text.replace(/[\u2060\ufeff]/g, "") : "";
var isText = it => textOf(it).length > 0;
var isObject = it => it.type === ItemType.Box && it.text.length === 0 && it.width > 0;
function lineEndsOf(para, breaks) {
  const items = para.items;
  const ends = [];
  let text = "";
  let objects = 0;
  let next = 0;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (next < breaks.breakpoints.length - 1 && breaks.breakpoints[next] === i) {
      let objectsAfter = 0;
      for (let j = i + 1; j < items.length && !isText(items[j]); j++) {
        if (isObject(items[j])) objectsAfter++;
      }
      ends.push({
        chars: text.length,
        objectsBefore: objects,
        objectsAfter,
        space: it.type === ItemType.Glue,
        hyphenated: breaks.hyphenated[next] === true,
        ratio: breaks.ratios[next] ?? 0
      });
      next++;
    }
    if (isText(it)) {
      text += textOf(it);
      objects = 0;
    } else if (isObject(it)) objects++;
  }
  return {
    text,
    ends,
    endingMinWidth: breaks.endingMinWidth
  };
}
function chosen(all, objects, end, after) {
  const candidates = all.filter(candidate => candidate.at > after && candidate.hyphen === end.hyphenated);
  if (objects === end.objectsBefore + end.objectsAfter) {
    const there = candidates.filter(candidate => candidate.objectsBefore === end.objectsBefore);
    return (there.find(candidate => candidate.space === end.space) ?? there[0])?.at ?? -1;
  }
  const kind = candidates.filter(candidate => candidate.space === end.space);
  if (end.objectsAfter === 0) return kind[kind.length - 1]?.at ?? -1;
  if (end.objectsBefore === 0) return kind[0]?.at ?? -1;
  return -1;
}
function keptBreakpoints(para, kept) {
  const items = para.items;
  const last = items.length - 1;
  const breakpoints = [];
  let text = "";
  let end = 0;
  let candidates = [];
  let objects = 0;
  const closeGap = () => {
    let after = -1;
    for (let wanted = kept.ends[end]; wanted?.chars === text.length; wanted = kept.ends[++end]) {
      after = chosen(candidates, objects, wanted, after);
      if (after === -1) return false;
      breakpoints.push(after);
    }
    candidates = [];
    objects = 0;
    return true;
  };
  for (let i = 0; i < last; i++) {
    const it = items[i];
    if (isText(it)) {
      if (!closeGap()) return null;
      text += textOf(it);
    } else if (isObject(it)) {
      objects++;
    } else if (it.type === ItemType.Penalty) {
      if (it.penalty < INF_PENALTY) {
        candidates.push({
          at: i,
          space: false,
          hyphen: it.width > 0,
          objectsBefore: objects
        });
      }
    } else if (it.type === ItemType.Glue && items[i - 1]?.type === ItemType.Box) {
      candidates.push({
        at: i,
        space: true,
        hyphen: false,
        objectsBefore: objects
      });
    }
  }
  if (!closeGap() || end !== kept.ends.length || text !== kept.text) return null;
  breakpoints.push(last);
  return breakpoints;
}
var KEPT_LINE_SLACK = 0.25;
function areKeptLinesGood(lines, kept, tolerableRatio) {
  return lines.every((line, index) => line.overfull !== true && (index === lines.length - 1 || line.ratio <= Math.max(tolerableRatio, (kept.ends[index]?.ratio ?? 0) + KEPT_LINE_SLACK)));
}

// src/dom/generated-content.ts
var OUT_OF_FLOW = /* @__PURE__ */Symbol("out-of-flow");
var GENERATED_STYLE_PROPERTIES = ["content", "unicode-bidi", "white-space", "padding-left", "padding-right", "border-left-width", "border-left-style", "border-right-width", "border-right-style", "font-family", "font-size", "font-style", "font-weight", "font-stretch", "font-variation-settings", "font-feature-settings", "font-variant-alternates", "font-variant-caps", "font-variant-east-asian", "font-variant-emoji", "font-variant-ligatures", "font-variant-numeric", "font-variant-position", "letter-spacing", "word-spacing", "line-height"];
function contentString(value) {
  if (!/^"(?:[^"\\\n\r]|\\(?:[0-9a-fA-F]{1,6}\s?|[^\n\r]))*"$/.test(value)) {
    return null;
  }
  return value.slice(1, -1).replace(/\\([0-9a-fA-F]{1,6}\s?|.)/g, (_, escaped) => {
    if (!/^[0-9a-fA-F]/.test(escaped)) return escaped;
    const code = parseInt(escaped.trim(), 16);
    return code === 0 || code > 1114111 || code >= 55296 && code <= 57343 ? "\uFFFD" : String.fromCodePoint(code);
  });
}
function readGeneratedText(style, parent, indexSpec) {
  if (style.display === "none" || style.content === "none" || style.content === "normal") {
    return null;
  }
  if (style.position === "absolute" || style.position === "fixed") {
    return OUT_OF_FLOW;
  }
  const text = contentString(style.content);
  if (text === null) return "unsupported generated content";
  if (style.display !== "inline" || style.float !== "none" || style.position !== "static" || style.direction !== parent.direction || style.writingMode !== "horizontal-tb" || style.unicodeBidi !== "normal" && style.unicodeBidi !== "isolate" || style.verticalAlign !== "baseline" || style.textTransform !== "none" || style.whiteSpace !== "normal" && style.whiteSpace !== "nowrap" || style.transform !== "none" || ["scale", "rotate", "translate"].some(prop => {
    const value = style.getPropertyValue(prop);
    return value !== "" && value !== "none";
  })) return "unsupported generated layout";
  if ([style.marginLeft, style.marginRight].some(value => (parseFloat(value) || 0) !== 0)) {
    return "generated content has a horizontal margin";
  }
  const insetPx = [style.paddingLeft, style.paddingRight, style.borderLeftWidth, style.borderRightWidth].reduce((sum, value) => sum + (parseFloat(value) || 0), 0);
  if (text === "") return "empty generated box";
  if (!/^[\p{Script=Latin}\p{M}\p{N}_]+$/u.test(text) && [...text].length !== 1) {
    return "breakable generated content";
  }
  if (/^\p{M}/u.test(text)) return "contextual generated text";
  if (/[\s\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2069]/u.test(text)) {
    return "breakable generated content";
  }
  return {
    text,
    spec: indexSpec(style),
    insetPx,
    style: GENERATED_STYLE_PROPERTIES.map(property => style.getPropertyValue(property))
  };
}
function keepsParagraphGenerated(style, side) {
  if (style.display === "none" || style.content !== '""') return false;
  if (style.position === "absolute" || style.position === "fixed") return side === "before";
  return style.float === "none" && !style.display.startsWith("inline") && style.display !== "contents" && style.display !== "ruby";
}
function hidesParagraphGenerated(style) {
  const noContent = style.content === "none" || style.content === "normal";
  if (style.display === "none") return !noContent;
  return noContent && !style.display.startsWith("inline") && style.display !== "contents";
}

// src/dom/geometry.ts
var FRAGMENT_WIDTH_TOLERANCE_PX = 0.5;
var NON_UNIFORM_TRANSFORM = "rotated, skewed or unevenly scaled by a transform";
var UNREADABLE_SCALE = "transformed or zoomed box whose layout width cannot be read";
function fragmentBoxesOf(el, style, transforms) {
  const view = el.ownerDocument.defaultView;
  if (view === null) return {
    ok: false,
    reason: "not rendered"
  };
  const cs = style ?? view.getComputedStyle(el);
  const all = el.getClientRects();
  if (all.length === 0) return {
    ok: false,
    reason: "not rendered"
  };
  const rects = [...all].filter(rect => rect.width > 0);
  if (rects.length === 0) return {
    ok: false,
    reason: "zero content width"
  };
  const borderBoxWidth = rects[0].width;
  if (rects.some(rect => Math.abs(rect.width - borderBoxWidth) > FRAGMENT_WIDTH_TOLERANCE_PX)) {
    return {
      ok: false,
      reason: "fragment boxes have unequal widths"
    };
  }
  const borderLeft = parseFloat(cs.borderLeftWidth) || 0;
  const borderRight = parseFloat(cs.borderRightWidth) || 0;
  const gutter = scrollbarGutterOf(el, cs, borderLeft, borderRight);
  const insetLeft = borderLeft + (parseFloat(cs.paddingLeft) || 0) + gutter.left;
  const insetRight = borderRight + (parseFloat(cs.paddingRight) || 0) + gutter.right;
  const scale = rectScaleOf(el, cs, borderBoxWidth, insetLeft + insetRight, rects.length > 1, transforms);
  if (typeof scale === "string") return {
    ok: false,
    reason: scale
  };
  const contentWidth = borderBoxWidth / scale - insetLeft - insetRight;
  return contentWidth > 0 ? {
    ok: true,
    rects,
    contentWidth,
    insetLeft: insetLeft * scale,
    insetRight: insetRight * scale,
    scale
  } : {
    ok: false,
    reason: "zero content width"
  };
}
function rectScaleOf(el, cs, rectWidth, insets, fragmented, transforms) {
  const width = parseFloat(cs.width);
  const local = cs.boxSizing === "border-box" ? width : width + insets;
  const unscaled = Math.abs(rectWidth - local) < FRAGMENT_WIDTH_TOLERANCE_PX || !fragmented && Math.abs(rectWidth - el.offsetWidth) < 1;
  if (unscaled && transforms === void 0) return 1;
  if (!uniformlyScaled(el, transforms)) return NON_UNIFORM_TRANSFORM;
  if (unscaled) return 1;
  if (!(local > 0) || !fragmented && Math.abs(local - el.offsetWidth) >= 1) {
    return UNREADABLE_SCALE;
  }
  return rectWidth / local;
}
function uniformlyScaled(el, memo) {
  const view = el.ownerDocument.defaultView;
  if (view === null) return false;
  const walked = [];
  let verdict = true;
  for (let node = el; node !== null; node = flatTreeParent(node)) {
    const known = memo?.get(node);
    if (known !== void 0) {
      verdict = known;
      break;
    }
    walked.push(node);
    if (!ownTransformUniform(view.getComputedStyle(node))) {
      verdict = false;
      break;
    }
  }
  if (memo !== void 0) for (const node of walked) memo.set(node, verdict);
  return verdict;
}
function ownTransformUniform(style) {
  const transform = style.transform;
  if (transform !== "" && transform !== "none") {
    if (!transform.startsWith("matrix(")) return false;
    const _transform$slice$spli = transform.slice(7, -1).split(",").map(parseFloat),
      _transform$slice$spli2 = _transform$slice$spli[0],
      a = _transform$slice$spli2 === void 0 ? 0 : _transform$slice$spli2,
      _transform$slice$spli3 = _transform$slice$spli[1],
      b = _transform$slice$spli3 === void 0 ? 0 : _transform$slice$spli3,
      _transform$slice$spli4 = _transform$slice$spli[2],
      c = _transform$slice$spli4 === void 0 ? 0 : _transform$slice$spli4,
      _transform$slice$spli5 = _transform$slice$spli[3],
      d = _transform$slice$spli5 === void 0 ? 0 : _transform$slice$spli5;
    if (!(a > 0) || Math.abs(b) > 1e-6 || Math.abs(c) > 1e-6) return false;
    if (Math.abs(a - d) > 1e-6 * a) return false;
  }
  const scale = style.getPropertyValue("scale");
  if (scale !== "" && scale !== "none") {
    const _scale$split$map = scale.split(" ").map(parseFloat),
      _scale$split$map$ = _scale$split$map[0],
      x = _scale$split$map$ === void 0 ? 0 : _scale$split$map$,
      _scale$split$map$2 = _scale$split$map[1],
      y = _scale$split$map$2 === void 0 ? x : _scale$split$map$2;
    if (!(x > 0) || Math.abs(x - y) > 1e-6 * x) return false;
  }
  const rotate = style.getPropertyValue("rotate");
  return rotate === "" || rotate === "none";
}
function flatTreeParent(el) {
  if (el.assignedSlot !== null) return el.assignedSlot;
  if (el.parentElement !== null) return el.parentElement;
  const parent = el.parentNode;
  return parent !== null && parent.nodeType === 11 ? parent.host : null;
}
var NON_SCROLLING_OVERFLOW = /* @__PURE__ */new Set(["visible", "clip"]);
function scrollbarGutterOf(el, cs, borderLeft, borderRight) {
  if (NON_SCROLLING_OVERFLOW.has(cs.overflowX) && NON_SCROLLING_OVERFLOW.has(cs.overflowY)) {
    return {
      left: 0,
      right: 0
    };
  }
  const total = Math.round(el.offsetWidth - el.clientWidth - borderLeft - borderRight);
  if (total <= 0) return {
    left: 0,
    right: 0
  };
  if (cs.getPropertyValue("scrollbar-gutter").includes("both-edges")) {
    return {
      left: total / 2,
      right: total / 2
    };
  }
  return cs.direction === "rtl" ? {
    left: total,
    right: 0
  } : {
    left: 0,
    right: total
  };
}

// src/dom/scan-batch.ts
var RULES_PER_PARAGRAPH = 24;
function beginScanBatch(paragraphCount) {
  return {
    firstLetterRoots: /* @__PURE__ */new Map(),
    ruleBudget: paragraphCount * RULES_PER_PARAGRAPH,
    transforms: /* @__PURE__ */new Map()
  };
}
function endScanBatch(batch) {
  batch.firstLetterRoots.clear();
  batch.transforms.clear();
}
var MAX_RULE_DEPTH = 12;
function rulesMentionFirstLetter(rules, depth) {
  if (depth > MAX_RULE_DEPTH) return true;
  for (let i = 0; i < rules.length; i += 1) {
    const rule = rules[i];
    if (rule === void 0) continue;
    if (rule.selectorText !== void 0 && rule.selectorText.includes("first-letter")) {
      return true;
    }
    const imported = rule.styleSheet;
    if (imported != null && sheetMentionsFirstLetter(imported, depth + 1)) return true;
    const nested = rule.cssRules;
    if (nested != null && rulesMentionFirstLetter(nested, depth + 1)) return true;
  }
  return false;
}
function sheetMentionsFirstLetter(sheet, depth) {
  let rules;
  try {
    rules = sheet.cssRules;
  } catch {
    return true;
  }
  return rulesMentionFirstLetter(rules, depth);
}
function rootMentionsFirstLetter(root) {
  try {
    const sheets = root.styleSheets;
    for (let i = 0; i < sheets.length; i += 1) {
      const sheet = sheets[i];
      if (sheet !== void 0 && sheetMentionsFirstLetter(sheet, 0)) return true;
    }
    const adopted = root.adoptedStyleSheets;
    if (adopted !== void 0) {
      for (let i = 0; i < adopted.length; i += 1) {
        const sheet = adopted[i];
        if (sheet !== void 0 && sheetMentionsFirstLetter(sheet, 0)) return true;
      }
    }
    return false;
  } catch {
    return true;
  }
}
function countRules(root) {
  let total = 0;
  try {
    const sheets = root.styleSheets;
    for (let i = 0; i < sheets.length; i += 1) {
      total += sheets[i].cssRules.length;
    }
    const adopted = root.adoptedStyleSheets;
    if (adopted !== void 0) {
      for (let i = 0; i < adopted.length; i += 1) {
        total += adopted[i].cssRules.length;
      }
    }
  } catch {
    return null;
  }
  return total;
}
function rootMayHaveFirstLetterRule(batch, root) {
  const cached = batch.firstLetterRoots.get(root);
  if (cached !== void 0) return cached;
  const rules = countRules(root);
  const answer = rules === null || rules > batch.ruleBudget || rootMentionsFirstLetter(root);
  batch.firstLetterRoots.set(root, answer);
  return answer;
}
function mayHaveFirstLetterRule(p, batch) {
  if (batch === void 0) return true;
  if (p.assignedSlot !== null) return true;
  const doc = p.ownerDocument;
  const root = p.getRootNode();
  if (root === doc) return rootMayHaveFirstLetterRule(batch, doc);
  const shadowRoot = doc.defaultView?.ShadowRoot;
  if (shadowRoot === void 0 || !(root instanceof shadowRoot)) return true;
  return rootMayHaveFirstLetterRule(batch, root) ||
  // The host document reaches into the shadow tree with
  // `::part(x)::first-letter`.
  rootMayHaveFirstLetterRule(batch, doc);
}

// src/dom/float-geometry.ts
function firstLetterRange(text) {
  const punctuation = /^[\p{Ps}\p{Pe}\p{Pi}\p{Pf}\p{Po}]$/u;
  const clusters = graphemes(text);
  let offset = 0;
  let i = 0;
  while (i < clusters.length && /^\s+$/u.test(clusters[i])) {
    offset += clusters[i].length;
    i++;
  }
  if (i === clusters.length) return null;
  const start = offset;
  while (i < clusters.length && punctuation.test(clusters[i])) {
    offset += clusters[i].length;
    i++;
  }
  if (i === clusters.length || /^\s+$/u.test(clusters[i])) return null;
  offset += clusters[i].length;
  i++;
  while (i < clusters.length && punctuation.test(clusters[i])) {
    offset += clusters[i].length;
    i++;
  }
  return {
    start,
    end: offset
  };
}
function textPointAt(nodes, target) {
  let offset = 0;
  for (const node of nodes) {
    const end = offset + node.data.length;
    if (target <= end) return {
      node,
      offset: target - offset
    };
    offset = end;
  }
  const last = nodes[nodes.length - 1];
  return last === void 0 ? null : {
    node: last,
    offset: last.data.length
  };
}
function pxValue(value) {
  const parsed = parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}
var FIRST_LETTER_PROPERTIES = ["float", "box-sizing", "width", "height", "min-width", "max-width", "min-height", "max-height", "margin-top", "margin-right", "margin-bottom", "margin-left", "padding-top", "padding-right", "padding-bottom", "padding-left", "border-top-width", "border-right-width", "border-bottom-width", "border-left-width", "border-top-style", "border-right-style", "border-bottom-style", "border-left-style", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color", "border-top-left-radius", "border-top-right-radius", "border-bottom-right-radius", "border-bottom-left-radius", "font-family", "font-size", "font-style", "font-weight", "font-stretch", "font-kerning", "font-optical-sizing", "font-feature-settings", "font-variation-settings", "font-variant-caps", "font-variant-east-asian", "font-variant-ligatures", "font-variant-numeric", "font-variant-position", "font-synthesis", "line-height", "letter-spacing", "word-spacing", "color", "background-color", "background-image", "background-position", "background-size", "background-repeat", "background-origin", "background-clip", "text-decoration-line", "text-decoration-color", "text-decoration-style", "text-decoration-thickness", "text-shadow", "text-transform", "vertical-align", "direction", "writing-mode", "-webkit-text-fill-color", "-webkit-text-stroke-color", "-webkit-text-stroke-width"];
var FIRST_LETTER_INNER_PROPERTIES = ["font-family", "font-size", "font-style", "font-weight", "font-stretch", "font-kerning", "font-optical-sizing", "font-feature-settings", "font-variation-settings", "font-variant-caps", "font-variant-east-asian", "font-variant-ligatures", "font-variant-numeric", "font-variant-position", "font-synthesis", "line-height", "letter-spacing", "word-spacing", "color", "text-decoration-line", "text-decoration-color", "text-decoration-style", "text-decoration-thickness", "text-shadow", "text-transform", "vertical-align", "-webkit-text-fill-color", "-webkit-text-stroke-color", "-webkit-text-stroke-width"];
function firstLetterStyle(style) {
  return FIRST_LETTER_PROPERTIES.map(property => [property, style.getPropertyValue(property)]).filter(entry => entry[1] !== "");
}
function firstLetterInnerStyle(style, paragraph) {
  return FIRST_LETTER_INNER_PROPERTIES.map(property => [property, style.getPropertyValue(property)]).filter(_ref5 => {
    let property = _ref5[0],
      value = _ref5[1];
    return value !== "" && value !== paragraph.getPropertyValue(property);
  });
}
function physicalFloatSide(value, direction) {
  if (value === "left" || value === "right") return value;
  if (value === "inline-start") return direction === "rtl" ? "right" : "left";
  if (value === "inline-end") return direction === "rtl" ? "left" : "right";
  return null;
}
var FIRST_LETTER_METRIC_PROPERTIES = ["font-family", "font-size", "font-style", "font-weight", "font-stretch", "font-kerning", "font-optical-sizing", "font-feature-settings", "font-variation-settings", "font-variant-alternates", "font-variant-caps", "font-variant-east-asian", "font-variant-emoji", "font-variant-ligatures", "font-variant-numeric", "font-variant-position", "font-synthesis", "line-height", "letter-spacing", "word-spacing", "text-transform", "vertical-align"];
var FIRST_LETTER_INITIAL_VALUES = {
  "vertical-align": "baseline"
};
var FIRST_LETTER_INLINE_BOX_PROPERTIES = ["margin-top", "margin-right", "margin-bottom", "margin-left", "padding-top", "padding-right", "padding-bottom", "padding-left", "border-top-width", "border-right-width", "border-bottom-width", "border-left-width"];
function nonFloatedFirstLetterChangesLayout(p, paragraphStyle, style, text) {
  const differsFromParagraph = FIRST_LETTER_METRIC_PROPERTIES.some(property => style.getPropertyValue(property) !== (FIRST_LETTER_INITIAL_VALUES[property] ?? paragraphStyle.getPropertyValue(property)));
  const hasBox = FIRST_LETTER_INLINE_BOX_PROPERTIES.some(property => Math.abs(parseFloat(style.getPropertyValue(property)) || 0) > 1e-6);
  if (!differsFromParagraph && !hasBox) return false;
  const span = firstLetterRange(text);
  if (span === null) return false;
  const nodes = [];
  const walker = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    nodes.push(node);
  }
  const point = textPointAt(nodes, span.start);
  const source = point?.node.parentElement ?? p;
  const sourceStyle = p.ownerDocument.defaultView?.getComputedStyle(source);
  if (sourceStyle === void 0) return false;
  return hasBox || FIRST_LETTER_METRIC_PROPERTIES.some(property => style.getPropertyValue(property) !== sourceStyle.getPropertyValue(property));
}
function visualLines(rects, lineHeight) {
  const lines = [];
  const threshold = Math.max(2, lineHeight * 0.45);
  for (const rect of [...rects].sort((a, b) => a.top - b.top || a.left - b.left)) {
    if (rect.width <= 0 || rect.height <= 0) continue;
    const line = lines.find(candidate => {
      const topDelta = Math.abs(candidate.top - rect.top);
      if (topDelta < threshold) return true;
      return topDelta < lineHeight * 1.25 && candidate.fragments.some(fragment => {
        const overlap = Math.min(fragment.bottom, rect.bottom) - Math.max(fragment.top, rect.top);
        const smallerHeight = Math.min(fragment.bottom - fragment.top, rect.height);
        const largerHeight = Math.max(fragment.bottom - fragment.top, rect.height);
        const compact = smallerHeight < lineHeight * 0.8;
        return (compact || largerHeight > lineHeight * 1.25) && overlap > smallerHeight * (compact ? 0.3 : 0.5);
      });
    });
    if (line === void 0) {
      lines.push({
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        fragments: [{
          top: rect.top,
          bottom: rect.bottom
        }]
      });
    } else {
      line.bottom = Math.max(line.bottom, rect.bottom);
      line.left = Math.min(line.left, rect.left);
      line.right = Math.max(line.right, rect.right);
      line.fragments.push({
        top: rect.top,
        bottom: rect.bottom
      });
    }
  }
  return lines.sort((a, b) => a.top - b.top);
}
function paragraphContentBox(p, paragraphStyle) {
  const rect = p.getBoundingClientRect();
  return {
    left: rect.left + pxValue(paragraphStyle.borderLeftWidth) + pxValue(paragraphStyle.paddingLeft),
    right: rect.right - pxValue(paragraphStyle.borderRightWidth) - pxValue(paragraphStyle.paddingRight),
    top: rect.top + pxValue(paragraphStyle.borderTopWidth) + pxValue(paragraphStyle.paddingTop),
    lineHeight: parseFloat(paragraphStyle.lineHeight) || pxValue(paragraphStyle.fontSize) * 1.2
  };
}
function displacedFloatLines(p, source, lines, affected) {
  const view = p.ownerDocument.defaultView;
  if (view === null) return false;
  const style = view.getComputedStyle(source);
  const side = physicalFloatSide(style.float, style.direction === "rtl" ? "rtl" : "ltr");
  if (side === null) return false;
  const rect = source.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const paragraphStyle = view.getComputedStyle(p);
  const content = paragraphContentBox(p, paragraphStyle);
  const bottom = rect.bottom + pxValue(style.marginBottom);
  const edge = side === "left" ? rect.right + pxValue(style.marginRight) : rect.left - pxValue(style.marginLeft);
  const tolerance = Math.max(1, pxValue(paragraphStyle.fontSize));
  for (let i = 0; i < Math.min(affected, lines.length); i++) {
    if (content.top + (i + 1) * content.lineHeight >= bottom) break;
    for (const entry of lines[i]) {
      if (entry.seg === null || !entry.el.isConnected) continue;
      const line = entry.el.getBoundingClientRect();
      if (line.width === 0 || line.height === 0) continue;
      if (line.top >= bottom + 0.5) return true;
      if (side === "left" ? line.left < edge - tolerance : line.right > edge + tolerance) return true;
    }
  }
  return false;
}
function lastLineRaggedAt(paragraphStyle, floatSide) {
  if (paragraphStyle.textAlign === "justify-all") return false;
  const last = paragraphStyle.getPropertyValue("text-align-last") || "auto";
  if (last === "justify") return false;
  if (last === "center") return true;
  const direction = paragraphStyle.direction === "rtl" ? "rtl" : "ltr";
  let flushEdge;
  if (last === "left" || last === "right") flushEdge = last;else if (last === "end") flushEdge = direction === "rtl" ? "left" : "right";else flushEdge = direction === "rtl" ? "right" : "left";
  return floatSide !== flushEdge;
}
function intrudedLineCount(lines, content, paragraphStyle, floatSide, inlineSize, floatBottom, boundaryMode) {
  const skipLastLine = lastLineRaggedAt(paragraphStyle, floatSide);
  let affected = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (boundaryMode === 2 && line.top >= floatBottom + 0.5) {
      const previous = lines[i - 1];
      if (affected > 0 && previous !== void 0 && line.top - previous.top < content.lineHeight * 1.5) {
        return affected;
      }
      break;
    }
    if (skipLastLine && i === lines.length - 1) break;
    const observed = floatSide === "left" ? line.left - content.left : content.right - line.right;
    if (observed > inlineSize * 0.5) affected++;else {
      if (boundaryMode === 1 && affected > 0) return affected;
      break;
    }
  }
  const firstLine = lines[0];
  const textTop = firstLine !== void 0 && firstLine.top < floatBottom ? Math.max(content.top, firstLine.top) : content.top;
  const geometricLines = Math.max(1, Math.ceil((floatBottom - textTop) / content.lineHeight - 1e-6));
  return Math.max(affected, geometricLines);
}
function floatedFirstLetter(p, paragraphStyle, style, floatSide, text, span) {
  const nodes = [];
  const walker = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    nodes.push(node);
  }
  const start = textPointAt(nodes, span.start);
  const end = textPointAt(nodes, span.end);
  if (start === null || end === null) return null;
  const range = p.ownerDocument.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  const glyphRect = range.getBoundingClientRect();
  const specifiedWidth = parseFloat(style.width);
  const pseudoLineHeight = parseFloat(style.lineHeight) || pxValue(style.fontSize) * 1.2;
  const rangeRepresentsPseudo = glyphRect.width > 0 && glyphRect.height >= pseudoLineHeight * 0.5;
  const glyphWidth = rangeRepresentsPseudo ? glyphRect.width : measureWidth(text.slice(span.start, span.end), fontSpecOf(style));
  const contentWidth = Number.isFinite(specifiedWidth) ? specifiedWidth : glyphWidth;
  const inlineExtras = pxValue(style.paddingLeft) + pxValue(style.paddingRight) + pxValue(style.borderLeftWidth) + pxValue(style.borderRightWidth);
  const borderBoxWidth = style.boxSizing === "border-box" && Number.isFinite(specifiedWidth) ? contentWidth : contentWidth + inlineExtras;
  const inlineSize = Math.max(0, borderBoxWidth + pxValue(style.marginLeft) + pxValue(style.marginRight));
  if (inlineSize <= 0) return null;
  const content = paragraphContentBox(p, paragraphStyle);
  const tail = p.ownerDocument.createRange();
  tail.setStart(end.node, end.offset);
  const last = nodes[nodes.length - 1];
  tail.setEnd(last, last.data.length);
  const lines = visualLines([...tail.getClientRects()], content.lineHeight);
  const specifiedHeight = parseFloat(style.height);
  const compactAutoBox = !Number.isFinite(specifiedHeight) && glyphRect.height > 0 && glyphRect.height <= pseudoLineHeight * 1.2;
  const contentHeight = Number.isFinite(specifiedHeight) ? specifiedHeight : compactAutoBox ? glyphRect.height : pseudoLineHeight;
  const blockExtras = pxValue(style.paddingTop) + pxValue(style.paddingBottom) + pxValue(style.borderTopWidth) + pxValue(style.borderBottomWidth);
  const borderBoxHeight = style.boxSizing === "border-box" && Number.isFinite(specifiedHeight) ? contentHeight : contentHeight + blockExtras;
  const floatBottom = compactAutoBox ? glyphRect.bottom + pxValue(style.paddingBottom) + pxValue(style.borderBottomWidth) + pxValue(style.marginBottom) : content.top + pxValue(style.marginTop) + borderBoxHeight + pxValue(style.marginBottom);
  const affected = intrudedLineCount(lines, content, paragraphStyle, floatSide, inlineSize, floatBottom, 0);
  return {
    kind: "first-letter",
    inlineSize,
    lines: affected,
    style: firstLetterStyle(style)
  };
}
var LEADING_TRIVIA = /^[\t\n\f\r ]*$/;
var UNSAFE_FLOAT_CONTENT = ["iframe", "object", "embed", "audio", "video", "canvas", "input", "button", "select", "textarea", "script", "style"].join(",");
function borderBoxSize(style, axis) {
  const size = parseFloat(axis === "inline" ? style.width : style.height);
  if (!Number.isFinite(size)) return null;
  if (style.boxSizing === "border-box") return Math.max(0, size);
  const extras = axis === "inline" ? pxValue(style.paddingLeft) + pxValue(style.paddingRight) + pxValue(style.borderLeftWidth) + pxValue(style.borderRightWidth) : pxValue(style.paddingTop) + pxValue(style.paddingBottom) + pxValue(style.borderTopWidth) + pxValue(style.borderBottomWidth);
  return Math.max(0, size + extras);
}
function unsafeFloatSubtree(source) {
  const unsafe = source.matches(UNSAFE_FLOAT_CONTENT) ? source : source.querySelector(UNSAFE_FLOAT_CONTENT);
  if (unsafe !== null) return `<${unsafe.tagName.toLowerCase()}> in floated element`;
  for (const el of [source, ...source.querySelectorAll("*")]) {
    if (el.shadowRoot !== null) return "shadow root in floated element";
  }
  return null;
}
function marginBoxInlineSize(style) {
  const borderInline = borderBoxSize(style, "inline");
  if (borderInline === null) return null;
  return borderInline + pxValue(style.marginLeft) + pxValue(style.marginRight);
}
function elementFloatInlineSizeOf(source) {
  const style = source.ownerDocument.defaultView?.getComputedStyle(source);
  if (style === void 0) return null;
  const size = marginBoxInlineSize(style);
  return size !== null && size > 0 ? size : null;
}
function elementFloatGeometry(p, source, paragraphStyle, style, floatSide, verify) {
  const inlineSize = marginBoxInlineSize(style);
  const borderBlock = borderBoxSize(style, "block");
  if (inlineSize === null || borderBlock === null) return null;
  const blockSize = borderBlock + pxValue(style.marginTop) + pxValue(style.marginBottom);
  if (inlineSize <= 0 || blockSize <= 0) return null;
  const content = paragraphContentBox(p, paragraphStyle);
  const tail = p.ownerDocument.createRange();
  tail.selectNodeContents(p);
  tail.setStartAfter(source);
  const lines = visualLines([...tail.getClientRects()], content.lineHeight);
  const floatBottom = content.top + blockSize;
  return {
    inlineSize,
    lines: intrudedLineCount(lines, content, paragraphStyle, floatSide, inlineSize, floatBottom, !p.hasAttribute("data-justif") ? 1 : verify ? 2 : 0)
  };
}
function leadingElementFloatOf(p, paragraphStyle, fragmentCount) {
  const view = p.ownerDocument.defaultView;
  if (view === null) return null;
  const leadingTrivia = [];
  let source = null;
  for (let child = p.firstChild; child !== null; child = child.nextSibling) {
    if (child.nodeType === Node.COMMENT_NODE) {
      leadingTrivia.push(child);
      continue;
    }
    if (child.nodeType === Node.TEXT_NODE && LEADING_TRIVIA.test(child.nodeValue ?? "")) {
      leadingTrivia.push(child);
      continue;
    }
    if (child.nodeType === Node.ELEMENT_NODE) {
      const el = child;
      const childStyle = view.getComputedStyle(el);
      if (childStyle.float !== "none" && childStyle.display !== "none") source = el;
    }
    break;
  }
  if (source === null) return null;
  const outsideFloats = [];
  for (const el of p.querySelectorAll("*")) {
    if (el === source || source.contains(el)) continue;
    const elStyle = view.getComputedStyle(el);
    if (elStyle.float !== "none" && elStyle.display !== "none") outsideFloats.push(el);
  }
  if (outsideFloats.length > 0) return "multiple floated elements";
  if (fragmentCount > 1) return "fragmented paragraph with leading floated element";
  const unsafe = unsafeFloatSubtree(source);
  if (unsafe !== null) return `unsafe ${unsafe}`;
  const style = view.getComputedStyle(source);
  if (style.clear !== "none") return `clear: ${style.clear} on leading floated element`;
  const shapeOutside = style.getPropertyValue("shape-outside") || "none";
  if (shapeOutside !== "none") return "shape-outside on leading floated element";
  const direction = paragraphStyle.direction === "rtl" ? "rtl" : "ltr";
  const side = physicalFloatSide(style.float, direction);
  if (side === null) return `unsupported element float: ${style.float}`;
  const geometry = elementFloatGeometry(p, source, paragraphStyle, style, side, false);
  if (geometry === null) return "could not measure leading floated element";
  return {
    kind: "element",
    source,
    leadingTrivia,
    ...geometry
  };
}
function floatDetailsOf(p, text, paragraphStyle, fragmentCount, batch) {
  if (!mayHaveFirstLetterRule(p, batch)) return null;
  const view = p.ownerDocument.defaultView;
  if (view === null) return null;
  let style;
  try {
    style = view.getComputedStyle(p, "::first-letter");
  } catch {
    return "could not inspect ::first-letter style";
  }
  if (style.float === "none") {
    return nonFloatedFirstLetterChangesLayout(p, paragraphStyle ?? view.getComputedStyle(p), style, text) ? "layout-changing non-floated ::first-letter" : null;
  }
  const cs = paragraphStyle ?? view.getComputedStyle(p);
  let liveFragmentCount = fragmentCount;
  if (liveFragmentCount === void 0) {
    const fragments = fragmentBoxesOf(p, cs);
    if (!fragments.ok) return fragments.reason;
    liveFragmentCount = fragments.rects.length;
  }
  if (liveFragmentCount > 1) {
    return "fragmented paragraph with floated ::first-letter";
  }
  const direction = cs.direction === "rtl" ? "rtl" : "ltr";
  const floatSide = physicalFloatSide(style.float, direction);
  if (floatSide === null) return `unsupported ::first-letter float: ${style.float}`;
  const span = firstLetterRange(text);
  if (span === null) return "could not locate floated ::first-letter text";
  const intrusion = floatedFirstLetter(p, cs, style, floatSide, text, span);
  return intrusion === null ? "could not measure floated ::first-letter" : {
    intrusion,
    span
  };
}
function floatIntrusionOf(p, text, previous) {
  if (text === void 0) {
    text = p.textContent ?? "";
  }
  if (previous?.kind === "element") {
    const view = p.ownerDocument.defaultView;
    if (view === null) return null;
    const fragments = fragmentBoxesOf(p);
    if (!fragments.ok) return null;
    const next = leadingElementFloatOf(p, view.getComputedStyle(p), fragments.rects.length);
    return typeof next === "object" ? next : null;
  }
  const details = floatDetailsOf(p, text);
  return typeof details === "object" && details !== null ? details.intrusion : null;
}
function renderedElementFloatIntrusionOf(p, source, previous, verify) {
  const view = p.ownerDocument.defaultView;
  if (view === null) return null;
  const paragraphStyle = view.getComputedStyle(p);
  const style = view.getComputedStyle(source);
  const direction = paragraphStyle.direction === "rtl" ? "rtl" : "ltr";
  const side = physicalFloatSide(style.float, direction);
  if (side === null) return null;
  const geometry = elementFloatGeometry(p, source, paragraphStyle, style, side, verify);
  return geometry === null ? null : {
    ...previous,
    ...geometry
  };
}
function floatInlineSizeOf(p) {
  const rendered = p.querySelector(":scope .justif-float-source");
  if (rendered !== null) {
    const rect = rendered.getBoundingClientRect();
    const style = rendered.ownerDocument.defaultView?.getComputedStyle(rendered);
    if (style === void 0) return rect.width > 0 ? rect.width : null;
    const size = rect.width + pxValue(style.marginLeft) + pxValue(style.marginRight);
    return size > 0 ? size : null;
  }
  return floatIntrusionOf(p)?.inlineSize ?? null;
}

// src/dom/read.ts
function boxTransformed(style) {
  const scale = style.getPropertyValue("scale");
  const rotate = style.getPropertyValue("rotate");
  return style.transform !== "none" || scale !== "" && scale !== "none" || rotate !== "" && rotate !== "none";
}
function activeAtomicElement(box) {
  if (box.source.isConnected) return box.source;
  return box.rendered?.isConnected === true ? box.rendered : null;
}
function atomicAdvance(box, scale) {
  if (!box.inFlow) return 0;
  const el = activeAtomicElement(box);
  if (el === null) return null;
  if (holdsSizingImage(el)) return null;
  const view = el.ownerDocument.defaultView;
  if (view === null) return null;
  const rect = el.getBoundingClientRect();
  if (box.widthPx > 0 && rect.width === 0 && rect.height === 0) return null;
  if (scale === null) return null;
  const style = view.getComputedStyle(el);
  if (boxTransformed(style)) return null;
  const margins = (parseFloat(style.marginLeft) || 0) + (parseFloat(style.marginRight) || 0);
  return Math.max(0, rect.width / scale + margins);
}
function atomicWidthStale(box, scale) {
  const width = atomicAdvance(box, scale);
  return width !== null && Math.abs(width - box.widthPx) > ATOMIC_WIDTH_EPSILON_PX;
}
function atomicImageLoading(box) {
  const el = box.inFlow ? activeAtomicElement(box) : null;
  return el !== null && holdsSizingImage(el);
}
function refreshAtomicBox(box, scale) {
  const width = atomicAdvance(box, scale);
  if (width === null || Math.abs(width - box.widthPx) <= ATOMIC_WIDTH_EPSILON_PX) return false;
  box.widthPx = width;
  return true;
}
var ATOMIC_WIDTH_EPSILON_PX = 0.01;
function refreshAtomicWidths(scan) {
  let changed = false;
  let scale;
  for (const run of scan.runs) {
    if (run.atomic === void 0) continue;
    if (scale === void 0) {
      const fragments = fragmentBoxesOf(run.atomic.paragraph);
      scale = fragments.ok ? fragments.scale : null;
    }
    if (refreshAtomicBox(run.atomic, scale)) changed = true;
  }
  return changed;
}
function clearAtomicRendered(scan) {
  for (const run of scan.runs) {
    if (run.atomic !== void 0) run.atomic.rendered = null;
  }
}
var FIRST_LINE_PAINT_PROPERTIES = ["color", "text-shadow", "text-emphasis-style", "text-emphasis-color", "-webkit-text-fill-color", "-webkit-text-stroke-width", "-webkit-text-stroke-color"];
var FIRST_LINE_INITIAL_PAINT = [["background-color", "rgba(0, 0, 0, 0)"], ["background-image", "none"], ["text-decoration-line", "none"]];
function paragraphStyleKey(style) {
  const spec = fontSpecOf(style);
  return [
  // The MEASUREMENT key: fonts, spacing, variants, features. Two of its own
  // fields sit outside it, measuring identically but scanning differently, so
  // both are named here.
  spec.key, spec.hyphens, spec.direction,
  // Grounds for keeping a paragraph native, and so for reconsidering one.
  style.display, style.whiteSpace, style.textTransform, style.writingMode, style.lineHeight, style.minWidth, style.contain].join(" ");
}
var REJECT_TAGS = /* @__PURE__ */new Set(["WBR", "PICTURE", "VIDEO", "AUDIO", "CANVAS", "IFRAME", "OBJECT", "EMBED", "INPUT", "BUTTON", "SELECT", "TEXTAREA", "TABLE", "HR"]);
var ATOMIC_TAGS = /* @__PURE__ */new Set(["MATH", "SVG", "IMG"]);
var ATOMIC_DISPLAYS = /* @__PURE__ */new Set(["inline-block", "inline-flex", "inline-grid", "inline-table", "inline flow-root", "inline math", "math"]);
var UNCLONEABLE = 'canvas,iframe,video,audio,object,embed,input,button,select,textarea,slot,[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]';
var REPLACED_PINNED_PROPERTIES = ["width", "height"];
var REPLACED_TAGS = /* @__PURE__ */new Set(["SVG", "IMG"]);
var ATOMIC_PINNED_PROPERTIES = ["white-space", "letter-spacing", "word-spacing", "font-stretch", "font-kerning", "text-align", "text-align-last", "hanging-punctuation", "hyphens", "overflow-wrap", "word-break", "line-break"];
var BLOCK_CONTAINER_DISPLAYS = /* @__PURE__ */new Set(["block", "flow-root", "list-item", "flow-root list-item", "inline-block", "table-cell", "table-caption"]);
var UNSUPPORTED_SCRIPTS = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}\p{Script=Tibetan}\p{Script=Tai_Le}\p{Script=New_Tai_Lue}\p{Script=Tai_Tham}\p{Script=Tai_Viet}\p{Script=Ahom}]/u;
var BIDI_CONTROLS = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/;
var STRONG_RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC\u{10800}-\u{10FFF}\u{1E800}-\u{1EFFF}]/u;
var NON_RTL_LETTER = /(?![\p{Script=Hebrew}\p{Script=Arabic}])\p{L}/u;
var RTL_LETTER = /[\p{Script=Hebrew}\p{Script=Arabic}]/u;
var KEEP_ALL_LETTER = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
var KEEP_ALL_WORD_BREAKS = /* @__PURE__ */new Set(["keep-all", "auto-phrase"]);
var FORCED_LINE_SEPARATORS = /[\u2028\u2029]/;
var DIVERGENT_CONTROLS = /[\u000B\u000C]/;
function textSupported(text, direction) {
  if (BIDI_CONTROLS.test(text)) return false;
  if (FORCED_LINE_SEPARATORS.test(text)) return false;
  if (DIVERGENT_CONTROLS.test(text)) return false;
  if (UNSUPPORTED_SCRIPTS.test(text)) return false;
  if (direction === "rtl") {
    if (NON_RTL_LETTER.test(text)) return false;
    if (!RTL_LETTER.test(text)) return false;
  } else if (STRONG_RTL.test(text)) {
    return false;
  }
  return true;
}
var MARGIN_PROPS = ["marginLeft", "marginRight"];
function transparentColor(color) {
  const value = color.trim().toLowerCase();
  if (value === "transparent") return true;
  if (/^rgba\([^)]*,\s*0(?:\.0*)?%?\s*\)$/.test(value)) return true;
  return /\/\s*0(?:\.0*)?%?\s*\)$/.test(value);
}
function splitCss(value, commas) {
  const out = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch === "(") depth++;else if (ch === ")") depth = Math.max(0, depth - 1);else if (depth === 0 && (commas ? ch === "," : /\s/.test(ch))) {
      const token = value.slice(start, i).trim();
      if (token.length > 0) out.push(token);
      start = i + 1;
    }
  }
  const tail = value.slice(start).trim();
  if (tail.length > 0) out.push(tail);
  return out;
}
function shadowPaintedEdges(value, direction) {
  let left = false;
  let right = false;
  if (value === "none") return {
    start: false,
    end: false
  };
  for (const shadow of splitCss(value, true)) {
    const tokens = splitCss(shadow, false);
    if (tokens.some(token => token.toLowerCase() === "inset")) continue;
    const color = tokens.find(token => token === "transparent" || /^[a-z-]+\(/i.test(token));
    if (color !== void 0 && transparentColor(color)) continue;
    const lengths = tokens.filter(token => /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?(?:px)?$/i.test(token)).map(token => parseFloat(token));
    if (lengths.length < 2) continue;
    const offsetX = lengths[0];
    const blur = Math.max(0, lengths[2] ?? 0);
    const spread = lengths[3] ?? 0;
    const reach = blur + spread;
    if (offsetX - reach < 0) left = true;
    if (offsetX + reach > 0) right = true;
  }
  return direction === "rtl" ? {
    start: right,
    end: left
  } : {
    start: left,
    end: right
  };
}
function paintedInlineEdges(style, direction) {
  const clips = style.backgroundClip.split(",").map(clip => clip.trim());
  const clippedToText = clips.length > 0 && clips.every(clip => clip === "text");
  const background = !clippedToText && (style.backgroundImage !== "none" || !transparentColor(style.backgroundColor));
  if (background) return {
    start: true,
    end: true
  };
  return shadowPaintedEdges(style.boxShadow, direction);
}
function hardBreakBailReason(elStyle) {
  if (elStyle.clear !== "none") return `<br> with clear: ${elStyle.clear}`;
  if (elStyle.float !== "none") return `<br> with float: ${elStyle.float}`;
  if (elStyle.position !== "static" && elStyle.position !== "relative") {
    return `<br> with position: ${elStyle.position}`;
  }
  return null;
}
function inlineInsets(elStyle, direction) {
  const rtl = direction === "rtl";
  return {
    start: (parseFloat(rtl ? elStyle.paddingRight : elStyle.paddingLeft) || 0) + (parseFloat(rtl ? elStyle.borderRightWidth : elStyle.borderLeftWidth) || 0),
    end: (parseFloat(rtl ? elStyle.paddingLeft : elStyle.paddingRight) || 0) + (parseFloat(rtl ? elStyle.borderLeftWidth : elStyle.borderRightWidth) || 0)
  };
}
function supportedTextTransform(value) {
  return value === "none" || value === "uppercase" || value === "lowercase";
}
function atomicFontSamples(el) {
  const view = el.ownerDocument.defaultView;
  if (view === null) return [];
  const textByFont = /* @__PURE__ */new Map();
  const styles = /* @__PURE__ */new Map();
  const walker = el.ownerDocument.createTreeWalker(el, 4
  /* SHOW_TEXT */);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node.nodeValue ?? "";
    if (text.length === 0) continue;
    const parent = node.parentElement;
    if (parent === null) continue;
    let font = styles.get(parent);
    if (font === void 0) {
      font = ctxFontOf(fontSpecOf(view.getComputedStyle(parent), parent));
      styles.set(parent, font);
    }
    textByFont.set(font, (textByFont.get(font) ?? "") + text);
  }
  return [...textByFont].map(_ref6 => {
    let font = _ref6[0],
      text = _ref6[1];
    return {
      font,
      text
    };
  });
}
var IMAGE_STILL_LOADING = "holds an image that is still loading";
function imageStillSizing(img) {
  if (img.hasAttribute("width") && img.hasAttribute("height")) return false;
  return !img.complete || img.naturalWidth === 0;
}
function holdsSizingImage(el) {
  if (el.tagName.toUpperCase() === "IMG" && imageStillSizing(el)) return true;
  for (const img of el.querySelectorAll("img")) {
    if (imageStillSizing(img)) return true;
  }
  return false;
}
function readAtomicBox(el, elStyle, paragraph, scale) {
  const hidden = elStyle.display === "none";
  const outOfFlow = hidden || elStyle.position === "absolute" || elStyle.position === "fixed";
  const inFlowAtomic = !outOfFlow && (ATOMIC_DISPLAYS.has(elStyle.display) || ATOMIC_TAGS.has(el.tagName.toUpperCase()));
  if (!outOfFlow && !inFlowAtomic) return null;
  const name = el.tagName.toLowerCase();
  if (!hidden && elStyle.float !== "none") return "floated element is not a leading direct child";
  if (el.shadowRoot !== null) return `atomic <${name}> hosts a shadow root`;
  if (el.querySelector(UNCLONEABLE) !== null) {
    return `atomic <${name}> contains content a clone would not reproduce`;
  }
  if (outOfFlow) {
    return {
      source: el,
      widthPx: 0,
      paragraph,
      inFlow: false,
      fonts: [],
      rendered: null,
      // The clone sits in a segment, where a rule that hid the element by its
      // parent or siblings (`p > .pagenum`) no longer matches it.
      style: hidden ? [["display", "none"]] : []
    };
  }
  if (holdsSizingImage(el)) return `atomic <${name}> ${IMAGE_STILL_LOADING}`;
  if (boxTransformed(elStyle)) return `transformed atomic <${name}>`;
  const rect = el.getBoundingClientRect();
  const margins = (parseFloat(elStyle.marginLeft) || 0) + (parseFloat(elStyle.marginRight) || 0);
  return {
    source: el,
    widthPx: Math.max(0, rect.width / scale + margins),
    paragraph,
    inFlow: true,
    fonts: atomicFontSamples(el),
    rendered: null,
    style: [...ATOMIC_PINNED_PROPERTIES,
    // An SVG or image sized by a selector through its parent loses that size once
    // its clone sits in a segment; pin the box it had.
    ...(REPLACED_TAGS.has(el.tagName.toUpperCase()) ? REPLACED_PINNED_PROPERTIES : [])].map(property => [property, elStyle.getPropertyValue(property)]).filter(_ref7 => {
      let value = _ref7[1];
      return value !== "";
    })
  };
}
function inlineBailReason(el, elStyle, paragraphStyle, padded) {
  const name = el.tagName.toLowerCase();
  if (elStyle.float !== "none") return "floated element is not a leading direct child";
  if (elStyle.display !== "inline" || elStyle.position !== "static" && elStyle.position !== "relative") {
    return `non-inline-flow <${name}> (display/float/position)`;
  }
  if (el.shadowRoot !== null) return `inline <${name}> hosts a shadow root`;
  const zoom = elStyle.getPropertyValue("zoom");
  if (zoom !== "" && zoom !== "1" && zoom !== "normal") return `zoom on inline <${name}>`;
  if (MARGIN_PROPS.some(prop => (parseFloat(elStyle[prop]) || 0) !== 0)) {
    return `inline <${name}> has a horizontal margin`;
  }
  const decorationBreak = elStyle.getPropertyValue("box-decoration-break") || elStyle.getPropertyValue("-webkit-box-decoration-break");
  if (padded && decorationBreak === "clone") {
    return `box-decoration-break: clone on padded <${name}>`;
  }
  if (!supportedTextTransform(elStyle.textTransform)) {
    return `text-transform: ${elStyle.textTransform} on <${name}>`;
  }
  if (elStyle.direction !== paragraphStyle.direction || elStyle.unicodeBidi !== "normal" && elStyle.unicodeBidi !== "isolate") {
    return `direction/unicode-bidi override on <${name}>`;
  }
  if (elStyle.whiteSpace !== "normal" && elStyle.whiteSpace !== "nowrap") {
    return `white-space: ${elStyle.whiteSpace} on <${name}>`;
  }
  return null;
}
var CSS_NUMBER = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?`;
var INDENT_LENGTH = new RegExp(`^(${CSS_NUMBER})(px|%)$`, "i");
var INDENT_CALC = new RegExp(`^calc\\((${CSS_NUMBER})(px|%)\\s+([-+])\\s+(${CSS_NUMBER})(px|%)\\)$`, "i");
var INDENT_CLAMP = new RegExp(`^(max|min)\\((${CSS_NUMBER})(px|%),\\s*(${CSS_NUMBER})(px|%)\\)$`, "i");
function resolveTextIndent(indent, width) {
  if (indent.pct === null) return indent.px;
  const share = indent.pct * width;
  if (indent.clamp === void 0) return share;
  return indent.clamp === "max" ? Math.max(indent.px, share) : Math.min(indent.px, share);
}
function readTextIndent(value, hasHardBreaks) {
  const tokens = splitCss(value, false);
  if (tokens.length === 0) return {
    px: 0,
    pct: null
  };
  const lengths = tokens.filter(token => token !== "hanging" && token !== "each-line");
  let indent = null;
  const simple = lengths.length === 1 ? INDENT_LENGTH.exec(lengths[0]) : null;
  const calc = lengths.length === 1 ? INDENT_CALC.exec(lengths[0]) : null;
  const clamp = lengths.length === 1 ? INDENT_CLAMP.exec(lengths[0]) : null;
  if (simple !== null) {
    const amount = parseFloat(simple[1]);
    indent = simple[2] === "%" ? {
      px: 0,
      pct: amount / 100
    } : {
      px: amount,
      pct: null
    };
  } else if (calc !== null && calc[2] !== calc[5]) {
    const first = parseFloat(calc[1]);
    const second = (calc[3] === "-" ? -1 : 1) * parseFloat(calc[4]);
    const _ref8 = calc[2] === "px" ? [first, second] : [second, first],
      px2 = _ref8[0],
      pct = _ref8[1];
    if (pct === 0) indent = {
      px: px2,
      pct: null
    };
  } else if (clamp !== null && clamp[3] !== clamp[5]) {
    const first = parseFloat(clamp[2]);
    const second = parseFloat(clamp[4]);
    const _ref9 = clamp[3] === "px" ? [first, second] : [second, first],
      px2 = _ref9[0],
      pct = _ref9[1];
    indent = {
      px: px2,
      pct: pct / 100,
      clamp: clamp[1].toLowerCase()
    };
  }
  if (indent === null) return `text-indent: ${value}`;
  if (indent.px === 0 && !indent.pct) return indent;
  if (tokens.includes("hanging") || hasHardBreaks && tokens.includes("each-line")) {
    return `text-indent: ${value}`;
  }
  return indent;
}
function supportsSpec(spec) {
  return unsupportedSpecReason(spec) === null;
}
function unsupportedSpecReason(spec) {
  if (spec.stretch !== "100%" && spec.stretch !== "normal") {
    return `author font-stretch: ${spec.stretch} on a run`;
  }
  if (spec.variationSettings !== "normal") return "font-variation-settings on a run";
  if (spec.unresolvedSpacing !== "") return `${spec.unresolvedSpacing} on a run`;
  return null;
}
function readParagraph(p, batch) {
  const view = p.ownerDocument.defaultView;
  if (view === null) return "detached from its document";
  const cs = view.getComputedStyle(p);
  if (!BLOCK_CONTAINER_DISPLAYS.has(cs.display)) return `display: ${cs.display}`;
  if (cs.whiteSpace !== "normal") return `white-space: ${cs.whiteSpace} on the paragraph`;
  if (!supportedTextTransform(cs.textTransform)) return `text-transform: ${cs.textTransform}`;
  if (cs.writingMode !== "horizontal-tb") return `writing-mode: ${cs.writingMode}`;
  const direction = cs.direction === "rtl" ? "rtl" : "ltr";
  if (p.isContentEditable) return "content-editable";
  if (p.shadowRoot !== null) return "element hosts a shadow root";
  const fragments = fragmentBoxesOf(p, cs, batch?.transforms ?? /* @__PURE__ */new Map());
  if (!fragments.ok) return fragments.reason;
  const elementFloat = leadingElementFloatOf(p, cs, fragments.rects.length);
  if (typeof elementFloat === "string") return elementFloat;
  const omittedNodes = new Set(elementFloat?.leadingTrivia ?? []);
  if (elementFloat !== null) omittedNodes.add(elementFloat.source);
  const specs = [];
  const keyToIndex = /* @__PURE__ */new Map();
  const indexSpec = (style, el) => {
    const spec = fontSpecOf(style, el);
    const dedupeKey = `${spec.key}|${spec.hyphens}`;
    const existing = keyToIndex.get(dedupeKey);
    if (existing !== void 0) return existing;
    specs.push(spec);
    keyToIndex.set(dedupeKey, specs.length - 1);
    return specs.length - 1;
  };
  const baseSpec = indexSpec(cs, p);
  const keptGenerated = [];
  const hiddenGenerated = [];
  let textFollowsBlockBefore = false;
  let keptAfterInFlow = false;
  for (const side of ["before", "after"]) {
    const style = view.getComputedStyle(p, `::${side}`);
    const positioned = style.position === "absolute" || style.position === "fixed";
    if (keepsParagraphGenerated(style, side)) {
      keptGenerated.push(side);
      if (side === "before" && !positioned) textFollowsBlockBefore = true;
      if (side === "after" && !positioned) keptAfterInFlow = true;
      continue;
    }
    if (hidesParagraphGenerated(style)) {
      hiddenGenerated.push(side);
      continue;
    }
    if (readGeneratedText(style, cs, indexSpec) !== null) {
      return `generated content on the paragraph ::${side}`;
    }
  }
  const runs = [];
  const hardBreaks = [];
  const generatedByElement = /* @__PURE__ */new Map();
  let skip = null;
  let nextAtomicKey = 0;
  const attachInlineExtras = (el, before, insets, padded, painted) => {
    if (!padded && !painted.start && !painted.end) return null;
    const inside = runs.slice(before);
    let firstBoxAt = -1;
    let lastBoxAt = -1;
    for (let i = 0; i < inside.length; i++) {
      const run = inside[i];
      if (run.atomic === void 0 && !textMakesBox(run.text)) continue;
      if (firstBoxAt < 0) firstBoxAt = i;
      lastBoxAt = i;
    }
    if (padded) {
      if (firstBoxAt < 0) return `padded <${el.tagName.toLowerCase()}> with no text content`;
      const first = runs[before];
      const last = runs[runs.length - 1];
      first.padStartPx = (first.padStartPx ?? 0) + insets.start;
      last.padEndPx = (last.padEndPx ?? 0) + insets.end;
      last.padEndOwner = el;
    }
    if ((painted.start || painted.end) && firstBoxAt >= 0) {
      if (painted.start) {
        let startInset = 0;
        for (let i = 0; i <= firstBoxAt; i++) {
          startInset += inside[i].padStartPx ?? 0;
        }
        const firstBoxRun = inside[firstBoxAt];
        firstBoxRun.boxStartProtrusionPx = startInset;
        firstBoxRun.boxStartProtrusionOwner = el;
      }
      if (painted.end) {
        let endInset = 0;
        for (let i = lastBoxAt; i < inside.length; i++) {
          endInset += inside[i].padEndPx ?? 0;
        }
        inside[inside.length - 1].boxEndProtrusionPx = endInset;
        inside[lastBoxAt].boxEndProtrusionOwner = el;
      }
    }
    return null;
  };
  const walk = (node, chain, spec, atomicKey, floatInnerStyle) => {
    let adjacentTextRun = null;
    for (let child = node.firstChild; child !== null; child = child.nextSibling) {
      if (skip !== null) return;
      if (node === p && omittedNodes.has(child)) continue;
      if (child.nodeType === 3) {
        const text2 = child.nodeValue ?? "";
        if (text2.length > 0) {
          if (adjacentTextRun === null) {
            adjacentTextRun = {
              text: text2,
              spec,
              ancestors: chain,
              atomicKey,
              floatInnerStyle: floatInnerStyle.length > 0 ? floatInnerStyle : void 0
            };
            runs.push(adjacentTextRun);
          } else {
            adjacentTextRun.text += text2;
          }
        }
      } else if (child.nodeType === 1) {
        adjacentTextRun = null;
        const el = child;
        const tag = el.tagName.toUpperCase();
        if (tag === "BR") {
          const elStyle2 = view.getComputedStyle(el);
          if (elStyle2.display === "none") continue;
          skip = hardBreakBailReason(elStyle2);
          if (skip !== null) return;
          hardBreaks.push({
            source: el,
            ancestors: chain,
            afterRun: runs.length
          });
          continue;
        }
        if (REJECT_TAGS.has(tag)) {
          skip = `<${el.tagName.toLowerCase()}> content`;
          return;
        }
        const elStyle = view.getComputedStyle(el);
        const atomic = readAtomicBox(el, elStyle, p, fragments.scale);
        if (typeof atomic === "string") {
          skip = atomic;
          return;
        }
        if (atomic !== null) {
          runs.push({
            text: "",
            spec,
            ancestors: chain,
            atomicKey,
            atomic
          });
          continue;
        }
        const pseudoStyles = ["::before", "::after"].map(pseudo => view.getComputedStyle(el, pseudo));
        const generated = pseudoStyles.map(style => readGeneratedText(style, elStyle, indexSpec));
        const unsupported = generated.find(value => typeof value === "string");
        if (typeof unsupported === "string") {
          skip = `${unsupported} on <${el.tagName.toLowerCase()}>`;
          return;
        }
        generatedByElement.set(el, generated);
        const insets = inlineInsets(elStyle, direction);
        const padded = insets.start > 0 || insets.end > 0;
        skip = inlineBailReason(el, elStyle, cs, padded);
        if (skip !== null) return;
        const childKey = elStyle.whiteSpace === "nowrap" ? atomicKey ?? nextAtomicKey++ : atomicKey;
        const before = runs.length;
        const paintedHere = paintedInlineEdges(elStyle, direction);
        walk(el, [...chain, el], indexSpec(elStyle, el), childKey, firstLetterInnerStyle(elStyle, cs));
        if (skip !== null) return;
        if (runs.length === before && pseudoStyles.some(style => style.display !== "none" && style.content !== "none" && style.content !== "normal" && style.content !== '""')) {
          skip = "generated content on an empty inline element";
          return;
        }
        if (generated.includes(OUT_OF_FLOW) && !runs.slice(before).some(run => run.atomic !== void 0 || textMakesBox(run.text))) {
          skip = "positioned generated content on an element with no text";
          return;
        }
        if (generated.some(value => typeof value === "object" && value !== null)) {
          const first = runs[before];
          const last = runs[runs.length - 1];
          if (first === void 0 || last === void 0 || runs.length === before || !textMakesBox(first.text) || !textMakesBox(last.text) || /^\s/.test(first.text) || /\s$/.test(last.text) || hardBreaks.some(br => br.ancestors.includes(el))) {
            skip = "generated content around empty, spaced or hard-broken inline content";
            return;
          }
          const start = generated[0];
          const end = generated[1];
          if (start !== null && typeof start === "object") {
            (first.generatedStart ?? (first.generatedStart = [])).unshift(start);
          }
          if (end !== null && typeof end === "object") {
            (last.generatedEnd ?? (last.generatedEnd = [])).push(end);
            last.padEndOwner = el;
          }
        }
        skip = attachInlineExtras(el, before, insets, padded, paintedHere);
        if (skip !== null) return;
      }
    }
  };
  walk(p, [], baseSpec, void 0, []);
  if (skip !== null) return skip;
  if (runs.length === 0 && hardBreaks.length === 0) return "no text content";
  const text = runs.map(r => r.text).join("");
  if (text.length > 0 && !textSupported(text, direction)) {
    return "unsupported text (forced separators, bidi controls, mixed direction, or a script without break support)";
  }
  if (KEEP_ALL_LETTER.test(text)) {
    for (const run of runs) {
      if (!KEEP_ALL_LETTER.test(run.text)) continue;
      const parent = run.ancestors[run.ancestors.length - 1];
      const wordBreak = parent === void 0 ? cs.wordBreak : view.getComputedStyle(parent).wordBreak;
      if (KEEP_ALL_WORD_BREAKS.has(wordBreak)) return `word-break: ${wordBreak} on CJK text`;
    }
  }
  const textWithGenerated = runs.map(run => [...(run.generatedStart ?? []).map(generated => generated.text), run.text, ...(run.generatedEnd ?? []).map(generated => generated.text)].join("")).join("");
  if (textWithGenerated !== text && !textSupported(textWithGenerated, direction)) {
    return "unsupported generated text direction or script";
  }
  if (textFollowsBlockBefore) {
    const firstLine = view.getComputedStyle(p, "::first-line");
    if (FIRST_LETTER_METRIC_PROPERTIES.some(property => firstLine.getPropertyValue(property) !== (FIRST_LETTER_INITIAL_VALUES[property] ?? cs.getPropertyValue(property))) || FIRST_LINE_PAINT_PROPERTIES.some(property => firstLine.getPropertyValue(property) !== cs.getPropertyValue(property)) || FIRST_LINE_INITIAL_PAINT.some(_ref0 => {
      let property = _ref0[0],
        initial = _ref0[1];
      return firstLine.getPropertyValue(property) !== initial;
    })) {
      return "::first-line styling after the paragraph's block ::before";
    }
  }
  if (textFollowsBlockBefore && elementFloat !== null) {
    return "leading floated element after the paragraph's block ::before";
  }
  const floatDetails = textFollowsBlockBefore ? null : floatDetailsOf(p, elementFloat === null ? text : p.textContent ?? "", cs, fragments.rects.length, batch);
  if (typeof floatDetails === "string") return floatDetails;
  if (fragments.scale !== 1 && (elementFloat !== null || floatDetails !== null)) {
    return "float in a scaled or zoomed paragraph";
  }
  if (elementFloat !== null && floatDetails !== null) {
    return "leading floated element conflicts with ::first-letter";
  }
  if (floatDetails !== null && runs.some(run => run.generatedStart !== void 0 || run.generatedEnd !== void 0)) {
    return "generated inline content with a floated ::first-letter";
  }
  const floatIntrusion = elementFloat ?? floatDetails?.intrusion ?? null;
  if (floatDetails !== null && elementFloat === null) {
    const firstSpan = floatDetails.span;
    let offset = 0;
    for (const run of runs) {
      const runEnd = offset + run.text.length;
      const start = Math.max(firstSpan.start, offset);
      const end = Math.min(firstSpan.end, runEnd);
      if (start < end) {
        run.flowExclusion = {
          start: start - offset,
          end: end - offset
        };
      }
      offset = runEnd;
    }
  }
  const contentWidth = fragments.contentWidth;
  const authorIndent = readTextIndent(cs.textIndent, hardBreaks.length > 0);
  if (typeof authorIndent === "string") return authorIndent;
  if (textFollowsBlockBefore && /each-line/.test(cs.textIndent) && (authorIndent.px !== 0 || authorIndent.pct !== null)) {
    return `text-indent: ${cs.textIndent} after a block ::before`;
  }
  const indent = textFollowsBlockBefore ? {
    px: 0,
    pct: null
  } : authorIndent;
  const widthRelativeIndent = indent.pct !== null ? indent : null;
  const textIndent = resolveTextIndent(indent, contentWidth);
  const lineHeightPx = parseFloat(cs.lineHeight);
  const styles = cs;
  const cis = styles.containIntrinsicBlockSize ?? styles.containIntrinsicHeight ?? "";
  const keptInFlow = textFollowsBlockBefore || keptAfterInFlow;
  const pinIntrinsicSize = !keptInFlow && ((styles.contentVisibility ?? "") === "auto" || cis !== "" && cis !== "none");
  return {
    runs,
    hardBreaks,
    generated: generatedByElement,
    keptGenerated,
    hiddenGenerated,
    textFollowsBlockBefore,
    specs,
    baseSpec,
    contentWidth,
    textIndent,
    widthRelativeIndent,
    lineHeightPx: Number.isFinite(lineHeightPx) ? lineHeightPx : null,
    pinIntrinsicSize,
    justifyAll: cs.textAlign === "justify-all" || cs.textAlignLast === "justify",
    breaksLongWords: cs.overflowWrap === "break-word" || cs.overflowWrap === "anywhere" || cs.wordBreak === "break-all" || cs.wordBreak === "break-word" || cs.lineBreak === "anywhere",
    breaksEveryWord: cs.wordBreak === "break-all" || cs.lineBreak === "anywhere",
    forcedBreakAtStart: ["auto", "start", "justify", direction === "rtl" ? "right" : "left"].includes(cs.textAlignLast),
    direction,
    floatIntrusion,
    authorHasNbsp: /[\u00A0\u202F]/.test(p.textContent ?? "")
  };
}
function contentWidthOf(p) {
  const view = p.ownerDocument.defaultView;
  if (view === null) return "zero content width";
  const cs = view.getComputedStyle(p);
  const fragments = fragmentBoxesOf(p, cs);
  return fragments.ok ? fragments.contentWidth : fragments.reason;
}

// src/dom/paragraph-state.ts
var states = /* @__PURE__ */new WeakMap();
var authorParagraphs = /* @__PURE__ */new WeakMap();
function restoreStyleAttribute(el, style) {
  if (el.getAttribute("style") === style) return;
  if (style === null) {
    el.setAttribute("style", "");
    el.removeAttribute("style");
  } else {
    el.setAttribute("style", style);
  }
}
var TEXT_AUTOSIZING_DECLARATIONS = [["-webkit-text-size-adjust", "100%"], ["text-size-adjust", "100%"]];
function disableTextAutosizing(el) {
  for (const _ref1 of TEXT_AUTOSIZING_DECLARATIONS) {
    const property = _ref1[0];
    const value = _ref1[1];
    el.style.setProperty(property, value, "important");
  }
}
function suppressAutosizingForScan(paragraphs) {
  const saved = [];
  const seen = /* @__PURE__ */new WeakSet();
  const disable = el => {
    if (seen.has(el)) return;
    seen.add(el);
    const style = el.getAttribute("style");
    saved.push({
      el,
      style,
      // No attribute, no inline declarations to put back.
      author: style === null ? null : TEXT_AUTOSIZING_DECLARATIONS.map(_ref10 => {
        let property = _ref10[0];
        return [el.style.getPropertyValue(property), el.style.getPropertyPriority(property)];
      })
    });
    disableTextAutosizing(el);
  };
  for (const p of paragraphs) {
    if (states.has(p)) continue;
    disable(p);
    for (const el of p.querySelectorAll("*")) {
      if (el instanceof HTMLElement) disable(el);
    }
  }
  return () => {
    for (const _ref11 of saved) {
      const el = _ref11.el;
      const style = _ref11.style;
      const author = _ref11.author;
      if (author !== null) {
        for (const _ref12 of TEXT_AUTOSIZING_DECLARATIONS.entries()) {
          const index = _ref12[0];
          var _ref12$ = _ref12[1];
          const property = _ref12$[0];
          const _author$index = author[index],
            value = _author$index[0],
            priority = _author$index[1];
          if (value === "") el.style.removeProperty(property);else el.style.setProperty(property, value, priority);
        }
      }
      restoreStyleAttribute(el, style);
    }
  };
}
var KEY_PROPERTIES = /* @__PURE__ */new Set(["hyphens", "-webkit-hyphens", "text-indent", "min-width", "contain"]);
var NO_TRANSITION_CLASS = "justif-no-transition";
function maskAuthorStyle(p, state, property, value, priority) {
  if (priority === void 0) {
    priority = "";
  }
  maskAuthorStyles(p, state, [[property, value]], priority);
}
function maskAuthorStyles(p, state, declarations, priority) {
  if (priority === void 0) {
    priority = "";
  }
  const authored = declarations.map(_ref13 => {
    let property = _ref13[0];
    return {
      author: p.style.getPropertyValue(property),
      authorPriority: p.style.getPropertyPriority(property)
    };
  });
  for (const _ref14 of declarations.entries()) {
    const index = _ref14[0];
    var _ref14$ = _ref14[1];
    const property = _ref14$[0];
    const value = _ref14$[1];
    p.style.setProperty(property, value, priority);
    const ours = p.style.getPropertyValue(property) || value;
    const existing = state.masked.find(mask => mask.property === property);
    if (existing === void 0) {
      state.masked.push({
        property,
        inKey: KEY_PROPERTIES.has(property),
        ours,
        oursPriority: priority,
        ...authored[index]
      });
    } else {
      existing.ours = ours;
      existing.oursPriority = priority;
    }
  }
}
function authorRewroteStyleAttribute(el, state) {
  return declarationSet(el.style) !== state.originalDeclarations;
}
function declarationSet(style) {
  const declarations = [];
  for (let index = 0; index < style.length; index++) {
    const property = style.item(index);
    declarations.push(`${property}:${style.getPropertyValue(property)}:${style.getPropertyPriority(property)}`);
  }
  return declarations.sort().join(";");
}
function unmaskAuthorStyle(p, state, property) {
  const kept = [];
  for (const mask of state.masked) {
    if (property && mask.property !== property) {
      kept.push(mask);
      continue;
    }
    if (p.style.getPropertyValue(mask.property) !== mask.ours) continue;
    if (mask.author === "") p.style.removeProperty(mask.property);else p.style.setProperty(mask.property, mask.author, mask.authorPriority);
  }
  state.masked = kept;
}
function releaseAuthorStyle(p, state) {
  unmaskAuthorStyle(p, state);
  if (authorRewroteStyleAttribute(p, state)) return false;
  restoreStyleAttribute(p, state.originalStyleAttr);
  return true;
}
function firstLineIndentPx(state) {
  return state.scan.widthRelativeIndent !== null ? resolveTextIndent(state.scan.widthRelativeIndent, state.width) : state.scan.textIndent;
}
function forgetNativeHang(state) {
  if (state.nativeIndent === null) return false;
  state.nativeIndent = null;
  return true;
}
function clearNativeHang(p, state) {
  if (!forgetNativeHang(state)) return false;
  releaseAuthorStyle(p, state);
  return true;
}
function nativeHangIndent(state, hangPx) {
  if (hangPx < state.scan.specs[state.scan.baseSpec].sizePx * 0.04) {
    return null;
  }
  return Number((firstLineIndentPx(state) - hangPx).toFixed(3));
}
function applyNativeHang(p, state, indent) {
  if (indent === null) return clearNativeHang(p, state);
  if (indent === state.nativeIndent) return false;
  state.nativeIndent = indent;
  maskAuthorStyle(p, state, "text-indent", `${indent}px`);
  maskAuthorStyle(p, state, "hanging-punctuation", "none");
  return true;
}
function withInlineSizeContainment(authorContain) {
  if (authorContain === "strict" || authorContain.includes("size")) return authorContain;
  if (authorContain === "content") return "inline-size layout style paint";
  return !authorContain || authorContain === "none" ? "inline-size" : `${authorContain} inline-size`;
}
function lineEndsOfState(state) {
  return state.parts.map((part, index) => lineEndsOf(part.para, state.partBreaks[index] ?? {
    breakpoints: [],
    hyphenated: [],
    ratios: []
  }));
}
function restoreManagedOutput(p, state, styleAttribute) {
  if (styleAttribute === void 0) {
    styleAttribute = "release";
  }
  const clearedHang = styleAttribute === "release" ? clearNativeHang(p, state) : forgetNativeHang(state);
  if (!state.enhanced) return clearedHang;
  p.replaceChildren(state.original);
  forgetWrittenLines(p);
  clearAtomicRendered(state.scan);
  if (styleAttribute === "release") releaseAuthorStyle(p, state);
  p.removeAttribute("data-justif");
  p.removeAttribute("data-justif-dropcap");
  p.removeAttribute("data-justif-keep-before");
  p.removeAttribute("data-justif-keep-after");
  state.lastPatch = "";
  state.enhanced = false;
  state.renderedFloat = null;
  return true;
}
function restoreParagraph(p) {
  const state = states.get(p);
  if (state === void 0) return;
  restoreManagedOutput(p, state);
  states.delete(p);
}
function beginEnhancement(p, state) {
  state.original.append(...p.childNodes);
  authorParagraphs.set(state.original, p);
  state.enhanced = true;
  p.setAttribute("data-justif", "");
  if (state.scan.floatIntrusion?.kind === "first-letter") {
    p.setAttribute("data-justif-dropcap", "");
  }
  for (const side of state.scan.keptGenerated) {
    const inFlow2 = side === "before" && state.scan.textFollowsBlockBefore;
    p.setAttribute(`data-justif-keep-${side}`, inFlow2 ? "in-flow" : "");
  }
  for (const side of state.scan.hiddenGenerated) p.setAttribute(`data-justif-keep-${side}`, "hidden");
  maskAuthorStyles(p, state, TEXT_AUTOSIZING_DECLARATIONS, "important");
  maskAuthorStyle(p, state, "text-align", state.scan.direction === "rtl" ? "right" : "left");
  if (state.scan.justifyAll) {
    const last = state.scan.direction === "rtl" ? "right" : "left";
    maskAuthorStyle(p, state, "text-align-last", last);
  }
  maskAuthorStyle(p, state, "hanging-punctuation", "none");
  maskAuthorStyle(p, state, "overflow-wrap", "normal");
  maskAuthorStyle(p, state, "word-break", "normal");
  maskAuthorStyle(p, state, "line-break", "auto");
  if (state.scan.specs[state.scan.baseSpec].hyphens === "auto") {
    maskAuthorStyles(p, state, [["hyphens", "manual"], ["-webkit-hyphens", "manual"]]);
  }
}

// src/dom/render-segment.ts
function hangCarrierShed(seg) {
  return (seg.physicalEndHangPx ?? 0) + (seg.hyphenLetterSpacingPx === void 0 ? seg.physicalPadPx ?? 0 : 0);
}
function terminalSplit(text) {
  const clusters = graphemes(text);
  let end = clusters.length - 1;
  while (end > 0 && clusters[end] === " ") end--;
  const terminal = clusters[end];
  if (terminal === void 0) return {
    before: "",
    prev: void 0,
    terminal,
    after: ""
  };
  return {
    before: clusters.slice(0, end).join(""),
    prev: end > 0 ? clusters[end - 1] : void 0,
    terminal,
    after: clusters.slice(end + 1).join("")
  };
}
var WRAP_SAFETY_PAD_PX = 1.5;

// src/dom/write.ts
var inFlow = snapshot => typeof snapshot === "object" && snapshot !== null;
var CORRECTION_WINDOW_PX = -3;
var FLOAT_WRAP_SPARE_PX = 0.25;
var OBJECT_WRAP_SPARE_PX = 0.25;
var STYLE_ID = "justif-style";
var WORD_JOINER = "\u2060";
var px = v => `${Math.round(v * 1e3) / 1e3}px`;
var generatedRule = side => `.justif-generated-${side}::${side}{` + GENERATED_STYLE_PROPERTIES.map((property, index) => `${property}:var(--j-${side[0]}-${index})!important`).join(";") + "}";
var GENERATED_RESET_RULE = ".justif-generated-before::before,.justif-generated-after::after{display:inline!important;position:static!important;float:none!important;direction:inherit!important;writing-mode:horizontal-tb!important;vertical-align:baseline!important;text-transform:none!important;transform:none!important;scale:none!important;rotate:none!important;translate:none!important;margin:0!important;animation:none!important;transition:none!important}";
var SHEET_TEXT =
// Emergency-break licences are neutralized on the paragraph too, but
// Firefox resolves them from the element AT the break point, so the
// paragraph reset alone leaves it breaking whenever an author rule grants
// one closer in — `!important`, or a nested inline the segments are cloned
// into (`a{overflow-wrap:break-word}`). This rule is what covers Firefox
// in those cases; Chromium consults the block container and ignores it.
'.justif-seg,.justif-hyphen,.justif-break{overflow-wrap:normal;word-break:normal;line-break:auto}.justif-seg{white-space:nowrap}.justif-seg,.justif-hyphen,.justif-break,.justif-soft-break,.justif-hanging-end,.justif-joint,.justif-generated-outer-weld{display:inline!important;float:none!important;position:static!important;padding:0!important;border:0!important}.justif-generated-weld-start::before{content:"\u2060";letter-spacing:0!important}.justif-generated-weld-end::after{content:"\u2060";letter-spacing:0!important}.justif-generated-outer-weld::before{content:"\u2060";letter-spacing:0!important}[data-justif]:not([data-justif-keep-before])::before,[data-justif]:not([data-justif-keep-after])::after{content:none!important}.justif-generated-before-none::before{content:none!important}.justif-generated-after-none::after{content:none!important}' + GENERATED_RESET_RULE + generatedRule("before") + generatedRule("after") + '.justif-soft-break::after{content:"\\A";white-space:pre}.justif-joint{font-size:0;line-height:0}[data-justif-dropcap]::first-letter{all:unset!important}.justif-hyphen{white-space:nowrap}.justif-hyphen::after{content:"-"}.justif-no-transition{transition-property:none!important}.justif-break::after{content:"\u200B"}.justif-weld-end::after{content:"\u2060"}@supports (content:"-" / ""){.justif-hyphen::after{content:"-" / ""}.justif-break::after{content:"\u200B" / ""}.justif-weld-end::after{content:"\u2060" / ""}.justif-generated-weld-start::before{content:"\u2060" / ""}.justif-generated-weld-end::after{content:"\u2060" / ""}.justif-generated-outer-weld::before{content:"\u2060" / ""}}';
var rootSheets = /* @__PURE__ */new WeakMap();
function sheetInForce(root, sheet) {
  return "replaceSync" in sheet ? root.adoptedStyleSheets.includes(sheet) : sheet.isConnected && sheet.getRootNode() === root;
}
function ensureStylesheet(root) {
  const installed = rootSheets.get(root);
  if (installed !== void 0 && sheetInForce(root, installed)) return;
  const isDoc = root.nodeType === 9;
  const doc = isDoc ? root : root.ownerDocument;
  const win = doc.defaultView;
  if (win !== null && "adoptedStyleSheets" in root) {
    try {
      let sheet = installed;
      if (sheet === void 0 || !("replaceSync" in sheet)) {
        sheet = new win.CSSStyleSheet();
        sheet.replaceSync(SHEET_TEXT);
      }
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      rootSheets.set(root, sheet);
      return;
    } catch {}
  }
  const existing = isDoc ? doc.getElementById(STYLE_ID) : null;
  if (existing !== null) {
    rootSheets.set(root, existing);
    return;
  }
  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = SHEET_TEXT;
  (isDoc ? doc.head : root).append(style);
  rootSheets.set(root, style);
}
var cloneSources = /* @__PURE__ */new WeakMap();
function holdFocus(p) {
  const root = p.getRootNode();
  if (!("activeElement" in root)) return null;
  const active = root.activeElement;
  if (active === null || active === p || !p.contains(active)) return null;
  const path = [];
  for (let el = active; el !== p;) {
    const source = cloneSources.get(el);
    if (source !== void 0) {
      let visible = false;
      try {
        visible = active.matches(":focus-visible");
      } catch {}
      return {
        element: active,
        source,
        path,
        visible
      };
    }
    const parent = el.parentElement;
    if (parent === null) return null;
    path.unshift(Array.prototype.indexOf.call(parent.childNodes, el));
    el = parent;
  }
  return null;
}
function authorLength(text, end) {
  if (end === void 0) {
    end = text.data.length;
  }
  if (text.parentElement?.classList.contains("justif-joint-void")) return 0;
  let n = 0;
  for (let i = 0; i < end; i++) if (text.data.charCodeAt(i) !== 8288) n++;
  return n;
}
function textOffsetOf(p, node, offset) {
  const doc = p.ownerDocument;
  const before = doc.createRange();
  before.setStart(p, 0);
  before.setEnd(node, offset);
  const walker = doc.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  let count = 0;
  for (let t = walker.nextNode(); t !== null; t = walker.nextNode()) {
    if (t === node) return count + authorLength(t, offset);
    if (!before.intersectsNode(t)) break;
    count += authorLength(t);
  }
  return count;
}
function pointAt(p, target, later) {
  const walker = p.ownerDocument.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  let count = 0;
  let last = [p, 0];
  for (let t = walker.nextNode(); t !== null; t = walker.nextNode()) {
    const n = authorLength(t);
    if (n > 0 && (later ? count + n > target : count + n >= target)) {
      let need = target - count;
      let i = 0;
      while (need > 0) {
        if (t.data.charCodeAt(i) !== 8288) need--;
        i++;
      }
      return [t, i];
    }
    count += n;
    if (n > 0) last = [t, t.data.length];
  }
  return last;
}
var selectionEnds = /* @__PURE__ */new WeakMap();
var selectionWatches = /* @__PURE__ */new WeakMap();
function watchSelection(doc) {
  let watch = selectionWatches.get(doc);
  if (watch === void 0) {
    selectionEnds.delete(doc);
    watch = {
      holders: 0,
      listener: () => selectionEnds.delete(doc)
    };
    selectionWatches.set(doc, watch);
    doc.addEventListener("selectionchange", watch.listener);
  }
  const held = watch;
  held.holders++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--held.holders > 0) return;
    doc.removeEventListener("selectionchange", held.listener);
    selectionWatches.delete(doc);
    selectionEnds.delete(doc);
  };
}
function selectionEndsIn(doc) {
  let ends = selectionWatches.has(doc) ? selectionEnds.get(doc) : void 0;
  if (ends === void 0) {
    const sel = doc.getSelection();
    ends = [sel?.anchorNode ?? null, sel?.focusNode ?? null];
    if (selectionWatches.has(doc)) selectionEnds.set(doc, ends);
  }
  return ends;
}
function holdSelection(p) {
  const inside = node => node !== null && p.contains(node) && (node !== p || p.hasChildNodes());
  const _selectionEndsIn = selectionEndsIn(p.ownerDocument),
    lastAnchor = _selectionEndsIn[0],
    lastFocus = _selectionEndsIn[1];
  if (!inside(lastAnchor) && !inside(lastFocus)) return null;
  const sel = p.ownerDocument.getSelection();
  if (sel === null || sel.rangeCount !== 1) return null;
  const anchorNode = sel.anchorNode,
    anchorOffset = sel.anchorOffset,
    focusNode = sel.focusNode,
    focusOffset = sel.focusOffset;
  if (!inside(anchorNode) && !inside(focusNode)) return null;
  if (anchorNode === null || focusNode === null) return null;
  const end = (node, offset) => inside(node) ? textOffsetOf(p, node, offset) : [node, offset];
  return {
    anchor: end(anchorNode, anchorOffset),
    focus: end(focusNode, focusOffset)
  };
}
function restoreSelection(p, held) {
  const sel = p.ownerDocument.getSelection();
  if (sel === null) return;
  const settle = (end, other) => {
    if (typeof end !== "number") return end;
    const isStart = typeof other === "number" ? end <= other : (p.compareDocumentPosition(other[0]) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 && !p.contains(other[0]);
    return pointAt(p, end, isStart);
  };
  const _settle = settle(held.anchor, held.focus),
    anchorNode = _settle[0],
    anchorOffset = _settle[1];
  const _settle2 = settle(held.focus, held.anchor),
    focusNode = _settle2[0],
    focusOffset = _settle2[1];
  try {
    sel.setBaseAndExtent(anchorNode, anchorOffset, focusNode, focusOffset);
    if (selectionWatches.has(p.ownerDocument)) {
      selectionEnds.set(p.ownerDocument, [anchorNode, focusNode]);
    }
  } catch {}
}
function restoreFocus(held, clone) {
  if (held.element.isConnected || clone === null) return;
  let target = clone;
  for (const index of held.path) target = target?.childNodes[index] ?? null;
  if (target === null || !("focus" in target)) return;
  const options = {
    preventScroll: true,
    focusVisible: held.visible
  };
  target.focus(options);
}
var HAS_GLYPH = /[^\u2060\ufeff]/;
function endMarginMirror(entries) {
  const last = entries[entries.length - 1];
  if (last === void 0 || last.paintEndEl !== void 0) return void 0;
  const drawsNothing = seg => seg.atomic !== void 0 ? !seg.atomic.box.inFlow : !HAS_GLYPH.test(seg.text);
  let at = entries.length - 1;
  while (at >= 0 && entries[at].seg !== null && drawsNothing(entries[at].seg)) at--;
  const text = at < 0 ? void 0 : entries[at];
  if (text === void 0 || at === entries.length - 1 || text.seg === null) return void 0;
  if (text.seg.atomic !== void 0 || text.paintEndEl !== void 0) return void 0;
  return last.marginEndEl === text.el ? void 0 : text.el;
}
function writeEndMargin(carrier, mirror, marginPx) {
  carrier.style.marginInlineEnd = px(marginPx);
  if (mirror === void 0) return;
  const takesBack = !carrier.classList.contains("justif-seg");
  if (marginPx < 0) {
    mirror.style.marginInlineEnd = px(marginPx);
    if (takesBack) carrier.style.paddingInlineEnd = px(-marginPx);
  } else {
    mirror.style.marginInlineEnd = "";
    if (takesBack) carrier.style.paddingInlineEnd = "";
  }
}
function writeParagraph(p, contents, lineWidths, contentWidth, physicalFitLines, leadingFloat, previousFloat, generated) {
  if (physicalFitLines === void 0) {
    physicalFitLines = 0;
  }
  if (generated === void 0) {
    generated = /* @__PURE__ */new Map();
  }
  const doc = p.ownerDocument;
  const root = p.getRootNode();
  ensureStylesheet(root.nodeType === 9 || root.nodeType === 11 && "host" in root ? root : doc);
  const heldFocus = holdFocus(p);
  const heldSelection = holdSelection(p);
  let focusClone = null;
  const noteClone = (clone, source) => {
    cloneSources.set(clone, source);
    if (source === heldFocus?.source) focusClone = clone;
  };
  const lineElements = [[]];
  const atomicBindings = [];
  const generatedOwners = [];
  const fragment = doc.createDocumentFragment();
  let renderedFloat = null;
  let keptFloat = null;
  if (leadingFloat !== void 0) {
    if (previousFloat != null && previousFloat.parentNode === p) {
      keptFloat = previousFloat;
      renderedFloat = previousFloat;
    } else {
      for (const node of leadingFloat.leadingTrivia) fragment.append(node.cloneNode(true));
      renderedFloat = leadingFloat.source.cloneNode(true);
      noteClone(renderedFloat, leadingFloat.source);
      fragment.append(renderedFloat);
    }
  }
  const stack = [];
  const containerAt = depth => depth === 0 ? fragment : stack[depth - 1].clone;
  const commonDepth = chain => {
    let i = 0;
    while (i < stack.length && i < chain.length && stack[i].src === chain[i]) i++;
    return i;
  };
  const generatedWeld = () => {
    const weld = doc.createElement("span");
    weld.className = "justif-generated-outer-weld";
    weld.ariaHidden = "true";
    return weld;
  };
  const closeTo = depth => {
    while (stack.length > depth) {
      const entry = stack.pop();
      if (entry.weldAfter) entry.clone.after(generatedWeld());
    }
  };
  const pinGenerated = (clone, side, snapshot) => {
    if (snapshot === OUT_OF_FLOW) return;
    if (snapshot === null) {
      clone.classList.add(`justif-generated-${side}-none`);
      return;
    }
    clone.classList.add(`justif-generated-${side}`);
    for (let index = 0; index < snapshot.style.length; index++) {
      clone.style.setProperty(`--j-${side[0]}-${index}`, snapshot.style[index]);
    }
  };
  const containerFor = chain => {
    let depth = commonDepth(chain);
    closeTo(depth);
    for (; depth < chain.length; depth++) {
      const src = chain[depth];
      const snapshots = generated.get(src);
      const parent = containerAt(depth);
      if (inFlow(snapshots?.[0])) {
        parent.append(generatedWeld());
      }
      const clone = src.cloneNode(false);
      noteClone(clone, src);
      if (snapshots !== void 0) {
        pinGenerated(clone, "before", snapshots[0]);
        pinGenerated(clone, "after", snapshots[1]);
        generatedOwners.push({
          clone,
          snapshots
        });
      }
      parent.append(clone);
      stack.push({
        src,
        clone,
        weldAfter: snapshots?.[1] != null
      });
    }
    return containerAt(chain.length);
  };
  const cloneFor = (src, chain) => {
    if (src === void 0) return void 0;
    const depth = chain.indexOf(src);
    return depth < 0 ? void 0 : stack[depth]?.clone;
  };
  let prevContainer = fragment;
  let floatSource = null;
  const segments = contents.filter(content => !("kind" in content));
  const floatBaseStyle = new Map(segments.find(segment => segment.floatedStyle !== void 0)?.floatedStyle ?? []);
  const floatInnerProperties = new Set(segments.flatMap(segment => (segment.floatedInnerStyle ?? []).map(_ref15 => {
    let property = _ref15[0];
    return property;
  })));
  let lastWasHardBreak = false;
  for (const content of contents) {
    if ("kind" in content) {
      const container2 = containerFor(content.ancestors);
      container2.append(content.source.cloneNode(false));
      prevContainer = container2;
      lineElements.push([]);
      lastWasHardBreak = true;
      continue;
    }
    const segment = content;
    lastWasHardBreak = false;
    if (segment.joint === "hyphen") {
      const hyphen = doc.createElement("span");
      hyphen.className = "justif-hyphen";
      disableTextAutosizing(hyphen);
      const entries = lineElements[lineElements.length - 1];
      const prevEntry = entries[entries.length - 1];
      if (prevEntry !== void 0 && prevEntry.marginEndEl.style.marginInlineEnd !== "") {
        hyphen.style.marginInlineEnd = prevEntry.marginEndEl.style.marginInlineEnd;
        prevEntry.marginEndEl.style.marginInlineEnd = "";
        if (prevEntry.endMarginMirrorEl !== void 0) {
          prevEntry.endMarginMirrorEl.style.marginInlineEnd = "";
          prevEntry.marginEndEl.style.paddingInlineEnd = "";
          prevEntry.endMarginMirrorEl = void 0;
        }
      }
      if (prevEntry?.seg?.hyphenLetterSpacingPx !== void 0) {
        hyphen.style.letterSpacing = px(prevEntry.seg.hyphenLetterSpacingPx);
      }
      prevContainer.append(hyphen);
      entries.push({
        el: hyphen,
        seg: null,
        marginEndEl: hyphen
      });
    }
    if (segment.joint !== "none") {
      lineElements.push([]);
      const depth = Math.min(commonDepth(segment.ancestors), stack.length);
      closeTo(depth);
      const container2 = containerAt(depth);
      if (segment.joint === "space") {
        const space = doc.createTextNode(" ");
        if (segment.jointFlat !== true && segment.jointVoid !== true) {
          container2.append(space);
        } else {
          const flat = doc.createElement("span");
          flat.className = segment.jointVoid === true ? "justif-joint justif-joint-void" : "justif-joint";
          flat.append(space);
          container2.append(flat);
        }
      } else {
        const brk = doc.createElement("span");
        brk.className = "justif-break";
        container2.append(brk);
      }
      if (segment.jointFlat || segment.jointBreak) {
        const softBreak = container2.appendChild(doc.createElement("span"));
        softBreak.className = "justif-soft-break";
        softBreak.ariaHidden = "true";
      }
    }
    const container = containerFor(segment.ancestors);
    if (segment.floatedPrefix !== void 0) {
      if (floatSource === null) {
        floatSource = doc.createElement("span");
        floatSource.className = "justif-float-source";
        disableTextAutosizing(floatSource);
        for (const _ref16 of segment.floatedStyle ?? []) {
          const property = _ref16[0];
          const value = _ref16[1];
          floatSource.style.setProperty(property, value);
        }
        container.append(floatSource);
      }
      if (floatInnerProperties.size === 0) {
        floatSource.append(doc.createTextNode(segment.floatedPrefix));
      } else {
        const innerStyle = new Map(segment.floatedInnerStyle ?? []);
        const fragment2 = doc.createElement("span");
        fragment2.className = "justif-float-fragment";
        for (const property of floatInnerProperties) {
          const value = innerStyle.get(property) ?? floatBaseStyle.get(property);
          if (value !== void 0) fragment2.style.setProperty(property, value);
        }
        fragment2.append(doc.createTextNode(segment.floatedPrefix));
        floatSource.append(fragment2);
      }
    }
    if (segment.atomic !== void 0) {
      const el2 = doc.createElement("span");
      el2.className = "justif-seg";
      disableTextAutosizing(el2);
      const clone = segment.atomic.box.source.cloneNode(true);
      noteClone(clone, segment.atomic.box.source);
      for (const _ref17 of segment.atomic.box.style) {
        const property = _ref17[0];
        const value = _ref17[1];
        clone.style?.setProperty(property, value);
      }
      atomicBindings.push({
        box: segment.atomic.box,
        clone
      });
      if (segment.atomic.weldStart) el2.append(WORD_JOINER);
      el2.append(clone);
      if (segment.atomic.weldEnd) el2.append(WORD_JOINER);
      const marginStartEl2 = cloneFor(segment.marginStartOwner, segment.ancestors) ?? el2;
      const marginEndEl2 = cloneFor(segment.marginEndOwner, segment.ancestors) ?? el2;
      const paintEndEl2 = cloneFor(segment.decorEndOwner, segment.ancestors);
      if (segment.marginStartPx !== 0) {
        marginStartEl2.style.marginInlineStart = px(segment.marginStartPx);
      }
      if (segment.marginEndPx !== 0) marginEndEl2.style.marginInlineEnd = px(segment.marginEndPx);
      container.append(el2);
      prevContainer = container;
      lineElements[lineElements.length - 1].push({
        el: el2,
        seg: segment,
        marginEndEl: marginEndEl2,
        paintEndEl: paintEndEl2
      });
      continue;
    }
    if (segment.text.length === 0) {
      prevContainer = container;
      continue;
    }
    const el = doc.createElement("span");
    el.className = ["justif-seg", segment.weldEnd === true ? "justif-weld-end" : "", segment.generatedWeldStart === true ? "justif-generated-weld-start" : "", segment.generatedWeldEnd === true ? "justif-generated-weld-end" : ""].filter(Boolean).join(" ");
    disableTextAutosizing(el);
    el.style.wordSpacing = px(segment.wordSpacingPx);
    if (segment.letterSpacingPx !== null) {
      el.style.letterSpacing = px(segment.letterSpacingPx);
      if (segment.fontFeatureSettings !== void 0) {
        el.style.fontFeatureSettings = segment.fontFeatureSettings;
      }
    }
    if (segment.isolateShaping === true) el.style.unicodeBidi = "isolate";
    if (segment.fontStretchPct !== 100) {
      el.style.fontStretch = `${Math.round(segment.fontStretchPct * 100) / 100}%`;
    }
    const marginStartEl = cloneFor(segment.marginStartOwner, segment.ancestors) ?? el;
    const marginEndEl = cloneFor(segment.marginEndOwner, segment.ancestors) ?? el;
    const paintEndEl = cloneFor(segment.decorEndOwner, segment.ancestors);
    if (segment.marginStartPx !== 0) {
      marginStartEl.style.marginInlineStart = px(segment.marginStartPx);
    }
    if (segment.cjk === true) {
      el.style.fontKerning = "none";
      el.style.setProperty("text-spacing-trim", "space-all");
    }
    const shedPx = hangCarrierShed(segment);
    if (shedPx > 0) {
      const _terminalSplit = terminalSplit(segment.text),
        before = _terminalSplit.before,
        terminal = _terminalSplit.terminal,
        after = _terminalSplit.after;
      if (terminal === void 0) el.textContent = segment.text;else {
        el.append(before);
        const span = doc.createElement("span");
        span.className = "justif-hanging-end";
        span.style.letterSpacing = px(segment.resolvedLetterSpacingPx - shedPx);
        if (segment.terminalKernPx !== void 0) {
          span.style.fontKerning = "none";
          span.style.marginInlineStart = px(segment.terminalKernPx);
        }
        span.textContent = terminal;
        el.append(span, after);
      }
    } else el.textContent = segment.text;
    container.append(el);
    prevContainer = container;
    const lineEntries = lineElements[lineElements.length - 1];
    const entry = {
      el,
      seg: segment,
      marginEndEl,
      paintEndEl
    };
    lineEntries.push(entry);
    if (segment.marginEndPx !== 0) {
      entry.endMarginMirrorEl = endMarginMirror(lineEntries);
      writeEndMargin(marginEndEl, entry.endMarginMirrorEl, segment.marginEndPx);
    }
  }
  closeTo(0);
  if (lastWasHardBreak) lineElements.pop();
  if (keptFloat === null) p.replaceChildren(fragment);else {
    while (keptFloat.nextSibling !== null) keptFloat.nextSibling.remove();
    p.append(fragment);
  }
  if (heldSelection !== null) restoreSelection(p, heldSelection);
  if (heldFocus !== null) restoreFocus(heldFocus, focusClone);
  for (const _ref18 of atomicBindings) {
    const box = _ref18.box;
    const clone = _ref18.clone;
    box.rendered = clone;
  }
  noteWrittenLines(p, lineElements);
  return {
    doc,
    paragraph: p,
    lineElements,
    lineWidths,
    contentWidth,
    physicalFitLines,
    renderedFloat,
    floatSource,
    generatedOwners
  };
}

// src/dom/clipboard.ts
var BLOCKY_TAGS = /^(?:P|DIV|LI|UL|OL|BLOCKQUOTE|H[1-6]|PRE|TABLE|TR|SECTION|ARTICLE|HEADER|FOOTER|FIGURE|FIGCAPTION)$/;
function plainTextOf(node) {
  if (node.nodeType === Node.TEXT_NODE) return node.nodeValue ?? "";
  if (node.style?.display === "none") return "";
  let out = "";
  for (let c = node.firstChild; c !== null; c = c.nextSibling) out += plainTextOf(c);
  if (node.nodeType === Node.ELEMENT_NODE) {
    const tag = node.tagName;
    if (tag === "BR") out += "\n";else if (BLOCKY_TAGS.test(tag)) out += "\n\n";
  }
  return out;
}
function nonEmptyTextNodesInRange(range) {
  const root = range.commonAncestorContainer;
  const out = [];
  const visit = node => {
    if (node.nodeType !== Node.TEXT_NODE) return;
    const text = node;
    if (!range.intersectsNode(text)) return;
    const start = text === range.startContainer ? range.startOffset : 0;
    const end = text === range.endContainer ? range.endOffset : text.data.length;
    if (start < end) out.push(text);
  };
  if (root.nodeType === Node.TEXT_NODE) visit(root);else {
    const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      visit(node);
    }
  }
  return out;
}
function isJustifBoundaryJoint(node) {
  const parent = node.parentElement;
  return node.data === " " && parent !== null && parent.closest(".justif-seg") === null && parent.closest("[data-justif]") !== null;
}
function isClonedBoundaryJoint(node) {
  const parent = node.parentElement;
  return node.data === " " && (parent === null || parent.closest(".justif-seg") === null);
}
function removeCopiedBoundaryJoints(range, fragment) {
  const included = nonEmptyTextNodesInRange(range);
  if (included.length === 0) return;
  const trimLeading = isJustifBoundaryJoint(included[0]);
  const trimTrailing = isJustifBoundaryJoint(included[included.length - 1]);
  if (!trimLeading && !trimTrailing) return;
  const cloned = nonEmptyTextNodesInRange(
  // A detached fragment is not a live selection range, so collect its text
  // nodes directly rather than reusing the range helper above.
  (() => {
    const cloneRange = fragment.ownerDocument.createRange();
    cloneRange.selectNodeContents(fragment);
    return cloneRange;
  })());
  const remove = /* @__PURE__ */new Set();
  const first = cloned[0];
  const last = cloned[cloned.length - 1];
  if (trimLeading && first !== void 0 && isClonedBoundaryJoint(first)) {
    remove.add(first);
  }
  if (trimTrailing && last !== void 0 && isClonedBoundaryJoint(last)) {
    remove.add(last);
  }
  for (const node of remove) node.remove();
}
function removeVoidJoints(fragment) {
  for (const joint of fragment.querySelectorAll(".justif-joint-void")) joint.remove();
}
function removeGeneratedMetadata(fragment) {
  for (const el of fragment.querySelectorAll(".justif-generated-before,.justif-generated-after,.justif-generated-before-none,.justif-generated-after-none")) {
    el.classList.remove("justif-generated-before", "justif-generated-after", "justif-generated-before-none", "justif-generated-after-none");
    if (el.classList.length === 0) el.removeAttribute("class");
    for (let i = el.style.length - 1; i >= 0; i--) {
      const property = el.style.item(i);
      if (property.startsWith("--j-b-") || property.startsWith("--j-a-")) {
        el.style.removeProperty(property);
      }
    }
    if (el.style.length === 0) el.removeAttribute("style");
  }
}
var SCAFFOLD_EMPTY_CLASSES = ["justif-hyphen", "justif-break", "justif-soft-break", "justif-generated-outer-weld"];
var SCAFFOLD_WRAPPER_CLASSES = ["justif-seg", "justif-hanging-end", "justif-joint", "justif-float-source", "justif-float-fragment"];
var selectorOf = classes => classes.map(name => `.${name}`).join(",");
var SCAFFOLD_EMPTY = selectorOf(SCAFFOLD_EMPTY_CLASSES);
var SCAFFOLD_WRAPPERS = selectorOf(SCAFFOLD_WRAPPER_CLASSES);
function removeScaffolding(fragment) {
  for (const el of fragment.querySelectorAll(SCAFFOLD_EMPTY)) el.remove();
  for (const el of fragment.querySelectorAll(SCAFFOLD_WRAPPERS)) el.replaceWith(...el.childNodes);
}
function pairClones(range, fragment) {
  const copies = fragment.querySelectorAll("*");
  const pairs = /* @__PURE__ */new Map();
  const walker = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_ELEMENT, {
    // A node outside the range has no descendant inside it.
    acceptNode: node => range.intersectsNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
  });
  let index = 0;
  for (let live = walker.nextNode(); live !== null; live = walker.nextNode()) {
    const copy = copies[index++];
    if (copy === void 0 || copy.localName !== live.localName) return null;
    pairs.set(copy, live);
  }
  return index === copies.length ? pairs : null;
}
function restoreCloneAttributes(copy, source) {
  for (const name of copy.getAttributeNames()) {
    if (!source.hasAttribute(name)) copy.removeAttribute(name);
  }
  for (const name of source.getAttributeNames()) {
    if (name !== "style") copy.setAttribute(name, source.getAttribute(name));
  }
  restoreStyleAttribute(copy, source.getAttribute("style"));
}
function restoreParagraphAttributes(copy, live) {
  copy.removeAttribute("data-justif");
  copy.removeAttribute("data-justif-dropcap");
  copy.removeAttribute("data-justif-keep-before");
  copy.removeAttribute("data-justif-keep-after");
  if (copy.classList.contains(NO_TRANSITION_CLASS)) {
    copy.classList.remove(NO_TRANSITION_CLASS);
    if (copy.classList.length === 0) copy.removeAttribute("class");
  }
  const state = states.get(live);
  if (state === void 0 || !(copy instanceof HTMLElement)) return;
  for (const mask of state.masked) {
    if (copy.style.getPropertyValue(mask.property) !== mask.ours) continue;
    if (mask.author === "") copy.style.removeProperty(mask.property);else copy.style.setProperty(mask.property, mask.author, mask.authorPriority);
  }
  if (!authorRewroteStyleAttribute(copy, state)) {
    restoreStyleAttribute(copy, state.originalStyleAttr);
  }
}
function managedAncestor(node, managed) {
  for (let n = node; n !== null; n = n.parentNode) if (managed.has(n)) return n;
  return null;
}
function clampTo(range, el) {
  const piece = document.createRange();
  piece.selectNodeContents(el);
  if (range.compareBoundaryPoints(Range.START_TO_START, piece) > 0) {
    piece.setStart(range.startContainer, range.startOffset);
  }
  if (range.compareBoundaryPoints(Range.END_TO_END, piece) < 0) {
    piece.setEnd(range.endContainer, range.endOffset);
  }
  return piece;
}
function sameRange(a, b) {
  return a.compareBoundaryPoints(Range.START_TO_START, b) === 0 && a.compareBoundaryPoints(Range.END_TO_END, b) === 0;
}
var NativeText = class {
  constructor(sel) {
    this.sel = sel;
    this.saved = null;
  }
  of(range) {
    const sel = this.sel;
    if (this.saved === null && sel.rangeCount === 1 && sameRange(sel.getRangeAt(0), range)) {
      return sel.toString();
    }
    if (this.saved === null) {
      const ranges = [];
      for (let i = 0; i < sel.rangeCount; i++) ranges.push(sel.getRangeAt(i).cloneRange());
      this.saved = {
        ranges,
        anchor: sel.anchorNode,
        anchorOffset: sel.anchorOffset,
        focus: sel.focusNode,
        focusOffset: sel.focusOffset
      };
    }
    sel.removeAllRanges();
    sel.addRange(range);
    return sel.toString();
  }
  restore() {
    const saved = this.saved;
    if (saved === null) return;
    this.saved = null;
    const sel = this.sel;
    if (saved.ranges.length === 1 && saved.anchor !== null && saved.focus !== null) {
      sel.setBaseAndExtent(saved.anchor, saved.anchorOffset, saved.focus, saved.focusOffset);
      return;
    }
    sel.removeAllRanges();
    for (const range of saved.ranges) sel.addRange(range);
  }
};
function cleanSelection(sel, native, fallbackPlain) {
  const managed = /* @__PURE__ */new Set();
  let authorNbsp = false;
  for (const participant of clipboardParticipants) {
    for (const _ref19 of participant.enhanced()) {
      const p = _ref19[0];
      const scan = _ref19[1];
      if (!sel.containsNode(p, true)) continue;
      managed.add(p);
      if (scan.authorHasNbsp) authorNbsp = true;
    }
  }
  if (managed.size === 0) return null;
  const clean = v => {
    const noWj = v.replace(/⁠/g, "");
    return authorNbsp ? noWj : noWj.replace(/ /g, " ");
  };
  const cleanTextIn = (node, only) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) {
      if (only === void 0 || only(n)) n.nodeValue = clean(n.nodeValue ?? "");
    }
  };
  const managedText = range => {
    const frag = range.cloneContents();
    removeCopiedBoundaryJoints(range, frag);
    removeVoidJoints(frag);
    cleanTextIn(frag);
    return plainTextOf(frag).replace(/\n+$/, "");
  };
  const mixedText = (range, native2) => {
    const shares = [...managed].filter(p => range.intersectsNode(p) && managedAncestor(p.parentNode, managed) === null).sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
    const whole = native2.of(range);
    let out = "";
    let cursor = 0;
    for (const p of shares) {
      const share = clampTo(range, p);
      if (share.collapsed) continue;
      const ours = managedText(share);
      const theirs = native2.of(share);
      if (theirs === "") {
        if (ours === "") continue;
        return null;
      }
      const at = whole.indexOf(theirs, cursor);
      if (at < 0) return null;
      out += whole.slice(cursor, at) + ours;
      cursor = at + theirs.length;
    }
    return out + whole.slice(cursor);
  };
  const html = document.createElement("div");
  let plain = "";
  let allManaged = true;
  for (let i = 0; i < sel.rangeCount; i++) {
    const range = sel.getRangeAt(i).cloneRange();
    const owner = managedAncestor(range.commonAncestorContainer, managed);
    if (owner === null) allManaged = false;
    const frag = range.cloneContents();
    const pairs = pairClones(range, frag);
    removeCopiedBoundaryJoints(range, frag);
    removeVoidJoints(frag);
    if (owner !== null || pairs === null) cleanTextIn(frag);else {
      const managedCopies = /* @__PURE__ */new Set();
      for (const _ref20 of pairs) {
        const copy = _ref20[0];
        const live = _ref20[1];
        if (managed.has(live)) managedCopies.add(copy);
      }
      cleanTextIn(frag, text => managedAncestor(text, managedCopies) !== null);
    }
    if (pairs !== null) {
      for (const _ref21 of pairs) {
        const copy = _ref21[0];
        const live = _ref21[1];
        const source = cloneSources.get(live);
        if (source !== void 0) restoreCloneAttributes(copy, source);else if (managed.has(live)) restoreParagraphAttributes(copy, live);
      }
    } else {
      for (const copy of frag.querySelectorAll("[data-justif]")) {
        copy.removeAttribute("data-justif");
        copy.removeAttribute("data-justif-dropcap");
        copy.removeAttribute("data-justif-keep-before");
        copy.removeAttribute("data-justif-keep-after");
      }
    }
    removeGeneratedMetadata(frag);
    removeScaffolding(frag);
    html.append(frag);
    if (owner !== null) plain += managedText(range);else if (native !== null) plain += mixedText(range, native) ?? managedText(range);
  }
  if (!allManaged && native === null) plain = clean(fallbackPlain);
  return {
    plain,
    html: html.innerHTML
  };
}
var clipboardParticipants = /* @__PURE__ */new Set();
var onDocumentCopy = e => {
  if (e.clipboardData === null || e.defaultPrevented) return;
  const sel = document.getSelection();
  if (sel === null || sel.rangeCount === 0 || sel.isCollapsed) return;
  const native = new NativeText(sel);
  let cleaned;
  try {
    cleaned = cleanSelection(sel, native, "");
  } finally {
    native.restore();
  }
  if (cleaned === null) return;
  e.clipboardData.setData("text/plain", cleaned.plain);
  e.clipboardData.setData("text/html", cleaned.html);
  e.preventDefault();
};
var onDocumentDragStart = e => {
  const data = e.dataTransfer;
  if (data === null || e.defaultPrevented) return;
  if (data.types.includes("Files") || data.types.includes("text/uri-list")) return;
  const sel = document.getSelection();
  if (sel === null || sel.rangeCount === 0 || sel.isCollapsed) return;
  if (!(e.target instanceof Node) || !sel.containsNode(e.target, true)) return;
  const enginePlain = sel.toString();
  if (data.getData("text/plain") !== enginePlain) return;
  const cleaned = cleanSelection(sel, null, enginePlain);
  if (cleaned === null) return;
  data.setData("text/plain", cleaned.plain);
  if (data.types.includes("text/html")) data.setData("text/html", cleaned.html);
};
function joinClipboardCleanup(participant) {
  if (clipboardParticipants.size === 0) {
    document.addEventListener("copy", onDocumentCopy);
    document.addEventListener("dragstart", onDocumentDragStart);
  }
  clipboardParticipants.add(participant);
  return () => {
    if (!clipboardParticipants.delete(participant)) return;
    if (clipboardParticipants.size === 0) {
      document.removeEventListener("copy", onDocumentCopy);
      document.removeEventListener("dragstart", onDocumentDragStart);
    }
  };
}

// src/dom/whitespace.ts
function leadingCollapsibleSpaces(text) {
  let count = 0;
  while (count < text.length && text.charCodeAt(count) === 32) count++;
  return count;
}
function trailingCollapsibleSpaces(text) {
  let count = 0;
  while (count < text.length && text.charCodeAt(text.length - count - 1) === 32) count++;
  return count;
}
function endWithoutCollapsibleSpaces(text) {
  return text.length - trailingCollapsibleSpaces(text);
}

// src/dom/line-measure.ts
function fragmentForLine(rects, lineRect, rtl) {
  const x = rtl ? lineRect.right : lineRect.left;
  const y = lineRect.top + lineRect.height / 2;
  let best = rects[0];
  let bestDistance = Infinity;
  for (const rect of rects) {
    const dx = x < rect.left ? rect.left - x : x > rect.right ? x - rect.right : 0;
    const dy = y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      best = rect;
      bestDistance = distance;
    }
  }
  return best;
}
var ZERO_WIDTH = /[\u2060\ufeff]/g;
var BREAKING_SPACE = /[ \t\n\r\f\u2000-\u2006\u2008-\u200a\u205f\u3000]/;
function hasUnspacedJunction(entries) {
  let end = "";
  for (const entry of entries) {
    const text = (entry.seg?.text ?? "").replace(ZERO_WIDTH, "");
    if (text === "") continue;
    if (end !== "" && !BREAKING_SPACE.test(end) && !BREAKING_SPACE.test(text[0])) return true;
    end = text.slice(-1);
  }
  return false;
}
function foreignMutated(entries) {
  return entries.some(_ref22 => {
    let el = _ref22.el,
      seg = _ref22.seg;
    if (seg === null) return false;
    if (seg.atomic !== void 0) {
      let elements = 0;
      for (const node of el.childNodes) {
        if (node.nodeType === 1) elements++;else if (node.nodeType !== 3 || node.data !== "\u2060") return true;
      }
      return elements !== 1;
    }
    const singleText = el.childNodes.length === 1 && el.firstChild?.nodeType === 3 && el.firstChild.data === seg.text;
    if (hangCarrierShed(seg) <= 0) {
      return !singleText;
    }
    const mid = el.childNodes[1];
    const hangShape = el.childNodes.length === 3 && el.firstChild?.nodeType === 3 && mid?.nodeType === 1 && mid.className === "justif-hanging-end" && el.lastChild?.nodeType === 3 && el.textContent === seg.text;
    return !(singleText || hangShape);
  });
}
function segmentTextPoint(el, index) {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let remaining = index;
  let last = null;
  for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) {
    const text = n;
    if (remaining <= text.length) return {
      node: text,
      offset: remaining
    };
    remaining -= text.length;
    last = text;
  }
  return last === null ? null : {
    node: last,
    offset: last.length
  };
}
function sharesLineBox(rect, lineRect, lineStartMarginPx, rtl) {
  if (rect.width === 0 && rect.height === 0) return true;
  const startsAtLineStart = lineRect.width > LINE_START_TOLERANCE_PX && (rtl ? rect.right >= lineRect.right + lineStartMarginPx - LINE_START_TOLERANCE_PX : rect.left <= lineRect.left - lineStartMarginPx + LINE_START_TOLERANCE_PX);
  const below = rect.top > lineRect.top + LINE_START_TOLERANCE_PX;
  return !(startsAtLineStart && below);
}
var LINE_START_TOLERANCE_PX = 1;
function measureLineExtent(entries, range, rtl, scale) {
  let rectPx = 0;
  let modelPx = 0;
  let ownMargins = 0;
  let lineRect = null;
  let lineStartMarginPx = 0;
  let unmeasurable = false;
  let split = false;
  const mirrorEl = entries[entries.length - 1]?.endMarginMirrorEl;
  for (let index = 0; index < entries.length; index++) {
    const _entries$index = entries[index],
      el = _entries$index.el,
      seg = _entries$index.seg,
      marginEndEl = _entries$index.marginEndEl;
    let elRect;
    if (lineRect === null) {
      elRect = el.getBoundingClientRect();
      lineRect = elRect;
      lineStartMarginPx = (seg?.marginStartPx ?? 0) * scale;
    }
    const later = index > 0;
    if (seg === null || seg.edgeTrim.lead === 0 && seg.edgeTrim.trail === 0) {
      const rect = elRect ?? el.getBoundingClientRect();
      rectPx += rect.width;
      if (later && !sharesLineBox(rect, lineRect, lineStartMarginPx, rtl)) split = true;
    } else {
      if (seg.transformChangesLength === true) unmeasurable = true;
      const start = segmentTextPoint(el, seg.edgeTrim.lead);
      const end = segmentTextPoint(el, seg.text.length - seg.edgeTrim.trail);
      if (start === null || end === null) {
        unmeasurable = true;
      } else {
        range.setStart(start.node, start.offset);
        range.setEnd(end.node, end.offset);
        const rect = range.getBoundingClientRect();
        rectPx += rect.width;
        if (later && !sharesLineBox(rect, lineRect, lineStartMarginPx, rtl)) split = true;
        modelPx += seg.edgeTrim.modelPx;
      }
    }
    if (seg !== null && seg.decorPx !== void 0) modelPx += seg.decorPx;
    modelPx += seg?.marginStartPx ?? 0;
    const me = el === mirrorEl ? 0 : parseFloat(marginEndEl.style.marginInlineEnd) || 0;
    modelPx += me;
    ownMargins += me;
  }
  return {
    rectPx,
    modelPx,
    ownMargins,
    lineRect,
    unmeasurable,
    split
  };
}
function contentEndOf(fragment, fragments, rtl) {
  return rtl ? fragment.left + fragments.insetLeft : fragment.right - fragments.insetRight;
}
function fragmentRectOn(el, on, rtl) {
  const fragments = el.getClientRects();
  if (fragments.length < 2) return el.getBoundingClientRect();
  const row = on.getBoundingClientRect();
  const start = rtl ? row.right : row.left;
  let best = null;
  let bestOverlap = 0;
  for (const fragment of fragments) {
    if (fragment.width === 0 || start < fragment.left - 1 || start > fragment.right + 1) continue;
    const overlap = Math.min(fragment.bottom, row.bottom) - Math.max(fragment.top, row.top);
    if (overlap > bestOverlap) {
      best = fragment;
      bestOverlap = overlap;
    }
  }
  return best ?? el.getBoundingClientRect();
}
function paintedEndOf(entries, endText, range, rtl, scale) {
  const paintEndEntry = entries[entries.length - 1];
  if (paintEndEntry.endMarginMirrorEl !== void 0) {
    const inkRect = paintEndEntry.endMarginMirrorEl.getBoundingClientRect();
    return {
      value: rtl ? -inkRect.left : inkRect.right,
      rect: inkRect
    };
  }
  let paintRect;
  if (paintEndEntry.paintEndEl !== void 0) {
    paintRect = fragmentRectOn(paintEndEntry.paintEndEl, paintEndEntry.el, rtl);
  } else if (paintEndEntry.seg !== null && paintEndEntry.seg.marginEndOwner !== void 0 && paintEndEntry.marginEndEl !== paintEndEntry.el) {
    paintRect = fragmentRectOn(paintEndEntry.marginEndEl, paintEndEntry.el, rtl);
  } else if (paintEndEntry.seg === null) {
    paintRect = paintEndEntry.el.getBoundingClientRect();
  } else {
    const node = endText?.el.firstChild;
    const end = endText === void 0 ? 0 : endWithoutCollapsibleSpaces(endText.seg.text);
    if (node?.nodeType === 3 && end > 0) {
      if (end === node.length && node === endText.el.lastChild) {
        paintRect = endText.el.getBoundingClientRect();
      } else {
        if (endText.seg.transformChangesLength === true) return null;
        const endPoint = segmentTextPoint(endText.el, end);
        if (endPoint === null) return null;
        range.setStart(node, 0);
        range.setEnd(endPoint.node, endPoint.offset);
        paintRect = range.getBoundingClientRect();
      }
    } else paintRect = paintEndEntry.el.getBoundingClientRect();
  }
  let value = rtl ? -paintRect.left : paintRect.right;
  if (paintEndEntry.paintEndEl !== void 0 && paintEndEntry.marginEndEl !== paintEndEntry.paintEndEl && paintEndEntry.paintEndEl.contains(paintEndEntry.marginEndEl)) {
    value -= (parseFloat(paintEndEntry.marginEndEl.style.marginInlineEnd) || 0) * scale;
  }
  return {
    value,
    rect: paintRect
  };
}
var CORRECTED_SPACE_FLOOR = 1 / 2;
function distributeAdjustment(textEntries, adjustmentPx) {
  if (Math.abs(adjustmentPx) <= 1e-3) return [];
  const spaceCounts = textEntries.map((entry, entryIndex) => Math.max(0, entry.seg.adjustableSpaceCount - (entryIndex === 0 ? entry.seg.edgeTrim.lead : 0)));
  const spaces = spaceCounts.reduce((sum, count) => sum + count, 0);
  const letterCounts = textEntries.map((entry, entryIndex) => entry.seg.allowLetterCorrection && (spaces === 0 || entry.seg.letterSpacingPx !== null) ? Array.from(entry.seg.text.slice(entryIndex === 0 ? entry.seg.edgeTrim.lead : 0)).length - spaceCounts[entryIndex] : 0);
  const letters = letterCounts.reduce((sum, count) => sum + count, 0);
  const wordSpacing = /* @__PURE__ */new Map();
  let forLetters = adjustmentPx;
  if (spaces > 0) {
    const delta = adjustmentPx / spaces;
    forLetters = 0;
    for (let entryIndex = 0; entryIndex < textEntries.length; entryIndex++) {
      const count = spaceCounts[entryIndex];
      if (count === 0) continue;
      const _textEntries$entryInd = textEntries[entryIndex],
        el = _textEntries$entryInd.el,
        seg = _textEntries$entryInd.seg;
      const written = parseFloat(el.style.wordSpacing) || 0;
      const floor = letters > 0 ? Math.min(written, seg.spaceGlyphPx * (CORRECTED_SPACE_FLOOR - 1) - seg.resolvedLetterSpacingPx) : Number.NEGATIVE_INFINITY;
      const next = Math.max(written - delta, floor);
      forLetters += (next - (written - delta)) * count;
      wordSpacing.set(entryIndex, next);
    }
  }
  const spacing = [];
  const letterDelta = Math.abs(forLetters) > 1e-3 && letters > 0 ? forLetters / letters : 0;
  for (let entryIndex = 0; entryIndex < textEntries.length; entryIndex++) {
    const entry = textEntries[entryIndex];
    const tracked = letterDelta !== 0 && letterCounts[entryIndex] > 0;
    const spaced = wordSpacing.get(entryIndex);
    if (spaced !== void 0) {
      spacing.push({
        el: entry.el,
        property: "word-spacing",
        px: spaced + (tracked ? letterDelta : 0)
      });
    }
    if (!tracked) continue;
    const computed = entry.el.ownerDocument.defaultView?.getComputedStyle(entry.el);
    spacing.push({
      el: entry.el,
      property: "letter-spacing",
      px: (parseFloat(computed?.letterSpacing ?? "") || 0) - letterDelta
    });
  }
  return spacing;
}
function measureCorrections(pending, detailed) {
  const outcomes = [];
  let range = null;
  const transforms = /* @__PURE__ */new Map();
  for (let i = 0; i < pending.length; i++) {
    try {
      const _pending$i = pending[i],
        doc = _pending$i.doc,
        paragraph = _pending$i.paragraph,
        lineElements = _pending$i.lineElements,
        lineWidths = _pending$i.lineWidths,
        contentWidth = _pending$i.contentWidth,
        physicalFitLines = _pending$i.physicalFitLines,
        renderedFloat = _pending$i.renderedFloat,
        floatSource = _pending$i.floatSource,
        generatedOwners = _pending$i.generatedOwners;
      const firstEntry = lineElements.find(l => l.length > 0)?.[0];
      if (firstEntry === void 0 || !firstEntry.el.isConnected) {
        outcomes.push({
          status: "stale"
        });
        continue;
      }
      range ?? (range = doc.createRange());
      const paragraphStyle = doc.defaultView?.getComputedStyle(paragraph);
      const rtl = paragraphStyle?.direction === "rtl";
      const fragments = fragmentBoxesOf(paragraph, paragraphStyle, transforms);
      if (!fragments.ok) {
        outcomes.push(fragments.reason === "not rendered" ? {
          status: "hidden"
        } : fragments.reason === "zero content width" ? {
          status: "collapsed"
        } : {
          status: "invalid",
          reason: fragments.reason
        });
        continue;
      }
      if (fragments.scale !== 1 && (renderedFloat !== null || floatSource !== null)) {
        outcomes.push({
          status: "invalid",
          reason: "float in a scaled or zoomed paragraph"
        });
        continue;
      }
      if (Math.abs(fragments.contentWidth - contentWidth) > FRAGMENT_WIDTH_TOLERANCE_PX) {
        outcomes.push({
          status: "resized",
          width: fragments.contentWidth,
          minWidth: paragraphStyle?.minWidth ?? "auto",
          contain: paragraphStyle?.contain ?? "none"
        });
        continue;
      }
      let generatedChanged = false;
      for (const _ref23 of generatedOwners) {
        const clone = _ref23.clone;
        const snapshots = _ref23.snapshots;
        for (let side = 0; side < 2; side++) {
          const actual = doc.defaultView.getComputedStyle(clone, side === 0 ? "::before" : "::after");
          const snapshot = snapshots[side];
          if (snapshot === OUT_OF_FLOW) {
            if (actual.position !== "absolute" && actual.position !== "fixed") {
              generatedChanged = true;
              break;
            }
          } else if (snapshot === null) {
            if (actual.content !== "none" && actual.content !== "normal") {
              generatedChanged = true;
              break;
            }
          } else if (GENERATED_STYLE_PROPERTIES.some((property, index) => actual.getPropertyValue(property) !== snapshot.style[index])) {
            generatedChanged = true;
            break;
          }
        }
        if (generatedChanged) break;
      }
      for (const side of ["before", "after"]) {
        const kept = paragraph.getAttribute(`data-justif-keep-${side}`);
        if (kept === null) continue;
        const style = doc.defaultView.getComputedStyle(paragraph, `::${side}`);
        const positioned = style.position === "absolute" || style.position === "fixed";
        const inFlow2 = side === "before" && !positioned;
        const changed = kept === "hidden" ? !hidesParagraphGenerated(style) : !keepsParagraphGenerated(style, side) || kept === "in-flow" !== inFlow2;
        if (changed) {
          generatedChanged = true;
        }
      }
      if (generatedChanged) {
        outcomes.push({
          status: "invalid",
          reason: "generated content changed after enhancement"
        });
        continue;
      }
      let atomicResized = false;
      let imageLoading = false;
      let seen = null;
      for (const line of lineElements) {
        for (const entry of line) {
          const box = entry.seg?.atomic?.box;
          if (box === void 0) continue;
          seen ?? (seen = /* @__PURE__ */new Set());
          if (seen.has(box)) continue;
          seen.add(box);
          if (atomicWidthStale(box, fragments.scale)) atomicResized = true;else if (atomicImageLoading(box)) imageLoading = true;
        }
      }
      if (atomicResized) {
        outcomes.push({
          status: "atomic-resized"
        });
        continue;
      }
      if (imageLoading) {
        outcomes.push({
          status: "hidden"
        });
        continue;
      }
      if (detailed?.[i] === false) {
        outcomes.push({
          status: "hidden"
        });
        continue;
      }
      let sawInk = false;
      const paraCorrections = [];
      for (let li = 0; li < lineElements.length; li++) {
        const entries = lineElements[li];
        if (entries.length === 0) continue;
        if (foreignMutated(entries)) {
          if (!sawInk) {
            sawInk = entries.some(_ref24 => {
              let el = _ref24.el;
              return el.getBoundingClientRect().width > 0;
            });
          }
          continue;
        }
        const availableWidth = lineWidths[li] ?? lineWidths[lineWidths.length - 1] ?? 0;
        const _measureLineExtent = measureLineExtent(entries, range, rtl === true, fragments.scale),
          rectPx = _measureLineExtent.rectPx,
          modelPx = _measureLineExtent.modelPx,
          ownMargins = _measureLineExtent.ownMargins,
          lineRect = _measureLineExtent.lineRect,
          unmeasurable = _measureLineExtent.unmeasurable,
          split = _measureLineExtent.split;
        if (rectPx !== 0) sawInk = true;
        if (unmeasurable) continue;
        const layout = rectPx / fragments.scale + modelPx;
        const overflow = layout - availableWidth;
        const textEntries = entries.filter(entry => entry.seg !== null);
        const endText = textEntries[textEntries.length - 1];
        const objectTighten = endText?.seg.objectTightenPx ?? 0;
        if (overflow > CORRECTION_WINDOW_PX - objectTighten) {
          const rightHang = endText?.seg.rightHangPx ?? 0;
          const physicalEndHang = textEntries.reduce((sum, entry) => sum + (entry.seg.physicalEndHangPx ?? 0), 0) + (endText?.seg.hyphenEndHangPx ?? 0);
          const physicalPad = textEntries.reduce((sum, entry) => sum + (entry.seg.physicalPadPx ?? 0), 0);
          const deliberateOverflow = endText?.seg.overflowPx ?? 0;
          const besideFloat = li < physicalFitLines;
          const physicalFit = besideFloat || split;
          const junctionSpare = entries.some(entry => entry.seg?.atomic !== void 0) || hasUnspacedJunction(textEntries) ? OBJECT_WRAP_SPARE_PX : 0;
          const physicalLayout = layout - ownMargins;
          let adjustmentPx;
          if (physicalFit) {
            adjustmentPx = physicalLayout - (availableWidth - FLOAT_WRAP_SPARE_PX - junctionSpare + rightHang - physicalEndHang - physicalPad + deliberateOverflow);
          } else {
            const fragment = fragmentForLine(fragments.rects, lineRect, rtl === true);
            const contentEnd = contentEndOf(fragment, fragments, rtl === true);
            const paintEndEntry = entries[entries.length - 1];
            const painted = paintedEndOf(entries, endText, range, rtl === true, fragments.scale);
            if (painted === null) continue;
            const paintRect = painted.rect;
            if (paintEndEntry.seg === null && endText !== void 0) {
              const textRect = endText.el.getBoundingClientRect();
              if (Math.abs(paintRect.top - textRect.top) > 0.5 || fragmentForLine(fragments.rects, paintRect, rtl === true) !== fragment) {
                continue;
              }
            }
            const desiredEnd = (rtl ? -contentEnd : contentEnd) + (rightHang + deliberateOverflow - junctionSpare) * fragments.scale;
            adjustmentPx = (painted.value - desiredEnd) / fragments.scale;
          }
          const spacing = distributeAdjustment(textEntries, adjustmentPx);
          if (Math.abs(adjustmentPx) > 1e-3 && spacing.length === 0) continue;
          const lineEndEntry = entries[entries.length - 1];
          paraCorrections.push({
            el: lineEndEntry.el,
            marginEl: lineEndEntry.marginEndEl,
            mirrorEl: lineEndEntry.endMarginMirrorEl,
            // Spacing now puts the measured painted edge at the requested
            // optical position. Its matching layout exclusion is therefore
            // exactly the intentional hang/overfull amount; deriving this
            // margin again from summed DOM widths lets engine-specific inline
            // rounding leak back in (notably Firefox's persistent 1.5px).
            // The junction spare is NOT part of this: the spacing above already
            // set the line that much short, so the advance this excludes is the
            // intentional hang alone. Counting the spare here too would take
            // the same slack out twice.
            marginPx: -(rightHang - (besideFloat ? physicalEndHang : 0) + deliberateOverflow),
            spacing: spacing.length > 0 ? spacing : void 0
          });
        }
      }
      outcomes.push(sawInk ? {
        status: "corrected",
        corrections: paraCorrections
      } : {
        status: "hidden"
      });
    } catch (error) {
      range = null;
      outcomes.push({
        status: "invalid",
        reason: `threw while measuring: ${describeError(error)}`
      });
    }
  }
  return outcomes;
}
function applyCorrections(corrections) {
  for (const c of corrections) {
    for (const spacing of c.spacing ?? []) {
      spacing.el.style.setProperty(spacing.property, px(spacing.px));
    }
    let target = c.el;
    for (let parent = target.parentElement; parent !== null && !parent.hasAttribute("data-justif") && parent.lastChild === target; parent = target.parentElement) {
      target = parent;
    }
    if (c.marginEl !== target) {
      c.marginEl.style.marginInlineEnd = "0px";
      if (c.mirrorEl !== void 0) c.marginEl.style.paddingInlineEnd = "";
    }
    writeEndMargin(target, c.mirrorEl, c.marginPx);
  }
}

// src/dom/correction-pass.ts
function createCorrectionPass(host) {
  const SETTLE_PASSES = 5;
  const rejectPatch = (entry, reason, note) => {
    if (host.ownedState(entry.p) === void 0) return;
    host.queues.drop(entry.p);
    if (host.bailToNative(entry.p, reason)) note(entry.p);
  };
  const flushPatches = (batch, changed) => {
    if (batch.length === 0) return;
    const noteRelayout = p => {
      if (changed === void 0) host.emitRelayout(p);else changed.add(p);
    };
    if (host.drain.tracksViewport && !host.drain.viewportReady()) host.drain.seedNearViewport(batch);
    let active = batch.filter(entry => entry.p.isConnected);
    let detailFar = false;
    for (let pass = 0; active.length > 0; pass++) {
      const detailed = active.map(entry => !host.drain.tracksViewport || detailFar || host.queues.nearViewport.has(entry.p));
      let outcomes;
      try {
        outcomes = measureCorrections(active.map(entry => entry.pending), detailed);
      } catch (error) {
        console.error("justif: correction measurement threw", error);
        const reason = `correction measurement failed: ${describeError(error)}`;
        for (const entry of active) rejectPatch(entry, reason, noteRelayout);
        return;
      }
      let wrote = false;
      const corrections = [];
      const park = [];
      const measured = [];
      for (let i = 0; i < active.length; i++) {
        const entry = active[i];
        const outcome = outcomes[i];
        switch (outcome.status) {
          case "stale":
            break;
          case "hidden":
            park.push(entry);
            break;
          case "corrected":
            corrections.push(...outcome.corrections);
            measured.push(entry);
            break;
          case "atomic-resized":
            {
              const state = host.ownedState(entry.p);
              if (state === void 0) {
                wrote = true;
                break;
              }
              if (pass >= SETTLE_PASSES) break;
              wrote = true;
              refreshAtomicWidths(state.scan);
              host.metrics.rebuildMetrics(state);
              state.lastPatch = "";
              const patched = host.patch.safePatch(entry.p);
              if (patched.pending !== null) entry.pending = patched.pending;
              if (patched.changed) noteRelayout(entry.p);
              break;
            }
          case "invalid":
            rejectPatch(entry, outcome.reason, noteRelayout);
            wrote = true;
            break;
          case "collapsed":
            wrote = true;
            if (entry.guard === "live") {
              revertGuard(entry);
              entry.sizesItsAncestor = true;
            } else {
              rejectPatch(entry, "content width collapsed to zero", noteRelayout);
            }
            break;
          case "resized":
            {
              const state = host.ownedState(entry.p);
              if (state === void 0) {
                wrote = true;
                break;
              }
              if (pass >= SETTLE_PASSES) {
                break;
              }
              wrote = true;
              settleWidth(entry, state, outcome.width, outcome.minWidth, outcome.contain, noteRelayout);
              break;
            }
        }
      }
      if (wrote) {
        active = active.filter(entry => entry.p.isConnected && host.ownedState(entry.p)?.enhanced === true);
        continue;
      }
      if (!host.deferOffscreenCorrections && !detailFar && park.length > 0) {
        detailFar = true;
        continue;
      }
      try {
        applyCorrections(corrections);
        for (const entry of park) host.queues.hiddenCorrections.set(entry.p, entry.pending);
        host.floats.verifyElementFloats(measured);
      } catch (error) {
        console.error("justif: correction write threw", error);
      }
      return;
    }
  };
  const intrinsicRepair = (minWidth, contain) => {
    if (minWidth === "auto") return {
      property: "min-width",
      value: "0px"
    };
    const guarded = withInlineSizeContainment(contain);
    return guarded === contain ? null : {
      property: "contain",
      value: guarded
    };
  };
  const revertGuard = entry => {
    const state = host.ownedState(entry.p);
    if (state !== void 0 && entry.guardProperty !== void 0) {
      unmaskAuthorStyle(entry.p, state, entry.guardProperty);
    }
    entry.guard = "cleared";
  };
  const settleWidth = (entry, state, width, minWidth, contain, note) => {
    if (entry.guard === void 0) {
      if (width > entry.pending.contentWidth) {
        const repair = intrinsicRepair(minWidth, contain);
        if (repair !== null) {
          maskAuthorStyle(entry.p, state, repair.property, repair.value);
          entry.guard = "live";
          entry.guardProperty = repair.property;
          return;
        }
      }
    } else if (entry.guard === "live") {
      if (entry.guardProperty === "contain" && width < entry.pending.contentWidth) {
        entry.sizesItsAncestor = true;
      }
      revertGuard(entry);
      return;
    }
    if (entry.sizesItsAncestor === true && width > entry.pending.contentWidth) {
      rejectPatch(entry, "its own lines set its width", note);
      return;
    }
    state.width = width;
    state.lastPatch = "";
    const outcome = host.patch.safePatch(entry.p);
    if (outcome.pending !== null) entry.pending = outcome.pending;
    if (outcome.changed) note(entry.p);
  };
  return {
    flushPatches
  };
}

// src/dom/drain.ts
function createDrainQueues() {
  const pendingWidths = /* @__PURE__ */new Map();
  const pendingFloatRelayout = /* @__PURE__ */new Set();
  const pendingCorrections = /* @__PURE__ */new Map();
  const hiddenCorrections = /* @__PURE__ */new Map();
  const nearViewport = /* @__PURE__ */new Set();
  return {
    pendingWidths,
    pendingFloatRelayout,
    pendingCorrections,
    hiddenCorrections,
    nearViewport,
    drop(p) {
      pendingWidths.delete(p);
      pendingFloatRelayout.delete(p);
      pendingCorrections.delete(p);
      hiddenCorrections.delete(p);
    }
  };
}
function layoutParent(el) {
  return el.assignedSlot ?? el.parentElement ?? el.parentNode?.host ?? null;
}
function scrollerOf(el, memo) {
  const doc = el.ownerDocument;
  const walked = [];
  let result = window;
  for (let node = layoutParent(el); node !== null; node = layoutParent(node)) {
    const known = memo.get(node);
    if (known !== void 0) {
      result = known;
      break;
    }
    walked.push(node);
    if (node === doc.documentElement) break;
    const style = getComputedStyle(node);
    const propagated = node === doc.body && getComputedStyle(doc.documentElement).overflowY === "visible";
    if (!propagated && node.scrollHeight > node.clientHeight) {
      const overflow = style.overflowY;
      if (overflow === "auto" || overflow === "scroll" || overflow === "overlay") {
        result = node;
        break;
      }
      if (overflow === "hidden" || overflow === "clip") {
        result = null;
        break;
      }
    }
    if (style.position === "fixed") {
      result = null;
      break;
    }
  }
  for (const node of walked) memo.set(node, result);
  return result;
}
function scrollerTop(scroller) {
  return "nodeType" in scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0;
}
function visibleBand(scroller) {
  if (!("nodeType" in scroller)) return {
    top: 0,
    bottom: window.innerHeight
  };
  const top = scrollerTop(scroller);
  return {
    top: Math.max(top, 0),
    bottom: Math.min(top + scroller.clientHeight, window.innerHeight)
  };
}
function createDrain(host) {
  const queues = host.queues;
  const hiddenCorrections = queues.hiddenCorrections,
    nearViewport = queues.nearViewport,
    pendingCorrections = queues.pendingCorrections,
    pendingFloatRelayout = queues.pendingFloatRelayout,
    pendingWidths = queues.pendingWidths;
  let pendingOrder = [];
  let pendingCursor = 0;
  let sliceQueued = false;
  const SLICE_BUDGET_MS = 10;
  const CORRECTION_CHUNK = 100;
  let viewObserverReady = false;
  const seedNearViewport = batch => {
    const root = document.documentElement;
    const width = root.clientWidth || window.innerWidth;
    const height = root.clientHeight || window.innerHeight;
    const margin = width / 2;
    for (const _ref25 of batch) {
      const p = _ref25.p;
      const r = p.getBoundingClientRect();
      if (r.bottom >= -margin && r.top <= height + margin && r.right >= -margin && r.left <= width + margin) {
        nearViewport.add(p);
      } else nearViewport.delete(p);
    }
  };
  const viewObserver = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
    viewObserverReady = true;
    let promoted = false;
    for (const e of entries) {
      if (e.isIntersecting) {
        nearViewport.add(e.target);
        if (promoteParked(e.target)) promoted = true;
      } else {
        nearViewport.delete(e.target);
        if (!e.target.isConnected) queues.drop(e.target);
      }
    }
    if (promoted) scheduleSlice();
  }, {
    rootMargin: "50%"
  });
  const revealObserver = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(entries => {
    let revealed = false;
    for (const e of entries) {
      if (e.isIntersecting && promoteParked(e.target)) revealed = true;
    }
    if (revealed) scheduleSlice();
  });
  const promoteParked = el => {
    const parked = hiddenCorrections.get(el);
    if (parked === void 0) return false;
    hiddenCorrections.delete(el);
    const s = host.ownedState(el);
    if (s === void 0 || !s.enhanced) return false;
    pendingCorrections.set(el, parked);
    return true;
  };
  const scheduleSlice = () => {
    if (sliceQueued) return;
    sliceQueued = true;
    requestAnimationFrame(drainPending);
  };
  const visibleFirst = els => {
    if (els.length > 1) {
      const rank = p => (viewObserver !== null && !nearViewport.has(p) ? 2 : 0) + ((host.ownedState(p)?.scan.floatIntrusion ?? null) !== null ? 0 : 1);
      els.sort((a, b) => rank(a) - rank(b));
    }
    return els;
  };
  const restartPendingOrder = () => {
    pendingOrder = visibleFirst([... /* @__PURE__ */new Set([...pendingWidths.keys(), ...pendingFloatRelayout])]);
    pendingCursor = 0;
    scheduleSlice();
  };
  const drainPending = () => {
    sliceQueued = false;
    if (host.destroyed) {
      reset();
      return;
    }
    if (pendingCursor === 0 && pendingOrder.length > 0 && host.reconcileFonts()) {
      if (host.destroyed) return;
    }
    const start = performance.now();
    const anchors = [];
    if (pendingCursor < pendingOrder.length) {
      const byScroller = /* @__PURE__ */new Map();
      const memo = /* @__PURE__ */new Map();
      for (const p of host.paragraphs) {
        if (!nearViewport.has(p)) continue;
        const scroller = scrollerOf(p, memo);
        if (scroller === null) continue;
        let entry = byScroller.get(scroller);
        if (entry === void 0) {
          entry = visibleBand(scroller);
          byScroller.set(scroller, entry);
        }
        if (entry.anchor !== void 0) continue;
        const top = p.getBoundingClientRect().top;
        if (top >= entry.top && top < entry.bottom) {
          entry.anchor = p;
          continue;
        }
        if (top < entry.top) entry.above = p;else entry.below ?? (entry.below = p);
      }
      for (const _ref26 of byScroller) {
        const scroller = _ref26[0];
        const entry = _ref26[1];
        const anchor = entry.anchor ?? entry.above ?? entry.below;
        if (anchor === void 0) continue;
        anchors.push({
          scroller,
          anchor,
          offset: anchor.getBoundingClientRect().top - scrollerTop(scroller)
        });
      }
    }
    let wrote = false;
    const hasFloat = el => (host.ownedState(el)?.scan.floatIntrusion ?? null) !== null;
    const announceAfterFlush = /* @__PURE__ */new Set();
    while (pendingCursor < pendingOrder.length) {
      if (wrote && performance.now() - start > SLICE_BUDGET_MS) break;
      const el = pendingOrder[pendingCursor++];
      const width = pendingWidths.get(el);
      const floatRelayout = pendingFloatRelayout.delete(el);
      if (width === void 0 && !floatRelayout) continue;
      if (width !== void 0) pendingWidths.delete(el);
      const state = host.ownedState(el);
      if (state === void 0) continue;
      if (width !== void 0) {
        if (Math.abs(width - state.width) < 0.05 && !floatRelayout) continue;
        state.width = width;
        host.floats.refreshFloatInlineSize(el);
      }
      if (floatRelayout) state.lastPatch = "";
      const outcome = host.patch.safePatch(el);
      if (outcome.changed) {
        if (outcome.pending !== null) pendingCorrections.set(el, outcome.pending);
        wrote = true;
        if (outcome.pending !== null && hasFloat(el)) {
          announceAfterFlush.add(el);
          continue;
        }
        host.emitRelayout(el);
        if (host.destroyed) return;
      }
    }
    if (wrote) {
      const deltas = anchors.map(_ref27 => {
        let scroller = _ref27.scroller,
          anchor = _ref27.anchor,
          offset = _ref27.offset;
        return anchor.getBoundingClientRect().top - scrollerTop(scroller) - offset;
      });
      anchors.forEach((_ref28, i) => {
        let scroller = _ref28.scroller;
        if (Math.abs(deltas[i]) > 0.5) scroller.scrollBy(0, deltas[i]);
      });
    }
    if (wrote) {
      const floats = [...pendingCorrections.keys()].filter(hasFloat);
      const reannounced = /* @__PURE__ */new Set();
      if (floats.length > 0) {
        const batch = floats.map(el => {
          const pending = pendingCorrections.get(el);
          pendingCorrections.delete(el);
          return {
            p: el,
            pending
          };
        });
        host.corrections.flushPatches(batch, reannounced);
        if (host.destroyed) return;
      }
      for (const el of /* @__PURE__ */new Set([...announceAfterFlush, ...reannounced])) {
        if (!reannounced.has(el) && host.ownedState(el)?.enhanced !== true) continue;
        host.emitRelayout(el);
        if (host.destroyed) return;
      }
    }
    if (pendingCursor < pendingOrder.length) {
      scheduleSlice();
      return;
    }
    if (!wrote && pendingCorrections.size > 0) {
      const els = visibleFirst([...pendingCorrections.keys()]);
      const batch = [];
      for (const el of els.slice(0, CORRECTION_CHUNK)) {
        batch.push({
          p: el,
          pending: pendingCorrections.get(el)
        });
        pendingCorrections.delete(el);
      }
      host.corrections.flushPatches(batch);
    }
    if (pendingCorrections.size > 0 || pendingWidths.size > 0 || pendingFloatRelayout.size > 0) {
      scheduleSlice();
    }
  };
  const onWidths = widths => {
    for (const _ref29 of widths) {
      const el = _ref29[0];
      const observed = _ref29[1];
      const state = host.ownedState(el);
      if (state === void 0 || state.observedInline === observed) continue;
      state.observedInline = observed;
      const width = contentWidthOf(el);
      if (typeof width === "string") continue;
      if (Math.abs(width - state.width) < 0.05) {
        pendingWidths.delete(el);
        continue;
      }
      pendingWidths.set(el, width);
      host.suspendWidthObservation(el);
    }
    if (pendingWidths.size > 0) {
      for (const p of pendingFloatRelayout) host.suspendWidthObservation(p);
      pendingOrder = visibleFirst([... /* @__PURE__ */new Set([...pendingWidths.keys(), ...pendingFloatRelayout])]);
      pendingCursor = 0;
      if (!sliceQueued) drainPending();
    }
  };
  const reset = () => {
    pendingWidths.clear();
    pendingFloatRelayout.clear();
    pendingCorrections.clear();
    hiddenCorrections.clear();
    pendingOrder = [];
  };
  return {
    /** False when the environment has no IntersectionObserver, in which case
     * nothing is ever parked and every paragraph is corrected in full. */
    tracksViewport: viewObserver !== null,
    /** False until the observers have supplied the passive viewport state. */
    viewportReady: () => viewObserverReady,
    seedNearViewport,
    restartPendingOrder,
    onWidths,
    /** Measure `p`'s parked correction in the next slice, if it has one. */
    promote: p => {
      if (promoteParked(p)) scheduleSlice();
    },
    /** Track `p`'s viewport proximity. Both observers, always together: the
     * 50% one drives drain ordering and the first promotion stage, the
     * margin-0 one is the guaranteed reveal for parked corrections. */
    observe: p => {
      viewObserver?.observe(p);
      revealObserver?.observe(p);
    },
    unobserve: p => {
      viewObserver?.unobserve(p);
      revealObserver?.unobserve(p);
    },
    disconnect: () => {
      viewObserver?.disconnect();
      revealObserver?.disconnect();
    },
    reset
  };
}

// src/dom/floats.ts
function floatGeometryEquals(a, b) {
  return Math.abs(a.inlineSize - b.inlineSize) <= 0.05 && a.lines === b.lines;
}
function createFloatTracking(host) {
  let floatObserver = null;
  const observedFloat = /* @__PURE__ */new Map();
  const floatParagraph = /* @__PURE__ */new WeakMap();
  const refreshInlineSize = (state, intrusion, rendered) => {
    const inlineSize = elementFloatInlineSizeOf(rendered);
    if (inlineSize === null || Math.abs(inlineSize - intrusion.inlineSize) <= 0.05) return false;
    state.scan.floatIntrusion = {
      ...intrusion,
      inlineSize
    };
    state.lastPatch = "";
    return true;
  };
  const refreshFloatInlineSize = p => {
    const state = host.ownedState(p);
    const intrusion = state?.scan.floatIntrusion;
    if (state === void 0 || intrusion?.kind !== "element") return;
    refreshInlineSize(state, intrusion, state.renderedFloat ?? intrusion.source);
  };
  const refreshElementFloat = (p, state, intrusion, source, verify) => {
    const rendered = source ?? state.renderedFloat ?? intrusion.source;
    const widthNow = host.queues.pendingWidths.has(p) ? null : contentWidthOf(p);
    if (typeof widthNow !== "number" || Math.abs(widthNow - state.width) > 0.05) {
      refreshInlineSize(state, intrusion, rendered);
      return "stale";
    }
    const direction = state.scan.direction === "rtl" ? "rtl" : "ltr";
    if (physicalFloatSide(getComputedStyle(rendered).float, direction) === null) {
      return "unfloated";
    }
    const next = renderedElementFloatIntrusionOf(p, rendered, intrusion, verify);
    if (next === null) return "unmeasurable";
    if (floatGeometryEquals(next, intrusion)) return "unchanged";
    state.scan.floatIntrusion = next;
    state.lastPatch = "";
    return "changed";
  };
  const declineUnfloated = p => {
    host.queues.drop(p);
    const changed = host.bailToNative(p, "leading floated element is no longer floated");
    rebind(p);
    if (changed) host.emitRelayout(p);
  };
  const verifyElementFloats = batch => {
    let queued = false;
    for (const _ref30 of batch) {
      const p = _ref30.p;
      const pending = _ref30.pending;
      const state = host.ownedState(p);
      const intrusion = state?.scan.floatIntrusion;
      if (state === void 0 || intrusion === null || intrusion === void 0) continue;
      const source = intrusion.kind === "element" ? state.renderedFloat : pending.floatSource;
      if (intrusion.kind === "first-letter" && source !== null) {
        const inlineSize = floatInlineSizeOf(p);
        if (inlineSize !== null && Math.abs(inlineSize - intrusion.inlineSize) > 0.05) {
          state.scan.floatIntrusion = {
            ...intrusion,
            inlineSize
          };
          state.lastPatch = "";
          host.queues.pendingFloatRelayout.add(p);
          queued = true;
          continue;
        }
      }
      if (intrusion.kind === "element" && source !== null && refreshInlineSize(state, intrusion, source)) {
        host.queues.pendingFloatRelayout.add(p);
        queued = true;
        continue;
      }
      if (source !== null && !host.queues.pendingWidths.has(p) && displacedFloatLines(p, source, pending.lineElements, intrusion.lines)) {
        host.queues.drop(p);
        const changed = host.bailToNative(p, "corrected lines do not fit beside the float");
        rebind(p);
        if (changed) host.emitRelayout(p);
        continue;
      }
      if (intrusion.kind !== "element") continue;
      if (refreshElementFloat(p, state, intrusion, void 0, true) !== "changed") continue;
      host.queues.pendingFloatRelayout.add(p);
      queued = true;
    }
    if (queued) host.drain.restartPendingOrder();
  };
  const refreshIntrusions = () => {
    let changed = false;
    for (const p of host.paragraphs) {
      const state = host.ownedState(p);
      if (state === void 0 || state.scan.floatIntrusion === null) continue;
      if (state.scan.floatIntrusion.kind === "element") {
        const verdict = refreshElementFloat(p, state, state.scan.floatIntrusion, void 0, false);
        if (verdict === "unfloated") declineUnfloated(p);else if (verdict === "changed") changed = true;
        continue;
      }
      const nextInlineSize = floatInlineSizeOf(p);
      if (nextInlineSize === null) continue;
      if (Math.abs(nextInlineSize - state.scan.floatIntrusion.inlineSize) > 0.05) {
        state.scan.floatIntrusion = {
          kind: "first-letter",
          inlineSize: nextInlineSize,
          lines: state.scan.floatIntrusion.lines,
          style: state.scan.floatIntrusion.style
        };
        changed = true;
      }
    }
    return changed;
  };
  const refreshNativeIntrusions = () => {
    if (host.destroyed) return false;
    const candidates = host.paragraphs.flatMap(p => {
      const state = host.ownedState(p);
      return state !== void 0 && state.scan.floatIntrusion !== null && contentWidthOf(p) !== "not rendered" ? [{
        p,
        state
      }] : [];
    });
    let changed = false;
    for (const _ref31 of candidates) {
      const p = _ref31.p;
      const state = _ref31.state;
      host.queues.drop(p);
      if (restoreManagedOutput(p, state)) changed = true;
    }
    for (const _ref32 of candidates) {
      const p = _ref32.p;
      const state = _ref32.state;
      const next = floatIntrusionOf(p, state.scan.runs.map(run => run.text).join(""), state.scan.floatIntrusion ?? void 0);
      if (next === null) {
        declineRestored(p, "could not remeasure paragraph float after font change");
        continue;
      }
      if (!floatGeometryEquals(next, state.scan.floatIntrusion)) changed = true;
      state.scan.floatIntrusion = next;
    }
    return changed;
  };
  const declineRestored = (p, reason) => {
    states.delete(p);
    rebind(p);
    host.record.bailed.add(p);
    host.emitSkip(p, reason);
    host.emitRelayout(p);
  };
  const rebind = function (p, state) {
    if (state === void 0) {
      state = host.ownedState(p);
    }
    const prior = observedFloat.get(p);
    const intrusion = state?.scan.floatIntrusion;
    const next = intrusion?.kind === "element" ? state?.renderedFloat ?? intrusion.source : void 0;
    if (prior === next) return;
    if (prior !== void 0) {
      floatObserver?.unobserve(prior);
      observedFloat.delete(p);
    }
    if (next !== void 0) {
      observedFloat.set(p, next);
      floatParagraph.set(next, p);
      floatObserver?.observe(next);
    }
  };
  const attachObserver = () => {
    if (typeof ResizeObserver === "undefined") return;
    floatObserver = new ResizeObserver(onFloatResize);
    for (const source of observedFloat.values()) floatObserver.observe(source);
  };
  const onFloatResize = entries => {
    let queued = false;
    for (const entry of entries) {
      const p = floatParagraph.get(entry.target);
      if (p === void 0 || observedFloat.get(p) !== entry.target) continue;
      const state = host.ownedState(p);
      const intrusion = state?.scan.floatIntrusion;
      if (state === void 0 || intrusion?.kind !== "element") {
        floatObserver?.unobserve(entry.target);
        observedFloat.delete(p);
        continue;
      }
      const verdict = refreshElementFloat(p, state, intrusion, entry.target, false);
      if (verdict === "unfloated") {
        declineUnfloated(p);
        continue;
      }
      if (verdict === "unmeasurable") {
        const box = entry.contentBoxSize?.[0];
        const painted = box !== void 0 ? box.inlineSize > 0 || box.blockSize > 0 : entry.contentRect.width > 0 || entry.contentRect.height > 0;
        if (!painted) continue;
        host.queues.drop(p);
        const changed = host.bailToNative(p, "could not remeasure leading floated element after resize");
        rebind(p);
        if (changed) host.emitRelayout(p);
        continue;
      }
      if (verdict !== "changed") continue;
      host.queues.pendingFloatRelayout.add(p);
      queued = true;
    }
    if (queued) host.drain.restartPendingOrder();
  };
  const disconnect = () => {
    floatObserver?.disconnect();
    floatObserver = null;
    observedFloat.clear();
  };
  return {
    refreshFloatInlineSize,
    verifyElementFloats,
    refreshIntrusions,
    refreshNativeIntrusions,
    rebind,
    attachObserver,
    disconnect
  };
}

// src/dom/run-edges.ts
var NO_EDGES = {};
function resolveRunEdges(scan) {
  const runs = scan.runs;
  const starts = runs.map(ownStart);
  const ends = runs.map(ownEnd);
  const gathered = [];
  for (const side of ["start", "end"]) {
    gathered.length = 0;
    let advance = 0;
    let painted = false;
    let generated = false;
    let present = false;
    let owner;
    const out = side === "start" ? starts : ends;
    for (let k = 0; k < runs.length; k++) {
      const i = side === "start" ? k : runs.length - 1 - k;
      const run = runs[i];
      const pad = side === "start" ? run.padStartPx : run.padEndPx;
      const hang = side === "start" ? run.boxStartProtrusionPx : run.boxEndProtrusionPx;
      const content = side === "start" ? run.generatedStart : run.generatedEnd;
      present || (present = pad !== void 0 || hang !== void 0 || content !== void 0);
      advance += pad ?? 0;
      painted || (painted = hang !== void 0);
      generated || (generated = content !== void 0);
      for (const value of content ?? []) {
        advance += measureWidth(value.text, scan.specs[value.spec]) + value.insetPx;
      }
      if (owner === void 0) owner = run.padEndOwner;
      if (run.atomic === void 0 && !textMakesBox(run.text)) {
        gathered.push(i);
        continue;
      }
      if (present && (generated || painted)) {
        const edge = {
          advancePx: advance,
          protrusionPx: painted && !generated ? advance : 0
        };
        if (generated) edge.generated = true;
        if (side === "start") {
          if (run.boxStartProtrusionOwner !== void 0) {
            edge.marginOwner = run.boxStartProtrusionOwner;
          }
        } else {
          const marginOwner = run.boxEndProtrusionOwner ?? owner;
          if (marginOwner !== void 0) edge.marginOwner = marginOwner;
          if (owner !== void 0) edge.paintOwner = owner;
        }
        out[i] = edge;
        for (const j of gathered) out[j] = void 0;
      }
      gathered.length = 0;
      advance = 0;
      painted = generated = present = false;
      owner = void 0;
    }
  }
  return runs.map((_, i) => {
    const start = starts[i];
    const end = ends[i];
    if (start === void 0 && end === void 0) return NO_EDGES;
    const edges = {};
    if (start !== void 0) edges.start = start;
    if (end !== void 0) edges.end = end;
    return edges;
  });
}
function ownStart(run) {
  if (run.padStartPx === void 0) return void 0;
  const edge = {
    advancePx: run.padStartPx
  };
  if (run.boxStartProtrusionOwner !== void 0) edge.marginOwner = run.boxStartProtrusionOwner;
  return edge;
}
function ownEnd(run) {
  const pad = run.padEndPx;
  const hang = run.boxEndProtrusionPx;
  if (pad === void 0 && hang === void 0) return void 0;
  const edge = {};
  if (pad !== void 0) edge.advancePx = pad;
  if (hang !== void 0) edge.protrusionPx = Math.max(hang, pad ?? 0);
  if (run.boxEndProtrusionOwner !== void 0) edge.marginOwner = run.boxEndProtrusionOwner;
  if (run.padEndOwner !== void 0) edge.paintOwner = run.padEndOwner;
  return edge;
}

// src/dom/protrusion-tables.ts
var composedBySettings = /* @__PURE__ */new WeakMap();
function clearComposedProtrusionCache() {
  composedBySettings = /* @__PURE__ */new WeakMap();
}
var unmeasured;
function unmeasuredProtrusion() {
  if (unmeasured !== void 0) return unmeasured;
  const considered = new Set(opticalCandidates);
  unmeasured = Object.fromEntries(Object.entries(latinProtrusion).filter(_ref33 => {
    let ch = _ref33[0];
    return !considered.has(ch);
  }));
  return unmeasured;
}
function composedForFamily(spec, settings) {
  if (settings === void 0 || !settings.enabled) return null;
  let composedCache = composedBySettings.get(settings);
  if (composedCache === void 0) {
    composedCache = /* @__PURE__ */new Map();
    composedBySettings.set(settings, composedCache);
  }
  const family = spec.family;
  const key = opticalFontKey(spec);
  const hit = composedCache.get(key);
  if (hit !== void 0) return hit;
  let base = {};
  if (settings.model) {
    const measured = settings.measured && spec.direction !== "rtl" ? opticalProtrusion(spec) : void 0;
    base = measured !== void 0 ? {
      ...unmeasuredProtrusion(),
      ...measured
    } : {
      ...latinProtrusion,
      ...fontProtrusion(family)
    };
  }
  const composed = composeProtrusion(base, settings.user, settings.hang, settings.characters);
  const tables = {
    rest: composed.rest,
    first: composed.first !== composed.rest ? composed.first : void 0,
    credit: composed.credit
  };
  composedCache.set(key, tables);
  return tables;
}

// src/dom/run-metrics.ts
function spaceWidthIn(spec, context2) {
  return separatorWidthIn(spec, context2, " ");
}
function separatorWidthIn(spec, context2, separator) {
  let text;
  const runText = () => text ?? (text = context2());
  if (spec.direction === "rtl") {
    const probe = /\p{Script=Arabic}/u.test(runText()) ? "\u0644" : /\p{Script=Hebrew}/u.test(runText()) ? "\u05D0" : null;
    if (probe !== null) {
      return measureWidth(`${probe}${separator}${probe}`, spec) - 2 * measureWidth(probe, spec);
    }
  }
  if (requiresDomMeasurement(spec) && spec.variantPosition === "normal") {
    const letter = /\p{L}/u.exec(runText())?.[0] ?? "n";
    return measureWidth(`${letter}${separator}${letter}`, spec) - 2 * measureWidth(letter, spec);
  }
  return measureWidth(separator, spec);
}
function measureFor(specByKey) {
  return {
    width: (text, run) => measureWidth(text, specByKey.get(run.fontKey)),
    charAdvance: (ch, run) => measureWidth(ch, specByKey.get(run.fontKey)),
    inkBearings: (ch, run) => measureInkBearings(ch, specByKey.get(run.fontKey))
  };
}
function runTexts(scan, edges) {
  return scan.runs.map((r, i) => {
    const _edges$i = edges[i],
      start = _edges$i.start,
      end = _edges$i.end;
    return {
      text: r.text,
      run: i,
      flowExclusion: r.flowExclusion,
      // A RunEdge is an InlineEdge; the core reads only those fields.
      startEdge: start,
      endEdge: end,
      atomicKey: r.atomicKey,
      // The core needs the object's advance and nothing else about it; its
      // element and styling stay on the scan, where the writer reads them.
      atomic: r.atomic === void 0 ? void 0 : {
        widthPx: r.atomic.widthPx,
        boxless: !r.atomic.inFlow
      }
    };
  });
}
function buildRunMetrics(scan, expansion, spacing, protrusion) {
  const baseSpec = scan.specs[scan.baseSpec];
  const baseSpaceWidth = spaceWidthIn(baseSpec, () => scan.runs.map(r => r.text).join(" "));
  const pull = spacing.pull ?? 0.7;
  const samplePcts = [];
  if (expansion !== false && expansion.step > 0) {
    const stepPct = 100 * expansion.step;
    for (let q = stepPct; q <= 100 * expansion.max + 1e-9; q += stepPct) {
      samplePcts.push(Math.round((100 + q) * 1e3) / 1e3);
    }
    for (let q = stepPct; q <= 100 * expansion.shrink + 1e-9; q += stepPct) {
      samplePcts.push(Math.round((100 - q) * 1e3) / 1e3);
    }
  }
  return scan.runs.map(run => {
    const spec = scan.specs[run.spec];
    const perFontTables = composedForFamily(spec, protrusion);
    const perFont = perFontTables?.rest;
    const perFontFirst = perFontTables?.first;
    const perFontCredit = perFontTables?.credit;
    const naturalSpace = spaceWidthIn(spec, () => run.text);
    if (requiresDomMeasurement(spec)) separatorWidthIn(spec, () => run.text, "\xA0");
    const spaceWidth = naturalSpace > baseSpaceWidth ? naturalSpace + (baseSpaceWidth - naturalSpace) * pull : naturalSpace;
    const flexWidth = naturalSpace + (Math.min(naturalSpace, baseSpaceWidth) - naturalSpace) * pull;
    const calibration = expansion === false ? NO_EXPANSION : calibrateStretch(spec, 100 + 100 * expansion.max, 100 - 100 * expansion.shrink, samplePcts, run.text);
    return {
      fontKey: spec.key,
      space: {
        width: spaceWidth,
        stretch: flexWidth * spacing.stretch,
        shrink: flexWidth * spacing.shrink
      },
      hyphenWidth: measureWidth("-", spec),
      ratioAtMax: calibration.ratioAtMax,
      ratioAtMin: calibration.ratioAtMin,
      expansionRatios: calibration.ratios,
      // RTL paragraphs never hyphenate: Arabic cursive joining makes the
      // prefix-incremental fragment measurement in buildItems invalid
      // (splitting changes the glyphs on both sides of the cut), and
      // Hebrew convention breaks without hyphens if at all. noHyphens
      // also strips soft hyphens and keeps the hyphenate callback from
      // ever being called for these runs.
      noHyphens: spec.hyphens === "none" || scan.direction === "rtl",
      // not in RTL, for the reason above: a cut changes the glyphs at both of its sides
      breaksInsideWords: scan.breaksLongWords && !scan.breaksEveryWord && scan.direction !== "rtl",
      // Word spaces between different font FAMILIES lose their shrink
      // (BuildOptions.boundaryShrink): chips and pills live at those
      // boundaries. Style/weight/size changes within a family (<em>,
      // <strong>) are not boundaries.
      familyKey: spec.family,
      // Monospace cells carry huge side bearings; advance-relative protrusion
      // codes would hang the ink visibly past the margin — but only when the
      // mono run sits INSIDE another font's prose (inline code), where the
      // hang reads as overflow against the base font's margin rhythm. A
      // paragraph set in a mono font owns its margin: it protrudes like any
      // other font (full cells hang under a hanging-punctuation mode — the
      // typewriter-tradition grid behavior). That includes its own <em> and
      // <strong>, so the test is the family, not the whole font spec.
      protrudeInkOnly: spec.family !== baseSpec.family && isMonospace(spec),
      // Glyph identity for protrusion lookups only; every width this run
      // carries was already measured with the property applied.
      textTransform: spec.textTransform === "uppercase" || spec.textTransform === "lowercase" ? spec.textTransform : void 0,
      textTransformLang: spec.lang ?? void 0,
      protrusion: perFont,
      protrusionFirst: perFontFirst,
      protrusionCredit: perFontCredit
    };
  });
}

// src/dom/metrics.ts
function createMetricsPass(host) {
  const record = host.record;
  const buildParts = (scan, runsMetrics, runEdges, specByKey) => {
    const buildOpts = host.layout.buildOpts;
    const opts = scan.direction === "rtl" ? {
      ...buildOpts,
      tracking: false
    } : buildOpts;
    const texts = runTexts(scan, runEdges);
    const measure2 = measureFor(specByKey);
    const parts = [];
    let startRun = 0;
    const append = (endRun, breakAfter) => {
      const para = buildItems(texts.slice(startRun, endRun), runsMetrics, opts, measure2);
      if (parts.length > 0) {
        for (const item of para.items) {
          if (item.type === ItemType.Box) item.lpFirst = item.lp;
        }
      }
      parts.push({
        para,
        breakAfter
      });
      startRun = endRun;
    };
    for (const hardBreak of scan.hardBreaks) {
      append(hardBreak.afterRun, hardBreak);
    }
    append(texts.length, null);
    return parts;
  };
  const domTextsByScan = /* @__PURE__ */new WeakMap();
  const rebuildMetrics = state => {
    const _host$layout = host.layout,
      expansion = _host$layout.expansion,
      spacing = _host$layout.spacing,
      protrusionCtx = _host$layout.protrusionCtx;
    const build = () => {
      const runsMetrics = buildRunMetrics(state.scan, expansion, spacing, protrusionCtx);
      const runEdges = resolveRunEdges(state.scan);
      return {
        runsMetrics,
        runEdges,
        parts: buildParts(state.scan, runsMetrics, runEdges, state.specByKey)
      };
    };
    let built;
    if (state.scan.specs.some(requiresDomMeasurement)) {
      const _measureExactly = measureExactly(build),
        result = _measureExactly.result,
        texts = _measureExactly.texts;
      domTextsByScan.set(state.scan, texts);
      built = result;
    } else built = build();
    state.runsMetrics = built.runsMetrics;
    state.runEdges = built.runEdges;
    state.parts = built.parts;
  };
  const warmDomWidths = entries => {
    const _host$layout2 = host.layout,
      expansion = _host$layout2.expansion,
      spacing = _host$layout2.spacing,
      protrusionCtx = _host$layout2.protrusionCtx;
    collectDomMeasurements(() => {
      for (const _ref34 of entries) {
        const scan = _ref34.scan;
        const specByKey = _ref34.specByKey;
        if (!scan.specs.some(requiresDomMeasurement)) continue;
        const known = domTextsByScan.get(scan);
        if (known !== void 0) {
          queueDomTexts(known);
          continue;
        }
        try {
          buildParts(scan, buildRunMetrics(scan, expansion, spacing, protrusionCtx), resolveRunEdges(scan), specByKey);
        } catch {}
      }
    });
  };
  const domWidthEntriesFor = scannable => scannable.flatMap(p => {
    const scan = record.scanned.get(p);
    return scan === void 0 || !scan.specs.some(requiresDomMeasurement) ? [] : [{
      scan,
      specByKey: new Map(scan.specs.map(spec => [spec.key, spec]))
    }];
  });
  const prepare = p => {
    if (states.has(p)) {
      record.scanned.delete(p);
      return true;
    }
    const scan = record.scanned.get(p);
    if (scan === void 0) return false;
    record.scanned.delete(p);
    try {
      const specByKey = /* @__PURE__ */new Map();
      for (const spec of scan.specs) specByKey.set(spec.key, spec);
      const state = {
        owner: host.owner,
        original: document.createDocumentFragment(),
        originalStyleAttr: record.carriedStyleAttr.has(p) ? record.carriedStyleAttr.get(p) ?? null : p.getAttribute("style"),
        originalDeclarations: declarationSet(p.style),
        scan,
        runsMetrics: [],
        runEdges: [],
        specByKey,
        parts: [],
        width: scan.contentWidth,
        lastPatch: "",
        partBreaks: [],
        keptLineEnds: record.keptLineEnds.get(p) ?? null,
        enhanced: false,
        renderedFloat: null,
        nativeIndent: null,
        masked: []
      };
      rebuildMetrics(state);
      states.set(p, state);
    } catch (error) {
      record.bailed.add(p);
      host.emitSkip(p, `threw while measuring: ${describeError(error)}`);
      return false;
    }
    return true;
  };
  return {
    domWidthEntriesFor,
    prepare,
    rebuildMetrics,
    warmDomWidths
  };
}

// src/dom/line-end.ts
function shedCapacity(advance) {
  return Math.max(0, advance - Math.max(0.5, advance * 0.1));
}
function terminalClusterAdvance(segment, endBox, scan) {
  if (endBox === void 0) return 0;
  const _terminalSplit2 = terminalSplit(segment.text),
    terminal = _terminalSplit2.terminal;
  if (terminal === void 0 || terminal === " ") return 0;
  const spec = scan.specs[scan.runs[endBox.run].spec];
  return Math.max(0, measureWidth(terminal, spec) *
  // A condensed line renders narrower than the spec measures.
  Math.min(1, segment.fontStretchPct / 100) + segment.resolvedLetterSpacingPx);
}
var KERN_EPSILON = 0.01;
function terminalPairKern(segment, endBox, scan) {
  if (endBox === void 0) return void 0;
  if (segment.cjk === true) return void 0;
  const spec = scan.specs[scan.runs[endBox.run].spec];
  if (spec.textTransform !== "none") return void 0;
  const _terminalSplit3 = terminalSplit(segment.text),
    prev = _terminalSplit3.prev,
    terminal = _terminalSplit3.terminal;
  if (prev === void 0 || terminal === void 0) return void 0;
  const kern = measureWidth(prev + terminal, spec) - measureWidth(prev, spec) - measureWidth(terminal, spec);
  return Math.abs(kern) > KERN_EPSILON ? kern : void 0;
}
function hasObjectJunction(segments, first) {
  for (let i = first; i < segments.length; i++) {
    if (segments[i].atomic?.box.inFlow === true) return true;
  }
  return false;
}
function tightenLine(segments, first, px2) {
  if (px2 <= 1e-3) return 0;
  const countAt = index => Math.max(0, segments[index].adjustableSpaceCount - (index === first ? segments[index].edgeTrim.lead : 0));
  let remaining = px2;
  const spaces = segments.slice(first).reduce((sum, _segment, offset) => sum + countAt(first + offset), 0);
  const delta = spaces > 0 ? remaining / spaces : 0;
  for (let i = first; i < segments.length; i++) {
    const segment = segments[i];
    const count = countAt(i);
    if (count === 0) continue;
    const next = Math.max(segment.minimumWordSpacingPx, segment.wordSpacingPx - delta);
    remaining -= (segment.wordSpacingPx - next) * count;
    segment.wordSpacingPx = next;
  }
  if (remaining <= 1e-3) return px2;
  const charCounts = segments.slice(first).map(segment => segment.allowLetterCorrection ? Array.from(segment.text).filter(char => char.trim()).length : 0);
  const chars = charCounts.reduce((sum, count) => sum + count, 0);
  if (chars === 0) return px2 - remaining;
  const tracking = remaining / chars;
  for (let i = first; i < segments.length; i++) {
    const segment = segments[i];
    if (charCounts[i - first] === 0) continue;
    segment.resolvedLetterSpacingPx -= tracking;
    segment.letterSpacingPx = segment.resolvedLetterSpacingPx;
    if (countAt(i) > 0) {
      segment.wordSpacingPx += tracking;
      segment.minimumWordSpacingPx += tracking;
    }
  }
  return px2;
}
function closingBox(para, line) {
  for (let i = line.end - 1; i >= line.start; i--) {
    const candidate = para.items[i];
    if (candidate.type === ItemType.Box) return candidate;
  }
  return void 0;
}
function finishLine(paragraph, built) {
  const scan = paragraph.scan,
    segments = paragraph.segments;
  if (segments.length === built.firstSegment) return;
  const last = segments[segments.length - 1];
  const line = built.line;
  last.weldEnd = false;
  if (last.atomic !== void 0) last.atomic.weldEnd = false;
  const endBox = closingBox(paragraph.para, line);
  const shed = built.besideFloat ? shedBesideFloat(paragraph, built, last, endBox) : NOTHING_SHED;
  if (!built.raggedEnding && hasObjectJunction(segments, built.firstSegment)) {
    const slack = tightenLine(segments, built.firstSegment, WRAP_SAFETY_PAD_PX);
    if (slack > 1e-3) last.objectTightenPx = slack;
  }
  if (hangCarrierShed(last) > 0) {
    const kern = terminalPairKern(last, endBox, scan);
    if (kern !== void 0) last.terminalKernPx = kern;
  }
  last.marginEndPx = -(line.rightHang - shed.unshed - shed.endHang - shed.hyphenHang + line.overflowPx + WRAP_SAFETY_PAD_PX);
  last.rightHangPx = line.rightHang - shed.unshed;
  last.overflowPx = line.overflowPx;
  if (endBox?.type === ItemType.Box && endBox.paintedEnd === true) {
    last.marginEndOwner = paragraph.runEdges[endBox.run]?.end?.marginOwner;
  }
}
var NOTHING_SHED = {
  endHang: 0,
  unshed: 0,
  hyphenHang: 0
};
function shedBesideFloat(paragraph, built, last, endBox) {
  const shed = {
    endHang: 0,
    unshed: 0,
    hyphenHang: 0,
    padCapacity: 0
  };
  shedEndHang(shed, paragraph, built, last, endBox);
  shedHyphenHang(shed, paragraph.scan, built.line, last, endBox);
  shedSafetyPad(shed, paragraph, built, last, endBox);
  return shed;
}
function shedEndHang(shed, paragraph, built, last, endBox) {
  const segments = paragraph.segments;
  const line = built.line;
  if (last.atomic !== void 0 && last.atomic.box.inFlow !== true && !line.hyphenated && endBox?.paintedEnd !== true && line.rightHang > 0) {
    shed.unshed = line.rightHang;
    return;
  }
  const requestedHang = !line.hyphenated && endBox?.paintedEnd !== true && line.rightHang > 0 && endWithoutCollapsibleSpaces(last.text) > 0 ? line.rightHang : 0;
  if (requestedHang > 0) {
    if (built.fixedSegmentWidth.has(segments.length - 1)) {
      let remaining = requestedHang;
      for (let index = segments.length - 1; remaining > 1e-3 && built.fixedSegmentWidth.has(index); index--) {
        const hung = segments[index];
        const width = built.fixedSegmentWidth.get(index);
        const share = Math.min(remaining, width);
        hung.physicalEndHangPx = share;
        remaining -= share;
        if (index === segments.length - 1) shed.padCapacity = width - share;
        if (leadingCollapsibleSpaces(hung.text) === hung.text.length) {
          hung.edgeTrim = {
            ...hung.edgeTrim,
            modelPx: Math.max(0, hung.edgeTrim.modelPx - share)
          };
        }
      }
      shed.unshed = remaining;
    } else {
      const capacity = shedCapacity(terminalClusterAdvance(last, endBox, paragraph.scan));
      const share = Math.min(requestedHang, capacity);
      if (share > 0) last.physicalEndHangPx = share;
      shed.unshed = requestedHang - share;
      shed.padCapacity = capacity - share;
    }
  } else if (!line.hyphenated && endBox?.paintedEnd !== true) {
    shed.padCapacity = shedCapacity(terminalClusterAdvance(last, endBox, paragraph.scan));
  }
  shed.endHang = requestedHang - shed.unshed;
}
function shedHyphenHang(shed, scan, line, last, endBox) {
  const hyphenEndHang = line.hyphenated && line.rightHang > 0 && endBox !== void 0 ? line.rightHang : 0;
  if (hyphenEndHang > 0) {
    last.hyphenEndHangPx = hyphenEndHang;
    const endSpec = scan.specs[scan.runs[endBox.run].spec];
    last.hyphenLetterSpacingPx = endSpec.letterSpacingPx - hyphenEndHang;
  }
  shed.hyphenHang = hyphenEndHang;
}
function shedSafetyPad(shed, paragraph, built, last, endBox) {
  const scan = paragraph.scan;
  const line = built.line;
  const endSpec = endBox === void 0 ? void 0 : scan.specs[scan.runs[endBox.run].spec];
  const capacity = line.hyphenated && endBox !== void 0 && endSpec !== void 0 ? shedCapacity(paragraph.runsMetrics[endBox.run].hyphenWidth + endSpec.letterSpacingPx) - shed.hyphenHang : shed.padCapacity;
  const pad = Math.max(0, Math.min(WRAP_SAFETY_PAD_PX, capacity));
  if (pad > 1e-3) {
    last.physicalPadPx = pad;
    if (line.hyphenated && endSpec !== void 0) {
      last.hyphenLetterSpacingPx = (last.hyphenLetterSpacingPx ?? endSpec.letterSpacingPx) - pad;
    }
  }
  tightenLine(paragraph.segments, built.firstSegment, built.floorOverflowPx + shed.unshed + (WRAP_SAFETY_PAD_PX - pad));
}

// src/dom/segments.ts
var AUTHOR_NO_BREAK_SPACE = /[\u00A0\u202F]/;
var DASH_JUNCTION = /[\u002D\u2010-\u2015]/;
var BREAKS_AFTER = /[\u2024-\u2026?\u201D\u203C\u203D\u2047-\u2049\u061B\u061F\u06D4]/;
var BREAKS_BEFORE = /[([{\u00A1\u00BF\u201C\u2018\u201E\u201A\u2020\u2021\u00A7\u00B6]/;
var BREAKS_BEFORE_A_LETTER = /[\u00B4\u1FFD\u02C8\u02CC]/;
var LETTER_DIGIT_OR_SPACE = /[\p{L}\p{N}\s]/u;
var SPACE = /\s/;
function isBreakableJunction(last, first) {
  return DASH_JUNCTION.test(last + first) || BREAKS_AFTER.test(last) || BREAKS_BEFORE_A_LETTER.test(first) && last !== "" && !SPACE.test(last) || BREAKS_BEFORE.test(first) && last !== "" && !LETTER_DIGIT_OR_SPACE.test(last);
}
var LIGA_EXPLICITLY_OFF = /["']liga["']\s*(?:0|off)\b/i;
var CLIG_EXPLICITLY_OFF = /["']clig["']\s*(?:0|off)\b/i;
function trackingFeatureSettings(spec, active) {
  if (!active || spec.letterSpacingPx !== 0) return void 0;
  if (spec.ligatures === "none" || /\bno-common-ligatures\b/.test(spec.ligatures)) {
    return void 0;
  }
  const settings = spec.featureSettings === "normal" ? [] : [spec.featureSettings];
  if (!LIGA_EXPLICITLY_OFF.test(spec.featureSettings)) settings.push('"liga" 1');
  if (!CLIG_EXPLICITLY_OFF.test(spec.featureSettings)) settings.push('"clig" 1');
  return settings.length > 0 ? settings.join(", ") : void 0;
}
var HYPHEN_JOINT = {
  joint: "hyphen",
  void: false
};
var SPACE_JOINT = {
  joint: "space",
  void: false
};
var VOID_SPACE_JOINT = {
  joint: "space",
  void: true
};
var WBR_JOINT = {
  joint: "wbr",
  void: false
};
var RUN_TOGETHER_SLACK_PX = 4 * WRAP_SAFETY_PAD_PX;
function setWidth(para, line) {
  if (line.glueRatio < 0) return line.width;
  const items = para.items,
    cumW = para.cumW,
    cumY = para.cumY,
    cumTrackY = para.cumTrackY;
  const brk = items[line.end];
  const hyphen = line.hyphenated && brk?.type === ItemType.Penalty ? brk.width : 0;
  const track = cumTrackY[line.end] - cumTrackY[line.start];
  const hangStretch = breakEndBox(para, line.end)?.hangStretch ?? 0;
  const glue = cumY[line.end] - hangStretch - cumY[line.start] - track;
  return cumW[line.end] - cumW[line.start] + hyphen - line.leftHang - line.rightHang + (
  // a line with no glue keeps its natural width, however large the ratio that would have filled it
  glue > 0.01 ? line.glueRatio * glue : 0) + line.trackRatio * track;
}
function runsTogether(para, line, next) {
  const brk = para.items[line.end];
  const space = brk?.type === ItemType.Glue ? brk.width : 0;
  const unused = line.width - setWidth(para, line) - space;
  if (unused + RUN_TOGETHER_SLACK_PX <= 0) return false;
  if (setWidth(para, next) <= unused + RUN_TOGETHER_SLACK_PX) return true;
  return leadingRunWidth(para, next) <= unused;
}
function leadingRunWidth(para, line) {
  const items = para.items,
    cumW = para.cumW;
  let run;
  let lastOfRun = line.start;
  for (let at = line.start; at < line.end; at++) {
    const item = items[at];
    if (item.type !== ItemType.Box || item.width === 0) continue;
    if (run === void 0) run = item.run;else if (item.run !== run) return cumW[lastOfRun + 1] - cumW[line.start] - line.leftHang;
    lastOfRun = at;
  }
  return Infinity;
}
function jointAfterLine(para, line) {
  const brk = para.items[line.end];
  if (line.hyphenated) return HYPHEN_JOINT;
  if (brk !== void 0 && brk.type === ItemType.Glue) return SPACE_JOINT;
  if (brk !== void 0 && brk.type === ItemType.Penalty && brk.width === 0 && !brk.flagged) {
    if (brk.atomic === true) return VOID_SPACE_JOINT;
    return brk.cjk === true || brk.fixedSpace === true || brk.zeroWidthSpace === true ? WBR_JOINT : SPACE_JOINT;
  }
  return WBR_JOINT;
}
function allowsLetterCorrection(scan, para, line) {
  if (scan.direction === "rtl") return false;
  for (let i = line.start; i < line.end; i++) {
    const item = para.items[i];
    if (item.type === ItemType.Box && (item.trackStretch > 0 || item.trackShrink > 0)) {
      return true;
    }
  }
  return false;
}
function trailingHangGlue(para, line) {
  const lineEndBox = breakEndBox(para, line.end);
  if (lineEndBox === void 0 || !(lineEndBox.hangStretch > 0 || lineEndBox.hangShrink > 0)) {
    return -1;
  }
  let i = line.end - 1;
  let candidate = para.items[i];
  while (i >= line.start && candidate?.type === ItemType.Box && candidate.otherSpace === true) {
    i--;
    candidate = para.items[i];
  }
  return i >= line.start && candidate?.type === ItemType.Glue && candidate.fixedSpaceInitial === true ? i : -1;
}
function resetSegment(pending) {
  pending.text = "";
  pending.run = -1;
  pending.trackY = 0;
  pending.trackZ = 0;
  pending.cjkY = 0;
  pending.cjkZ = 0;
  pending.hasCJK = false;
  pending.boxChars = 0;
  pending.adjustableSpaceCount = 0;
  pending.fixedSpaceBox = false;
  pending.weldFixedSeparator = false;
  pending.leadingSyntheticNbsp = false;
  pending.flowExclusion = void 0;
  pending.rigidFlex = null;
}
function buildRenderSegments(scan, runsMetrics, runEdges, para, lines, lineOffset) {
  if (lineOffset === void 0) {
    lineOffset = 0;
  }
  const ctx = {
    scan,
    runsMetrics,
    runEdges,
    para,
    segments: [],
    decorStartSeen: /* @__PURE__ */new Set(),
    lastSegForRun: /* @__PURE__ */new Map(),
    floatStyleEmitted: false,
    nbspExcessByKey: /* @__PURE__ */new Map()
  };
  const pending = {
    text: "",
    run: -1,
    trackY: 0,
    trackZ: 0,
    cjkY: 0,
    cjkZ: 0,
    hasCJK: false,
    boxChars: 0,
    adjustableSpaceCount: 0,
    fixedSpaceBox: false,
    weldFixedSeparator: false,
    leadingSyntheticNbsp: false,
    flowExclusion: void 0,
    rigidFlex: null
  };
  const floatLines = scan.floatIntrusion?.lines ?? 0;
  let opening;
  let openingBesideFloat = false;
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    const besideFloat = lineOffset + lineIndex < floatLines;
    const joint = opening?.joint ?? "none";
    const lc = {
      line,
      besideFloat,
      firstSegment: ctx.segments.length,
      raggedEnding: lineIndex === lines.length - 1 && line.glueRatio === 0,
      floorOverflowPx: 0,
      fixedSegmentWidth: /* @__PURE__ */new Map(),
      letterCorrectionAllowed: allowsLetterCorrection(scan, para, line),
      joint,
      jointFlat: joint === "space" && openingBesideFloat,
      // a forced break would also take the author's centred or end-aligned text-align-last
      jointBreak: scan.forcedBreakAtStart && lineIndex > 0 && runsTogether(para, lines[lineIndex - 1], line),
      jointVoid: opening?.void ?? false,
      first: true,
      fixedBoundary: void 0,
      afterObject: false
    };
    resetSegment(pending);
    placeLineItems(ctx, lc, pending);
    finishLine(ctx, lc);
    opening = jointAfterLine(para, line);
    openingBesideFloat = besideFloat;
  }
  attachClosingDecorations(ctx);
  return ctx.segments;
}
function placeLineItems(ctx, lc, pending) {
  const items = ctx.para.items;
  const line = lc.line;
  const hangGlue = trailingHangGlue(ctx.para, line);
  for (let i = line.start; i < line.end; i++) {
    const it = items[i];
    if (it.type === ItemType.Box) {
      if (it.atomic === true) placeObject(ctx, lc, pending, it);else placeBox(ctx, lc, pending, it);
    } else if (it.type === ItemType.Glue) {
      lc.fixedBoundary = void 0;
      if (i === hangGlue) placeHangingGlue(ctx, lc, pending, it);else placeGlue(ctx, lc, pending, it);
    }
  }
  flushSegment(ctx, lc, pending);
}
function placeObject(ctx, lc, pending, it) {
  flushSegment(ctx, lc, pending);
  lc.fixedBoundary = void 0;
  const line = lc.line;
  const srcRun = ctx.scan.runs[it.run];
  const decorPx = openingDecor(ctx, it.run);
  ctx.segments.push({
    text: "",
    atomic: {
      box: srcRun.atomic,
      // A weld at the line's own edge would forbid the break the joint
      // there depends on. The trailing one is withdrawn by finishLine,
      // once the line's last segment is known.
      weldStart: !lc.first,
      weldEnd: true
    },
    ancestors: srcRun.ancestors,
    wordSpacingPx: 0,
    adjustableSpaceCount: 0,
    spaceGlyphPx: 0,
    minimumWordSpacingPx: 0,
    // Nothing about an object is spacing, so no correction may be
    // distributed onto it; the line's text carries the whole
    // adjustment. Its own measured rect still enters the line extent,
    // which is what makes a drifted object width self-correcting.
    allowLetterCorrection: false,
    letterSpacingPx: null,
    resolvedLetterSpacingPx: 0,
    fontStretchPct: 100,
    // An object protrudes nothing of its own, but a painted inline
    // opening on it still hangs its decoration into the margin.
    marginStartPx: lc.first ? -line.leftHang : 0,
    marginStartOwner: lc.first && line.leftHang > 0 ? ctx.runEdges[it.run].start?.marginOwner : void 0,
    marginEndPx: 0,
    // the line's last segment is patched by finishLine
    edgeTrim: {
      lead: 0,
      trail: 0,
      modelPx: 0
    },
    decorPx,
    joint: lc.joint,
    jointFlat: lc.jointFlat ? true : void 0,
    jointBreak: lc.jointBreak ? true : void 0,
    jointVoid: lc.jointVoid ? true : void 0,
    marginEndOwner: void 0
  });
  noteClosingDecor(ctx, it.run);
  consumeOpening(lc);
  lc.afterObject = true;
}
function placeBox(ctx, lc, pending, it) {
  lc.afterObject = false;
  const ownFixedSegment = it.otherSpace === true || AUTHOR_NO_BREAK_SPACE.test(it.text);
  const firstChar = it.text[0] ?? "";
  if (lc.fixedBoundary !== void 0) {
    if (lc.fixedBoundary.run !== it.run && isBreakableJunction(lc.fixedBoundary.lastChar, firstChar)) {
      pending.text = "\u2060";
    }
    lc.fixedBoundary = void 0;
  }
  if (ownFixedSegment && pending.run !== -1) {
    const protect = pending.run !== it.run && isBreakableJunction(pending.text.slice(-1), firstChar);
    flushSegment(ctx, lc, pending);
    if (protect) pending.text = "\u2060";
  }
  if (pending.run !== -1 && pending.run !== it.run) {
    const risky = isBreakableJunction(pending.text.slice(-1), firstChar);
    flushSegment(ctx, lc, pending);
    pending.text = risky ? "\u2060" : "";
  }
  pending.run = it.run;
  const textOffset = pending.text.length;
  pending.text += it.text;
  if (it.flowExclusion !== void 0) {
    const shifted = {
      start: textOffset + it.flowExclusion.start,
      end: textOffset + it.flowExclusion.end
    };
    if (pending.flowExclusion === void 0) pending.flowExclusion = shifted;else pending.flowExclusion.end = shifted.end;
  }
  pending.trackY += it.trackStretch;
  pending.trackZ += it.trackShrink;
  pending.boxChars += it.flowChars ?? Array.from(it.text).length;
  if (!pending.hasCJK && CJK_CHAR.test(it.text)) pending.hasCJK = true;
  if (ownFixedSegment) {
    const boundary = {
      lastChar: it.text.slice(-1),
      run: it.run
    };
    pending.fixedSpaceBox = true;
    pending.weldFixedSeparator = it.otherSpace === true;
    flushSegment(ctx, lc, pending);
    if (it.otherSpace === true) lc.fixedSegmentWidth.set(ctx.segments.length - 1, it.width);
    lc.fixedBoundary = boundary;
  }
}
function placeHangingGlue(ctx, lc, pending, it) {
  flushSegment(ctx, lc, pending);
  pending.run = it.run;
  pending.text = " ";
  pending.fixedSpaceBox = true;
  flushSegment(ctx, lc, pending);
  lc.fixedSegmentWidth.set(ctx.segments.length - 1, it.width);
}
function placeGlue(ctx, lc, pending, it) {
  if (it.cjk === true) {
    pending.cjkY += it.stretch;
    pending.cjkZ += it.shrink;
    return;
  }
  if (it.leading === true && lc.afterObject) return;
  const scan = ctx.scan;
  const glueSpec = scan.specs[scan.runs[it.run].spec];
  if (glueSpec.variantPosition !== "normal") {
    flushSegment(ctx, lc, pending);
    pending.run = it.run;
    pending.text = " ";
    pending.adjustableSpaceCount = 1;
    flushSegment(ctx, lc, pending);
    return;
  }
  if (it.rigid === true && lc.line.glueRatio < 0) {
    flushSegment(ctx, lc, pending);
    pending.run = it.run;
    pending.text = "\xA0";
    pending.adjustableSpaceCount = 1;
    pending.leadingSyntheticNbsp = true;
    pending.rigidFlex = {
      stretch: it.stretch,
      shrink: it.shrink
    };
    flushSegment(ctx, lc, pending);
    return;
  }
  if (!lc.afterObject && (pending.run === -1 || pending.run === it.run)) {
    pending.run = it.run;
    pending.text += " ";
    pending.adjustableSpaceCount++;
  } else {
    flushSegment(ctx, lc, pending);
    pending.run = it.run;
    pending.text = "\xA0";
    pending.adjustableSpaceCount = 1;
    pending.leadingSyntheticNbsp = true;
    lc.afterObject = false;
  }
}
function flushSegment(ctx, lc, pending) {
  const run = pending.run,
    text = pending.text;
  if (run < 0 || text.length === 0) return;
  const scan = ctx.scan,
    segments = ctx.segments;
  const line = lc.line,
    besideFloat = lc.besideFloat,
    letterCorrectionAllowed = lc.letterCorrectionAllowed;
  const flowExclusion = pending.flowExclusion,
    fixedSpaceBox = pending.fixedSpaceBox;
  const floatedPrefix = flowExclusion === void 0 ? void 0 : text.slice(0, flowExclusion.end);
  const flowText = flowExclusion === void 0 ? text : text.slice(flowExclusion.end);
  const ls = letterSpacingSpread(line, pending);
  const lead = leadingCollapsibleSpaces(flowText);
  const trail = lead < flowText.length ? trailingCollapsibleSpaces(flowText) : 0;
  const spec = scan.specs[scan.runs[run].spec];
  const table = ctx.runsMetrics[run].expansionRatios;
  const key = Math.round(line.fontStretch * 1e3) / 1e3;
  const ratio = table?.get(key) ?? 1;
  const wordSpacing = fixedSpaceBox ? spec.wordSpacingPx : lineWordSpacing(ctx, line, run, pending.rigidFlex ?? void 0);
  const spaceGlyphPx = spaceWidthIn(spec, () => scan.runs[run].text) * ratio;
  const spacePx = spaceGlyphPx + wordSpacing;
  const minimumWordSpacingPx = besideFloat && letterCorrectionAllowed ? Math.max(0, (spaceGlyphPx + spec.wordSpacingPx) * 4 / 5) - spaceGlyphPx - ls : Number.NEGATIVE_INFINITY;
  const renderedWordSpacingPx = fixedSpaceBox ? wordSpacing : Math.max(wordSpacing - ls, minimumWordSpacingPx);
  const unclampedWordSpacingPx = fixedSpaceBox ? wordSpacing : wordSpacing - ls;
  const correctionSpaceCount = Math.max(0, pending.adjustableSpaceCount - (segments.length === lc.firstSegment ? lead : 0));
  lc.floorOverflowPx += (renderedWordSpacingPx - unclampedWordSpacingPx) * correctionSpaceCount;
  const nbspExcessPx = pending.leadingSyntheticNbsp && flowText.charCodeAt(0) === 160 ? nbspExcess(ctx, spec, run) * ratio : 0;
  const srcRun = scan.runs[run];
  const decorPx = openingDecor(ctx, run);
  const generatedWeldStart = decorPx !== void 0 && ctx.runEdges[run].start?.generated === true;
  segments.push({
    text: flowText,
    floatedPrefix,
    floatedStyle: floatedPrefix !== void 0 && !ctx.floatStyleEmitted ? scan.floatIntrusion?.kind === "first-letter" ? scan.floatIntrusion.style : void 0 : void 0,
    floatedInnerStyle: floatedPrefix !== void 0 ? srcRun.floatInnerStyle : void 0,
    ancestors: srcRun.ancestors,
    wordSpacingPx: renderedWordSpacingPx,
    adjustableSpaceCount: pending.adjustableSpaceCount,
    // the measured space carries the author's own spacing, which the written spacing adds again
    spaceGlyphPx: pending.adjustableSpaceCount > 0 ? Math.max(0, spaceGlyphPx - (spec.letterSpacingPx + spec.wordSpacingPx) * ratio) : 0,
    minimumWordSpacingPx,
    allowLetterCorrection: !fixedSpaceBox,
    weldEnd: pending.weldFixedSeparator,
    generatedWeldStart: generatedWeldStart ? true : void 0,
    letterSpacingPx: ls !== 0 ? spec.letterSpacingPx + ls : null,
    resolvedLetterSpacingPx: spec.letterSpacingPx + ls,
    fontFeatureSettings: trackingFeatureSettings(spec, ls !== 0 || besideFloat && letterCorrectionAllowed),
    isolateShaping: spec.variantPosition !== "normal",
    fontStretchPct: line.fontStretch,
    marginStartPx: (lc.first ? -line.leftHang : 0) - nbspExcessPx,
    marginEndPx: 0,
    // the line's last segment is patched by finishLine
    edgeTrim: {
      lead,
      trail,
      modelPx: (lead + trail) * spacePx
    },
    transformChangesLength: transformedText(flowText, spec).length !== flowText.length,
    decorPx,
    cjk: pending.hasCJK,
    joint: lc.joint,
    jointFlat: lc.jointFlat ? true : void 0,
    jointBreak: lc.jointBreak ? true : void 0,
    jointVoid: lc.jointVoid ? true : void 0,
    marginStartOwner: lc.first && line.leftHang > 0 ? ctx.runEdges[run].start?.marginOwner : void 0,
    // Assigned only to the line's actual final segment, by finishLine.
    // Pointing multiple entries at one clone would make correction
    // measurement count the clone's single margin more than once.
    marginEndOwner: void 0
  });
  if (floatedPrefix !== void 0) ctx.floatStyleEmitted = true;
  noteClosingDecor(ctx, run);
  if (flowText.length > 0) consumeOpening(lc);
  resetSegment(pending);
}
function letterSpacingSpread(line, pending) {
  const trackFlex = line.trackRatio >= 0 ? pending.trackY : pending.trackZ;
  const cjkFlex = line.glueRatio >= 0 ? pending.cjkY : pending.cjkZ;
  const extraPx = (trackFlex > 0 ? line.trackRatio * trackFlex : 0) + (cjkFlex > 0 ? line.glueRatio * cjkFlex : 0);
  return pending.boxChars > 0 && extraPx !== 0 ? extraPx / pending.boxChars : 0;
}
function lineWordSpacing(ctx, line, runIndex, flexOf) {
  const scan = ctx.scan;
  const metrics = ctx.runsMetrics[runIndex];
  const spec = scan.specs[scan.runs[runIndex].spec];
  const widthOffset = metrics.space.width - spaceWidthIn(spec, () => scan.runs[runIndex].text);
  const pool = flexOf ?? metrics.space;
  const flex = line.glueRatio >= 0 ? pool.stretch : pool.shrink;
  return spec.wordSpacingPx + widthOffset + line.glueRatio * flex;
}
function nbspExcess(ctx, spec, runIndex) {
  let excess = ctx.nbspExcessByKey.get(spec.key);
  if (excess === void 0) {
    const context2 = () => ctx.scan.runs[runIndex].text;
    excess = separatorWidthIn(spec, context2, "\xA0") - separatorWidthIn(spec, context2, " ");
    ctx.nbspExcessByKey.set(spec.key, excess);
  }
  return excess;
}
function consumeOpening(lc) {
  lc.joint = "none";
  lc.jointFlat = false;
  lc.jointBreak = false;
  lc.jointVoid = false;
  lc.first = false;
}
function openingDecor(ctx, runIndex) {
  const startEdgePx = ctx.runEdges[runIndex].start?.advancePx;
  if (startEdgePx === void 0 || ctx.decorStartSeen.has(runIndex)) return void 0;
  ctx.decorStartSeen.add(runIndex);
  return startEdgePx;
}
function noteClosingDecor(ctx, runIndex) {
  if (ctx.runEdges[runIndex].end?.advancePx !== void 0) {
    ctx.lastSegForRun.set(runIndex, ctx.segments.length - 1);
  }
}
function attachClosingDecorations(ctx) {
  for (const _ref35 of ctx.lastSegForRun) {
    const runIndex = _ref35[0];
    const segIndex = _ref35[1];
    const seg = ctx.segments[segIndex];
    const end = ctx.runEdges[runIndex].end;
    seg.decorPx = (seg.decorPx ?? 0) + end.advancePx;
    seg.decorEndOwner = end.paintOwner;
    if (end.generated === true) seg.generatedWeldEnd = true;
  }
}

// src/dom/patch.ts
var MIN_FLOAT_LINE_WIDTH_PX = 1;
var NATIVE_FIT_SLACK_PX = 1;
function createPatchPass(host) {
  const lineWidthsFor = state => {
    const indentPx = firstLineIndentPx(state);
    const intrusion = state.scan.floatIntrusion;
    const varyingLines = Math.max(indentPx !== 0 ? 1 : 0, intrusion?.lines ?? 0);
    if (varyingLines === 0) return state.width;
    const widths = Array.from({
      length: varyingLines + 1
    }, (_, line) => state.width - (line === 0 ? indentPx : 0) - (intrusion !== null && line < intrusion.lines ? intrusion.inlineSize : 0));
    if (intrusion !== null && widths.slice(0, intrusion.lines).some(width => width < MIN_FLOAT_LINE_WIDTH_PX)) {
      return null;
    }
    return widths.map(width => Math.max(0, width));
  };
  const layoutParts = (state, widths, paragraphMinWidth) => {
    const _host$layout3 = host.layout,
      breakOpts = _host$layout3.breakOpts,
      buildOpts = _host$layout3.buildOpts,
      lastLineMinWidth = _host$layout3.lastLineMinWidth;
    const paragraphBreakOpts = paragraphMinWidth === lastLineMinWidth ? breakOpts : {
      ...breakOpts,
      lastLineMinWidth: paragraphMinWidth
    };
    const paragraphBuildOpts = paragraphMinWidth === lastLineMinWidth ? buildOpts : {
      ...buildOpts,
      lastLineMinWidth: paragraphMinWidth
    };
    const widthAt = line => typeof widths === "number" ? widths : widths[Math.min(line, widths.length - 1)] ?? 0;
    const widthsFrom = line => typeof widths === "number" ? widths : widths.slice(Math.min(line, widths.length - 1));
    const rendered = [];
    const lineWidths = [];
    const fingerprintParts = [];
    const priorLastLineFit = {
      sum: 0,
      count: 0
    };
    let visualLineCount = 0;
    let modeledLineCount = 0;
    let onlyLine = null;
    let onlyResult = null;
    const partBreaks = [];
    const carried = state.keptLineEnds;
    const keptEnds = carried !== null && carried.width === state.width && carried.parts.length === state.parts.length ? carried.parts : null;
    let overflowPx = 0;
    for (let partIndex = 0; partIndex < state.parts.length; partIndex++) {
      const part = state.parts[partIndex];
      const partLineOffset = visualLineCount;
      const partWidths = widthsFrom(partLineOffset);
      const isFinal = part.breakAfter === null;
      let lines = [];
      if (part.para.firstBoxAfter[0] !== part.para.items.length) {
        const partBuildOpts = !isFinal && paragraphBuildOpts.lastLineFit !== 0 ? {
          ...paragraphBuildOpts,
          lastLineFit: 0
        } : paragraphBuildOpts;
        let result = breakParagraph(part.para, partWidths, paragraphBreakOpts);
        const layOut = breaks => layoutLines(part.para, breaks, partWidths, partBuildOpts, isFinal ? priorLastLineFit : void 0);
        lines = layOut(result);
        const kept = keptEnds?.[partIndex];
        const keptPoints = kept === void 0 ? null : keptBreakpoints(part.para, kept);
        if (keptPoints !== null && keptPoints.join() !== result.breakpoints.join()) {
          const asBefore = {
            ...result,
            breakpoints: keptPoints,
            overfull: keptPoints.map(() => false),
            // the last line as it was set too: stretched to the floor it was, or left as it fell
            endingMinWidth: kept.endingMinWidth ?? result.endingMinWidth
          };
          const linesAsBefore = layOut(asBefore);
          if (areKeptLinesGood(linesAsBefore, kept, Math.cbrt(paragraphBreakOpts.tolerance / 100))) {
            result = asBefore;
            lines = linesAsBefore;
          }
        }
        partBreaks.push({
          breakpoints: result.breakpoints,
          hyphenated: lines.map(line => line.hyphenated),
          ratios: lines.map(line => line.ratio),
          endingMinWidth: result.endingMinWidth
        });
        rendered.push(...buildRenderSegments(state.scan, state.runsMetrics, state.runEdges, part.para, lines, partLineOffset));
        for (const line of lines) {
          lineWidths.push(line.width);
          overflowPx = Math.max(overflowPx, line.overflowPx);
        }
        visualLineCount += lines.length;
        modeledLineCount += lines.length;
        if (modeledLineCount === 1) {
          onlyLine = lines[0] ?? null;
          onlyResult = result;
        } else {
          onlyLine = null;
          onlyResult = null;
        }
        for (let i = 0; i + 1 < lines.length; i++) {
          priorLastLineFit.sum += lines[i].glueRatio;
          priorLastLineFit.count++;
        }
        fingerprintParts.push(`${partIndex}:${result.breakpoints.join(",")}:${result.endingMinWidth ?? ""}:${lines.map(line => `${line.glueRatio.toFixed(4)}:${line.trackRatio.toFixed(4)}:${line.fontStretch}`).join(",")}`);
      } else {
        fingerprintParts.push(`${partIndex}:empty`);
        partBreaks.push({
          breakpoints: [],
          hyphenated: [],
          ratios: []
        });
      }
      if (part.breakAfter !== null) {
        if (lines.length === 0) {
          lineWidths.push(widthAt(visualLineCount));
          visualLineCount++;
        }
        rendered.push({
          kind: "hard-break",
          source: part.breakAfter.source,
          ancestors: part.breakAfter.ancestors
        });
      }
    }
    state.partBreaks = partBreaks;
    return {
      rendered,
      lineWidths,
      fingerprint: fingerprintParts.join("|"),
      visualLineCount,
      onlyLine,
      onlyResult,
      overflowPx
    };
  };
  const LONG_WORD_OVERFLOW_PX = 1;
  const oneLineStaysNative = (state, layout, paragraphMinWidth) => {
    const onlyLine = layout.onlyLine,
      onlyResult = layout.onlyResult;
    if (onlyLine === null || onlyResult === null) return false;
    const nativeHang = nativeHangIndent(state, onlyLine.leftHang) === null ? 0 : onlyLine.leftHang;
    const fits = onlyLine.unhungWidth - nativeHang <= onlyLine.width - NATIVE_FIT_SLACK_PX;
    if (!onlyLine.overfull && !fits) return false;
    const adjusted = Math.abs(onlyLine.glueRatio) > 1e-9 || Math.abs(onlyLine.trackRatio) > 1e-9 || Math.abs(onlyLine.fontStretch - 100) > 1e-9;
    const reachedFullWidth = paragraphMinWidth === 1 && (onlyResult.endingMinWidth ?? paragraphMinWidth) >= 1 - 1e-9 && onlyLine.overfull !== true && adjusted;
    return !reachedFullWidth;
  };
  const patchOne = p => {
    const state = host.ownedState(p);
    if (state === void 0) return {
      changed: false,
      pending: null
    };
    const widths = lineWidthsFor(state);
    if (widths === null) {
      host.queues.drop(p);
      return {
        changed: restoreManagedOutput(p, state),
        pending: null
      };
    }
    const paragraphMinWidth = state.scan.justifyAll ? 1 : host.layout.lastLineMinWidth;
    const layout = layoutParts(state, widths, paragraphMinWidth);
    if (state.keptLineEnds !== null) {
      state.keptLineEnds = state.keptLineEnds.width === state.width ? {
        width: state.width,
        parts: lineEndsOfState(state)
      } : null;
    }
    const oneLineNative = layout.visualLineCount === 1 && state.scan.hardBreaks.length === 0 && oneLineStaysNative(state, layout, paragraphMinWidth);
    const nativeIndent = oneLineNative ? nativeHangIndent(state, layout.onlyLine?.leftHang ?? 0) : null;
    const wordMustBreak = state.scan.breaksLongWords && layout.overflowPx > LONG_WORD_OVERFLOW_PX;
    if (wordMustBreak || oneLineNative && !(state.scan.keptGenerated.includes("before") && nativeIndent !== null)) {
      host.queues.drop(p);
      if (!state.enhanced && nativeIndent === state.nativeIndent) {
        return {
          changed: false,
          pending: null
        };
      }
      let changed = state.enhanced && restoreManagedOutput(p, state);
      if (applyNativeHang(p, state, nativeIndent)) changed = true;
      return {
        changed,
        pending: null
      };
    }
    if (layout.fingerprint === state.lastPatch) return {
      changed: false,
      pending: null
    };
    state.lastPatch = layout.fingerprint;
    clearNativeHang(p, state);
    if (!state.enhanced) beginEnhancement(p, state);
    if (state.scan.pinIntrinsicSize && state.scan.lineHeightPx !== null) {
      const height = Math.round(layout.visualLineCount * state.scan.lineHeightPx * 1e3) / 1e3;
      maskAuthorStyle(p, state, "contain-intrinsic-block-size", `auto ${height}px`);
    }
    host.queues.pendingCorrections.delete(p);
    host.queues.hiddenCorrections.delete(p);
    const elementFloat = state.scan.floatIntrusion?.kind === "element" ? state.scan.floatIntrusion : void 0;
    const pending = writeParagraph(p, layout.rendered, layout.lineWidths, state.width, state.scan.floatIntrusion?.lines ?? 0, elementFloat, state.renderedFloat, state.scan.generated);
    state.renderedFloat = pending.renderedFloat;
    return {
      changed: true,
      pending
    };
  };
  const safePatch = p => {
    try {
      const outcome = patchOne(p);
      host.floats.rebind(p, host.ownedState(p));
      return outcome;
    } catch (error) {
      const outcome = {
        changed: host.bailToNative(p, `threw while rendering: ${describeError(error)}`),
        pending: null
      };
      host.floats.rebind(p, host.ownedState(p));
      return outcome;
    }
  };
  return {
    safePatch
  };
}

// src/dom/reread.ts
function styleKeyNow(p) {
  const style = getComputedStyle(p);
  return `${paragraphStyleKey(style)} ${style.textIndent} ${keptGeneratedKey(p)}`;
}
function keptGeneratedKey(p) {
  return ["before", "after"].map(side => {
    const style = getComputedStyle(p, `::${side}`);
    if (!keepsParagraphGenerated(style, side)) return hidesParagraphGenerated(style) ? "h" : "-";
    return style.position === "absolute" || style.position === "fixed" ? "p" : "f";
  }).join("");
}
function suppressTransitions(targets) {
  const unclassed = new Set(targets.filter(p => !p.hasAttribute("class")));
  for (const p of targets) p.classList.add(NO_TRANSITION_CLASS);
  return () => {
    for (const p of targets) {
      p.classList.remove(NO_TRANSITION_CLASS);
      if (unclassed.has(p) && p.classList.length === 0 && p.getAttribute("class") === "") {
        p.removeAttribute("class");
      }
    }
  };
}
function createAdoptionRecord() {
  return {
    scanned: /* @__PURE__ */new Map(),
    bailed: /* @__PURE__ */new WeakSet(),
    decidedStyleKey: /* @__PURE__ */new WeakMap(),
    floatDecisions: /* @__PURE__ */new WeakSet(),
    awaitingImages: /* @__PURE__ */new WeakSet(),
    carriedStyleAttr: /* @__PURE__ */new WeakMap(),
    keptLineEnds: /* @__PURE__ */new WeakMap()
  };
}
function createRereadPass(host) {
  const record = host.record;
  const authorStyleKeys = targets => {
    const undo = [];
    for (const p of targets) {
      const lifting = (host.ownedState(p)?.masked ?? []).filter(
      // Not ours any more: the author (or a script, or the inspector) has
      // written this property since, so what computes IS their current value.
      mask => mask.inKey && p.style.getPropertyValue(mask.property) === mask.ours);
      if (lifting.length === 0) continue;
      for (const _ref36 of lifting) {
        const property = _ref36.property;
        const ours = _ref36.ours;
        const oursPriority = _ref36.oursPriority;
        const author = _ref36.author;
        const authorPriority = _ref36.authorPriority;
        if (author === "") p.style.removeProperty(property);else p.style.setProperty(property, author, authorPriority);
        undo.push(() => p.style.setProperty(property, ours, oursPriority));
      }
    }
    const keys = new Map(targets.map(p => [p, styleKeyNow(p)]));
    for (const restoreMask of undo) restoreMask();
    return keys;
  };
  const reread = considered => {
    const lifted = considered.filter(p => (host.ownedState(p)?.masked ?? []).some(mask => mask.inKey));
    const restoreLifted = suppressTransitions(lifted);
    let current;
    try {
      current = authorStyleKeys(considered);
    } finally {
      restoreLifted();
    }
    const atomicChanged = new Set(considered.filter(p => {
      const state = host.ownedState(p);
      return state !== void 0 && refreshAtomicWidths(state.scan);
    }));
    const stale = considered.filter(p => record.floatDecisions.has(p) || atomicChanged.has(p) || record.awaitingImages.has(p) && !holdsSizingImage(p) || record.decidedStyleKey.get(p) !== current.get(p));
    if (stale.length === 0) return [];
    const restoreStale = suppressTransitions(stale);
    try {
      return readapt(stale);
    } finally {
      restoreStale();
    }
  };
  const readapt = (stale, edit) => {
    const wasEnhanced = /* @__PURE__ */new Set();
    for (const p of stale) {
      const state = host.ownedState(p);
      if (state !== void 0) {
        if (state.enhanced) wasEnhanced.add(p);
        if (edit !== void 0 && state.enhanced) {
          record.keptLineEnds.set(p, {
            width: state.width,
            parts: lineEndsOfState(state)
          });
        }
        const saved = state.originalStyleAttr;
        if (releaseAuthorStyle(p, state)) {
          record.carriedStyleAttr.set(p, saved);
        } else {
          record.carriedStyleAttr.delete(p);
        }
        restoreManagedOutput(p, state, "keep");
        states.delete(p);
        host.queues.drop(p);
      }
      record.bailed.delete(p);
      record.awaitingImages.delete(p);
      record.floatDecisions.delete(p);
      record.scanned.delete(p);
    }
    try {
      edit?.();
    } finally {
      for (const p of stale) {
        if (record.carriedStyleAttr.has(p) && record.carriedStyleAttr.get(p) !== p.getAttribute("style")) {
          record.carriedStyleAttr.delete(p);
        }
      }
      readoptRestored(stale, wasEnhanced);
    }
    return stale;
  };
  const readoptRestored = (stale, wasEnhanced) => {
    host.adopt(stale);
    for (const p of stale) {
      record.carriedStyleAttr.delete(p);
      record.keptLineEnds.delete(p);
      host.resyncObservation(p);
      if (host.ownedState(p) === void 0 && wasEnhanced.has(p)) host.emitRelayout(p);
    }
    host.reprobeBaselines();
  };
  const editContent = (targets, edit) => {
    const restore = suppressTransitions(targets);
    try {
      readapt(targets, edit);
    } finally {
      restore();
    }
  };
  return {
    reread,
    editContent
  };
}

// src/dom/context.ts
function layoutSettingsOf(resolved) {
  const breakOpts = resolved.breakOpts,
    buildOpts = resolved.buildOpts,
    lastLineMinWidth = resolved.lastLineMinWidth,
    expansion = resolved.expansion,
    spacing = resolved.spacing,
    protrusionCtx = resolved.protrusionCtx;
  return {
    breakOpts,
    buildOpts,
    lastLineMinWidth,
    expansion,
    spacing,
    protrusionCtx
  };
}
function createControllerContext(paragraphs, options, layout, operations) {
  const built = {};
  const pass = name => {
    const found = built[name];
    if (found === void 0) {
      throw new Error(`justif: the ${name} pass was used before it was built`);
    }
    return found;
  };
  const owner = /* @__PURE__ */Symbol("justif-controller");
  const record = createAdoptionRecord();
  const ctx = {
    owner,
    paragraphs,
    record,
    get deferOffscreenCorrections() {
      return options.deferOffscreenCorrections !== false;
    },
    queues: createDrainQueues(),
    destroyed: false,
    layout,
    ownedState(p) {
      const state = states.get(p);
      return state !== void 0 && state.owner === owner ? state : void 0;
    },
    // Isolated like emitRelayout: a throwing onSkip must never disturb the
    // fail-safe path that is busy leaving a paragraph native.
    emitSkip(p, reason) {
      try {
        options.onSkip?.(p, reason);
      } catch (err) {
        console.error("justif: onSkip callback threw", err);
      }
    },
    // User callbacks are isolated like observer callbacks: one throwing
    // onRelayout must not abort the batch or kill a drain slice.
    emitRelayout(p) {
      try {
        options.onRelayout?.(p);
      } catch (err) {
        console.error("justif: onRelayout callback threw", err);
      }
    },
    bailToNative(p, reason) {
      const changed = states.get(p)?.enhanced === true;
      restoreParagraph(p);
      record.bailed.add(p);
      ctx.emitSkip(p, reason);
      return changed;
    },
    adopt: operations.adopt,
    resyncObservation: operations.resyncObservation,
    suspendWidthObservation: operations.suspendWidthObservation,
    reprobeBaselines: operations.reprobeBaselines,
    reconcileFonts: operations.reconcileFonts,
    get metrics() {
      return pass("metrics");
    },
    get patch() {
      return pass("patch");
    },
    get floats() {
      return pass("floats");
    },
    get drain() {
      return pass("drain");
    },
    get corrections() {
      return pass("corrections");
    },
    get reread() {
      return pass("reread");
    }
  };
  built.metrics = createMetricsPass(ctx);
  built.patch = createPatchPass(ctx);
  built.drain = createDrain(ctx);
  built.floats = createFloatTracking(ctx);
  built.reread = createRereadPass(ctx);
  built.corrections = createCorrectionPass(ctx);
  return ctx;
}

// src/dom/font-probes.ts
var KERN_SAMPLE_MAX = 256;
function collectFontProbes(scans, hyphenating) {
  const fontSample = /* @__PURE__ */new Map();
  const sampleFor = font => {
    let sample = fontSample.get(font);
    if (sample === void 0) {
      sample = {
        chars: /* @__PURE__ */new Set(),
        ascii: new Uint8Array(128),
        kern: ""
      };
      fontSample.set(font, sample);
    }
    return sample;
  };
  const addText = (font, text) => {
    const s = sampleFor(font);
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if (code < 128) {
        if (s.ascii[code] === 1) continue;
        s.ascii[code] = 1;
        s.chars.add(text[i]);
      } else {
        const cp = String.fromCodePoint(text.codePointAt(i));
        s.chars.add(cp);
        i += cp.length - 1;
      }
    }
    if (s.kern.length < KERN_SAMPLE_MAX) {
      s.kern += text.slice(0, KERN_SAMPLE_MAX - s.kern.length);
    }
  };
  for (const scan of scans) {
    for (const spec of scan.specs) {
      sampleFor(ctxFontOf(spec));
    }
    for (const run of scan.runs) {
      const font = ctxFontOf(scan.specs[run.spec]);
      addText(font, run.text);
      for (const generated of [...(run.generatedStart ?? []), ...(run.generatedEnd ?? [])]) {
        addText(ctxFontOf(scan.specs[generated.spec]), generated.text);
      }
      for (const atomic of run.atomic?.fonts ?? []) addText(atomic.font, atomic.text);
      if (hyphenating || run.text.includes("\xAD")) sampleFor(font).chars.add("-");
    }
  }
  return [...fontSample].map(_ref37 => {
    let font = _ref37[0],
      s = _ref37[1];
    return {
      font,
      sample: s.chars.size === 0 ? " " : [...s.chars].join(""),
      kernSample: s.kern,
      baseline: 0,
      kernBaseline: 0,
      atClear: NaN,
      kernAtClear: NaN
    };
  });
}
function reprobeBaselines(probes) {
  for (const f of probes) {
    f.baseline = probeAdvance(f.font, f.sample);
    f.kernBaseline = probeAdvance(f.font, f.kernSample);
  }
}
function probesChanged(probes) {
  return probes.some(f => Math.abs(probeAdvance(f.font, f.sample) - f.baseline) > 0.01 || Math.abs(probeAdvance(f.font, f.kernSample) - f.kernBaseline) > 0.01);
}
function recordClearAdvances(probes) {
  for (const f of probes) {
    f.atClear = probeAdvance(f.font, f.sample);
    f.kernAtClear = probeAdvance(f.font, f.kernSample);
  }
}
function probesMatchLastClear(probes) {
  return probes.every(f => Math.abs(probeAdvance(f.font, f.sample) - f.atClear) <= 0.01 && Math.abs(probeAdvance(f.font, f.kernSample) - f.kernAtClear) <= 0.01);
}

// src/dom/observe.ts
function createWidthObserver(onWidths) {
  const suspended = /* @__PURE__ */new Set();
  let frame = 0;
  const resume = () => {
    frame = 0;
    for (const el of suspended) observer.observe(el, {
      box: "content-box"
    });
    suspended.clear();
  };
  const observer = new ResizeObserver(entries => {
    const batch = /* @__PURE__ */new Map();
    for (const entry of entries) {
      const size = entry.contentBoxSize?.[0];
      batch.set(entry.target, size !== void 0 ? size.inlineSize : entry.contentRect.width);
    }
    onWidths(batch);
  });
  return {
    observe: el => {
      suspended.delete(el);
      observer.observe(el, {
        box: "content-box"
      });
    },
    unobserve: el => {
      observer.unobserve(el);
      suspended.delete(el);
    },
    suspend: el => {
      observer.unobserve(el);
      suspended.add(el);
      if (frame === 0) frame = requestAnimationFrame(resume);
    },
    disconnect: () => {
      observer.disconnect();
      suspended.clear();
      if (frame !== 0) cancelAnimationFrame(frame);
    }
  };
}

// src/options.ts
var LAYOUT_OPTION_KEYS = ["hangingPunctuation", "protrusion", "expansion", "tracking", "spacing", "lastLineMinWidth", "lastLineFit"];
var DEFAULT_EXPANSION = Object.freeze({
  max: 0.02,
  shrink: 0.02,
  step: 5e-3
});
var DEFAULT_SPACING = Object.freeze({
  stretch: 0.5,
  shrink: 1 / 3,
  pull: 0.7,
  boundaryShrink: 0
});
var DEFAULT_TRACKING = Object.freeze({
  max: 0.03,
  shrink: 0.03
});
var DEFAULT_LAST_LINE_MIN_WIDTH = 0.33;
var DEFAULT_LAST_LINE_FIT = 0;
var DEFAULT_HANGING_PUNCTUATION = "line-end-only";
var layoutDefaults = Object.freeze({
  hangingPunctuation: DEFAULT_HANGING_PUNCTUATION,
  protrusion: true,
  expansion: DEFAULT_EXPANSION,
  tracking: DEFAULT_TRACKING,
  spacing: DEFAULT_SPACING,
  lastLineMinWidth: DEFAULT_LAST_LINE_MIN_WIDTH,
  lastLineFit: DEFAULT_LAST_LINE_FIT
  // `satisfies`, not an annotation: this keeps the exact shapes, so
  // `layoutDefaults.expansion.max` reads as a number instead of forcing callers
  // to narrow away the `false` and `true` the option types also permit.
});
var FRACTION = {
  min: 0,
  max: 1
};
var NON_NEGATIVE = {
  min: 0
};
var UNBOUNDED = {
  infinite: true
};
var PENALTY = {
  min: -INF_PENALTY,
  max: INF_PENALTY
};
var MIN_EXPANSION_STEP = 1e-3;
function numberOption(value, fallback, range) {
  if (range === void 0) {
    range = {};
  }
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  const _range = range,
    _range$min = _range.min,
    min = _range$min === void 0 ? -Infinity : _range$min,
    _range$max = _range.max,
    max = _range$max === void 0 ? Infinity : _range$max,
    _range$infinite = _range.infinite,
    infinite = _range$infinite === void 0 ? false : _range$infinite;
  const clamped = Math.min(max, Math.max(min, value));
  return infinite || Number.isFinite(clamped) ? clamped : fallback;
}
function stringOption(value, fallback) {
  return typeof value === "string" ? value : fallback;
}
function groupOption(value) {
  return typeof value === "object" && value !== null ? value : {};
}
var HANGING_MODES = /* @__PURE__ */new Set([false, "none", "line-end-only", "first-line-and-line-ends", "all-line-edges", "first-line", "all-lines"]);
function hangingModeOption(value) {
  return HANGING_MODES.has(value) ? normalizeHangingPunctuation(value) : DEFAULT_HANGING_PUNCTUATION;
}
function resolveOptions(options) {
  const lastLineMinWidth = numberOption(options.lastLineMinWidth, DEFAULT_LAST_LINE_MIN_WIDTH, FRACTION);
  const breakOpts = {
    ...defaultBreakOptions,
    tolerance: numberOption(options.tolerance, defaultBreakOptions.tolerance, UNBOUNDED),
    pretolerance: numberOption(options.pretolerance, defaultBreakOptions.pretolerance, UNBOUNDED),
    linePenalty: numberOption(options.linePenalty, defaultBreakOptions.linePenalty),
    adjDemerits: numberOption(options.adjDemerits, defaultBreakOptions.adjDemerits),
    doubleHyphenDemerits: numberOption(options.doubleHyphenDemerits, defaultBreakOptions.doubleHyphenDemerits),
    finalHyphenDemerits: numberOption(options.finalHyphenDemerits, defaultBreakOptions.finalHyphenDemerits),
    emergencyStretch: numberOption(options.emergencyStretch, "auto", NON_NEGATIVE),
    lastLineMinWidth
  };
  const requestedProtrusion = options.protrusion;
  const protrusionOption = typeof requestedProtrusion === "boolean" || typeof requestedProtrusion === "object" && requestedProtrusion !== null ? requestedProtrusion : true;
  const protrusionUser = typeof protrusionOption === "object" ? Object.fromEntries(Object.entries(protrusionOption).map(_ref38 => {
    let character = _ref38[0],
      codes = _ref38[1];
    return [character, {
      ...codes
    }];
  })) : null;
  const requestedHang = options.hangingPunctuation;
  const isHangObject = typeof requestedHang === "object" && requestedHang !== null;
  const hangObject = isHangObject ? groupOption(requestedHang) : null;
  const hangMode = hangingModeOption(isHangObject ? hangObject?.edges : requestedHang);
  const requestedChars = hangObject?.characters;
  const hangChars = typeof requestedChars !== "object" || requestedChars === null ? hangingCharacters : {
    start: stringOption(groupOption(requestedChars).start, hangingCharacters.start),
    end: stringOption(groupOption(requestedChars).end, hangingCharacters.end)
  };
  const protrusionModel = protrusionOption !== false;
  const hanging = hangMode !== "none";
  const measuredProtrusion = protrusionOption === true;
  const composed = !protrusionModel && !hanging ? null : composeProtrusion(protrusionModel ? latinProtrusion : {}, protrusionUser, hangMode, hangChars);
  const protrusion = composed === null ? false : composed.rest;
  const protrusionFirst = composed !== null && composed.first !== composed.rest ? composed.first : void 0;
  const protrusionCredit = composed === null ? void 0 : composed.credit;
  let expansion = false;
  if (options.expansion !== false) {
    const requested = groupOption(options.expansion);
    const step = numberOption(requested.step, DEFAULT_EXPANSION.step, FRACTION);
    expansion = {
      max: numberOption(requested.max, DEFAULT_EXPANSION.max, FRACTION),
      shrink: numberOption(requested.shrink, DEFAULT_EXPANSION.shrink, {
        min: 0,
        max: 0.5
      }),
      step: step > 0 ? Math.max(step, MIN_EXPANSION_STEP) : 0
    };
  }
  const requestedSpacing = groupOption(options.spacing);
  const spacing = {
    stretch: numberOption(requestedSpacing.stretch, DEFAULT_SPACING.stretch, NON_NEGATIVE),
    shrink: numberOption(requestedSpacing.shrink, DEFAULT_SPACING.shrink, FRACTION),
    pull: numberOption(requestedSpacing.pull, DEFAULT_SPACING.pull, FRACTION),
    boundaryShrink: numberOption(requestedSpacing.boundaryShrink, DEFAULT_SPACING.boundaryShrink, FRACTION)
  };
  const requestedTracking = options.tracking;
  let tracking = DEFAULT_TRACKING;
  if (requestedTracking === false) tracking = false;else if (typeof requestedTracking === "object" && requestedTracking !== null) {
    const requested = groupOption(requestedTracking);
    tracking = {
      max: numberOption(requested.max, DEFAULT_TRACKING.max, NON_NEGATIVE),
      shrink: numberOption(requested.shrink, DEFAULT_TRACKING.shrink, FRACTION)
    };
  }
  let hyphenate = options.hyphenate;
  if (hyphenate !== void 0) {
    const inner = hyphenate;
    const cache3 = /* @__PURE__ */new Map();
    const memoized = word => {
      let pieces = cache3.get(word);
      if (pieces === void 0) {
        pieces = inner(word);
        cache3.set(word, pieces);
      }
      return pieces;
    };
    hyphenate = Object.assign(memoized, {
      foldsCase: inner.foldsCase === true
    });
  }
  return {
    breakOpts,
    // NOTE: JustifyOptions.protrusion/tracking are wider than BuildOptions',
    // so withOverrides(defaultBuildOptions, options) does NOT typecheck —
    // keep these explicit.
    buildOpts: {
      ...defaultBuildOptions,
      hyphenate,
      lastLineFit: numberOption(options.lastLineFit, DEFAULT_LAST_LINE_FIT, FRACTION),
      lastLineMinWidth,
      hyphenPenalty: numberOption(options.hyphenPenalty, defaultBuildOptions.hyphenPenalty, PENALTY),
      exHyphenPenalty: numberOption(options.exHyphenPenalty, defaultBuildOptions.exHyphenPenalty, PENALTY),
      protrusion,
      protrusionFirst,
      protrusionCredit,
      expansion,
      tracking,
      boundaryShrink: spacing.boundaryShrink
    },
    lastLineMinWidth,
    expansion,
    spacing,
    protrusionCtx: {
      enabled: composed !== null,
      model: protrusionModel,
      measured: measuredProtrusion,
      user: protrusionUser,
      hang: hangMode,
      characters: hangChars
    },
    hyphenate
  };
}

// src/dom/author-points.ts
function authorContent(paragraph) {
  const state = paragraph instanceof HTMLElement ? states.get(paragraph) : void 0;
  return state?.enhanced === true ? state.original : null;
}
function authorParagraph(node) {
  const root = node.getRootNode();
  const p = authorParagraphs.get(root);
  return p !== void 0 && authorContent(p) === root ? p : null;
}
function renderedParagraph(node) {
  const el = node instanceof Element ? node : node.parentElement;
  const p = el?.closest("[data-justif]");
  return p instanceof HTMLElement && authorContent(p) !== null ? p : null;
}
var LAYOUT_OWNED = /[\s\u00ad\u200b\u2060]/;
var PARTING = /[^\S\ufeff]/;
var OBJECTS = "img,svg,math,video,canvas,iframe,object,embed";
function eachMark(node, visit) {
  let index = 0;
  for (let child = node.firstChild; child !== null; child = child.nextSibling, index++) {
    if (child.nodeType === Node.TEXT_NODE) {
      const _child = child,
        data = _child.data;
      for (let i = 0; i < data.length; i++) {
        if (LAYOUT_OWNED.test(data[i])) continue;
        if (visit({
          node: child,
          offset: i
        }, {
          node: child,
          offset: i + 1
        })) return true;
      }
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const done = child.matches(OBJECTS) ? visit({
        node,
        offset: index
      }, {
        node,
        offset: index + 1
      }) : eachMark(child, visit);
      if (done) return true;
    }
  }
  return false;
}
function placeOf(root, point) {
  const doc = root.ownerDocument;
  const upTo = doc.createRange();
  upTo.setStart(root, 0);
  upTo.setEnd(point.node, point.offset);
  let count = 0;
  let last = null;
  let next = null;
  eachMark(root, (before, after) => {
    if (upTo.comparePoint(after.node, after.offset) > 0) {
      next = before;
      return true;
    }
    count++;
    last = after;
    return false;
  });
  const touches = (from, to) => {
    const between = doc.createRange();
    between.setStart(from.node, from.offset);
    between.setEnd(to.node, to.offset);
    return !PARTING.test(between.toString());
  };
  return {
    count,
    touchesBefore: last !== null && touches(last, point),
    touchesAfter: next !== null && touches(point, next)
  };
}
function pastSpace(root, point) {
  if (point.node.nodeType !== Node.TEXT_NODE) return point;
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  walker.currentNode = point.node;
  let offset = point.offset;
  for (let node = point.node; node !== null; node = walker.nextNode()) {
    if (node.nodeType !== Node.TEXT_NODE) {
      if (node.matches(OBJECTS)) return point;
      continue;
    }
    const t = node;
    let spaced = false;
    for (; offset < t.data.length && LAYOUT_OWNED.test(t.data[offset]); offset++) {
      spaced || (spaced = PARTING.test(t.data[offset]));
    }
    if (spaced || offset < t.data.length) return spaced ? {
      node: t,
      offset
    } : point;
    offset = 0;
  }
  return point;
}
function outOfObject(root, point, side) {
  let object = null;
  for (let n = point.node; n !== null && n !== root; n = n.parentNode) {
    if (n.nodeType === Node.ELEMENT_NODE && n.matches(OBJECTS)) object = n;
  }
  if (object === null || object.parentNode === null) return point;
  const index = Array.prototype.indexOf.call(object.parentNode.childNodes, object);
  return {
    node: object.parentNode,
    offset: side === "end" ? index + 1 : index
  };
}
var JOINER = /[\u2060\ufeff]/;
function beforeJoiners(point) {
  if (point.node.nodeType !== Node.TEXT_NODE) return point;
  const data = point.node.data;
  let offset = point.offset;
  while (offset > 0 && JOINER.test(data[offset - 1])) offset--;
  return {
    node: point.node,
    offset
  };
}
function pointAt2(root, place, side) {
  const afterLast = place.count > 0 && (side === "end" || place.touchesBefore && !place.touchesAfter);
  const target = afterLast ? place.count : place.count + 1;
  let seen = 0;
  let found = null;
  let last = {
    node: root,
    offset: 0
  };
  eachMark(root, (before, after) => {
    if (++seen < target) {
      last = after;
      return false;
    }
    found = afterLast ? after : before;
    return true;
  });
  if (found === null) return last;
  if (!afterLast) return beforeJoiners(found);
  return place.touchesBefore ? found : pastSpace(root, found);
}
function edgeOf(from, to, point) {
  if (point.node !== from) return null;
  if (point.offset === 0) return {
    node: to,
    offset: 0
  };
  return point.offset >= from.childNodes.length ? {
    node: to,
    offset: to.childNodes.length
  } : null;
}
function authorPoint(point, side) {
  if (side === void 0) {
    side = "start";
  }
  const p = renderedParagraph(point.node);
  const content = p === null ? null : authorContent(p);
  if (p === null || content === null) return null;
  const beside = outOfObject(p, point, side);
  return edgeOf(p, content, beside) ?? pointAt2(content, placeOf(p, beside), side);
}
function renderedPoint(point, side) {
  if (side === void 0) {
    side = "start";
  }
  const p = authorParagraph(point.node);
  if (p === null) return null;
  const content = point.node.getRootNode();
  const beside = outOfObject(content, point, side);
  return edgeOf(content, p, beside) ?? pointAt2(p, placeOf(content, beside), side);
}
var LAYOUT_CLASSES = /* @__PURE__ */new Set([...SCAFFOLD_EMPTY_CLASSES, ...SCAFFOLD_WRAPPER_CLASSES, "justif-joint-void", "justif-weld-end", "justif-generated-weld-start", "justif-generated-weld-end"]);
function isLayoutElement(el) {
  if (el.localName !== "span" || el.classList.length === 0) return false;
  for (const name of el.classList) if (!LAYOUT_CLASSES.has(name)) return false;
  return true;
}

// src/dom/author-fragment.ts
function ownPiece(share) {
  const start = authorPoint({
    node: share.startContainer,
    offset: share.startOffset
  }, "start");
  const end = authorPoint({
    node: share.endContainer,
    offset: share.endOffset
  }, "end");
  const own = share.cloneRange();
  if (start === null || end === null) return own.cloneContents();
  own.setStart(start.node, start.offset);
  own.setEnd(end.node, end.offset);
  return own.cloneContents();
}
function authorFragment(range) {
  if (range.collapsed) return range.cloneContents();
  if (renderedParagraph(range.commonAncestorContainer) !== null) return ownPiece(range);
  const copy = range.cloneContents();
  const pairs = pairClones(range, copy);
  if (pairs === null) return copy;
  for (const _ref39 of pairs) {
    const element = _ref39[0];
    const live = _ref39[1];
    if (!(live instanceof HTMLElement) || !states.has(live)) continue;
    if (authorContent(live) !== null) element.replaceChildren(ownPiece(clampTo(range, live)));
    restoreParagraphAttributes(element, live);
  }
  return copy;
}

// src/index.ts
var fontsAtLastClear = null;
function fontSetNow() {
  const faces = [];
  document.fonts.forEach(face => faces.push([face, face.status]));
  return faces;
}
var liveControllers = /* @__PURE__ */new Set();
var reconcilingOthers = false;
function clearFontCaches(unlessCurrentFor) {
  const now = fontSetNow();
  const last = fontsAtLastClear;
  if (unlessCurrentFor !== void 0 && last !== null && last.length === now.length && now.every((_ref40, i) => {
    let face = _ref40[0],
      status = _ref40[1];
    return last[i][0] === face && last[i][1] === status;
  }) && probesMatchLastClear(unlessCurrentFor)) {
    return;
  }
  fontsAtLastClear = now;
  for (const controller of liveControllers) recordClearAdvances(controller.fontProbes());
  clearMeasureCache();
  clearCalibrationCache();
  clearOpticalCache();
  clearComposedProtrusionCache();
}
function noopController() {
  return {
    ready: Promise.resolve(),
    refresh() {},
    rescan: () => [],
    editContent: (_targets, edit) => edit(),
    applyLayoutOptions() {},
    destroy() {},
    paragraphs: [],
    managed: []
  };
}
function justify(targets, options) {
  if (options === void 0) {
    options = {};
  }
  if (typeof document === "undefined" || typeof window === "undefined") {
    return noopController();
  }
  const paragraphs = [];
  for (const el of targets instanceof Element ? [targets] : targets) {
    if (el instanceof HTMLElement) paragraphs.push(el);
  }
  const owned = new Set(paragraphs);
  const initialResolution = resolveOptions(options);
  const hyphenate = initialResolution.hyphenate;
  const fixedOptions = {
    ...options
  };
  for (const key of LAYOUT_OPTION_KEYS) delete fixedOptions[key];
  const ctx = createControllerContext(paragraphs, options, layoutSettingsOf(initialResolution), {
    adopt,
    resyncObservation,
    suspendWidthObservation,
    reprobeBaselines: reprobeFontBaselines,
    reconcileFonts
  });
  const emitRelayout = ctx.emitRelayout,
    emitSkip = ctx.emitSkip,
    ownedState = ctx.ownedState,
    queues = ctx.queues,
    bailToNative = ctx.bailToNative;
  const _ctx$record = ctx.record,
    awaitingImages = _ctx$record.awaitingImages,
    bailed = _ctx$record.bailed,
    decidedStyleKey = _ctx$record.decidedStyleKey,
    floatDecisions = _ctx$record.floatDecisions,
    scanned = _ctx$record.scanned;
  const drain = ctx.drain,
    floats = ctx.floats;
  const _ctx$metrics = ctx.metrics,
    domWidthEntriesFor = _ctx$metrics.domWidthEntriesFor,
    prepare = _ctx$metrics.prepare,
    rebuildMetrics = _ctx$metrics.rebuildMetrics,
    warmDomWidths = _ctx$metrics.warmDomWidths;
  const safePatch = ctx.patch.safePatch;
  const flushPatches = ctx.corrections.flushPatches;
  const _ctx$reread = ctx.reread,
    reread = _ctx$reread.reread,
    editContent = _ctx$reread.editContent;
  const pendingSkips = [];
  const scanParagraph = (p, batch) => {
    if (states.has(p)) return true;
    if (bailed.has(p)) return false;
    if (scanned.has(p)) return true;
    let scan;
    try {
      scan = readParagraph(p, batch);
      if (typeof scan !== "string") {
        if (scan.floatIntrusion?.kind === "element") floatDecisions.add(p);
        const bad = scan.specs.find(sp => !supportsSpec(sp));
        if (bad !== void 0) scan = unsupportedSpecReason(bad);
      }
    } catch (error) {
      scan = `threw while scanning: ${describeError(error)}`;
    }
    decidedStyleKey.set(p, styleKeyNow(p));
    if (typeof scan === "string") {
      if (/float|shape-outside/i.test(scan)) floatDecisions.add(p);
      if (scan.endsWith(IMAGE_STILL_LOADING)) awaitingImages.add(p);
      bailed.add(p);
      pendingSkips.push({
        p,
        reason: scan
      });
      return false;
    }
    scanned.set(p, scan);
    return true;
  };
  const commit = scannable => {
    warmDomWidths(domWidthEntriesFor(scannable));
    const batch = [];
    const changed = /* @__PURE__ */new Set();
    for (const p of scannable) {
      if (!prepare(p)) continue;
      const outcome = safePatch(p);
      if (outcome.pending !== null) batch.push({
        p,
        pending: outcome.pending
      });
      if (outcome.changed) changed.add(p);
    }
    flushPatches(batch, changed);
    for (const p of changed) emitRelayout(p);
  };
  let fontProbes = [];
  const live = {
    fontProbes: () => fontProbes,
    reconcileFonts
  };
  let fontsConverged = false;
  const remeasureAll = function (floatGeometryFresh, fonts) {
    if (floatGeometryFresh === void 0) {
      floatGeometryFresh = false;
    }
    if (fonts === void 0) {
      fonts = "stale";
    }
    if (ctx.destroyed) return;
    for (const p of paragraphs) {
      const state = ownedState(p);
      if (state !== void 0) refreshAtomicWidths(state.scan);
    }
    if (!floatGeometryFresh) floats.refreshIntrusions();
    if (fonts !== "unchanged") {
      clearFontCaches(fonts === "loaded" ? fontProbes : void 0);
      reprobeFontBaselines();
    }
    const mine = paragraphs.filter(p => ownedState(p) !== void 0);
    const widths = new Map(mine.map(p => [p, contentWidthOf(p)]));
    warmDomWidths(mine.map(p => states.get(p)));
    const batch = [];
    const changed = /* @__PURE__ */new Set();
    for (const p of mine) {
      const state = states.get(p);
      const width = widths.get(p);
      if (typeof width === "string" && width !== "not rendered") {
        queues.drop(p);
        if (bailToNative(p, width)) changed.add(p);
        continue;
      }
      rebuildMetrics(state);
      if (typeof width === "number") state.width = width;
      state.lastPatch = "";
      if (fonts !== "stale") state.keptLineEnds = null;
      const outcome = safePatch(p);
      if (outcome.pending !== null) batch.push({
        p,
        pending: outcome.pending
      });
      if (outcome.changed) changed.add(p);
    }
    flushPatches(batch, changed);
    for (const p of changed) emitRelayout(p);
  };
  const leaveClipboardCleanup = options.cleanClipboard === false ? null : joinClipboardCleanup({
    *enhanced() {
      for (const p of paragraphs) {
        const state = ownedState(p);
        if (state !== void 0 && state.enhanced) yield [p, state.scan];
      }
    }
  });
  const releaseSelectionWatches = [...new Set(paragraphs.map(p => p.ownerDocument))].map(watchSelection);
  let observer = null;
  const onFontsLoading = () => {
    document.fonts.ready.then(() => {
      if (!ctx.destroyed) onFontsLoaded();
    }, () => {});
  };
  const onFontsLoaded = () => {
    const metricsChanged = probesChanged(fontProbes);
    let atomicChanged = false;
    for (const p of paragraphs) {
      const state = ownedState(p);
      if (state !== void 0 && refreshAtomicWidths(state.scan)) atomicChanged = true;
    }
    const floatChanged = metricsChanged ? floats.refreshNativeIntrusions() : floats.refreshIntrusions();
    if (metricsChanged || atomicChanged || floatChanged) remeasureAll(true, "loaded");
  };
  function reconcileFonts() {
    if (ctx.destroyed || !probesChanged(fontProbes)) return false;
    for (const p of paragraphs) {
      if (ownedState(p) !== void 0) suspendWidthObservation(p);
    }
    floats.refreshNativeIntrusions();
    remeasureAll(true, "loaded");
    if (!reconcilingOthers) {
      reconcilingOthers = true;
      try {
        for (const other of [...liveControllers]) {
          if (other === live) continue;
          try {
            other.reconcileFonts();
          } catch (err) {
            console.error("justif: re-measuring after a font change threw", err);
          }
        }
      } finally {
        reconcilingOthers = false;
      }
    }
    return true;
  }
  const relayoutResizedObjects = p => {
    const state = ownedState(p);
    if (ctx.destroyed || state === void 0) return;
    if (reconcileFonts()) return;
    if (!refreshAtomicWidths(state.scan)) {
      drain.promote(p);
      return;
    }
    rebuildMetrics(state);
    state.lastPatch = "";
    const changed = /* @__PURE__ */new Set();
    const outcome = safePatch(p);
    if (outcome.changed) changed.add(p);
    flushPatches(outcome.pending === null ? [] : [{
      p,
      pending: outcome.pending
    }], changed);
    for (const el of changed) emitRelayout(el);
  };
  const imageWatches = /* @__PURE__ */new Map();
  const syncImageWatch = p => {
    const state = ownedState(p);
    const wanted = !ctx.destroyed && (awaitingImages.has(p) || state !== void 0 && state.scan.runs.some(run => run.atomic?.inFlow === true && run.atomic.source.querySelector("img") !== null));
    const stop = imageWatches.get(p);
    if (wanted === (stop !== void 0)) return;
    if (stop !== void 0) {
      stop();
      imageWatches.delete(p);
      return;
    }
    const onImage = event => {
      if (event.target?.nodeName !== "IMG") return;
      if (ownedState(p) !== void 0) relayoutResizedObjects(p);else if (awaitingImages.has(p)) {
        reconcileFonts();
        reread([p]);
      } else syncImageWatch(p);
    };
    p.addEventListener("load", onImage, true);
    p.addEventListener("error", onImage, true);
    imageWatches.set(p, () => {
      p.removeEventListener("load", onImage, true);
      p.removeEventListener("error", onImage, true);
    });
  };
  const attachObservers = () => {
    for (const p of paragraphs) {
      if (ownedState(p) !== void 0) drain.observe(p);
      syncImageWatch(p);
    }
    if (options.observeResize !== false) {
      floats.attachObserver();
      observer = createWidthObserver(drain.onWidths);
      for (const p of paragraphs) {
        const state = ownedState(p);
        if (state !== void 0) {
          observer.observe(p);
          floats.rebind(p, state);
        }
      }
    }
    document.fonts.addEventListener("loadingdone", onFontsLoaded);
    document.fonts.addEventListener("loading", onFontsLoading);
    liveControllers.add(live);
  };
  function adopt(targets2) {
    const restoreScanStyles = suppressAutosizingForScan(targets2);
    let scannable;
    const scanBatch = beginScanBatch(targets2.length);
    try {
      scannable = targets2.filter(p => scanParagraph(p, scanBatch));
    } finally {
      endScanBatch(scanBatch);
      restoreScanStyles();
    }
    for (const _ref41 of pendingSkips.splice(0)) {
      const p = _ref41.p;
      const reason = _ref41.reason;
      emitSkip(p, reason);
    }
    commit(scannable);
    fontProbes = collectFontProbes(paragraphs.flatMap(p => ownedState(p)?.scan ?? []), hyphenate !== void 0);
  }
  function resyncObservation(p) {
    const state = ownedState(p);
    floats.rebind(p, state);
    if (state === void 0) {
      observer?.unobserve(p);
      drain.unobserve(p);
    } else {
      observer?.observe(p);
      drain.observe(p);
    }
    syncImageWatch(p);
  }
  function suspendWidthObservation(p) {
    observer?.suspend(p);
  }
  function reprobeFontBaselines() {
    reprobeBaselines(fontProbes);
  }
  let ready;
  try {
    adopt(paragraphs);
    reprobeFontBaselines();
    attachObservers();
    if (fontProbes.length === 0) {
      fontsConverged = true;
      ready = Promise.resolve();
    } else {
      ready = Promise.all(fontProbes.map(f => document.fonts.load(f.font, f.sample + f.kernSample).catch(() => {}))).then(() => {
        fontsConverged = true;
        if (!ctx.destroyed) onFontsLoaded();
      });
    }
  } catch (error) {
    ready = Promise.reject(error instanceof Error ? error : new Error(describeError(error)));
  }
  ready.catch(() => {});
  const consideredAmong = targets2 => [...targets2].filter(el => el instanceof HTMLElement && owned.has(el) && (ownedState(el) !== void 0 || bailed.has(el)));
  return {
    ready,
    paragraphs,
    get managed() {
      return paragraphs.filter(p => {
        const state = ownedState(p);
        if (state === void 0) return false;
        return !state.enhanced || p.hasAttribute("data-justif");
      });
    },
    refresh() {
      floats.refreshNativeIntrusions();
      remeasureAll(true);
    },
    rescan(targets2) {
      if (ctx.destroyed) return [];
      const considered = consideredAmong(targets2 === void 0 ? paragraphs : targets2);
      reconcileFonts();
      return reread(considered);
    },
    editContent(targets2, edit) {
      if (ctx.destroyed) return edit();
      const considered = consideredAmong(targets2);
      reconcileFonts();
      editContent(considered, edit);
    },
    applyLayoutOptions(config) {
      if (ctx.destroyed) return;
      const given = config ?? {};
      const layout = {};
      for (const key of LAYOUT_OPTION_KEYS) {
        if (given[key] !== void 0) Object.assign(layout, {
          [key]: given[key]
        });
      }
      const resolved = resolveOptions({
        ...fixedOptions,
        ...layout
      });
      resolved.buildOpts.hyphenate = hyphenate;
      ctx.layout = layoutSettingsOf(resolved);
      if (!reconcileFonts()) remeasureAll(true, "unchanged");
    },
    destroy() {
      ctx.destroyed = true;
      if (!fontsConverged) clearFontCaches();
      drain.reset();
      leaveClipboardCleanup?.();
      document.fonts.removeEventListener("loadingdone", onFontsLoaded);
      document.fonts.removeEventListener("loading", onFontsLoading);
      liveControllers.delete(live);
      drain.disconnect();
      observer?.disconnect();
      observer = null;
      floats.disconnect();
      for (const stop of imageWatches.values()) stop();
      imageWatches.clear();
      for (const p of paragraphs) {
        if (ownedState(p) !== void 0) restoreParagraph(p);
      }
      for (const release of releaseSelectionWatches) release();
    }
  };
}
function unjustify(targets) {
  for (const el of targets instanceof Element ? [targets] : targets) {
    if (el instanceof HTMLElement) restoreParagraph(el);
  }
}
export { authorContent, authorFragment, authorParagraph, authorPoint, isLayoutElement, justify, layoutDefaults, renderedLines, renderedPoint, unjustify };
//# sourceMappingURL=index.js.map