import { describe, expect, test } from "vitest";

import { BarcodeError } from "../../../lib/shared/barcode/barcode-error";
import { encodeQr, qrDataOrder } from "../../../lib/shared/barcode/qr";
import { qrMask, qrPenalty } from "../../../lib/shared/barcode/qr-mask";
import {
  qrAlignmentPositions,
  qrBlockLayout,
  qrByteCapacity,
  qrFormatBits,
  qrRawDataModules,
  qrVersionBits,
} from "../../../lib/shared/barcode/qr-tables";
import {
  gfMultiply,
  gfPow,
  reedSolomonGenerator,
  reedSolomonRemainder,
} from "../../../lib/shared/barcode/reed-solomon";
import type { QrEcc } from "../../../lib/types/barcode";
import { bchFormat, readQr, testMul } from "../../support/read-qr";

const errorCode = (work: () => unknown): string | null => {
  try {
    work();
    return null;
  } catch (error) {
    return error instanceof BarcodeError ? error.code : "OTHER";
  }
};

const KNOWN_FORMAT: Record<QrEcc, string[]> = {
  L: [
    "111011111000100",
    "111001011110011",
    "111110110101010",
    "111100010011101",
    "110011000101111",
    "110001100011000",
    "110110001000001",
    "110100101110110",
  ],
  M: [
    "101010000010010",
    "101000100100101",
    "101111001111100",
    "101101101001011",
    "100010111111001",
    "100000011001110",
    "100111110010111",
    "100101010100000",
  ],
  Q: [
    "011010101011111",
    "011000001101000",
    "011111100110001",
    "011101000000110",
    "010010010110100",
    "010000110000011",
    "010111011011010",
    "010101111101101",
  ],
  H: [
    "001011010001001",
    "001001110111110",
    "001110011100111",
    "001100111010000",
    "000011101100010",
    "000001001010101",
    "000110100001100",
    "000100000111011",
  ],
};

describe("Reed–Solomon", () => {
  test("should build GF(256) and the generator polynomials of the standard", () => {
    for (let a = 0; a < 256; a += 17) {
      for (let b = 0; b < 256; b += 13)
        expect(gfMultiply(a, b)).toBe(testMul(a, b));
    }
    expect(gfMultiply(7, 0)).toBe(0);
    expect(gfMultiply(255, 255)).toBe(testMul(255, 255));
    expect(gfPow(0)).toBe(1);
    expect(gfPow(8)).toBe(29);
    expect(gfPow(255)).toBe(1);
    // Degree 10: α exponents 251, 67, 46, 61, 118, 70, 64, 94, 32, 45 (ISO/IEC 18004 Annex A).
    expect(reedSolomonGenerator(10)).toEqual(
      [251, 67, 46, 61, 118, 70, 64, 94, 32, 45].map(gfPow)
    );
  });

  test("should compute the error correction of the 1-M “HELLO WORLD” example", () => {
    const data = [
      32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17,
    ];
    expect(reedSolomonRemainder(data, 10)).toEqual([
      196, 35, 39, 119, 235, 215, 231, 226, 93, 23,
    ]);
  });
});

describe("QR tables", () => {
  test("should hold the codeword and capacity tables of the standard", () => {
    expect(qrRawDataModules(1) / 8).toBe(26);
    expect(Math.floor(qrRawDataModules(2) / 8)).toBe(44);
    expect(Math.floor(qrRawDataModules(7) / 8)).toBe(196);
    expect(Math.floor(qrRawDataModules(40) / 8)).toBe(3706);
    const capacities: [number, QrEcc, number][] = [
      [1, "L", 17],
      [1, "M", 14],
      [1, "Q", 11],
      [1, "H", 7],
      [2, "M", 26],
      [5, "M", 84],
      [10, "L", 271],
      [10, "M", 213],
      [10, "Q", 151],
      [10, "H", 119],
      [20, "M", 666],
      [40, "L", 2953],
      [40, "M", 2331],
      [40, "Q", 1663],
      [40, "H", 1273],
    ];
    for (const [version, ecc, bytes] of capacities) {
      expect(qrByteCapacity(version, ecc)).toBe(bytes);
    }
    expect(qrBlockLayout(5, "Q")).toEqual({
      blocks: 4,
      eccPerBlock: 18,
      total: 134,
      shortBlocks: 2,
      shortLength: 33,
      dataCodewords: 62,
    });
    expect(qrAlignmentPositions(1)).toEqual([]);
    expect(qrAlignmentPositions(2)).toEqual([6, 18]);
    expect(qrAlignmentPositions(7)).toEqual([6, 22, 38]);
    expect(qrAlignmentPositions(10)).toEqual([6, 28, 50]);
    expect(qrAlignmentPositions(14)).toEqual([6, 26, 46, 66]);
    expect(qrAlignmentPositions(32)).toEqual([6, 34, 60, 86, 112, 138]);
    expect(qrAlignmentPositions(40)).toEqual([6, 30, 58, 86, 114, 142, 170]);
  });

  test("should refuse a capacity question outside versions 1 to 40 and the four levels", () => {
    for (const version of [0, 41, 1.5, Number.NaN]) {
      expect(() => qrByteCapacity(version, "M")).toThrow(RangeError);
    }
    expect(() => qrByteCapacity(1, "X" as QrEcc)).toThrow(TypeError);
    expect(() => qrByteCapacity(1, "toString" as QrEcc)).toThrow(TypeError);
  });

  test("should write the format and version bits of the standard", () => {
    for (const ecc of ["L", "M", "Q", "H"] as const) {
      for (let mask = 0; mask < 8; mask += 1) {
        expect(qrFormatBits(ecc, mask)).toBe(
          Number.parseInt(KNOWN_FORMAT[ecc][mask] ?? "", 2)
        );
        expect(qrFormatBits(ecc, mask)).toBe(bchFormat(ecc, mask));
      }
    }
    expect(qrVersionBits(7)).toBe(0x07c94);
    expect(qrVersionBits(8)).toBe(0x085bc);
    expect(qrVersionBits(40)).toBe(0x28c69);
  });
});

