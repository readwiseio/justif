// src/hyphenation/liang.ts
var DOT = 46;
var END = 255;
function splitsPair(word, c) {
  const low = word.charCodeAt(c);
  if (low < 56320 || low > 57343) return false;
  const high = word.charCodeAt(c - 1);
  return high >= 55296 && high <= 56319;
}
var FOLD_UNIT = /[\s\S]\p{M}*/gu;
var LOCALE_CASED = /[IJ\u00cc\u00cd\u0128\u012e\u0130]/;
function createHyphenator(data) {
  const leftmin = data.leftmin ?? 2;
  const rightmin = data.rightmin ?? 3;
  const locale = data.locale;
  let exceptionMap = null;
  let mapped = false;
  const unitEnds = [];
  function fold(word) {
    mapped = false;
    const tag = locale !== void 0 && LOCALE_CASED.test(word) ? locale : void 0;
    const whole = tag === void 0 ? word.toLowerCase() : word.toLocaleLowerCase(tag);
    if (whole.length === word.length) return whole;
    mapped = true;
    unitEnds.length = 0;
    let folded = "";
    FOLD_UNIT.lastIndex = 0;
    for (let m = FOLD_UNIT.exec(word); m !== null; m = FOLD_UNIT.exec(word)) {
      folded += tag === void 0 ? m[0].toLowerCase() : m[0].toLocaleLowerCase(tag);
      unitEnds.push(FOLD_UNIT.lastIndex, folded.length);
    }
    return folded;
  }
  let nodes = new Int32Array(0);
  let pointData = new Uint8Array(0);
  let slots = new Int32Array(0);
  let shift = 0;
  function slot(parent, code) {
    let s = (Math.imul(parent, 2654435761) ^ Math.imul(code, 2246822519)) >>> shift;
    for (;;) {
      const child = slots[s];
      if (child === 0 || nodes[3 * child] === parent && nodes[3 * child + 1] === code) {
        return s;
      }
      s = s + 1 & slots.length - 1;
    }
  }
  function compile() {
    let count = 1;
    let used = 1;
    const size = (data.packed ?? data.patterns ?? "").length;
    nodes = new Int32Array(3 * size + 3);
    pointData = new Uint8Array(size + (size >> 1) + 64);
    shift = Math.clz32(size | 64) + 1;
    slots = new Int32Array(2 ** (32 - shift));
    function add(pattern) {
      if (pointData.length < used + pattern.length + 2) {
        const grown = new Uint8Array(2 * (used + pattern.length + 2));
        grown.set(pointData);
        pointData = grown;
      }
      let node = 0;
      let letters = 0;
      pointData[used] = 0;
      for (let i = 0; i < pattern.length; i++) {
        const code = pattern.charCodeAt(i);
        if (code >= 48 && code <= 57) {
          pointData[used + letters] = code - 48;
          continue;
        }
        const s = slot(node, code);
        let child = slots[s];
        if (child === 0) {
          child = count++;
          nodes[3 * child] = node;
          nodes[3 * child + 1] = code;
          slots[s] = child;
          if (2 * count > slots.length) {
            slots = new Int32Array(2 * slots.length);
            shift--;
            for (let c = 1; c < count; c++) slots[slot(nodes[3 * c], nodes[3 * c + 1])] = c;
          }
        }
        node = child;
        pointData[used + ++letters] = 0;
      }
      let last = letters;
      while (last >= 0 && pointData[used + last] === 0) last--;
      nodes[3 * node + 2] = last < 0 ? 0 : used;
      if (last >= 0) {
        used += last + 1;
        pointData[used++] = END;
      }
    }
    if (data.packed !== void 0) {
      let previous = "";
      for (const token of data.packed.split(" ")) {
        if (token.length === 0) continue;
        previous = previous.slice(0, token.charCodeAt(0) - 48) + token.slice(1);
        add(previous);
      }
    } else if (data.patterns !== void 0) {
      for (const pattern of data.patterns.split(/\s+/)) {
        if (pattern.length !== 0) add(pattern);
      }
    }
    nodes = nodes.slice(0, 3 * count);
    pointData = pointData.slice(0, used);
    exceptionMap = /* @__PURE__ */new Map();
    if (data.exceptions !== void 0) {
      for (const entry of data.exceptions.split(/\s+/)) {
        if (entry.length === 0) continue;
        const word = entry.replace(/-/g, "");
        const key = fold(word);
        const breaks = [];
        let offset = 0;
        let unit = 0;
        for (const fragment of entry.split("-")) {
          offset += fragment.length;
          if (offset === 0 || offset >= word.length) continue;
          let at = offset;
          if (mapped) {
            while (unitEnds[2 * unit] < offset) unit++;
            if (unitEnds[2 * unit] !== offset) continue;
            at = unitEnds[2 * unit + 1];
          }
          if (breaks[breaks.length - 1] !== at) breaks.push(at);
        }
        exceptionMap.set(key, breaks);
      }
    }
  }
  let points = new Uint8Array(64);
  function hyphenate(source) {
    if (source.length < leftmin + rightmin) return [source];
    if (slots.length === 0) compile();
    const word = fold(source);
    const n = word.length + 2;
    if (points.length < n + 1) points = new Uint8Array(2 * (n + 1));else points.fill(0, 0, n + 1);
    const exception = exceptionMap.get(word);
    if (exception !== void 0) {
      for (const c of exception) points[c + 1] = 1;
    } else {
      for (let i = 0; i < n; i++) {
        let node = 0;
        for (let j = i; j < n; j++) {
          const code = j === 0 || j === n - 1 ? DOT : word.charCodeAt(j - 1);
          node = slots[slot(node, code)];
          if (node === 0) break;
          let at = nodes[3 * node + 2];
          if (at !== 0) {
            for (let g = i;; g++) {
              const digit = pointData[at++];
              if (digit === END) break;
              if (digit > points[g]) points[g] = digit;
            }
          }
        }
      }
    }
    let first = 0;
    for (let k = 0; k < leftmin; k++) first += splitsPair(word, first + 1) ? 2 : 1;
    let last = word.length;
    for (let k = 0; k < rightmin; k++) last -= splitsPair(word, last - 1) ? 2 : 1;
    const pieces = [];
    let start = 0;
    let unit = 0;
    for (let c = first; c <= last; c++) {
      if (points[c + 1] % 2 === 0 || splitsPair(word, c)) continue;
      let at = c;
      if (mapped) {
        while (unitEnds[2 * unit + 1] < c) unit++;
        if (unitEnds[2 * unit + 1] !== c) continue;
        at = unitEnds[2 * unit];
      }
      pieces.push(source.slice(start, at));
      start = at;
    }
    pieces.push(source.slice(start));
    return pieces;
  }
  return Object.assign(hyphenate, {
    foldsCase: true
  });
}
export { createHyphenator };
//# sourceMappingURL=liang.js.map