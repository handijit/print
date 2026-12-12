import type { QrCode, QrEcc } from "../../types/barcode";
import { at } from "../helpers/at.helper";
import { BarcodeError } from "./barcode-error";
import { qrMask, qrPenalty } from "./qr-mask";
import {
  MAX_VERSION,
  MIN_VERSION,
  qrAlignmentPositions,
  qrBlockLayout,
  qrByteCapacity,
  qrFormatBits,
  qrVersionBits,
  requireEcc,
  requireVersion,
} from "./qr-tables";
import { reedSolomonRemainder } from "./reed-solomon";

/** Options of `encodeQr`. */
type QrOptions = {
  /** Error-correction level. Default `"M"`. */
  ecc?: QrEcc;
  /** The smallest version to use (1–40). Default 1. */
  minVersion?: number;
  /** The largest version to use (1–40); a longer value throws `TOO_LONG`. Default 40. */
  maxVersion?: number;
  /** A fixed mask (0–7); by default the one with the lowest penalty. */
  mask?: number;
};

type Grid = { size: number; dark: boolean[][]; reserved: boolean[][] };

const BYTE_MODE = 0b0100;
const PAD_BYTES = [0xec, 0x11] as const;

const newGrid = (size: number): Grid => ({
  size,
  dark: Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false)
  ),
  reserved: Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false)
  ),
});

const setFunction = (
  grid: Grid,
  x: number,
  y: number,
  isDark: boolean
): void => {
  at(grid.dark, y)[x] = isDark;
  at(grid.reserved, y)[x] = true;
};

/** A finder pattern with its separator; the parts outside the symbol are clipped. */
const drawFinder = (grid: Grid, centreX: number, centreY: number): void => {
  for (let dy = -4; dy <= 4; dy += 1) {
    for (let dx = -4; dx <= 4; dx += 1) {
      const x = centreX + dx;
      const y = centreY + dy;
      if (x >= 0 && x < grid.size && y >= 0 && y < grid.size) {
        const distance = Math.max(Math.abs(dx), Math.abs(dy));
        setFunction(grid, x, y, distance !== 2 && distance !== 4);
      }
    }
  }
};

const drawAlignment = (grid: Grid, centreX: number, centreY: number): void => {
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const distance = Math.max(Math.abs(dx), Math.abs(dy));
      setFunction(grid, centreX + dx, centreY + dy, distance !== 1);
    }
  }
};

const drawFormat = (grid: Grid, ecc: QrEcc, mask: number): void => {
  const bits = qrFormatBits(ecc, mask);
  const bit = (i: number): boolean => ((bits >>> i) & 1) !== 0;
  const { size } = grid;
  for (let i = 0; i <= 5; i += 1) setFunction(grid, 8, i, bit(i));
  setFunction(grid, 8, 7, bit(6));
  setFunction(grid, 8, 8, bit(7));
  setFunction(grid, 7, 8, bit(8));
  for (let i = 9; i < 15; i += 1) setFunction(grid, 14 - i, 8, bit(i));
  for (let i = 0; i < 8; i += 1) setFunction(grid, size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i += 1) setFunction(grid, 8, size - 15 + i, bit(i));
  setFunction(grid, 8, size - 8, true);
};

const drawFunctionPatterns = (grid: Grid, version: number): void => {
  const { size } = grid;
  for (let i = 0; i < size; i += 1) {
    setFunction(grid, 6, i, i % 2 === 0);
    setFunction(grid, i, 6, i % 2 === 0);
  }
  drawFinder(grid, 3, 3);
  drawFinder(grid, size - 4, 3);
  drawFinder(grid, 3, size - 4);
  const positions = qrAlignmentPositions(version);
  const last = positions.length - 1;
  positions.forEach((y, row) => {
    positions.forEach((x, column) => {
      const onFinder =
        (row === 0 && (column === 0 || column === last)) ||
        (row === last && column === 0);
      if (!onFinder) drawAlignment(grid, x, y);
    });
  });
  // The format bits are reserved now and written once the mask is known.
  drawFormat(grid, "M", 0);
  if (version >= 7) {
    const bits = qrVersionBits(version);
    for (let i = 0; i < 18; i += 1) {
      const isDark = ((bits >>> i) & 1) !== 0;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunction(grid, a, b, isDark);
      setFunction(grid, b, a, isDark);
    }
  }
};

/**
 * The data modules in placement order: two-column strips from the right, upward then
 * downward, skipping the timing column. Internal; exported for the tests.
 */
const qrDataOrder = (
  size: number,
  reserved: readonly (readonly boolean[])[]
): [number, number][] => {
  const order: [number, number][] = [];
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      const y = upward ? size - 1 - step : step;
      for (let offset = 0; offset < 2; offset += 1) {
        const x = right - offset;
        if (!at(at(reserved, y), x)) order.push([x, y]);
      }
    }
    upward = !upward;
  }
  return order;
};

