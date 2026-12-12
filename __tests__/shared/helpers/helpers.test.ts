import { describe, expect, test } from "vitest";

import { at } from "../../../lib/shared/helpers/at.helper";
import {
  barRuns,
  cellsToModules,
  snapDown,
} from "../../../lib/shared/helpers/geometry.helper";
import { rasterize } from "../../../lib/shared/helpers/rasterize.helper";
import {
  escapeXml,
  fmt,
  rectPath,
} from "../../../lib/shared/helpers/svg.helper";
import {
  MM_PER_INCH,
  mmToDots,
} from "../../../lib/shared/label/units.constants";
import type { Primitive } from "../../../lib/types/label";

describe("at", () => {
  test("should read an entry and throw on a miss instead of guessing", () => {
    expect(at(["a", "b"], 1)).toBe("b");
    expect(at(new Uint8Array([7]), 0)).toBe(7);
    expect(() => at(["a"], 1)).toThrow(RangeError);
    expect(() => at(["a"], -1)).toThrow(/outside a table of 1/);
  });
});

describe("svg helpers", () => {
  test("should format numbers with at most three decimals and no -0", () => {
    expect(fmt(-0.0001)).toBe("0");
    expect(fmt(1.23456)).toBe("1.235");
    expect(fmt(2)).toBe("2");
  });

  test("should escape markup and drop the control characters XML cannot hold", () => {
    expect(escapeXml(`<'&">`)).toBe("&lt;&apos;&amp;&quot;&gt;");
    expect(escapeXml("a\tb\nc\rd")).toBe("a\tb\nc\rd");
    expect(escapeXml("a\u0000b\u0008c\u001fd")).toBe("abcd");
    expect(escapeXml("€ ş")).toBe("€ ş");
  });

  test("should draw a rectangle as a closed path", () => {
    expect(rectPath(1, 2, 3, 4)).toBe("M1 2h3v4h-3z");
  });
});

describe("geometry helpers", () => {
  test("should snap down to whole steps, never below one step", () => {
    expect(snapDown(1.7, 0.5)).toBe(1.5);
    expect(snapDown(0.2, 0.5)).toBe(0.5);
    expect(snapDown(1.7, undefined)).toBe(1.7);
    expect(snapDown(1.7, 0)).toBe(1.7);
  });

  test("should find runs of bars", () => {
    expect(barRuns("0110111")).toEqual([
      [1, 2],
      [4, 3],
    ]);
    expect(barRuns("")).toEqual([]);
    expect(cellsToModules([true, false, true])).toBe("101");
  });
});

describe("units", () => {
  test("should turn millimetres into dots", () => {
    expect(mmToDots(25.4, 203)).toBe(203);
    expect(mmToDots(10, 300)).toBe(118);
  });
});

describe("rasterize", () => {
  const dot = MM_PER_INCH / 203;
  const image: Extract<Primitive, { kind: "image" }> = {
    kind: "image",
    x: 0,
    y: 0,
    width: 4 * dot,
    height: 4 * dot,
    src: null,
    bitmap: {
      width: 2,
      height: 2,
      data: btoa(String.fromCharCode(0x80, 0x40)),
    },
  };

  test("should scale a bitmap into its box", () => {
    const raster = rasterize(image, 203);
    expect(raster?.width).toBe(4);
    expect(raster?.rows.map(cellsToModules)).toEqual([
      "1100",
      "1100",
      "0011",
      "0011",
    ]);
  });

  test("should keep the aspect ratio and centre the image in its box", () => {
    const raster = rasterize({ ...image, width: 8 * dot }, 203);
    expect(raster).toMatchObject({ width: 4, height: 4, x: 2, y: 0 });
  });

  test("should read bytes missing from short data as white", () => {
    const raster = rasterize(
      { ...image, bitmap: { width: 2, height: 2, data: btoa("\u0080") } },
      203
    );
    expect(raster?.rows.map(cellsToModules)).toEqual([
      "1100",
      "1100",
      "0000",
      "0000",
    ]);
  });

  test("should give nothing for an image without pixels", () => {
    expect(rasterize({ ...image, bitmap: null }, 203)).toBeNull();
    expect(
      rasterize({ ...image, bitmap: { width: 0, height: 2, data: "" } }, 203)
    ).toBeNull();
    expect(
      rasterize({ ...image, bitmap: { width: 2, height: 0, data: "" } }, 203)
    ).toBeNull();
  });

  test("should scale a matrix by its module, at least one dot", () => {
    const matrix = rasterize(
      { kind: "matrix", x: 0, y: 0, module: 2 * dot, cells: [[true, false]] },
      203
    );
    expect(matrix).toMatchObject({ width: 4, height: 2 });
    expect(matrix?.rows.map(cellsToModules)).toEqual(["1100", "1100"]);
    const fine = rasterize(
      { kind: "matrix", x: 0, y: 0, module: 0.01, cells: [[true, false]] },
      203
    );
    expect(fine).toMatchObject({ width: 2, height: 1 });
  });
});
