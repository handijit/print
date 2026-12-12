import { describe, expect, test } from "vitest";

import { BarcodeError } from "../../../lib/shared/barcode/barcode-error";
import {
  CODE128_PATTERNS,
  code128Values,
  encodeCode128,
} from "../../../lib/shared/barcode/code128";
import { encodeEan13, encodeEan8 } from "../../../lib/shared/barcode/ean";
import {
  gs1CheckDigit,
  gtin14FromGtin,
  isValidGs1,
} from "../../../lib/shared/barcode/gs1";
import { encodeItf14 } from "../../../lib/shared/barcode/itf14";
import {
  detectSymbology,
  encodeLinear,
} from "../../../lib/shared/barcode/linear";

const errorCode = (work: () => unknown): string | null => {
  try {
    work();
    return null;
  } catch (error) {
    return error instanceof BarcodeError ? error.code : "OTHER";
  }
};

// Code sets as printed in GS1 General Specifications 5.2.1.2, written out here independently
// of the encoder's own tables.
const KNOWN_L = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];
const KNOWN_G = [
  "0100111",
  "0110011",
  "0011011",
  "0100001",
  "0011101",
  "0111001",
  "0000101",
  "0010001",
  "0001001",
  "0010111",
];
const KNOWN_R = [
  "1110010",
  "1100110",
  "1101100",
  "1000010",
  "1011100",
  "1001110",
  "1010000",
  "1000100",
  "1001000",
  "1110100",
];
const KNOWN_PARITY = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];

/** Reads an EAN-13 symbol back to its digits, the way a scanner would. */
const readEan13 = (modules: string): string => {
  expect(modules).toHaveLength(95);
  expect(modules.slice(0, 3)).toBe("101");
  expect(modules.slice(45, 50)).toBe("01010");
  expect(modules.slice(92)).toBe("101");
  let parity = "";
  let digits = "";
  for (let i = 0; i < 6; i += 1) {
    const chunk = modules.slice(3 + i * 7, 10 + i * 7);
    const l = KNOWN_L.indexOf(chunk);
    const g = KNOWN_G.indexOf(chunk);
    parity += l >= 0 ? "L" : "G";
    digits += String(l >= 0 ? l : g);
  }
  for (let i = 0; i < 6; i += 1) {
    digits += String(KNOWN_R.indexOf(modules.slice(50 + i * 7, 57 + i * 7)));
  }
  return `${KNOWN_PARITY.indexOf(parity)}${digits}`;
};

describe("GS1 check digits", () => {
  test("should compute and validate the check digits of known codes", () => {
    expect(gs1CheckDigit("869000100001")).toBe(1);
    expect(gs1CheckDigit("400638133393")).toBe(1);
    expect(gs1CheckDigit("9638507")).toBe(4);
    expect(gs1CheckDigit("1540014128876")).toBe(3);
    expect(isValidGs1("4006381333931")).toBe(true);
    expect(isValidGs1("8690001000017")).toBe(false);
    expect(isValidGs1("96385074")).toBe(true);
    expect(isValidGs1("12a4")).toBe(false);
    expect(isValidGs1("1234567")).toBe(false);
  });

  test("should refuse anything but digits", () => {
    expect(errorCode(() => gs1CheckDigit("12a4"))).toBe("INVALID_CHARACTERS");
    expect(errorCode(() => gs1CheckDigit(""))).toBe("INVALID_CHARACTERS");
  });

  test("should build the GTIN-14 of an outer case", () => {
    expect(gtin14FromGtin("8690001000011")).toBe("18690001000018");
    expect(gtin14FromGtin("8690001000011", 3)).toBe(
      `3869000100001${gs1CheckDigit("3869000100001")}`
    );
    expect(gtin14FromGtin("96385074")).toBe(
      `1000009638507${gs1CheckDigit("1000009638507")}`
    );
    expect(gtin14FromGtin("15400141288763")).toBe("15400141288763");
    expect(errorCode(() => gtin14FromGtin("15400141288760"))).toBe(
      "INVALID_CHECK_DIGIT"
    );
  });

  test("should refuse an indicator that is not one digit", () => {
    for (const indicator of [-1, 10, 1.5, Number.NaN]) {
      expect(() => gtin14FromGtin("8690001000011", indicator)).toThrow(
        RangeError
      );
    }
    expect(gtin14FromGtin("8690001000011", 0)).toBe("08690001000011");
  });
});