/** Splits the data into blocks, adds each block's error correction and interleaves them. */
const interleave = (
  data: readonly number[],
  version: number,
  ecc: QrEcc
): number[] => {
  const layout = qrBlockLayout(version, ecc);
  const blocks: number[][] = [];
  const eccBlocks: number[][] = [];
  let offset = 0;
  for (let i = 0; i < layout.blocks; i += 1) {
    const length =
      layout.shortLength -
      layout.eccPerBlock +
      (i < layout.shortBlocks ? 0 : 1);
    const block = data.slice(offset, offset + length);
    offset += length;
    blocks.push(block);
    eccBlocks.push(reedSolomonRemainder(block, layout.eccPerBlock));
  }
  const result: number[] = [];
  const longest = layout.shortLength - layout.eccPerBlock + 1;
  for (let column = 0; column < longest; column += 1) {
    for (const block of blocks) {
      if (column < block.length) result.push(at(block, column));
    }
  }
  for (let column = 0; column < layout.eccPerBlock; column += 1) {
    for (const block of eccBlocks) result.push(at(block, column));
  }
  return result;
};

/** The data codewords of a byte-mode segment, terminated and padded to the capacity. */
const dataCodewords = (
  bytes: readonly number[],
  version: number,
  ecc: QrEcc
): number[] => {
  const capacityBits = qrBlockLayout(version, ecc).dataCodewords * 8;
  const bits: number[] = [];
  const push = (value: number, length: number): void => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  push(BYTE_MODE, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  for (const byte of bytes) push(byte, 8);
  push(0, Math.min(4, capacityBits - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    codewords.push(
      bits.slice(i, i + 8).reduce((byte, bit) => (byte << 1) | bit, 0)
    );
  }
  for (let pad = 0; codewords.length < capacityBits / 8; pad += 1) {
    codewords.push(at(PAD_BYTES, pad % 2));
  }
  return codewords;
};

/**
 * A QR code in byte mode (the text as UTF-8), at the smallest version that holds it.
 * Throws a `BarcodeError` (`EMPTY`, `TOO_LONG`) for a value it cannot carry and a
 * `RangeError` / `TypeError` for options outside their range.
 */
const encodeQr = (value: string, options: QrOptions = {}): QrCode => {
  const {
    ecc = "M",
    minVersion = MIN_VERSION,
    maxVersion = MAX_VERSION,
  } = options;
  requireEcc("encodeQr", ecc);
  requireVersion("encodeQr", minVersion);
  requireVersion("encodeQr", maxVersion);
  if (minVersion > maxVersion) {
    throw new RangeError(
      `encodeQr: minVersion ${minVersion} is above maxVersion ${maxVersion}`
    );
  }
  if (
    options.mask !== undefined &&
    !(Number.isInteger(options.mask) && options.mask >= 0 && options.mask <= 7)
  ) {
    throw new RangeError(
      `encodeQr: the mask must be a whole number from 0 to 7, received ${options.mask}`
    );
  }
  if (value === "") throw new BarcodeError("EMPTY", "QR: empty value");

  const bytes = [...new TextEncoder().encode(value)];
  let version = minVersion;
  while (version <= maxVersion && qrByteCapacity(version, ecc) < bytes.length) {
    version += 1;
  }
  if (version > maxVersion) {
    throw new BarcodeError(
      "TOO_LONG",
      `QR: ${bytes.length} bytes do not fit in version ${maxVersion} at level ${ecc}`
    );
  }

  const size = version * 4 + 17;
  const grid = newGrid(size);
  drawFunctionPatterns(grid, version);
  const stream = interleave(dataCodewords(bytes, version, ecc), version, ecc);
  qrDataOrder(size, grid.reserved).forEach(([x, y], i) => {
    // Bits past the last codeword (the remainder bits of some versions) stay light.
    const byte = stream[i >>> 3];
    at(grid.dark, y)[x] =
      byte !== undefined && ((byte >>> (7 - (i & 7))) & 1) === 1;
  });

  const masked = (mask: number): boolean[][] => {
    const copy: Grid = {
      size,
      dark: grid.dark.map((row, y) =>
        row.map((cell, x) =>
          at(at(grid.reserved, y), x) ? cell : cell !== qrMask(mask, x, y)
        )
      ),
      reserved: grid.reserved.map((row) => [...row]),
    };
    drawFormat(copy, ecc, mask);
    return copy.dark;
  };
  let mask = options.mask ?? 0;
  let modules = masked(mask);
  if (options.mask === undefined) {
    let lowest = qrPenalty(modules);
    for (let candidate = 1; candidate < 8; candidate += 1) {
      const attempt = masked(candidate);
      const penalty = qrPenalty(attempt);
      if (penalty < lowest) {
        lowest = penalty;
        mask = candidate;
        modules = attempt;
      }
    }
  }
  return { symbology: "qr", data: value, version, ecc, mask, size, modules };
};

export type { QrOptions };
export { encodeQr, qrDataOrder };
