import { describe, expect, test } from "vitest";

import {
  measureText,
  wrapLabelText,
} from "../../../lib/shared/label/text-metrics";

const wrap = (
  text: string,
  width: number,
  fontSize: number,
  maxLines: number
): ReturnType<typeof wrapLabelText> =>
  wrapLabelText(text, { width, fontSize, maxLines });

describe("measureText", () => {
  test("should measure with Helvetica-like widths", () => {
    expect(measureText("iiii", 10)).toBeLessThan(measureText("MMMM", 10));
    expect(measureText("Ab", 10, { bold: true })).toBeGreaterThan(
      measureText("Ab", 10)
    );
    expect(measureText("i", 10)).toBeCloseTo(2.8);
    expect(measureText("f", 10)).toBeCloseTo(3.6);
    expect(measureText("m", 10)).toBeCloseTo(8.6);
    expect(measureText("0", 10)).toBeCloseTo(5.56);
    expect(measureText("Ş", 10)).toBeCloseTo(6.8);
    expect(measureText("a", 10)).toBeCloseTo(5.4);
    expect(measureText("", 10)).toBe(0);
  });
});

describe("measureText in Inter", () => {
  test("should measure with Inter's advance widths", () => {
    const inter = { font: "inter" } as const;
    expect(measureText("a", 10, inter)).toBeCloseTo(5.62);
    expect(measureText("M", 10, inter)).toBeCloseTo(9.03);
    expect(measureText("ı", 10, inter)).toBeCloseTo(2.42);
    expect(measureText("₺", 10, inter)).toBeCloseTo(5.94);
    expect(measureText("a", 10, { font: "inter", bold: true })).toBeCloseTo(
      5.81
    );
    expect(measureText("", 10, inter)).toBe(0);
  });

  test("should measure accented letters by their base letter", () => {
    const inter = { font: "inter" } as const;
    expect(measureText("Ş", 10, inter)).toBe(measureText("S", 10, inter));
    expect(measureText("İ", 10, inter)).toBe(measureText("I", 10, inter));
    expect(measureText("é", 10, inter)).toBe(measureText("e", 10, inter));
  });

  test("should measure an unknown character as an M", () => {
    const inter = { font: "inter" } as const;
    expect(measureText("漢", 10, inter)).toBe(measureText("M", 10, inter));
    expect(measureText("😀", 10, { font: "inter", bold: true })).toBe(
      measureText("M", 10, { font: "inter", bold: true })
    );
  });

  test("should wrap by the face measured", () => {
    // 21.6 mm in the printer's widths, 22.48 mm in Inter's.
    expect(wrap("aaaa aa", 22, 10, 2).lines).toEqual(["aaaa", "aa"]);
    expect(
      wrapLabelText("aaaa", { width: 22, fontSize: 10, maxLines: 2 }).lines
    ).toEqual(["aaaa"]);
    expect(
      wrapLabelText("aaaa", {
        width: 22,
        fontSize: 10,
        maxLines: 2,
        font: "inter",
      }).lines
    ).toEqual(["aaa", "a"]);
  });
});

describe("wrapLabelText", () => {
  test("should keep a text that fits on one line", () => {
    expect(wrap("kısa", 50, 3, 2)).toEqual({
      lines: ["kısa"],
      isTruncated: false,
    });
  });

  test("should wrap at spaces, every line within the width", () => {
    const wrapped = wrap("Kurşun kalem HB siyah uzun model", 20, 3, 3);
    expect(wrapped.lines.length).toBeGreaterThan(1);
    for (const line of wrapped.lines) {
      expect(measureText(line, 3)).toBeLessThanOrEqual(20 + 1e-6);
    }
  });

  test("should break a word wider than the line", () => {
    const broken = wrap("ABCDEFGHIJKLMNOPQRSTUVWXYZ", 10, 3, 10);
    expect(broken.lines.join("")).toBe("ABCDEFGHIJKLMNOPQRSTUVWXYZ");
    expect(broken.lines.length).toBeGreaterThan(1);
    // Not even one character fits: one character a line.
    expect(wrap("WMW", 1, 3, 5).lines).toEqual(["W", "M", "W"]);
  });

  test("should cut with an ellipsis beyond the last line", () => {
    const cut = wrap("bir iki üç dört beş altı yedi sekiz", 12, 3, 1);
    expect(cut.isTruncated).toBe(true);
    expect(cut.lines).toHaveLength(1);
    expect(cut.lines[0]?.endsWith("…")).toBe(true);
    expect(measureText(cut.lines[0] ?? "", 3)).toBeLessThanOrEqual(12);
    // Too narrow for any character and the ellipsis: the ellipsis alone.
    expect(wrap("ab cd", 0.1, 3, 1).lines).toEqual(["…"]);
  });

  test("should break at line breaks and drop trailing empty lines", () => {
    expect(wrap("üst\nalt", 50, 3, 3).lines).toEqual(["üst", "alt"]);
    expect(wrap("üst\n\nalt", 50, 3, 3).lines).toEqual(["üst", "", "alt"]);
    expect(wrap("üst\n\n", 50, 3, 3).lines).toEqual(["üst"]);
  });

  test("should treat a line limit below one, or not a number, as one", () => {
    expect(wrap("", 50, 3, 0)).toEqual({ lines: [""], isTruncated: false });
    expect(wrap("a\nb", 50, 3, 0).lines).toEqual(["a…"]);
    expect(wrap("a\nb", 50, 3, Number.NaN).lines).toEqual(["a…"]);
    expect(wrap("a\nb\nc", 50, 3, 2.7).lines).toEqual(["a", "b…"]);
  });

  test("should measure bold text wider", () => {
    const text = "Kurşun kalem HB siyah";
    const regular = wrapLabelText(text, {
      width: 25,
      fontSize: 3,
      maxLines: 5,
    });
    const bold = wrapLabelText(text, {
      width: 25,
      fontSize: 3,
      maxLines: 5,
      bold: true,
    });
    expect(bold.lines.length).toBeGreaterThanOrEqual(regular.lines.length);
  });
});
