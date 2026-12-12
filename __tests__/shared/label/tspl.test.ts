import { describe, expect, test } from "vitest";

import { encodeQr } from "../../../lib/shared/barcode/qr";
import {
  barRuns,
  cellsToModules,
} from "../../../lib/shared/helpers/geometry.helper";
import { renderTspl, tsplString } from "../../../lib/shared/label/tspl";
import type { LabelTemplate } from "../../../lib/types/label";
import { BITMAP, DATA, PNG, SHELF, text } from "../../support/label";

describe("renderTspl", () => {
  test("should write a header and CLS…PRINT per distinct label", () => {
    const tspl = renderTspl(
      SHELF,
      [
        { data: { ...DATA, "product.name": 'Kalem "HB"' }, copies: 2 },
        { data: DATA, copies: 0 },
      ],
      { dpi: 203, gapMm: 3, direction: 1 }
    );
    const lines = tspl.split("\r\n");
    expect(lines.slice(0, 5)).toEqual([
      "SIZE 40 mm,30 mm",
      "GAP 3 mm,0 mm",
      "DIRECTION 1,0",
      "REFERENCE 0,0",
      "CODEPAGE UTF-8",
    ]);
    expect(lines.filter((line) => line === "CLS")).toHaveLength(1);
    expect(lines).toContain("PRINT 1,2");
    expect(lines.at(-1)).toBe("");
    expect(tspl).toContain('"0",0,10,10,1,"Kalem \\["]HB\\["]"');
    expect(tspl).toContain(',"0",0,8,8,3,"Fiyat: 12,50 ₺"');
    expect(tspl).toMatch(/BAR \d+,\d+,\d+,\d+/);
  });

  test("should merge equal rows of a QR code into taller bars and frame boxes", () => {
    const template: LabelTemplate = {
      widthMm: 60,
      heightMm: 40,
      items: [
        {
          id: "q",
          type: "qr",
          x: 5,
          y: 5,
          width: 30,
          height: 30,
          value: "https://www.handijit.com",
          ecc: "M",
        },
        {
          id: "f",
          type: "box",
          x: 0,
          y: 0,
          width: 60,
          height: 40,
          thickness: 0.5,
          filled: false,
        },
        text({ id: "c", align: "center", text: "Orta" }),
        {
          id: "i",
          type: "image",
          x: 40,
          y: 2,
          width: 8,
          height: 1,
          src: PNG,
          bitmap: BITMAP,
        },
        {
          id: "n",
          type: "image",
          x: 40,
          y: 2,
          width: 8,
          height: 1,
          src: PNG,
          bitmap: null,
        },
      ],
    };
    const tspl = renderTspl(template, [{ data: {}, copies: 1 }], { dpi: 203 });
    expect(tspl).toContain("GAP 2 mm,0 mm");
    expect(tspl).not.toContain("DIRECTION");
    expect(tspl).toContain("BOX 0,0,480,320,4");
    expect(tspl).toContain(',2,"Orta"');
    const code = encodeQr("https://www.handijit.com");
    const qrRuns = code.modules.reduce(
      (sum, row) => sum + barRuns(cellsToModules(row)).length,
      0
    );
    const bars = tspl.split("\r\n").filter((line) => line.startsWith("BAR "));
    // One bar per run per module row (each module row is several dots tall), one for the image.
    expect(bars).toHaveLength(qrRuns + 1);
  });

  test("should print whole copies only", () => {
    const tspl = renderTspl(SHELF, [{ data: DATA, copies: 1.5 }], { dpi: 300 });
    expect(tspl).toContain("PRINT 1,1");
    expect(
      renderTspl(SHELF, [{ data: DATA, copies: 0.5 }], { dpi: 300 })
    ).not.toContain("CLS");
  });
});

describe("tsplString", () => {
  test('should write double quotes as \\["]', () => {
    expect(tsplString('a"b')).toBe('"a\\["]b"');
    expect(tsplString("Şeker")).toBe('"Şeker"');
  });

  test("should drop control characters, so a value cannot start a command", () => {
    expect(tsplString("A\r\nPRINT 1,999\u0000\u007f")).toBe('"APRINT 1,999"');
  });
});
