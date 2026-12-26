/**
 * How one whitespace-free, non-CJK token splits into box fragments, and
 * which break follows each: zero-width spaces first, then dash junctions,
 * then soft hyphens or the hyphenator within each dash-free chunk. Pure
 * text work; the item builder measures and emits what the plan says.
 */
import { dashJunctionClass, JunctionBreak, splitAtDashes } from "./break-rules.js";
import { graphemes } from "./cjk.js";
import {
  hyphenationBreaks,
  isApostrophe,
  MIN_HYPHENATION_LENGTH,
  WORD_CORE,
} from "./hyphenation-points.js";
import { SOFT_HYPHEN, zeroWidthSegmentEnd } from "./text-scan.js";
import type { Hyphenate } from "./types.js";

/** From this many characters a URL or a path may be wider than its line, and gets breaks inside it where the CSS allows. */
const LONG_WORD_LENGTH = 16;
/** A word of letters gets them only from here: below it the hyphenator's points are enough. */
const LONG_PROSE_WORD_LENGTH = 40;
/** What a word of prose does not hold between its letters. */
const NOT_PROSE = /[/\\.?&=_:~%+@\d][\p{L}\p{N}]/u;
/** An ellipsis typed as dots joins two words of prose with no space. */
const DOTS = /\.{2,}/g;
/** What a URL or a path is cut after in preference to between two letters. */
const AFTER_PUNCTUATION = /^[/.?&=_:~%+,;]/;

/**
 * The fragments of the token being emitted, as scratch arrays reused for the
 * whole paragraph. They are safe to reuse because a token is fully planned
 * and then fully emitted before the next one is touched: `count` is the
 * only live extent, so stale entries past it are unreachable. `after`
 * says what follows fragment q, and `fromHyphenator` is meaningful only
 * where `after` is JunctionBreak.Hyphen.
 */
export class TokenPlan {
  readonly text: string[] = [];
  readonly after: JunctionBreak[] = [];
  readonly fromHyphenator: boolean[] = [];
  count = 0;
  /** The token got breaks between its letters for its length alone, and has a hyphenation point: prose, not a URL. */
  longProse = false;
  /** Scratch break offsets for one hyphenated part, reused like the above. */
  private readonly partBreaks: number[] = [];

  /**
   * Plan all fragments of `token`: dash junctions ("self-made" → "self-" |
   * "made"), then soft-hyphen/hyphenator splits within each chunk. `nowrap`
   * says the token sits inside a nowrap element, `noHyphens` that its run
   * suppresses hyphenation. A token with no measurable text (a lone soft
   * hyphen) plans no fragments at all.
   */
  plan(
    token: string,
    nowrap: boolean,
    noHyphens: boolean,
    hyphenate: Hyphenate | undefined,
    breaksInsideWords = false,
  ): void {
    this.count = 0;
    this.longProse = false;
    if (nowrap) {
      // Inside a nowrap element nothing may break, so the token stays one box
      // (soft hyphens stripped like the noHyphens path) with no penalty after.
      this.chunkPieces(token, true, hyphenate);
      if (this.count > 0) this.after[this.count - 1] = JunctionBreak.None;
      return;
    }
    const after = this.after;
    // A zero-width space opens a break after itself (UAX #14 LB8), so the
    // token is planned as segments that each end just after an interior
    // run of them. Each segment keeps its zero-width spaces as box text and
    // is dashed and hyphenated on its own, so no hyphenator ever sees a
    // word that spans one. Runs at the token's edges open no break here:
    // the token's own neighbors decide those (see zeroWidthBreakPending).
    for (let segStart = 0; segStart < token.length;) {
      const segEnd = zeroWidthSegmentEnd(token, segStart);
      const segment =
        segStart === 0 && segEnd === token.length ? token : token.slice(segStart, segEnd);
      const segmentBoundary = this.count - 1;
      const chunks = splitAtDashes(segment);
      for (let c = 0; c < chunks.length; c++) {
        const first = this.count;
        const fromHyphenator = this.chunkPieces(chunks[c]!, noHyphens, hyphenate);
        for (let q = first; q < this.count - 1; q++) {
          after[q] = JunctionBreak.Hyphen;
          this.fromHyphenator[q] = fromHyphenator;
        }
        // A chunk that yielded NO fragments (a lone soft hyphen) has no last
        // fragment to hang the dash penalty on, and must not steal the
        // previous chunk's. A junction the dash rules forbid takes None:
        // with no penalty item between the two boxes the breaker has no
        // break point there at all, which is exactly the intent.
        if (this.count > first) {
          after[this.count - 1] =
            c < chunks.length - 1
              ? dashJunctionClass(chunks[c]!, chunks[c + 1]!)
              : JunctionBreak.None;
        }
      }
      // The zero-width break joins two segments only when both produced
      // fragments; a segment that was nothing but soft hyphens has no box
      // to break in front of.
      if (segmentBoundary >= 0 && this.count - 1 > segmentBoundary) {
        after[segmentBoundary] = JunctionBreak.ZeroWidthSpace;
      }
      segStart = segEnd;
    }
    if (breaksInsideWords && token.length >= LONG_WORD_LENGTH) {
      const notProse = NOT_PROSE.test(token.replace(DOTS, " "));
      if (notProse || token.length >= LONG_PROSE_WORD_LENGTH) {
        // only a word with a hyphenation point has something better than a cut to wait for
        this.longProse =
          !notProse && this.after.slice(0, this.count).includes(JunctionBreak.Hyphen);
        this.breakInsideFragments();
      }
    }
  }

