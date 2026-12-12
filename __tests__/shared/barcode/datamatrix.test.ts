import { createHash } from "node:crypto";

import { describe, expect, test } from "vitest";

import { BarcodeError } from "../../../lib/shared/barcode/barcode-error";
import {
  asciiCodewords,
  encodeDataMatrix,
  encodeGs1DataMatrix,
  placement,
} from "../../../lib/shared/barcode/datamatrix";
import { dataMatrixSizes } from "../../../lib/shared/barcode/datamatrix-tables";
import type { DataMatrixSize } from "../../../lib/shared/barcode/datamatrix-tables";
import type { DataMatrixCode } from "../../../lib/types/barcode";
import ARCHIVE from "../../fixtures/datamatrix-archive.json";

// The symbols @handijit/print 0.3.2 drew for the same inputs (whose Data Matrix matched bwip-js),
// as a hash of their modules: every size, filled to the brim and one codeword short (a pad).
const hashOf = (code: DataMatrixCode): string =>
  `${code.rows}x${code.columns}:${createHash("sha256")
    .update(
      code.modules
        .map((row) => row.map((dark) => (dark ? 1 : 0)).join(""))
        .join("\n")
    )
    .digest("hex")
    .slice(0, 16)}`;

// GF(256) over x^8 + x^5 + x^3 + x^2 + 1 (ISO/IEC 16022 5.7.1), written apart from the encoder.
const EXP: number[] = [];
const LOG: number[] = new Array<number>(256).fill(0);
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x12d;
}
const multiply = (a: number, b: number): number =>
  a === 0 || b === 0
    ? 0
    : (EXP[((LOG[a] as number) + (LOG[b] as number)) % 255] as number);

/** The syndromes of one block (data then check codewords): all 0 for a correct block. */
const syndromes = (block: readonly number[], eccCount: number): number[] =>
  Array.from({ length: eccCount }, (_, j) => {
    const root = EXP[j + 1] as number;
    return block.reduce((sum, codeword) => multiply(sum, root) ^ codeword, 0);
  });

/** The codewords a symbol shows, read back through the module placement. */
const codewordsOf = (code: DataMatrixCode): number[] => {
  const size = dataMatrixSizes(
    code.columns > code.rows ? "rectangle" : "square"
  ).find(
    (candidate) =>
      candidate.rows === code.rows && candidate.columns === code.columns
  );
  if (size === undefined) throw new Error("no such size");
  const mapRows = size.regionRows * size.regionsDown;
  const mapColumns = size.regionColumns * size.regionsAcross;
  const map = placement(mapRows, mapColumns);
  const codewords = new Array<number>(size.data + size.ecc).fill(0);
  for (let r = 0; r < mapRows; r += 1) {
    for (let c = 0; c < mapColumns; c += 1) {
      const slot = map[r * mapColumns + c] as number;
      if (slot <= 0) continue;
      // Each data region has a one-module finder or clock border on every side.
      const y =
        Math.floor(r / size.regionRows) * (size.regionRows + 2) +
        (r % size.regionRows) +
        1;
      const x =
        Math.floor(c / size.regionColumns) * (size.regionColumns + 2) +
        (c % size.regionColumns) +
        1;
      if (code.modules[y]?.[x] === true) {
        const index = Math.floor(slot / 8) - 1;
        codewords[index] = (codewords[index] as number) | (0x80 >> (slot % 8));
      }
    }
  }
  return codewords;
};

/** Every block of a symbol has zero syndromes. */
const expectCorrect = (code: DataMatrixCode): number[] => {
  const size = dataMatrixSizes(
    code.columns > code.rows ? "rectangle" : "square"
  ).find(
    (candidate) =>
      candidate.rows === code.rows && candidate.columns === code.columns
  ) as DataMatrixSize;
  const all = codewordsOf(code);
  const data = all.slice(0, size.data);
  const ecc = all.slice(size.data);
  const eccPerBlock = size.ecc / size.blocks;
  for (let block = 0; block < size.blocks; block += 1) {
    const ownData = data.filter((_, p) => p % size.blocks === block);
    // A codeword's block is its place in the whole stream mod the blocks: the 144×144 symbol's
    // first check codeword belongs to block 8 (ISO/IEC 16022 5.7).
    const ownEcc = ecc.filter(
      (_, p) => (size.data + p) % size.blocks === block
    );
    expect(ownEcc).toHaveLength(eccPerBlock);
    expect(
      syndromes([...ownData, ...ownEcc], eccPerBlock).every((s) => s === 0)
    ).toBe(true);
  }
  return data;
};

