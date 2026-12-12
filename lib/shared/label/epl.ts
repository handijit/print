import { LABEL_GAP_MM } from "@handijitcom/document-theme";

import type { LabelPage, LabelTemplate, Primitive } from "../../types/label";
import type { CodePageId } from "../escpos/code-pages";
import { encodeCodePageText } from "../escpos/code-pages";
import { at } from "../helpers/at.helper";
import { barRuns, cellsToModules } from "../helpers/geometry.helper";
import { rasterize } from "../helpers/rasterize.helper";
import { layoutLabel } from "./layout-label";
import { wholeCopies } from "./thermal-options";
import { mmToDots } from "./units.constants";

/** Options of `renderEpl`. */
type EplOptions = {
  /** The printer's resolution; EPL2 printers have 203 or 300 dpi heads. */
  dpi: 203 | 300;
  /**
   * The gap between labels on the roll, in millimetres; 0 for continuous media. Default the
   * theme's `LABEL_GAP_MM` (2).
   */
  gapMm?: number;
  /**
   * The code page text is sent in (EPL2 `I8,p2`): `pc857` DOS 857 (`6`, the default),
   * `wpc1254` Windows 1254 (`E`), both Turkish; `pc437` DOS 437 (`0`).
   */
  codePage?: CodePageId;
  /** Print orientation: 0 from the top of the image (`ZT`), 1 from the bottom (`ZB`). */
  direction?: 0 | 1;
  // No print method (`ThermalOptions.method`): EPL2's `O` command is stored in the printer
  // and clears its cutter and peel options with every use (EPL Programming Guide 14245L-003,
  // command O), so an EPL printer keeps the method it is set to.
};

// The EPL2 Programming Guide (Zebra 14245L-003), command A: the cell heights and pitches in
// dots of fonts 1–4 (font 5 has capitals only). Pitch = dpi / characters per inch.
const FONTS: Readonly<
  Record<203 | 300, readonly (readonly [number, number])[]>
> = {
  203: [
    [12, 10],
    [16, 12],
    [20, 14],
    [24, 16],
  ],
  300: [
    [20, 12],
    [28, 16],
    [36, 20],
    [44, 24],
  ],
};
/** The multipliers command A accepts for both directions (horizontal: 1–6 and 8). */
const MULTIPLIERS = [1, 2, 3, 4, 5, 6, 8] as const;
const CODE_PAGE_PARAMETER: Readonly<Record<CodePageId, string>> = {
  pc857: "6",
  wpc1254: "E",
  pc437: "0",
};
/** Command Q: the gap is 16–240 dots at 203 dpi, 18–240 at 300 dpi. */
const GAP_RANGE: Readonly<Record<203 | 300, readonly [number, number]>> = {
  203: [16, 240],
  300: [18, 240],
};
/** Command P: at most 65535 label sets. */
const MAX_SETS = 65535;
const QUOTE = 0x22;
const BACKSLASH = 0x5c;

type Font = { font: number; multiplier: number; height: number; pitch: number };

/** Every font and multiplier, from the tallest down. */
const fontChoices = (dpi: 203 | 300): Font[] =>
  FONTS[dpi]
    .flatMap(([height, pitch], index) =>
      MULTIPLIERS.map((multiplier) => ({
        font: index + 1,
        multiplier,
        height: height * multiplier,
        pitch: pitch * multiplier,
      }))
    )
    .sort((a, b) => b.height - a.height || a.multiplier - b.multiplier);

/**
 * The tallest fixed-pitch font no taller than the text's size whose characters fit the box,
 * else the smallest one; the characters that still do not fit are cut.
 */
const fitFont = (
  bytes: readonly number[],
  heightDots: number,
  widthDots: number,
  dpi: 203 | 300
): { font: Font; bytes: number[] } => {
  const choices = fontChoices(dpi);
  const smallest = at(choices, choices.length - 1);
  const font =
    choices.find(
      (choice) =>
        choice.height <= Math.max(heightDots, smallest.height) &&
        choice.pitch * bytes.length <= widthDots
    ) ?? smallest;
  const fits = Math.max(1, Math.floor(widthDots / font.pitch));
  return { font, bytes: bytes.slice(0, fits) };
};

const ascii = (text: string): number[] =>
  [...text].map((char) => char.charCodeAt(0));

/** A command line: its bytes and the line feed that ends it. */
const line = (...parts: readonly (string | readonly number[])[]): number[] => [
  ...parts.flatMap((part) => (typeof part === "string" ? ascii(part) : part)),
  0x0a,
];

