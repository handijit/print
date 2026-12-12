import type { TextAlign } from "../../types/common";
import type { CodePageId } from "./code-pages";
import { printedLength } from "./code-pages";
import type { CutKind, DrawerPin, TextSize } from "./commands";
import { escpos } from "./commands";
import { EscPosBuilder } from "./EscPosBuilder";

/** One block of a receipt, printed in order. */
type ReceiptBlock =
  | {
      /** Text, wrapped at spaces to the roll's width. */
      type: "text";
      text: string;
      /** Default `"left"`. */
      align?: TextAlign;
      bold?: boolean;
      /** Default `"normal"`; `wide` and `large` halve the columns. */
      size?: TextSize;
    }
  | {
      /** A label on the left and a value on the right edge (an amount, a total). */
      type: "pair";
      left: string;
      right: string;
      bold?: boolean;
      size?: TextSize;
    }
  | {
      /** A full-width rule. */
      type: "rule";
      /** Default `"-"`. */
      char?: "-" | "=";
    }
  | {
      /** Empty lines. */
      type: "feed";
      lines: number;
    }
  | {
      /** A centred QR code. */
      type: "qr";
      data: string;
      /** Module size in dots (1–16); 6 on an 80 mm roll and 4 on 58 mm by default. */
      size?: number;
    }
  | {
      /** A centred bar code, digits below. */
      type: "barcode";
      data: string;
      symbology: "ean13" | "code128";
    };

/** A receipt: its blocks and whether the cash drawer opens after it. */
type Receipt = {
  /** The blocks, printed in order. */
  blocks: readonly ReceiptBlock[];
  /** Open the cash drawer once the receipt is out (a cash sale). */
  openDrawer?: boolean;
};

/** Roll width in millimetres. */
type PaperWidth = 58 | 80;

/** How a receipt is laid out and finished on a printer. */
type ReceiptOptions = {
  /** The roll width. */
  paperWidth: PaperWidth;
  /** The code page text is encoded with. */
  codePage: CodePageId;
  /** The ESC t number when the printer numbers its tables unlike Epson. */
  codeTableNumber?: number | null;
  /** Characters per line in the normal font; `columnsFor(paperWidth)` when not given. */
  columns?: number | null;
  /** How the paper is cut at the end, or not at all. */
  cut: CutKind | "none";
  /** Lines fed after the last block, so the text clears the cutter. Default 4. */
  feedLines?: number;
  /** The drawer pin `openDrawer` pulses. Default 2. */
  drawerPin?: DrawerPin;
};

const DEFAULT_FEED_LINES = 4;
const BARCODE_HEIGHT_DOTS = 80;

/** Font A characters per line: 48 on an 80 mm roll (72 mm printable), 32 on 58 mm. */
const columnsFor = (paperWidth: PaperWidth): number =>
  paperWidth === 80 ? 48 : 32;

/**
 * Splits text into lines no wider than `width`, at spaces where it can; a word longer than a
 * line is broken, and empty lines are kept. `measure` gives a text's printed width
 * (characters by default; `printedLength` for a code page whose fallbacks take more).
 */
const wrapReceiptText = (
  text: string,
  width: number,
  measure: (text: string) => number = (value) => value.length
): string[] => {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let current = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = current === "" ? word : `${current} ${word}`;
      if (measure(candidate) <= width) {
        current = candidate;
        continue;
      }
      if (current !== "") lines.push(current);
      let rest = word;
      // A single character wider than the line stays whole, on a line of its own.
      while (measure(rest) > width && rest.length > 1) {
        let cut = rest.length;
        while (cut > 1 && measure(rest.slice(0, cut)) > width) cut -= 1;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      current = rest;
    }
    lines.push(current);
  }
  return lines;
};

const isWide = (size: TextSize | undefined): boolean =>
  size === "wide" || size === "large";

/** A receipt as the ESC/POS bytes a printer takes on its raw port (see `sendRaw`). */
const renderReceipt = (
  receipt: Receipt,
  options: ReceiptOptions
): Uint8Array => {
  const builder = new EscPosBuilder(
    options.codePage,
    options.codeTableNumber ?? undefined
  );
  const columns = options.columns ?? columnsFor(options.paperWidth);
  const measure = (text: string): number =>
    printedLength(text, options.codePage);
  const isWideRoll = options.paperWidth === 80;

  for (const block of receipt.blocks) {
    switch (block.type) {
      case "text": {
        const width = isWide(block.size) ? Math.floor(columns / 2) : columns;
        builder
          .align(block.align ?? "left")
          .bold(block.bold === true)
          .size(block.size ?? "normal");
        for (const line of wrapReceiptText(block.text, width, measure)) {
          builder.line(line);
        }
        builder.size("normal").bold(false).align("left");
        break;
      }
      case "pair": {
        const width = isWide(block.size) ? Math.floor(columns / 2) : columns;
        const right = block.right.trim();
        const rightWidth = measure(right);
        builder
          .align("left")
          .bold(block.bold === true)
          .size(block.size ?? "normal");
        if (rightWidth >= width - 1) {
          // No room beside the value: the label above it, the value on its own line.
          for (const line of wrapReceiptText(block.left, width, measure)) {
            builder.line(line);
          }
          builder.line(" ".repeat(Math.max(0, width - rightWidth)) + right);
        } else {
          const lefts = wrapReceiptText(
            block.left,
            width - rightWidth - 1,
            measure
          );
          lefts.forEach((left, index) => {
            if (index < lefts.length - 1) {
              builder.line(left);
              return;
            }
            const gap = width - measure(left) - rightWidth;
            builder.line(left + " ".repeat(gap) + right);
          });
        }
        builder.size("normal").bold(false);
        break;
      }
      case "rule":
        builder.align("left").line((block.char ?? "-").repeat(columns));
        break;
      case "feed":
        builder.feed(block.lines);
        break;
      case "qr":
        builder
          .align("center")
          .raw(escpos.qr(block.data, block.size ?? (isWideRoll ? 6 : 4)))
          .raw(escpos.lineFeed())
          .align("left");
        break;
      case "barcode":
        builder
          .align("center")
          .raw(
            escpos.barcodeHeight(BARCODE_HEIGHT_DOTS),
            escpos.barcodeWidth(isWideRoll ? 3 : 2),
            escpos.barcodeText("below"),
            block.symbology === "ean13"
              ? escpos.ean13(block.data)
              : escpos.code128(block.data)
          )
          .raw(escpos.lineFeed())
          .align("left");
        break;
    }
  }

  builder.feed(options.feedLines ?? DEFAULT_FEED_LINES);
  if (options.cut !== "none") builder.cut(options.cut);
  if (receipt.openDrawer === true) builder.drawerKick(options.drawerPin ?? 2);
  return builder.build();
};

/** Only the drawer pulse: "open the drawer" without printing. */
const renderDrawerKick = (pin: DrawerPin = 2): Uint8Array =>
  Uint8Array.from([...escpos.initialize(), ...escpos.drawerKick(pin)]);

export type { PaperWidth, Receipt, ReceiptBlock, ReceiptOptions };
export { columnsFor, renderDrawerKick, renderReceipt, wrapReceiptText };
