import { describe, expect, test } from "vitest";

import {
  BarcodeError,
  bindText,
  gs1CheckDigit,
  layoutLabel,
  renderLabelSvg,
  renderTspl,
  renderZpl,
  tsplString,
  wrapReceiptText,
} from "../lib/index";
import { DATA, SHELF } from "./support/label";

// Each test names a fault of the print core this package was extracted from (Stok Takip
// Programı, src/main/platform/print and devices) that 0.1.0 fixes. docs/PROGRAM_MIGRATION.md
// lists them for the switch.

describe("0.1.0", () => {
  test("a carriage return in a value ended a TSPL string and started a command", () => {
    expect(tsplString("x\r\nPRINT 1,999")).toBe('"xPRINT 1,999"');
    const tspl = renderTspl(
      SHELF,
      [{ data: { ...DATA, price: "1\r\nPRINT 1,999" }, copies: 1 }],
      { dpi: 203 }
    );
    expect(
      tspl.split("\r\n").filter((line) => line.startsWith("PRINT"))
    ).toEqual(["PRINT 1,1"]);
  });

  test("a control character in a value made the label SVG unparseable", () => {
    const { svg } = renderLabelSvg(SHELF, {
      ...DATA,
      "product.name": "a\u0001b",
    });
    expect(svg).toContain(">ab<");
  });

  test("a {constructor} binding printed the source of Object", () => {
    expect(bindText("{constructor}", {})).toBe("");
  });

  test("gs1CheckDigit returned NaN for a value with a letter", () => {
    expect(() => gs1CheckDigit("12a")).toThrow(BarcodeError);
  });

  test("a character wider than a receipt line left an empty line after it", () => {
    expect(wrapReceiptText("ab", 0)).toEqual(["a", "b"]);
  });

  test("fractional copies reached the printer as ^PQ2.5 and PRINT 1,2.5", () => {
    const pages = [{ data: DATA, copies: 2.5 }];
    expect(renderZpl(SHELF, pages, { dpi: 203 })).toContain("^PQ2,0,1,Y");
    expect(renderTspl(SHELF, pages, { dpi: 203 })).toContain("PRINT 1,2\r\n");
  });

  test("a resolution of 0 dpi made lines and bars infinitely thick", () => {
    const { primitives } = layoutLabel(
      {
        ...SHELF,
        items: [
          ...SHELF.items,
          {
            id: "line",
            type: "line",
            x: 1,
            y: 1,
            width: 10,
            height: 0,
            orientation: "horizontal",
            thickness: 0.3,
          },
        ],
      },
      DATA,
      { dpi: 0 }
    );
    const numbers = primitives.flatMap((p) =>
      Object.values(p).filter((value) => typeof value === "number")
    );
    expect(numbers.every(Number.isFinite)).toBe(true);
  });
});