describe("QR masks", () => {
  test("should invert by the eight mask conditions", () => {
    expect(qrMask(0, 1, 1)).toBe(true);
    expect(qrMask(1, 5, 2)).toBe(true);
    expect(qrMask(2, 3, 1)).toBe(true);
    expect(qrMask(7, 0, 0)).toBe(true);
    expect(() => qrMask(9, 0, 0)).toThrow(RangeError);
  });

  test("should score runs, blocks, finder-like patterns and imbalance", () => {
    const light = Array.from({ length: 11 }, () =>
      new Array<boolean>(11).fill(false)
    );
    // All light: 11 runs of 11 per direction, 100 2×2 blocks, the worst balance.
    // All light: 22 runs of 11 (9 each), 100 2×2 blocks (3 each), the worst balance (90).
    expect(qrPenalty(light)).toBe(22 * 9 + 100 * 3 + 90);
  });
});

describe("encodeQr", () => {
  test("should encode https://www.handijit.com as a 2-M symbol that reads back", () => {
    const code = encodeQr("https://www.handijit.com");
    expect(code.symbology).toBe("qr");
    expect(code.version).toBe(2);
    expect(code.ecc).toBe("M");
    expect(code.size).toBe(25);
    // The alignment pattern of version 2 is centred at (18, 18).
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        expect(code.modules[18 + dy]?.[18 + dx]).toBe(
          Math.max(Math.abs(dx), Math.abs(dy)) !== 1
        );
      }
    }
    expect(readQr(code.modules)).toEqual({
      text: "https://www.handijit.com",
      ecc: "M",
      mask: code.mask,
      version: 2,
    });
  });

  test("should choose the mask with the lowest penalty", () => {
    const code = encodeQr("https://www.handijit.com");
    const penalties = Array.from({ length: 8 }, (_, mask) =>
      qrPenalty(encodeQr("https://www.handijit.com", { mask }).modules)
    );
    expect(qrPenalty(code.modules)).toBe(Math.min(...penalties));
    expect(code.mask).toBe(penalties.indexOf(Math.min(...penalties)));
  });

  test("should read back with every mask and level, and across versions 1 to 40", () => {
    for (let mask = 0; mask < 8; mask += 1) {
      expect(readQr(encodeQr("HANDIJIT-001", { mask }).modules).text).toBe(
        "HANDIJIT-001"
      );
    }
    for (const ecc of ["L", "M", "Q", "H"] as const) {
      const text = `Şeker 1 kg — LOT 2026/11 ${ecc}`;
      const read = readQr(encodeQr(text, { ecc }).modules);
      expect(read.text).toBe(text);
      expect(read.ecc).toBe(ecc);
    }
    for (const length of [1, 14, 15, 60, 120, 213, 214, 400, 1000, 2331]) {
      const text = Array.from({ length }, (_, i) =>
        String.fromCharCode(33 + ((i * 7) % 90))
      ).join("");
      const code = encodeQr(text);
      expect(qrByteCapacity(code.version, "M")).toBeGreaterThanOrEqual(length);
      if (code.version > 1) {
        expect(qrByteCapacity(code.version - 1, "M")).toBeLessThan(length);
      }
      expect(readQr(code.modules).text).toBe(text);
    }
  });

  test("should honour a version range and refuse what does not fit", () => {
    expect(encodeQr("A", { minVersion: 3 }).version).toBe(3);
    expect(errorCode(() => encodeQr("x".repeat(300), { maxVersion: 10 }))).toBe(
      "TOO_LONG"
    );
    expect(errorCode(() => encodeQr(""))).toBe("EMPTY");
    expect(errorCode(() => encodeQr("x".repeat(2332)))).toBe("TOO_LONG");
  });

  test("should refuse options outside their range", () => {
    expect(() => encodeQr("A", { minVersion: 0 })).toThrow(RangeError);
    expect(() => encodeQr("A", { maxVersion: 41 })).toThrow(RangeError);
    expect(() => encodeQr("A", { minVersion: 5, maxVersion: 4 })).toThrow(
      RangeError
    );
    for (const mask of [-1, 8, 0.5]) {
      expect(() => encodeQr("A", { mask })).toThrow(RangeError);
    }
    expect(() => encodeQr("A", { ecc: "X" as QrEcc })).toThrow(TypeError);
  });

  test("should place data modules in two-column strips around the timing column", () => {
    const reserved = Array.from({ length: 21 }, () =>
      new Array<boolean>(21).fill(false)
    );
    const order = qrDataOrder(21, reserved);
    expect(order).toHaveLength(20 * 21);
    expect(order.slice(0, 3)).toEqual([
      [20, 20],
      [19, 20],
      [20, 19],
    ]);
    expect(order.some(([x]) => x === 6)).toBe(false);
  });
});