  /**
   * Cut every fragment into its characters, each followed by a break the
   * line breaker takes only when nothing else fits: a URL has no space and
   * few hyphenation points. A fragment's last character keeps the break the
   * fragment had.
   */
  private breakInsideFragments(): void {
    const { text, after, fromHyphenator } = this;
    const fragments = text.slice(0, this.count);
    const breaks = after.slice(0, this.count);
    const hyphenated = fromHyphenator.slice(0, this.count);
    this.count = 0;
    for (let q = 0; q < fragments.length; q++) {
      const characters = graphemes(fragments[q]!);
      for (let c = 0; c < characters.length; c++) {
        const last = c === characters.length - 1;
        text[this.count] = characters[c]!;
        fromHyphenator[this.count] = last && hyphenated[q] === true;
        after[this.count++] = last
          ? breaks[q]!
          : AFTER_PUNCTUATION.test(characters[c]!) && !AFTER_PUNCTUATION.test(characters[c + 1]!)
            ? JunctionBreak.InsideWord
            : JunctionBreak.Anywhere;
      }
    }
  }

  /**
   * Split one chunk (no dashes) at soft hyphens or hyphenator
   * points, APPENDING the fragments to the scratch arrays. Returns whether
   * they came from the hyphenator, which decides the penalty's `hyphen` flag
   * (and so whether pass 1 may break there).
   */
  private chunkPieces(
    chunk: string,
    noHyphens: boolean,
    hyphenate: Hyphenate | undefined,
  ): boolean {
    const pieceText = this.text;
    if (noHyphens) {
      // CSS hyphens:none — strip soft hyphens instead of honoring them.
      const text = chunk.includes(SOFT_HYPHEN) ? chunk.split(SOFT_HYPHEN).join("") : chunk;
      if (text.length > 0) pieceText[this.count++] = text;
      return false;
    }
    if (chunk.includes(SOFT_HYPHEN)) {
      for (const part of chunk.split(SOFT_HYPHEN)) {
        if (part.length > 0) pieceText[this.count++] = part;
      }
      return false;
    }
    // The letter core WORD_CORE finds is a substring of the chunk, so a chunk
    // shorter than the minimum cannot contain a long enough core — a length
    // test settles it before the \p{L}-class regex, which would otherwise be
    // matched against every short token in the document (roughly 40% of
    // English tokens are under five characters).
    if (hyphenate && chunk.length >= MIN_HYPHENATION_LENGTH) {
      const m = WORD_CORE.exec(chunk);
      if (m && m[2]!.length >= MIN_HYPHENATION_LENGTH) {
        const prefix = m[1]!;
        const core = m[2]!;
        const suffix = m[3]!;
        const first = this.count;
        const partBreaks = this.partBreaks;
        // Start of the core text not yet emitted as a fragment.
        let from = 0;
        for (let partStart = 0; partStart < core.length;) {
          let partEnd = partStart;
          while (partEnd < core.length && !isApostrophe(core.charCodeAt(partEnd))) partEnd++;
          if (partEnd - partStart >= MIN_HYPHENATION_LENGTH) {
            const part =
              partStart === 0 && partEnd === core.length ? core : core.slice(partStart, partEnd);
            partBreaks.length = 0;
            hyphenationBreaks(part, hyphenate, partBreaks);
            // Slice the original (cased, as-written) core at the offsets.
            for (const offset of partBreaks) {
              pieceText[this.count++] = core.slice(from, partStart + offset);
              from = partStart + offset;
            }
          }
          partStart = partEnd + 1;
        }
        if (this.count > first) {
          pieceText[this.count++] = core.slice(from);
          if (prefix.length > 0) pieceText[first] = prefix + pieceText[first]!;
          if (suffix.length > 0) {
            pieceText[this.count - 1] = pieceText[this.count - 1]! + suffix;
          }
          return true;
        }
      }
    }
    pieceText[this.count++] = chunk;
    return false;
  }
}