/** Finder: solid left column and bottom row; clock: alternating top row and right column. */
const expectFinder = (code: DataMatrixCode): void => {
  const size = dataMatrixSizes(
    code.columns > code.rows ? "rectangle" : "square"
  ).find(
    (candidate) =>
      candidate.rows === code.rows && candidate.columns === code.columns
  );
  expect(size).toBeDefined();
  expect(code.modules).toHaveLength(code.rows);
  for (let y = 0; y < code.rows; y += 1) {
    expect(code.modules[y]).toHaveLength(code.columns);
    expect(code.modules[y]?.[0]).toBe(true);
    expect(code.modules[y]?.[code.columns - 1]).toBe(y % 2 === 1);
  }
  for (let x = 0; x < code.columns; x += 1) {
    expect(code.modules[code.rows - 1]?.[x]).toBe(true);
    expect(code.modules[0]?.[x]).toBe(x % 2 === 0);
  }
};

describe("encodeDataMatrix", () => {
  test("should draw every size as 0.3.2 did, with correct blocks", () => {
    for (const shape of ["square", "rectangle"] as const) {
      for (const size of dataMatrixSizes(shape)) {
        for (const length of [2 * size.data, 2 * size.data - 3]) {
          const text = Array.from({ length }, (_, i) =>
            String((i * 7 + size.data) % 10)
          ).join("");
          const code = encodeDataMatrix(text, { shape });
          expect(hashOf(code)).toBe(
            (ARCHIVE as Record<string, string>)[
              `${shape}:${size.data}:${length}`
            ]
          );
          expect([code.rows, code.columns]).toEqual([size.rows, size.columns]);
          expectFinder(code);
          expectCorrect(code);
        }
      }
    }
  });

  test("should encode digit pairs, Latin-1 with Upper Shift and pad the rest", () => {
    expect(asciiCodewords("12a", false)).toEqual([130 + 12, 98]);
    expect(asciiCodewords("ÿ", false)).toEqual([235, 0xff - 127]);
    expect(asciiCodewords("1\x1D2", true)).toEqual([232, 50, 232, 51]);
    const code = encodeDataMatrix("Çay ÿ ~ é a");
    expect(hashOf(code)).toBe(ARCHIVE.latin);
    expect(code).toMatchObject({
      symbology: "datamatrix",
      data: "Çay ÿ ~ é a",
      gs1: false,
    });
    const data = expectCorrect(code);
    expect(data.slice(0, 3)).toEqual([
      235,
      "Ç".charCodeAt(0) - 127,
      "a".charCodeAt(0) + 1,
    ]);
    // The first pad is 129, the next ones are scrambled (ISO/IEC 16022 5.2.3).
    const tail = data.slice(asciiCodewords("Çay ÿ ~ é a", false).length);
    expect(tail[0]).toBe(129);
  });

  test("should refuse an empty text, other characters and too much", () => {
    const codeOf = (work: () => unknown): string => {
      try {
        work();
        return "none";
      } catch (error) {
        return error instanceof BarcodeError ? error.code : "other";
      }
    };
    expect(codeOf(() => encodeDataMatrix(""))).toBe("EMPTY");
    expect(codeOf(() => encodeDataMatrix("Ş"))).toBe("INVALID_CHARACTERS");
    expect(codeOf(() => encodeDataMatrix("1".repeat(3117)))).toBe("TOO_LONG");
    expect(
      codeOf(() => encodeDataMatrix("1".repeat(99), { shape: "rectangle" }))
    ).toBe("TOO_LONG");
  });
});

describe("encodeGs1DataMatrix", () => {
  test("should start with FNC1 and separate variable elements", () => {
    const code = encodeGs1DataMatrix("(01)08690001000011(10)L24A(17)270101");
    expect(hashOf(code)).toBe(ARCHIVE.gs1);
    expect(code).toMatchObject({
      gs1: true,
      data: "010869000100001110L24A\x1D17270101",
    });
    const data = expectCorrect(code);
    expect(data[0]).toBe(232);
    expect(() => encodeGs1DataMatrix("(01)1")).toThrow(BarcodeError);
  });
});