describe("EAN-13", () => {
  test("should append the check digit and encode 8690001000011 with the standard code sets", () => {
    const code = encodeEan13("869000100001");
    expect(code.data).toBe("8690001000011");
    // First digit 8: left half parity LGLGGL.
    const expected =
      "101" +
      [6, 9, 0, 0, 0, 1]
        .map(
          (digit, i) => ("LGLGGL"[i] === "L" ? KNOWN_L : KNOWN_G)[digit] ?? ""
        )
        .join("") +
      "01010" +
      [0, 0, 0, 0, 1, 1].map((digit) => KNOWN_R[digit] ?? "").join("") +
      "101";
    expect(code.modules).toBe(expected);
    expect(readEan13(code.modules)).toBe("8690001000011");
    expect(code.quietZone).toBe(11);
    expect(code.guards).toEqual([
      [0, 3],
      [45, 50],
      [92, 95],
    ]);
    expect(code.bearer).toBe(false);
  });

  test("should refuse 8690001000017: its check digit should be 1", () => {
    expect(errorCode(() => encodeEan13("8690001000017"))).toBe(
      "INVALID_CHECK_DIGIT"
    );
  });

  test("should round-trip every first digit", () => {
    for (let first = 0; first <= 9; first += 1) {
      const code = encodeEan13(`${first}12345678901`);
      expect(readEan13(code.modules)).toBe(code.data);
    }
    expect(readEan13(encodeEan13(" 4006381333931 ").modules)).toBe(
      "4006381333931"
    );
  });

  test("should refuse letters, wrong lengths and empty values", () => {
    expect(errorCode(() => encodeEan13("86900010000A"))).toBe(
      "INVALID_CHARACTERS"
    );
    expect(errorCode(() => encodeEan13("12345"))).toBe("INVALID_LENGTH");
    expect(errorCode(() => encodeEan13(""))).toBe("EMPTY");
    expect(errorCode(() => encodeEan13("   "))).toBe("EMPTY");
  });
});

describe("EAN-8", () => {
  test("should encode 96385074", () => {
    const code = encodeEan8("9638507");
    expect(code.data).toBe("96385074");
    expect(code.modules).toBe(
      `101${[9, 6, 3, 8].map((d) => KNOWN_L[d]).join("")}01010${[5, 0, 7, 4].map((d) => KNOWN_R[d]).join("")}101`
    );
    expect(code.modules).toHaveLength(67);
    expect(code.guards).toEqual([
      [0, 3],
      [31, 36],
      [64, 67],
    ]);
    expect(encodeEan8("96385074").data).toBe("96385074");
    expect(errorCode(() => encodeEan8("96385070"))).toBe("INVALID_CHECK_DIGIT");
  });
});

describe("ITF-14", () => {
  const WIDTHS = [
    "nnwwn",
    "wnnnw",
    "nwnnw",
    "wwnnn",
    "nnwnw",
    "wnwnn",
    "nwwnn",
    "nnnww",
    "wnnwn",
    "nwnwn",
  ];

  /** Reads bars and spaces back to digits by their widths (1 narrow, 3 wide). */
  const readItf = (modules: string): string => {
    const runs = modules.match(/1+|0+/g) ?? [];
    expect(runs.slice(0, 4)).toEqual(["1", "0", "1", "0"]);
    expect(runs.slice(-3)).toEqual(["111", "0", "1"]);
    const body = runs.slice(4, -3).map((run) => (run.length === 3 ? "w" : "n"));
    let digits = "";
    for (let i = 0; i < body.length; i += 10) {
      const chunk = body.slice(i, i + 10);
      const bars = chunk.filter((_, element) => element % 2 === 0).join("");
      const spaces = chunk.filter((_, element) => element % 2 === 1).join("");
      digits += String(WIDTHS.indexOf(bars)) + String(WIDTHS.indexOf(spaces));
    }
    return digits;
  };

  test("should encode 15400141288763 with bearer bars", () => {
    const code = encodeItf14("1540014128876");
    expect(code.data).toBe("15400141288763");
    expect(readItf(code.modules)).toBe("15400141288763");
    expect(code.bearer).toBe(true);
    expect(code.quietZone).toBe(10);
    expect(code.modules).toHaveLength(135);
  });

  test("should refuse a wrong check digit", () => {
    expect(errorCode(() => encodeItf14("15400141288760"))).toBe(
      "INVALID_CHECK_DIGIT"
    );
  });
});

