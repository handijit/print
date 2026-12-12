import { describe, expect, test } from "vitest";

import { encodeEan13 } from "../../../lib/shared/barcode/ean";
import type { QrEcc } from "../../../lib/types/barcode";
import { barRuns } from "../../../lib/shared/helpers/geometry.helper";
import { layoutLabel } from "../../../lib/shared/label/layout-label";
import { MM_PER_INCH } from "../../../lib/shared/label/units.constants";
import type { LabelTemplate, Primitive } from "../../../lib/types/label";
import { barcode, BITMAP, DATA, PNG, SHELF, text } from "../../support/label";

const textsOf = (primitives: Primitive[]): string[] =>
  primitives.flatMap((primitive) =>
    primitive.kind === "text" ? [primitive.text] : []
  );

describe("layoutLabel", () => {
  test("should lay out a shelf label and warn about nothing", () => {
    const { primitives, warnings } = layoutLabel(SHELF, DATA);
    expect(warnings).toEqual([]);
    expect(textsOf(primitives)).toContain("Kurşun kalem HB");
    expect(textsOf(primitives)).toContain("Fiyat: 12,50 ₺");
    // EAN-13: 30 bars and three groups of digits.
    expect(primitives.filter((p) => p.kind === "rect")).toHaveLength(
      barRuns(encodeEan13(DATA.barcode).modules).length
    );
    expect(textsOf(primitives).filter((t) => /^\d+$/.test(t))).toHaveLength(3);
  });

  test("should wrap in the face asked for", () => {
    // "aaaa" at 10 pt: 7.62 mm in the printer's widths, 7.93 mm in Inter's.
    const template: LabelTemplate = {
      widthMm: 40,
      heightMm: 30,
      items: [text({ text: "aaaa", width: 7.8, height: 20, maxLines: 3 })],
    };
    expect(textsOf(layoutLabel(template, {}).primitives)).toEqual(["aaaa"]);
    expect(
      textsOf(layoutLabel(template, {}, { font: "inter" }).primitives)
    ).toEqual(["aaa", "a"]);
  });

  test("should place wrapped lines one line height apart, skipping empty ones", () => {
    const template: LabelTemplate = {
      widthMm: 40,
      heightMm: 30,
      items: [text({ text: "üst\n\nalt", height: 20, maxLines: 3 })],
    };
    const lines = layoutLabel(template, {}).primitives;
    expect(lines.map((p) => (p.kind === "text" ? [p.text, p.y] : []))).toEqual([
      ["üst", 2],
      ["alt", 2 + 2 * 10 * (25.4 / 72) * 1.15],
    ]);
    // A field without a value leaves no primitive.
    expect(
      layoutLabel({ ...template, items: [text({ text: "{none}" })] }, {})
        .primitives
    ).toEqual([]);
  });

  test("should snap bars to whole printer dots", () => {
    for (const dpi of [203, 300] as const) {
      const { primitives } = layoutLabel(SHELF, DATA, { dpi });
      const dots = (mm: number): number => (mm * dpi) / MM_PER_INCH;
      for (const primitive of primitives) {
        if (primitive.kind === "rect") {
          expect(
            Math.abs(dots(primitive.x) - Math.round(dots(primitive.x)))
          ).toBeLessThan(1e-6);
          expect(
            Math.abs(dots(primitive.width) - Math.round(dots(primitive.width)))
          ).toBeLessThan(1e-6);
        }
      }
    }
  });

  test("should snap nothing for a resolution that is not a positive number", () => {
    expect(layoutLabel(SHELF, DATA, { dpi: 0 })).toEqual(
      layoutLabel(SHELF, DATA)
    );
    expect(layoutLabel(SHELF, DATA, { dpi: -203 })).toEqual(
      layoutLabel(SHELF, DATA)
    );
  });

  test("should warn about empty, invalid, cramped, cut and misplaced items", () => {
    const template: LabelTemplate = {
      widthMm: 30,
      heightMm: 20,
      items: [
        barcode({ id: "empty", value: "{none}", y: 2, width: 26, height: 10 }),
        barcode({
          id: "invalid",
          symbology: "ean13",
          value: "123",
          y: 2,
          width: 26,
          height: 10,
        }),
        barcode({
          id: "cramped",
          symbology: "ean13",
          y: 2,
          width: 5,
          height: 10,
        }),
        text({
          id: "cut",
          width: 5,
          height: 4,
          maxLines: 1,
          text: "çok uzun bir ürün adı",
        }),
        text({ id: "right", x: 25, width: 10, text: "a" }),
        text({ id: "left", x: -1, width: 10, text: "a" }),
        text({ id: "top", y: -1, width: 26, text: "a" }),
        text({ id: "bottom", y: 15, height: 8, width: 26, text: "a" }),
        text({ id: "edge", x: 0, y: 0, width: 30.005, height: 20 }),
        {
          id: "qr-empty",
          type: "qr",
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          value: " ",
          ecc: "M",
        },
        {
          id: "qr-long",
          type: "qr",
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          value: "x".repeat(3000),
          ecc: "H",
        },
        {
          id: "qr-tiny",
          type: "qr",
          x: 0,
          y: 0,
          width: 2,
          height: 2,
          value: "https://www.handijit.com",
          ecc: "M",
        },
        {
          id: "img",
          type: "image",
          x: 0,
          y: 0,
          width: 5,
          height: 5,
          src: "javascript:alert(1)",
          bitmap: null,
        },
      ],
    };
    const { warnings, primitives } = layoutLabel(template, DATA, { dpi: 203 });
    expect(
      warnings.map((warning) => `${warning.itemId}:${warning.code}`)
    ).toEqual([
      "empty:EMPTY_VALUE",
      "invalid:INVALID_VALUE",
      "cramped:CRAMPED",
      "cut:TEXT_TRUNCATED",
      "right:OUT_OF_BOUNDS",
      "left:OUT_OF_BOUNDS",
      "top:OUT_OF_BOUNDS",
      "bottom:OUT_OF_BOUNDS",
      "qr-empty:EMPTY_VALUE",
      "qr-long:INVALID_VALUE",
      "qr-tiny:CRAMPED",
      "img:IMAGE_NOT_PRINTABLE",
    ]);
    expect(warnings.find((w) => w.itemId === "invalid")?.detail).toBe(
      "INVALID_LENGTH"
    );
    expect(warnings.find((w) => w.itemId === "qr-long")?.detail).toBe(
      "TOO_LONG"
    );
    expect(warnings.find((w) => w.itemId === "empty")?.detail).toBe("");
    // An image that is not a data URL a renderer may load keeps its box but loses its source.
    const image = primitives.find((p) => p.kind === "image");
    expect(image).toMatchObject({ kind: "image", src: null });
  });

  test("should not swallow an error that is not about the value", () => {
    const unknownSymbology: LabelTemplate = {
      widthMm: 30,
      heightMm: 20,
      items: [barcode({ symbology: "upca" as "ean13" })],
    };
    expect(() => layoutLabel(unknownSymbology, DATA)).toThrow(TypeError);
    const unknownLevel: LabelTemplate = {
      widthMm: 30,
      heightMm: 20,
      items: [
        {
          id: "q",
          type: "qr",
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          value: "A",
          ecc: "X" as QrEcc,
        },
      ],
    };
    expect(() => layoutLabel(unknownLevel, DATA)).toThrow(TypeError);
  });

  test("should spread EAN digits but not Code 128 text", () => {
    const template: LabelTemplate = {
      widthMm: 60,
      heightMm: 40,
      items: [
        barcode({ id: "one", symbology: "code128", value: "A" }),
        barcode({ id: "two", symbology: "code128", value: "AB", y: 26 }),
      ],
    };
    const fits = layoutLabel(template, {}).primitives.flatMap((p) =>
      p.kind === "text" ? [[p.text, p.fit, p.align]] : []
    );
    expect(fits).toEqual([
      ["A", false, "center"],
      ["AB", false, "center"],
    ]);
    const ean = layoutLabel(SHELF, DATA).primitives.flatMap((p) =>
      p.kind === "text" && /^\d+$/.test(p.text)
        ? [[p.text, p.fit, p.align]]
        : []
    );
    expect(ean).toEqual([
      ["8", false, "right"],
      ["690001", true, "center"],
      ["000011", true, "center"],
    ]);
  });

  test("should draw lines, boxes and images", () => {
    const template: LabelTemplate = {
      widthMm: 50,
      heightMm: 30,
      items: [
        {
          id: "h",
          type: "line",
          x: 1,
          y: 2,
          width: 40,
          height: 0,
          orientation: "horizontal",
          thickness: 0.3,
        },
        {
          id: "v",
          type: "line",
          x: 1,
          y: 2,
          width: 0,
          height: 20,
          orientation: "vertical",
          thickness: 0.3,
        },
        {
          id: "f",
          type: "box",
          x: 0,
          y: 0,
          width: 50,
          height: 30,
          thickness: 0.5,
          filled: false,
        },
        {
          id: "s",
          type: "box",
          x: 1,
          y: 1,
          width: 5,
          height: 5,
          thickness: 0.5,
          filled: true,
        },
        {
          id: "i",
          type: "image",
          x: 10,
          y: 10,
          width: 8,
          height: 4,
          src: PNG,
          bitmap: BITMAP,
        },
      ],
    };
    const { primitives, warnings } = layoutLabel(template, {});
    expect(warnings).toEqual([]);
    expect(primitives).toEqual([
      { kind: "rect", x: 1, y: 2, width: 40, height: 0.3 },
      { kind: "rect", x: 1, y: 2, width: 0.3, height: 20 },
      { kind: "frame", x: 0, y: 0, width: 50, height: 30, thickness: 0.5 },
      { kind: "rect", x: 1, y: 1, width: 5, height: 5 },
      {
        kind: "image",
        x: 10,
        y: 10,
        width: 8,
        height: 4,
        src: PNG,
        bitmap: BITMAP,
      },
    ]);
  });

  test("should keep lines and frames at least one printer dot thick", () => {
    const template: LabelTemplate = {
      widthMm: 50,
      heightMm: 30,
      items: [
        {
          id: "h",
          type: "line",
          x: 1,
          y: 2,
          width: 40,
          height: 0,
          orientation: "horizontal",
          thickness: 0.01,
        },
        {
          id: "f",
          type: "box",
          x: 0,
          y: 0,
          width: 50,
          height: 30,
          thickness: 0.01,
          filled: false,
        },
      ],
    };
    const dot = MM_PER_INCH / 203;
    expect(layoutLabel(template, {}, { dpi: 203 }).primitives).toEqual([
      { kind: "rect", x: 1, y: 2, width: 40, height: dot },
      { kind: "frame", x: 0, y: 0, width: 50, height: 30, thickness: dot },
    ]);
  });
});
