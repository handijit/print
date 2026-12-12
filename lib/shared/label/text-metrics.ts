import { at } from "../helpers/at.helper";

/**
 * The face a text is measured in: `"printer"`, Helvetica-like widths for the thermal printers'
 * fonts (ZPL, TSPL, EPL); `"inter"`, the theme's body face (Inter), what the SVG, HTML and PDF
 * output draws with.
 */
type TextFont = "printer" | "inter";

/** Options of `measureText`. */
type MeasureTextOptions = {
  /** Measure the bold weight. Default false. */
  bold?: boolean;
  /** The face measured. Default `"printer"`. */
  font?: TextFont;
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
  /** The face measured. Default `"printer"`. */
  font?: TextFont;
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

// Inter's advance widths in thousandths of an em, regular (wght 400) and bold (700), from the
// font files of @handijitcom/ui (`node scripts/inter-metrics.mjs` derives them): printable ASCII,
// then the characters after "~". Accented letters are as wide as their base letter (Ç as C, Ş as
// S, İ as I), so they are measured by it; any other character as an M, wide enough that a text
// wraps early rather than overflows.
const INTER_CHARACTERS = `${Array.from({ length: 95 }, (_, index) =>
  String.fromCharCode(32 + index)
).join("")}ı…–—‘’“”•°×€₺`;
// prettier-ignore
const INTER_REGULAR = [
  281, 288, 466, 633, 642, 982, 644, 300, 365, 365, 501, 662, 288, 460, 288, 360, 631, 407, 610, 618, 646, 593, 620, 566, 619, 620, 288, 302, 662, 662, 662, 511, 966, 690, 654, 730, 722, 601, 590, 746, 743, 269, 571, 672, 565, 903, 753, 765, 639, 765, 644, 642, 646, 744, 690, 985, 682, 679, 629, 365, 360, 365, 471, 456, 323, 562, 612, 571, 612, 583, 370, 613, 591, 242, 242, 549, 242, 876, 591, 600, 612, 612, 376, 528, 327, 591, 562, 818, 546, 562, 552, 426, 333, 426, 662, 242, 864, 500, 1000, 261, 261, 440, 440, 563, 456, 662, 667, 594
];
// prettier-ignore
const INTER_BOLD = [
  237, 338, 552, 649, 655, 1015, 672, 339, 377, 377, 559, 679, 334, 468, 334, 388, 674, 431, 630, 645, 676, 622, 650, 581, 651, 650, 334, 343, 679, 679, 679, 559, 1016, 747, 662, 740, 722, 607, 587, 751, 747, 281, 584, 719, 565, 932, 762, 770, 648, 777, 657, 655, 668, 732, 747, 1038, 738, 731, 664, 377, 388, 377, 487, 476, 365, 581, 630, 588, 630, 596, 398, 632, 623, 271, 271, 580, 271, 912, 622, 613, 630, 630, 407, 560, 366, 623, 600, 850, 580, 602, 573, 469, 372, 469, 679, 271, 1002, 500, 1000, 311, 311, 540, 532, 474, 460, 679, 685, 645
];
const INTER_WIDTHS = new Map(
  [...INTER_CHARACTERS].map((char, index) => [
    char,
    [at(INTER_REGULAR, index), at(INTER_BOLD, index)] as const,
  ])
);
const INTER_FALLBACK = "M";

/** Inter's advance width of a character in em. */
const interWidth = (char: string, bold: boolean): number => {
  const widths =
    INTER_WIDTHS.get(char) ??
    INTER_WIDTHS.get(char.normalize("NFD").charAt(0)) ??
    (INTER_WIDTHS.get(INTER_FALLBACK) as readonly [number, number]);
  return widths[bold ? 1 : 0] / 1000;
};

/**
 * Width of a text in millimetres at a font size in millimetres: Helvetica/Arial metrics (the
 * thermal printers') or Inter's (the theme's body face).
 */
const measureText = (
  text: string,
  fontSize: number,
  { bold = false, font = "printer" }: MeasureTextOptions = {}
): number =>
  font === "inter"
    ? [...text].reduce((sum, char) => sum + interWidth(char, bold), 0) *
      fontSize
    : [...text].reduce((sum, char) => sum + charWidth(char), 0) *
      fontSize *
      (bold ? 1.06 : 1);

/**
 * Breaks a text into lines that fit `width`: at spaces when it can, inside a word when the
 * word alone is too wide, at line breaks always. Beyond `maxLines` the last line ends in "…".
 */
const wrapLabelText = (
  text: string,
  { width, fontSize, maxLines, bold = false, font }: WrapLabelTextOptions
): WrappedText => {
  const fits = (line: string): boolean =>
    measureText(line, fontSize, { bold, font }) <= width + 1e-6;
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

export type { MeasureTextOptions, TextFont, WrapLabelTextOptions, WrappedText };
export { measureText, wrapLabelText };
