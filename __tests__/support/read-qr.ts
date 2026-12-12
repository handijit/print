import { expect } from "vitest";

import {
  qrAlignmentPositions,
  qrBlockLayout,
} from "../../lib/shared/barcode/qr-tables";
import type { QrEcc } from "../../lib/types/barcode";

/** GF(256) built again here, by its own route (repeated multiplication by 2 with reduction). */
const TEST_EXP: number[] = [];
let power = 1;
for (let i = 0; i < 255; i += 1) {
  TEST_EXP.push(power);
  power = power * 2 >= 256 ? (power * 2) ^ 0x11d : power * 2;
}

/** a · b in GF(256) by shift and add, apart from the encoder's log tables. */
const testMul = (a: number, b: number): number => {
  let result = 0;
  let x = a;
  let y = b;
  while (y > 0) {
    if (y & 1) result ^= x;
    x = x & 0x80 ? ((x << 1) ^ 0x11d) & 0xff : x << 1;
    y >>= 1;
  }
  return result;
};

/** BCH by long division over bit strings: a different route from the encoder's. */
const bchFormat = (ecc: QrEcc, mask: number): number => {
  const level = { L: 1, M: 0, Q: 3, H: 2 }[ecc];
  const data = (level << 3) | mask;
  let value = data << 10;
  const generator = 0b10100110111;
  for (let bit = 14; bit >= 10; bit -= 1) {
    if ((value >> bit) & 1) value ^= generator << (bit - 10);
  }
  return ((data << 10) | value) ^ 0b101010000010010;
};

/** Codewords per block, by level and version, written out apart from the encoder's tables. */
const blockLayout = (version: number, ecc: QrEcc) => {
  // ISO/IEC 18004 Table 9, the rows the tests use, as [blocks, ecc codewords per block].
  const table: Record<string, [number, number]> = {
    "1L": [1, 7],
    "1M": [1, 10],
    "1Q": [1, 13],
    "1H": [1, 17],
  };
  return table[`${version}${ecc}`];
};

/** Raw codewords of a version, computed from the module count of the symbol. */
const rawCodewords = (version: number): number => {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return Math.floor(result / 8);
};

type ReadQr = { text: string; ecc: QrEcc; mask: number; version: number };

/**
 * Reads a QR matrix back to text: format bits, function patterns, zig-zag data, unmasking,
 * block split, Reed–Solomon syndromes, byte-mode segment. Written from ISO/IEC 18004 apart
 * from the encoder, so a matrix that reads back is one a phone reads too. `layout` gives the
 * block structure of a version and level.
 */