const eplPrimitive = (
  primitive: Primitive,
  dpi: 203 | 300,
  codePage: CodePageId
): number[][] => {
  const dots = (mm: number): number => mmToDots(mm, dpi);
  switch (primitive.kind) {
    case "rect":
      return [
        line(
          `LO${dots(primitive.x)},${dots(primitive.y)},${Math.max(1, dots(primitive.width))},${Math.max(1, dots(primitive.height))}`
        ),
      ];
    case "frame": {
      const x = dots(primitive.x);
      const y = dots(primitive.y);
      return [
        line(
          `X${x},${y},${Math.max(1, dots(primitive.thickness))},${x + dots(primitive.width)},${y + dots(primitive.height)}`
        ),
      ];
    }
    case "text": {
      const width = Math.max(1, dots(primitive.width));
      const { font, bytes } = fitFont(
        encodeCodePageText(primitive.text, codePage),
        dots(primitive.fontSize),
        width,
        dpi
      );
      const textWidth = bytes.length * font.pitch;
      const offset =
        primitive.align === "left"
          ? 0
          : primitive.align === "center"
            ? Math.floor((width - textWidth) / 2)
            : width - textWidth;
      // Command A: a quote and a backslash in the data are written after a backslash.
      const escaped = bytes.flatMap((byte) =>
        byte === QUOTE || byte === BACKSLASH ? [BACKSLASH, byte] : [byte]
      );
      return [
        line(
          `A${dots(primitive.x) + Math.max(0, offset)},${dots(primitive.y)},0,${font.font},${font.multiplier},${font.multiplier},N,"`,
          escaped,
          '"'
        ),
      ];
    }
    case "matrix":
    case "image": {
      const raster = rasterize(primitive, dpi);
      if (raster === null) return [];
      const lines: number[][] = [];
      // Equal consecutive rows (a module is several dots tall) become one taller line.
      const keys = raster.rows.map(cellsToModules);
      let y = 0;
      while (y < keys.length) {
        const key = at(keys, y);
        let height = 1;
        while (keys[y + height] === key) height += 1;
        for (const [start, length] of barRuns(key)) {
          lines.push(
            line(`LO${raster.x + start},${raster.y + y},${length},${height}`)
          );
        }
        y += height;
      }
      return lines;
    }
  }
};

/**
 * Labels as EPL2 for Zebra's EPL printers (LP and TLP 2824/2844 and compatibles), as bytes:
 * the setup (code page, width, length and gap), then for each distinct label `N`, its
 * drawing and `P` with its copies. Lines are drawn with `LO` and `X`, barcodes, QR and Data
 * Matrix codes and images as lines of dots from the same layout as the other renderers, text
 * in the printer's fixed-pitch fonts 1–4 sized to the template's points (EPL2 has no
 * scalable font; a text wider than its box loses its last characters). Copies are whole
 * numbers; pages with none are left out.
 */
const renderEpl = (
  template: LabelTemplate,
  pages: readonly LabelPage[],
  options: EplOptions
): Uint8Array => {
  const { dpi } = options;
  const codePage = options.codePage ?? "pc857";
  const [minGap, maxGap] = GAP_RANGE[dpi];
  const gapDots = mmToDots(options.gapMm ?? LABEL_GAP_MM, dpi);
  const gap = gapDots <= 0 ? 0 : Math.min(maxGap, Math.max(minGap, gapDots));
  const lines: number[][] = [
    // A line feed first clears whatever an earlier job left in the command buffer.
    [0x0a],
    line(`I8,${CODE_PAGE_PARAMETER[codePage]},001`),
    ...(options.direction === undefined
      ? []
      : [line(options.direction === 0 ? "ZT" : "ZB")]),
    line(`q${mmToDots(template.widthMm, dpi)}`),
    line(`Q${mmToDots(template.heightMm, dpi)},${gap}`),
  ];
  for (const page of wholeCopies(pages)) {
    const { primitives } = layoutLabel(template, page.data, { dpi });
    lines.push(line("N"));
    for (const primitive of primitives) {
      lines.push(...eplPrimitive(primitive, dpi, codePage));
    }
    for (let left = page.copies; left > 0; left -= MAX_SETS) {
      lines.push(line(`P${Math.min(left, MAX_SETS)}`));
    }
  }
  return Uint8Array.from(lines.flat());
};

export type { EplOptions };
export { renderEpl };
