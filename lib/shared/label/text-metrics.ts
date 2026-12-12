import { at } from "../helpers/at.helper";

/** Options of `measureText`. */
type MeasureTextOptions = {
  /** Measure the bold weight (about 6 % wider). Default false. */
  bold?: boolean;
};

/** Options of `wrapLabelText`. */
type WrapLabelTextOptions = {
  /** The width the lines must fit, in millimetres. */
  width: number;
  /** The font size, in millimetres. */
  fontSize: number;
  /** Lines at most; beyond them the last line ends in "…". Below 1 (or NaN) means 1. */
  maxLines: number;
  /** Measure the bold weight. Default false. */
  bold?: boolean;
};

/** Lines of a wrapped text, and whether some of it was cut. */
type WrappedText = {
  /** The lines, each fitting the width. */
  lines: string[];
  /** True when the text needed more lines than allowed and the last one ends in "…". */
  isTruncated: boolean;
};

const NARROW = " ijlI.,:;!|'`";
const SEMI_NARROW = 'ftr-()[]{}/\\"*ıİ';
const WIDE = "mwMW%@";
const DIGIT = /[0-9]/;
const CAPITAL = /[A-ZÇĞÖŞÜ]/;
const ELLIPSIS = "…";
const SPACES = /\s+/;

/** Advance widths of Helvetica/Arial in em, for wrapping without a font engine. */
const charWidth = (char: string): number => {
  if (NARROW.includes(char)) return 0.28;
  if (SEMI_NARROW.includes(char)) return 0.36;
  if (WIDE.includes(char)) return 0.86;
  if (DIGIT.test(char)) return 0.556;
  if (CAPITAL.test(char)) return 0.68;
  return 0.54;
};

/** Width of a text in millimetres at a font size in millimetres (Helvetica/Arial metrics). */
const measureText = (
  text: string,
  fontSize: number,
  { bold = false }: MeasureTextOptions = {}
): number =>
  [...text].reduce((sum, char) => sum + charWidth(char), 0) *
  fontSize *
  (bold ? 1.06 : 1);

/**
 * Breaks a text into lines that fit `width`: at spaces when it can, inside a word when the
 * word alone is too wide, at line breaks always. Beyond `maxLines` the last line ends in "…".
 */
const wrapLabelText = (
  text: string,
  { width, fontSize, maxLines, bold = false }: WrapLabelTextOptions
): WrappedText => {
  const fits = (line: string): boolean =>
    measureText(line, fontSize, { bold }) <= width + 1e-6;
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(SPACES).filter(Boolean)) {
      const candidate = line === "" ? word : `${line} ${word}`;
      if (fits(candidate)) {
        line = candidate;
        continue;
      }
      if (line !== "") lines.push(line);
      let rest = word;
      while (!fits(rest) && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && !fits(rest.slice(0, cut))) cut -= 1;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  while (lines.length > 1 && lines.at(-1) === "") lines.pop();
  const limit = maxLines >= 1 ? Math.floor(maxLines) : 1;
  if (lines.length <= limit) return { lines, isTruncated: false };
  const kept = lines.slice(0, limit);
  let last = `${at(kept, limit - 1)}${ELLIPSIS}`;
  while (last.length > 1 && !fits(last))
    last = `${last.slice(0, -2)}${ELLIPSIS}`;
  kept[limit - 1] = last;
  return { lines: kept, isTruncated: true };
};

export type { MeasureTextOptions, WrapLabelTextOptions, WrappedText };
export { measureText, wrapLabelText };
