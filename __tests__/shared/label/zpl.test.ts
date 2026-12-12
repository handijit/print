import { describe, expect, test } from "vitest";

import { renderZpl, zplFieldData } from "../../../lib/shared/label/zpl";
import type { LabelTemplate } from "../../../lib/types/label";
import { BITMAP, DATA, PNG, SHELF } from "../../support/label";

describe("renderZpl", () => {
  test("should write one format per distinct label at 203 dpi", () => {
    const zpl = renderZpl(
      SHELF,
      [
        { data: DATA, copies: 3 },
        { data: DATA, copies: 0 },
        { data: { ...DATA, "product.name": "A^B~C_D" }, copies: 1 },
      ],
      { dpi: 203 }
    );
    expect(zpl.match(/\^XA/g)).toHaveLength(2);
    expect(zpl.match(/\^XZ/g)).toHaveLength(2);
    expect(zpl).toContain("^CI28");
    expect(zpl).toContain("^PW320");
    expect(zpl).toContain("^LL240");
    expect(zpl).toContain("^PQ3,0,1,Y");
    expect(zpl).toContain("^FH^FDKurşun kalem HB^FS");
    expect(zpl).toContain("^FDA_5EB_7EC_5FD^FS");
    expect(zpl).toContain(",L,0^FH^FD");
    expect(zpl).toContain(",R,0^FH^FDFiyat: 12,50 ₺^FS");
    expect(zpl).toContain(",C,0^FH^FD690001^FS");
    expect(zpl).toMatch(/\^FO\d+,\d+\^GB\d+,\d+,\d+\^FS/);
  });

  test("should print whole copies only", () => {
    const zpl = renderZpl(
      SHELF,
      [
        { data: DATA, copies: 2.9 },
        { data: DATA, copies: 0.5 },
        { data: DATA, copies: Number.NaN },
      ],
      { dpi: 203 }
    );
    expect(zpl.match(/\^XA/g)).toHaveLength(1);
    expect(zpl).toContain("^PQ2,0,1,Y");
    expect(renderZpl(SHELF, [], { dpi: 203 })).toBe("");
  });

  test("should scale to 300 dpi and draw QR codes, frames and images as graphics", () => {
    const template: LabelTemplate = {
      widthMm: 100,
      heightMm: 50,
      items: [
        {
          id: "f",
          type: "box",
          x: 0,
          y: 0,
          width: 100,
          height: 50,
          thickness: 0.5,
          filled: false,
        },
        {
          id: "q",
          type: "qr",
          x: 70,
          y: 5,
          width: 25,
          height: 25,
          value: "https://www.handijit.com",
          ecc: "M",
        },
        {
          id: "i",
          type: "image",
          x: 2,
          y: 2,
          width: 8,
          height: 1,
          src: PNG,
          bitmap: BITMAP,
        },
        {
          id: "n",
          type: "image",
          x: 2,
          y: 2,
          width: 8,
          height: 1,
          src: PNG,
          bitmap: null,
        },
      ],
    };
    const zpl = renderZpl(template, [{ data: {}, copies: 1 }], { dpi: 300 });
    expect(zpl).toContain("^PW1181");
    expect(zpl).toContain("^GB1181,591,6^FS");
    const graphics = [
      ...zpl.matchAll(/\^GFA,(\d+),(\d+),(\d+),([0-9A-F]+)\^FS/g),
    ];
    expect(graphics).toHaveLength(2);
    for (const [, total, again, rowBytes, hex] of graphics) {
      expect(total).toBe(again);
      expect(hex?.length).toBe(Number(total) * 2);
      expect(Number(total) % Number(rowBytes)).toBe(0);
    }
    // The image without a bitmap writes nothing, not an empty line.
    expect(zpl.split("\n").every((line) => line !== "")).toBe(true);
  });

  test("should keep a frame at least as wide as its own stroke", () => {
    const zpl = renderZpl(
      {
        widthMm: 10,
        heightMm: 10,
        items: [
          {
            id: "f",
            type: "box",
            x: 0,
            y: 0,
            width: 0.1,
            height: 0.1,
            thickness: 1,
            filled: false,
          },
        ],
      },
      [{ data: {}, copies: 1 }],
      { dpi: 203 }
    );
    expect(zpl).toContain("^FO0,0^GB8,8,8^FS");
  });
});

describe("zplFieldData", () => {
  test("should hex-escape the command and escape characters only", () => {
    expect(zplFieldData("a^b")).toBe("a_5Eb");
    expect(zplFieldData("~_^")).toBe("_7E_5F_5E");
    expect(zplFieldData("Şeker 1 kg")).toBe("Şeker 1 kg");
  });
});