describe("Code 128", () => {
  /** Reads a symbol back to values with the pattern table, and the values back to text. */
  const readCode128 = (modules: string): { values: number[]; text: string } => {
    const toModules = (widths: string): string =>
      [...widths]
        .map((width, i) => (i % 2 === 0 ? "1" : "0").repeat(Number(width)))
        .join("");
    const table = CODE128_PATTERNS.slice(0, 106).map(toModules);
    expect(modules.slice(-13)).toBe(toModules("2331112"));
    const symbols: number[] = [];
    for (let offset = 0; offset < modules.length - 13; offset += 11) {
      symbols.push(table.indexOf(modules.slice(offset, offset + 11)));
    }
    const checksum = symbols.pop() ?? -1;
    const expected =
      symbols.reduce((sum, value, i) => sum + value * Math.max(1, i), 0) % 103;
    expect(checksum).toBe(expected);
    let subset = symbols[0] === 103 ? "A" : symbols[0] === 104 ? "B" : "C";
    let text = "";
    let shift = false;
    for (const value of symbols.slice(1)) {
      const current = shift ? (subset === "A" ? "B" : "A") : subset;
      shift = false;
      if (current === "C" && value < 100)
        text += String(value).padStart(2, "0");
      else if (value === 98 && current !== "C") shift = true;
      else if (value === 99) subset = "C";
      else if (value === 100) subset = "B";
      else if (value === 101) subset = "A";
      else if (current === "A") {
        text += String.fromCharCode(value < 64 ? value + 32 : value - 64);
      } else text += String.fromCharCode(value + 32);
    }
    return { values: symbols, text };
  };

  test("should hold a well-formed pattern table", () => {
    expect(CODE128_PATTERNS).toHaveLength(107);
    const seen = new Set<string>();
    CODE128_PATTERNS.forEach((pattern, value) => {
      const widths = [...pattern].map(Number);
      const sum = widths.reduce((total, width) => total + width, 0);
      expect(sum).toBe(value === 106 ? 13 : 11);
      const bars = widths
        .filter((_, i) => i % 2 === 0)
        .reduce((total, width) => total + width, 0);
      expect(bars % 2).toBe(0);
      seen.add(pattern);
    });
    expect(seen.size).toBe(107);
    // Values printed in ISO/IEC 15417: 0 (space), start A/B/C and stop.
    expect(CODE128_PATTERNS[0]).toBe("212222");
    expect(CODE128_PATTERNS[103]).toBe("211412");
    expect(CODE128_PATTERNS[104]).toBe("211214");
    expect(CODE128_PATTERNS[105]).toBe("211232");
  });

  test("should encode HANDIJIT-001 in subset B with checksum 43", () => {
    const code = encodeCode128("HANDIJIT-001");
    const read = readCode128(code.modules);
    expect(read.values).toEqual([
      104, 40, 33, 46, 36, 41, 42, 41, 52, 13, 16, 16, 17,
    ]);
    expect(read.text).toBe("HANDIJIT-001");
    expect(code.modules).toHaveLength(14 * 11 + 13);
    expect(code.modules.slice(0, 11)).toBe("11010010000");
    // Checksum 43 = pattern 112331.
    expect(code.modules.slice(13 * 11, 14 * 11)).toBe("10110001110");
    expect(code.modules.endsWith("1100011101011")).toBe(true);
  });

  test("should choose subsets for the shortest symbol", () => {
    expect(code128Values("12345678")).toEqual([105, 12, 34, 56, 78]);
    expect(code128Values("AB1234")).toEqual([104, 33, 34, 99, 12, 34]);
    expect(code128Values("X12345")).toEqual([104, 56, 17, 99, 23, 45]);
    expect(code128Values("123")).toEqual([104, 17, 18, 19]);
    expect(code128Values("abc\n")).toEqual([104, 65, 66, 67, 98, 74]);
    expect(code128Values("\t\nA")).toEqual([103, 73, 74, 33]);
    expect(code128Values("\t\nabc")).toEqual([103, 73, 74, 100, 65, 66, 67]);
    // Ties keep subset B and shift for the one character outside it.
    expect(code128Values("\ta")).toEqual([104, 98, 73, 65]);
    expect(code128Values("\u0000\u007f")).toEqual([104, 98, 64, 95]);
    expect(code128Values("1234a5678")).toEqual([
      105, 12, 34, 100, 65, 99, 56, 78,
    ]);
  });

  test("should round-trip mixed text", () => {
    for (const text of [
      "Raf A-03-2-04",
      "lot:2026/11",
      "00123456789012",
      "a\tb\tc",
      "URUN 12345 x",
      "~!@#$%^&*()_+{}|",
      "\u0000\u007f",
    ]) {
      expect(readCode128(encodeCode128(text).modules).text).toBe(text);
    }
  });

  test("should refuse what it cannot carry", () => {
    expect(errorCode(() => encodeCode128(""))).toBe("EMPTY");
    expect(errorCode(() => encodeCode128("Şeker"))).toBe("INVALID_CHARACTERS");
    expect(errorCode(() => encodeCode128("x".repeat(81)))).toBe("TOO_LONG");
    expect(encodeCode128("x".repeat(80)).data).toHaveLength(80);
  });
});

describe("symbology choice", () => {
  test("should detect GS1 codes and fall back to Code 128", () => {
    expect(detectSymbology("8690001000011")).toBe("ean13");
    expect(detectSymbology(" 96385074 ")).toBe("ean8");
    expect(detectSymbology("15400141288763")).toBe("itf14");
    expect(detectSymbology("8690001000017")).toBe("code128");
    expect(detectSymbology("96385070")).toBe("code128");
    expect(detectSymbology("15400141288760")).toBe("code128");
    expect(detectSymbology("U000123")).toBe("code128");
  });

  test("should encode in the chosen symbology", () => {
    expect(encodeLinear("auto", "96385074").symbology).toBe("ean8");
    expect(encodeLinear("itf14", "1540014128876").symbology).toBe("itf14");
    expect(encodeLinear("ean13", "869000100001").symbology).toBe("ean13");
    expect(encodeLinear("ean8", "9638507").symbology).toBe("ean8");
    expect(encodeLinear("code128", "12").symbology).toBe("code128");
  });

  test("should throw a TypeError for a symbology it does not know", () => {
    expect(() => encodeLinear("upca" as "ean13", "12345678901")).toThrow(
      TypeError
    );
  });
});
