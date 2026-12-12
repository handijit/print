import { describe, expect, test } from "vitest";

import {
  bindText,
  fieldsOf,
  templateFields,
} from "../../../lib/shared/label/bindings";
import type { LabelData, LabelTemplate } from "../../../lib/types/label";
import { barcode, DATA, PNG, text } from "../../support/label";

describe("fieldsOf", () => {
  test("should list the bound fields in order without repeats", () => {
    expect(fieldsOf("{a} and {b.c} and {a}")).toEqual(["a", "b.c"]);
    expect(fieldsOf("no fields, {not a field} {}")).toEqual([]);
  });
});

describe("templateFields", () => {
  test("should collect the fields of texts, barcodes and QR codes only", () => {
    const template: LabelTemplate = {
      widthMm: 50,
      heightMm: 25,
      items: [
        text(),
        barcode(),
        {
          id: "q",
          type: "qr",
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          value: "{variant.sku}",
          ecc: "M",
        },
        {
          id: "l",
          type: "line",
          x: 0,
          y: 0,
          width: 10,
          height: 0,
          orientation: "horizontal",
          thickness: 0.3,
        },
        {
          id: "i",
          type: "image",
          x: 0,
          y: 0,
          width: 1,
          height: 1,
          src: PNG,
          bitmap: null,
        },
      ],
    };
    expect(templateFields(template)).toEqual([
      "product.name",
      "barcode",
      "variant.sku",
    ]);
  });
});

describe("bindText", () => {
  test("should fill fields and leave a missing one empty", () => {
    expect(bindText("Fiyat: {price} {missing}", DATA)).toBe("Fiyat: 12,50 ₺ ");
  });

  test("should read only the data's own fields, never a prototype member", () => {
    expect(bindText("[{constructor}][{toString}][{__proto__}]", {})).toBe(
      "[][][]"
    );
    const nullPrototype: LabelData = Object.assign(Object.create(null), {
      a: "1",
    }) as LabelData;
    expect(bindText("{a}", nullPrototype)).toBe("1");
  });

  test("should print nothing for a field whose value is missing at run time", () => {
    expect(bindText("[{a}]", { a: undefined } as unknown as LabelData)).toBe(
      "[]"
    );
  });
});
