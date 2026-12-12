import { describe, expect, test } from "vitest";

import { printedLength } from "../../../lib/shared/escpos/code-pages";
import {
  columnsFor,
  renderDrawerKick,
  renderReceipt,
  wrapReceiptText,
} from "../../../lib/shared/escpos/receipt";
import { ascii, hex } from "../../support/bytes";

const latin1 = (bytes: Uint8Array): string =>
  new TextDecoder("latin1").decode(bytes);

describe("wrapReceiptText", () => {
  test("should wrap at spaces, break words longer than a line and keep empty lines", () => {
    expect(wrapReceiptText("Kurşun kalem HB yumuşak uçlu", 12)).toEqual([
      "Kurşun kalem",
      "HB yumuşak",
      "uçlu",
    ]);
    expect(wrapReceiptText("ABCDEFGHIJ", 4)).toEqual(["ABCD", "EFGH", "IJ"]);
    expect(wrapReceiptText("a\n\nb", 10)).toEqual(["a", "", "b"]);
    expect(wrapReceiptText("a\r\nb", 10)).toEqual(["a", "b"]);
    expect(wrapReceiptText("", 10)).toEqual([""]);
  });

  test("should measure with the given function", () => {
    const measure = (text: string): number => printedLength(text, "pc857");
    // "₺" prints as "TL": two columns.
    expect(wrapReceiptText("1₺ 2₺", 4, measure)).toEqual(["1₺", "2₺"]);
    // Even one character wider than the line goes on a line of its own.
    expect(wrapReceiptText("₺₺", 1, measure)).toEqual(["₺", "₺"]);
  });
});

describe("columnsFor", () => {
  test("should give font A columns per roll width", () => {
    expect(columnsFor(80)).toBe(48);
    expect(columnsFor(58)).toBe(32);
  });
});

