/**
 * Frank Liang's pattern-based hyphenation (as in TeX), data-agnostic.
 * Patterns compile lazily into a trie on first use, so importing a language
 * module costs nothing until a paragraph actually hyphenates.
 */
interface PatternData {
    /**
     * Space-separated TeX patterns, e.g. ".ach4 .ad4der 4ab. …".
     * Supply either this or `packed`; `packed` wins if both are present.
     */
    patterns?: string;
    /**
     * The same patterns, sorted and front-coded: tokens are separated by one
     * space, and each starts with a character giving how many leading
     * characters the pattern shares with its predecessor (that count added to
     * `"0"`, capped at 31), followed by the rest of the pattern. Sorting makes
     * those shared prefixes long, so this form is about a third smaller than
     * `patterns` once compressed. The bundled language modules use it; it is
     * otherwise interchangeable, and `tools/gen-hyphenation.mjs` produces it.
     */
    packed?: string;
    /**
     * Space-separated exception words with hyphens at the break points.
     * Entries are case-folded on load exactly as looked-up words are, so
     * "Arm-strong" applies to "armstrong", "Armstrong" and "ARMSTRONG".
     */
    exceptions?: string;
    /** Minimum letters before the first / after the last break. */
    leftmin?: number;
    rightmin?: number;
    /**
     * BCP 47 tag of the language whose case rules fold words (and exception
     * entries) to the lowercase the patterns are written in. Only languages
     * whose lowercasing differs from Unicode's default need it: under "tr", `I`
     * folds to dotless `ı` and `İ` to `i`, where the default gives `i` and
     * `i` + U+0307. Omitted, words fold with the default mapping.
     */
    locale?: string;
}
/**
 * A word splitter built by `createHyphenator`. It takes a word in any case
 * and returns fragments of the word exactly as given, which join back to it.
 */
interface Hyphenator {
    (word: string): string[];
    /**
     * Tells the item builder to pass words as written rather than lowercased,
     * since this splitter folds case itself, with its language's rules: a
     * word lowercased by the default mapping has already lost the distinction
     * between Turkish `I` and `İ`.
     */
    readonly foldsCase: true;
}
declare function createHyphenator(data: PatternData): Hyphenator;

export { type Hyphenator, type PatternData, createHyphenator };