const readQr = (
  modules: readonly (readonly boolean[])[],
  layout: (
    version: number,
    ecc: QrEcc
  ) => {
    blocks: number;
    eccPerBlock: number;
    total: number;
    shortBlocks: number;
    shortLength: number;
  } = qrBlockLayout
): ReadQr => {
  const size = modules.length;
  const version = (size - 17) / 4;
  expect(Number.isInteger(version)).toBe(true);
  const dark = (x: number, y: number): boolean => modules[y]?.[x] === true;

  // Finder patterns: 7×7 rings at three corners, each with a light separator.
  for (const [left, top] of [
    [0, 0],
    [size - 7, 0],
    [0, size - 7],
  ] as const) {
    for (let dy = 0; dy < 7; dy += 1) {
      for (let dx = 0; dx < 7; dx += 1) {
        const ring = Math.max(Math.abs(dx - 3), Math.abs(dy - 3));
        expect(dark(left + dx, top + dy)).toBe(ring !== 2);
      }
    }
  }
  for (let i = 0; i < 8; i += 1) {
    expect(dark(7, i)).toBe(false);
    expect(dark(i, 7)).toBe(false);
    expect(dark(size - 8, i)).toBe(false);
    expect(dark(i, size - 8)).toBe(false);
  }
  for (let i = 8; i < size - 8; i += 1) {
    expect(dark(i, 6)).toBe(i % 2 === 0);
    expect(dark(6, i)).toBe(i % 2 === 0);
  }
  expect(dark(8, size - 8)).toBe(true);

  // Format bits, both copies.
  let first = 0;
  let second = 0;
  const firstPositions: [number, number][] = [
    [8, 0],
    [8, 1],
    [8, 2],
    [8, 3],
    [8, 4],
    [8, 5],
    [8, 7],
    [8, 8],
    [7, 8],
    [5, 8],
    [4, 8],
    [3, 8],
    [2, 8],
    [1, 8],
    [0, 8],
  ];
  firstPositions.forEach(([x, y], bit) => {
    if (dark(x, y)) first |= 1 << bit;
  });
  for (let bit = 0; bit < 15; bit += 1) {
    const [x, y] = bit < 8 ? [size - 1 - bit, 8] : [8, size - 15 + bit];
    if (dark(x, y)) second |= 1 << bit;
  }
  expect(second).toBe(first);
  let ecc: QrEcc | null = null;
  let mask = -1;
  for (const level of ["L", "M", "Q", "H"] as const) {
    for (let candidate = 0; candidate < 8; candidate += 1) {
      if (bchFormat(level, candidate) === first) {
        ecc = level;
        mask = candidate;
      }
    }
  }
  expect(ecc).not.toBeNull();
  const level = ecc ?? "M";

  // Version bits (7 and up), both copies.
  if (version >= 7) {
    let bitsA = 0;
    let bitsB = 0;
    for (let bit = 0; bit < 18; bit += 1) {
      const a = size - 11 + (bit % 3);
      const b = Math.floor(bit / 3);
      if (dark(a, b)) bitsA |= 1 << bit;
      if (dark(b, a)) bitsB |= 1 << bit;
    }
    expect(bitsA).toBe(bitsB);
    expect(bitsA >> 12).toBe(version);
  }

  // Which modules are function patterns.
  const centres = qrAlignmentPositions(version);
  const isFunction = (x: number, y: number): boolean => {
    if (x === 6 || y === 6) return true;
    if (x <= 8 && y <= 8) return true;
    if (x >= size - 8 && y <= 8) return true;
    if (x <= 8 && y >= size - 8) return true;
    if (
      version >= 7 &&
      ((x >= size - 11 && x < size - 8 && y < 6) ||
        (y >= size - 11 && y < size - 8 && x < 6))
    ) {
      return true;
    }
    for (const cy of centres) {
      for (const cx of centres) {
        const onFinder =
          (cx === 6 && cy === 6) ||
          (cx === 6 && cy === size - 7) ||
          (cx === size - 7 && cy === 6);
        if (!onFinder && Math.abs(x - cx) <= 2 && Math.abs(y - cy) <= 2) {
          return true;
        }
      }
    }
    return false;
  };

  const masks = [
    (x: number, y: number) => (y + x) % 2 === 0,
    (_x: number, y: number) => y % 2 === 0,
    (x: number) => x % 3 === 0,
    (x: number, y: number) => (y + x) % 3 === 0,
    (x: number, y: number) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
    (x: number, y: number) => ((y * x) % 2) + ((y * x) % 3) === 0,
    (x: number, y: number) => (((y * x) % 2) + ((y * x) % 3)) % 2 === 0,
    (x: number, y: number) => (((y + x) % 2) + ((y * x) % 3)) % 2 === 0,
  ];
  const bits: number[] = [];
  let column = size - 1;
  let upward = true;
  while (column > 0) {
    if (column === 6) column -= 1;
    for (let step = 0; step < size; step += 1) {
      const y = upward ? size - 1 - step : step;
      for (const x of [column, column - 1]) {
        if (isFunction(x, y)) continue;
        bits.push(dark(x, y) !== masks[mask]?.(x, y) ? 1 : 0);
      }
    }
    upward = !upward;
    column -= 2;
  }
  const structure = layout(version, level);
  expect(structure.total).toBe(rawCodewords(version));
  const fixed = blockLayout(version, level);
  if (fixed !== undefined) {
    expect([structure.blocks, structure.eccPerBlock]).toEqual(fixed);
  }
  const codewords: number[] = [];
  for (let i = 0; i + 8 <= structure.total * 8; i += 8) {
    codewords.push(
      bits.slice(i, i + 8).reduce((byte, bit) => (byte << 1) | bit, 0)
    );
  }

  // Undo the interleaving, then check each block's syndromes.
  const dataLengths = Array.from(
    { length: structure.blocks },
    (_, i) =>
      structure.shortLength -
      structure.eccPerBlock +
      (i < structure.shortBlocks ? 0 : 1)
  );
  const blocks: number[][] = dataLengths.map(() => []);
  let cursor = 0;
  for (let position = 0; position < Math.max(...dataLengths); position += 1) {
    dataLengths.forEach((length, block) => {
      if (position < length) blocks[block]?.push(codewords[cursor++] ?? -1);
    });
  }
  for (let position = 0; position < structure.eccPerBlock; position += 1) {
    for (const block of blocks) block.push(codewords[cursor++] ?? -1);
  }
  for (const block of blocks) {
    for (let root = 0; root < structure.eccPerBlock; root += 1) {
      let syndrome = 0;
      for (const codeword of block) {
        syndrome = testMul(syndrome, TEST_EXP[root] ?? 0) ^ codeword;
      }
      expect(syndrome).toBe(0);
    }
  }
  const data = blocks.flatMap((block, i) => block.slice(0, dataLengths[i]));
  const stream = data.flatMap((byte) =>
    Array.from({ length: 8 }, (_, bit) => (byte >> (7 - bit)) & 1)
  );
  const read = (from: number, length: number): number =>
    stream
      .slice(from, from + length)
      .reduce((value, bit) => value * 2 + bit, 0);
  expect(read(0, 4)).toBe(0b0100);
  const countBits = version < 10 ? 8 : 16;
  const count = read(4, countBits);
  const bytes = Array.from({ length: count }, (_, i) =>
    read(4 + countBits + i * 8, 8)
  );
  return {
    text: new TextDecoder().decode(new Uint8Array(bytes)),
    ecc: level,
    mask,
    version,
  };
};

export { bchFormat, readQr, TEST_EXP, testMul };
