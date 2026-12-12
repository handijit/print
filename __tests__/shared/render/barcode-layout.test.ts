import { describe, expect, test } from "vitest";

import { encodeCode128 } from "../../../lib/shared/barcode/code128";
import { encodeEan13, encodeEan8 } from "../../../lib/shared/barcode/ean";
import { encodeItf14 } from "../../../lib/shared/barcode/itf14";
import { encodeQr } from "../../../lib/shared/barcode/qr";
import { barRuns } from "../../../lib/shared/helpers/geometry.helper";
import {
  layoutLinear,
  layoutQr,
  linearRects,
} from "../../../lib/shared/render/barcode-layout";

const BOX = { x: 0, y: 0, width: 100, height: 30 };

describe("layoutLinear", () => {
  test("should centre the bars in the box, quiet zones included", () => {
    const code = encodeEan13("869000100001");
    const layout = layoutLinear(code, BOX);
    expect(layout.module).toBeCloseTo(100 / (95 + 22));
    expect(layout.left).toBeCloseTo(layout.module * 11);
    expect(layout.isCramped).toBe(false);
    expect(layout.showText).toBe(true);
    expect(layout.fontSize).toBeCloseTo(layout.module * 9);
  });

  test("should split EAN-13 digits into three groups and EAN-8 into two", () => {
    const ean13 = layoutLinear(encodeEan13("869000100001"), BOX);
    expect(ean13.texts.map((piece) => [piece.text, piece.anchor])).toEqual([
      ["8", "end"],
      ["690001", "middle"],
      ["000011", "middle"],
    ]);
    // Guard bars run down into the text.
    expect(ean13.guardHeight).toBeGreaterThan(ean13.barHeight);
    const ean8 = layoutLinear(encodeEan8("9638507"), {
      x: 0,
      y: 0,
      width: 30,
      height: 15,
    });
    expect(ean8.texts.map((piece) => piece.text)).toEqual(["9638", "5074"]);
  });

  test("should write Code 128 and ITF-14 data as one centred run", () => {
    const code128 = layoutLinear(encodeCode128("A-1"), BOX);
    expect(code128.texts).toEqual([
      expect.objectContaining({ text: "A-1", anchor: "middle" }),
    ]);
    expect(code128.guardHeight).toBe(code128.barHeight);
  });

  test("should draw ITF-14 bearer bars two modules thick", () => {
    const itf = encodeItf14("1540014128876");
    const layout = layoutLinear(itf, BOX, { showText: true });
    expect(layout.bearer).toBeCloseTo(layout.module * 2);
    expect(linearRects(itf, layout, BOX)).toHaveLength(
      barRuns(itf.modules).length + 4
    );
    expect(layout.texts).toEqual([
      expect.objectContaining({ text: "15400141288763" }),
    ]);
    // A module is never below one dot, so the bearer is two whole dots or more.
    const coarse = layoutLinear(itf, BOX, { dot: 2 });
    expect(coarse.module).toBe(2);
    expect(coarse.bearer).toBe(4);
  });

  test("should leave out the text and its room when asked", () => {
    const layout = layoutLinear(encodeEan13("869000100001"), BOX, {
      showText: false,
    });
    expect(layout.texts).toEqual([]);
    expect(layout.fontSize).toBe(0);
    expect(layout.barHeight).toBe(30);
    expect(layout.guardHeight).toBe(layout.barHeight);
  });

  test("should snap to printer dots and say when the box is too small", () => {
    const dot = 25.4 / 203;
    const roomy = layoutLinear(encodeEan13("869000100001"), BOX, { dot });
    expect((roomy.module / dot) % 1).toBeCloseTo(0);
    expect((roomy.left / dot) % 1).toBeCloseTo(0);
    expect(roomy.isCramped).toBe(false);
    const cramped = layoutLinear(
      encodeEan13("869000100001"),
      { ...BOX, width: 5 },
      { dot }
    );
    expect(cramped.isCramped).toBe(true);
    expect(cramped.module).toBe(dot);
  });

  test("should take a font size and hold it to 40 % of the box", () => {
    const code = encodeEan13("869000100001");
    expect(layoutLinear(code, BOX, { fontSize: 3 }).fontSize).toBe(3);
    expect(layoutLinear(code, BOX, { fontSize: 50 }).fontSize).toBe(12);
  });
});

describe("layoutQr", () => {
  test("should centre a square symbol in its box", () => {
    const code = encodeQr("A");
    const layout = layoutQr(code, { x: 0, y: 0, width: 10, height: 20 });
    expect(layout.module).toBeCloseTo(10 / 21);
    expect(layout.left).toBeCloseTo(0);
    expect(layout.top).toBeCloseTo(5);
    expect(layout.isCramped).toBe(false);
    expect(
      layoutQr(code, { x: 0, y: 0, width: 10, height: 20 }, 4).left
    ).toBeGreaterThan(0);
  });

  test("should snap to dots and say when a module would be smaller than one", () => {
    const code = encodeQr("A");
    const snapped = layoutQr(
      code,
      { x: 1, y: 1, width: 10, height: 10 },
      0,
      0.125
    );
    expect((snapped.module / 0.125) % 1).toBe(0);
    expect((snapped.left / 0.125) % 1).toBe(0);
    expect(
      layoutQr(code, { x: 0, y: 0, width: 1, height: 1 }, 0, 0.125).isCramped
    ).toBe(true);
  });
});
