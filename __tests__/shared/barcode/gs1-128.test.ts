import { describe, expect, test } from "vitest";

import { BarcodeError } from "../../../lib/shared/barcode/barcode-error";
import { encodeEan13 } from "../../../lib/shared/barcode/ean";
import { encodeGs1128 } from "../../../lib/shared/barcode/gs1-128";
import {
  readVariableMeasureEan13,
  variableMeasureEan13,
} from "../../../lib/shared/barcode/variable-measure";
import type { VariableMeasureRule } from "../../../lib/shared/barcode/variable-measure";
import {
  gs1ElementString,
  gs1HumanReadable,
} from "../../../lib/shared/gs1/element-string";
import { parseGs1 } from "../../../lib/shared/gs1/parse-gs1";
import { readCode128 } from "../../support/read-code128";

const GS = "\x1D";

const codeOf = (work: () => unknown): string => {
  try {
    work();
    return "none";
  } catch (error) {
    if (!(error instanceof BarcodeError)) throw error;
    return error.code;
  }
};

describe("encodeGs1128", () => {
  test("should start with FNC1, put FNC1 after a variable element and read back", () => {
    const code = encodeGs1128("(01)08690001000011(10)L24A(17)270101");
    expect(code).toMatchObject({
      symbology: "gs1-128",
      data: `010869000100001110L24A${GS}17270101`,
      text: "(01)08690001000011(10)L24A(17)270101",
      quietZone: 10,
      guards: [],
      bearer: false,
    });
    expect(readCode128(code.modules)).toEqual({ text: code.data, gs1: true });
    // What a scanner sends after ]C1 parses back to the same elements.
    const parsed = parseGs1(`]C1${code.data}`);
    expect(parsed).toMatchObject({
      ok: true,
      data: { gtin: "08690001000011", lot: "L24A", expiry: "2027-01-01" },
    });
  });

  test("should take a list of elements and widen a short GTIN to 14 digits", () => {
    const code = encodeGs1128([
      { ai: "01", value: "8690001000011" },
      { ai: "3103", value: "001250" },
    ]);
    expect(code.data).toBe("0108690001000011" + "3103001250");
    expect(readCode128(code.modules).text).toBe(code.data);
  });

  test("should refuse what GS1 does not allow", () => {
    expect(codeOf(() => encodeGs1128(""))).toBe("EMPTY");
    expect(codeOf(() => encodeGs1128([]))).toBe("EMPTY");
    expect(codeOf(() => encodeGs1128("01086900010000"))).toBe("UNKNOWN_AI");
    expect(codeOf(() => encodeGs1128([{ ai: "88", value: "1" }]))).toBe(
      "UNKNOWN_AI"
    );
    expect(codeOf(() => encodeGs1128("(01)08690001000012"))).toBe(
      "INVALID_CHECK_DIGIT"
    );
    expect(codeOf(() => encodeGs1128("(17)271301"))).toBe("INVALID_DATE");
    expect(codeOf(() => encodeGs1128("(10)ÇAY"))).toBe("INVALID_CHARACTERS");
    expect(
      codeOf(() => encodeGs1128("(01)08690001000011(02)08690001000011"))
    ).toBe("INVALID_COMBINATION");
    expect(codeOf(() => encodeGs1128("(01)08690001000011(37)5"))).toBe(
      "INVALID_COMBINATION"
    );
    expect(codeOf(() => encodeGs1128("(3102)001250(3103)001250"))).toBe(
      "INVALID_COMBINATION"
    );
    expect(codeOf(() => encodeGs1128("(10)A(10)B"))).toBe(
      "INVALID_COMBINATION"
    );
    // Different measures and a measure beside a non-measure go together.
    expect(codeOf(() => encodeGs1128("(3103)001250(3303)001300"))).toBe("none");
    expect(
      codeOf(() =>
        encodeGs1128(`(10)${"A".repeat(20)}(21)${"B".repeat(20)}(90)ABCDEF`)
      )
    ).toBe("TOO_LONG");
  });
});

describe("gs1ElementString and gs1HumanReadable", () => {
  test("should write what a scanner sends and the bracketed line", () => {
    const input = "(10)L1(21)S9(17)270101";
    expect(gs1ElementString(input)).toBe(`10L1${GS}21S9${GS}17270101`);
    expect(gs1HumanReadable(input)).toBe("(10)L1(21)S9(17)270101");
    expect(() => gs1ElementString("(01)1")).toThrow(BarcodeError);
  });
});

describe("variable-measure EAN-13", () => {
  const WEIGHT: VariableMeasureRule = {
    prefix: "27",
    itemDigits: 5,
    valueDigits: 5,
    decimals: 3,
    kind: "weight",
  };
  const PRICE: VariableMeasureRule = {
    prefix: "280",
    itemDigits: 4,
    valueDigits: 5,
    decimals: 2,
    kind: "price",
  };

  test("should write a scale's code and read it back", () => {
    const code = variableMeasureEan13(WEIGHT, "123", 1250);
    expect(code).toHaveLength(13);
    expect(code.startsWith("270012301250")).toBe(true);
    expect(encodeEan13(code).data).toBe(code);
    expect(readVariableMeasureEan13(` ${code} `, [PRICE, WEIGHT])).toEqual({
      rule: WEIGHT,
      item: "00123",
      units: 1250,
    });
    const price = variableMeasureEan13(PRICE, "77", 4990);
    expect(readVariableMeasureEan13(price, [PRICE, WEIGHT])).toMatchObject({
      rule: PRICE,
      item: "0077",
      units: 4990,
    });
  });

  test("should read nothing for a code no rule takes or one that is wrong", () => {
    expect(readVariableMeasureEan13("8690001000011", [WEIGHT])).toBeNull();
    expect(readVariableMeasureEan13("2700123012501", [WEIGHT])).toBeNull();
    expect(readVariableMeasureEan13("27001230125", [WEIGHT])).toBeNull();
  });

  test("should refuse a rule, an item or a value that cannot be", () => {
    const bad: VariableMeasureRule[] = [
      { ...WEIGHT, prefix: "37" },
      { ...WEIGHT, itemDigits: 4 },
      { ...WEIGHT, itemDigits: 0, valueDigits: 10 },
      { ...WEIGHT, itemDigits: 10, valueDigits: 0 },
      { ...WEIGHT, decimals: 6 },
      { ...WEIGHT, decimals: -1 },
      { ...WEIGHT, itemDigits: 4.5, valueDigits: 5.5 },
    ];
    for (const rule of bad) {
      expect(() => variableMeasureEan13(rule, "1", 1)).toThrow(RangeError);
      expect(() => readVariableMeasureEan13("2700123012501", [rule])).toThrow(
        RangeError
      );
    }
    expect(codeOf(() => variableMeasureEan13(WEIGHT, "1a", 1))).toBe(
      "INVALID_CHARACTERS"
    );
    expect(codeOf(() => variableMeasureEan13(WEIGHT, "123456", 1))).toBe(
      "INVALID_LENGTH"
    );
    expect(codeOf(() => variableMeasureEan13(WEIGHT, "1", -1))).toBe(
      "INVALID_CHARACTERS"
    );
    expect(codeOf(() => variableMeasureEan13(WEIGHT, "1", 1.5))).toBe(
      "INVALID_CHARACTERS"
    );
    expect(codeOf(() => variableMeasureEan13(WEIGHT, "1", 123456))).toBe(
      "TOO_LONG"
    );
  });
});
