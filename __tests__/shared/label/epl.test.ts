import { describe, expect, test } from "vitest";

import { renderEpl } from "../../../lib/shared/label/epl";
import type { LabelTemplate } from "../../../lib/types/label";
import { BITMAP, DATA, PNG, SHELF, text } from "../../support/label";

const linesOf = (bytes: Uint8Array): string[] =>
  new TextDecoder("latin1").decode(bytes).split("\n");

describe("renderEpl", () => {
  test("should write the setup, then N, the drawing and P per distinct label", () => {
    const lines = linesOf(
      renderEpl(
        SHELF,
        [
          { data: DATA, copies: 2.7 },
          { data: DATA, copies: 0 },
          { data: { ...DATA, "product.name": 'A"B\\C' }, copies: 1 },
        ],
        { dpi: 203, direction: 1 }
      )
    );
    // The theme's 2 mm label gap is 16 dots at 203 dpi.
    expect(lines.slice(0, 6)).toEqual([
      "",
      "I8,6,001",
      "ZB",
      "q320",
      "Q240,16",
      "N",
    ]);
    expect(lines.filter((line) => line === "N")).toHaveLength(2);
    expect(lines.filter((line) => line.startsWith("P"))).toEqual(["P2", "P1"]);
    // Text in a fixed-pitch font, Turkish in DOS 857, quotes and backslashes escaped.
    expect(
      lines.some(
        (line) => line.startsWith("A16,16,0,") && line.includes("KurŸun")
      )
    ).toBe(true);
    expect(lines.some((line) => line.includes('A\\"B\\\\C'))).toBe(true);
    // The barcode as lines of dots.
    expect(
      lines.filter((line) => line.startsWith("LO")).length
    ).toBeGreaterThan(20);
  });

  test("should follow the code page, the gap range, direction 0 and 300 dpi", () => {
    const template: LabelTemplate = { widthMm: 40, heightMm: 30, items: [] };
    const header = (options: Parameters<typeof renderEpl>[2]): string[] =>
      linesOf(renderEpl(template, [], options)).slice(1, -1);
    expect(
      header({ dpi: 203, codePage: "wpc1254", gapMm: 0, direction: 0 })
    ).toEqual(["I8,E,001", "ZT", "q320", "Q240,0"]);
    expect(header({ dpi: 300, codePage: "pc437", gapMm: 1 })).toEqual([
      "I8,0,001",
      "q472",
      "Q354,18",
    ]);
    expect(header({ dpi: 203, gapMm: 50 })).toEqual([
      "I8,6,001",
      "q320",
      "Q240,240",
    ]);
  });

  test("should split more than 65535 copies and draw frames, aligned text, codes and images", () => {
    const template: LabelTemplate = {
      widthMm: 60,
      heightMm: 40,
      items: [
        {
          id: "f",
          type: "box",
          x: 1,
          y: 1,
          width: 58,
          height: 38,
          thickness: 0.5,
          filled: false,
        },
        {
          id: "fill",
          type: "box",
          x: 2,
          y: 2,
          width: 0.01,
          height: 0.01,
          thickness: 0,
          filled: true,
        },
        text({
          id: "c",
          x: 2,
          y: 2,
          width: 56,
          text: "Orta",
          align: "center",
          maxLines: 1,
        }),
        text({
          id: "r",
          x: 2,
          y: 10,
          width: 56,
          text: "Sağ",
          align: "right",
          maxLines: 1,
        }),
        text({
          id: "long",
          x: 2,
          y: 20,
          width: 3,
          height: 3,
          fontSize: 30,
          text: "Çok uzun bir yazı",
          maxLines: 1,
        }),
        {
          id: "q",
          type: "qr",
          x: 30,
          y: 20,
          width: 15,
          height: 15,
          value: "A",
          ecc: "M",
        },
        {
          id: "d",
          type: "datamatrix",
          x: 45,
          y: 20,
          width: 12,
          height: 12,
          value: "A1",
          gs1: false,
        },
        {
          id: "i",
          type: "image",
          x: 2,
          y: 30,
          width: 8,
          height: 1,
          src: PNG,
          bitmap: BITMAP,
        },
        {
          id: "none",
          type: "image",
          x: 2,
          y: 30,
          width: 8,
          height: 1,
          src: PNG,
          bitmap: null,
        },
      ],
    };
    const lines = linesOf(
      renderEpl(template, [{ data: {}, copies: 70000 }], { dpi: 300 })
    );
    expect(lines.filter((line) => line.startsWith("P"))).toEqual([
      "P65535",
      "P4465",
    ]);
    expect(lines.some((line) => line.startsWith("X12,12,6,"))).toBe(true);
    expect(lines.some((line) => line.startsWith("LO24,24,1,1"))).toBe(true);
    const textLines = lines.filter((line) => line.startsWith("A"));
    expect(textLines).toHaveLength(3);
    // Centred and right-aligned text start further in than the box's left edge.
    expect(Number(textLines[0]?.slice(1).split(",")[0])).toBeGreaterThan(24);
    expect(Number(textLines[1]?.slice(1).split(",")[0])).toBeGreaterThan(
      Number(textLines[0]?.slice(1).split(",")[0])
    );
    // A text wider than its box keeps what fits in the smallest font.
    expect(textLines[2]).toMatch(/^A24,236,0,1,1,1,N,"/);
    expect(
      lines.filter((line) => line.startsWith("LO")).length
    ).toBeGreaterThan(30);
  });
});