describe("renderReceipt", () => {
  test("should render a centred bold line, then feed, cut and open the drawer (golden)", () => {
    const bytes = renderReceipt(
      {
        blocks: [{ type: "text", text: "Şık", align: "center", bold: true }],
        openDrawer: true,
      },
      { paperWidth: 58, codePage: "pc857", cut: "partial", feedLines: 3 }
    );
    expect(hex(bytes)).toBe(
      [
        "1b 40 1b 74 0d",
        "1b 61 01 1b 45 01 1d 21 00",
        "9e 8d 6b 0a",
        "1d 21 00 1b 45 00 1b 61 00",
        "1b 64 03",
        "1d 56 42 00",
        "1b 70 00 32 64",
      ].join(" ")
    );
  });

  test("should put the value of a pair on the right edge of the roll (golden)", () => {
    const bytes = renderReceipt(
      { blocks: [{ type: "pair", left: "Kalem", right: "96,00 ₺" }] },
      { paperWidth: 58, codePage: "pc857", cut: "none", feedLines: 1 }
    );
    expect(hex(bytes)).toBe(
      [
        "1b 40 1b 74 0d",
        "1b 61 00 1b 45 00 1d 21 00",
        ascii(`Kalem${" ".repeat(19)}96,00 TL`),
        "0a",
        "1d 21 00 1b 45 00",
        "1b 64 01",
      ].join(" ")
    );
  });

  test("should wrap a long label above its value, and a double-width pair on half the columns", () => {
    const long = renderReceipt(
      {
        blocks: [
          {
            type: "pair",
            left: "Sıvı sabun 5 lt lavanta kokulu ekonomik boy",
            right: "1.245,00",
          },
        ],
      },
      { paperWidth: 58, codePage: "pc437", cut: "none", columns: 32 }
    );
    expect(latin1(long)).toContain("Sivi sabun 5 lt lavanta\n");
    expect(latin1(long)).toMatch(/kokulu ekonomik boy {5}1\.245,00\n/);

    const wide = renderReceipt(
      {
        blocks: [
          {
            type: "pair",
            left: "TOPLAM",
            right: "96,00",
            size: "large",
            bold: true,
          },
        ],
      },
      { paperWidth: 58, codePage: "pc857", cut: "none" }
    );
    expect(latin1(wide)).toContain(`TOPLAM${" ".repeat(5)}96,00\n`);

    const overflow = renderReceipt(
      { blocks: [{ type: "pair", left: "X", right: "1".repeat(40) }] },
      { paperWidth: 58, codePage: "pc857", cut: "none" }
    );
    expect(latin1(overflow)).toContain(`X\n${"1".repeat(40)}\n`);

    const exact = renderReceipt(
      { blocks: [{ type: "pair", left: "X", right: "1".repeat(31) }] },
      { paperWidth: 58, codePage: "pc857", cut: "none" }
    );
    expect(latin1(exact)).toContain(`X\n ${"1".repeat(31)}\n`);
  });

  test("should draw rules, feeds, QR codes and bar codes, centred", () => {
    const bytes = renderReceipt(
      {
        blocks: [
          { type: "rule", char: "=" },
          { type: "rule" },
          { type: "feed", lines: 2 },
          { type: "qr", data: "AB" },
          { type: "qr", data: "AB", size: 9 },
          { type: "barcode", data: "8690000000011", symbology: "ean13" },
          { type: "barcode", data: "SF-1", symbology: "code128" },
          { type: "text", text: "BÜYÜK", size: "large" },
          { type: "text", text: "uzun", size: "wide", align: "right" },
        ],
      },
      { paperWidth: 80, codePage: "pc857", cut: "full" }
    );
    const text = hex(bytes);
    expect(text).toContain(ascii("=".repeat(48)));
    expect(text).toContain(ascii("-".repeat(48)));
    expect(text).toContain("1b 64 02");
    expect(text).toContain(
      "1b 61 01 1d 28 6b 04 00 31 41 32 00 1d 28 6b 03 00 31 43 06"
    );
    expect(text).toContain("1d 28 6b 03 00 31 43 09");
    expect(text).toContain("1d 68 50 1d 77 03 1d 48 02 1d 6b 43 0d");
    expect(text).toContain("1d 6b 49 06 7b 42 53 46 2d 31");
    expect(text).toContain("1d 21 11 42 9a 59 9a 4b 0a");
    expect(text).toContain("1b 61 02 1b 45 00 1d 21 10");
    expect(text.endsWith("1b 64 04 1d 56 41 00")).toBe(true);
  });

  test("should size QR codes and bar codes down on a 58 mm roll", () => {
    const text = hex(
      renderReceipt(
        {
          blocks: [
            { type: "qr", data: "AB" },
            { type: "barcode", data: "8690000000011", symbology: "ean13" },
          ],
        },
        { paperWidth: 58, codePage: "pc857", cut: "none" }
      )
    );
    expect(text).toContain("1d 28 6b 03 00 31 43 04");
    expect(text).toContain("1d 68 50 1d 77 02");
  });

  test("should use the printer's own code table number and drawer pin", () => {
    const bytes = renderReceipt(
      { blocks: [], openDrawer: true },
      {
        paperWidth: 80,
        codePage: "pc857",
        codeTableNumber: 8,
        cut: "none",
        drawerPin: 5,
      }
    );
    expect(hex(bytes)).toBe("1b 40 1b 74 08 1b 64 04 1b 70 01 32 64");
    expect(
      hex(
        renderReceipt(
          { blocks: [] },
          {
            paperWidth: 80,
            codePage: "pc857",
            codeTableNumber: null,
            cut: "none",
          }
        )
      )
    ).toBe("1b 40 1b 74 0d 1b 64 04");
  });
});

describe("renderDrawerKick", () => {
  test("should open the drawer alone", () => {
    expect(hex(renderDrawerKick(5))).toBe("1b 40 1b 70 01 32 64");
    expect(hex(renderDrawerKick())).toBe("1b 40 1b 70 00 32 64");
  });
});
