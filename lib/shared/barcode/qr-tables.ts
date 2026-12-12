import type { QrEcc } from "../../types/barcode";
import { at } from "../helpers/at.helper";

// The tables of ISO/IEC 18004. Apart from `qrByteCapacity`, internal to the QR encoder and
// exported for the tests.

/** Error-correction codewords per block, by level and version (index 0 unused). */
// prettier-ignore
const QR_ECC_PER_BLOCK: Record<QrEcc, readonly number[]> = {
  L: [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  M: [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  Q: [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  H: [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
};

/** Error-correction blocks, by level and version (index 0 unused). */
// prettier-ignore
const QR_BLOCKS: Record<QrEcc, readonly number[]> = {
  L: [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  M: [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  Q: [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  H: [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
};

/** The two format bits of each level. */
const ECC_FORMAT_BITS: Record<QrEcc, number> = { L: 1, M: 0, Q: 3, H: 2 };

const MIN_VERSION = 1;
const MAX_VERSION = 40;

/** How a version's codewords split into blocks at a level. */
type QrBlockLayout = {
  blocks: number;
  eccPerBlock: number;
  total: number;
  shortBlocks: number;
  shortLength: number;
  dataCodewords: number;
};

/** Throws unless `version` is a whole number from 1 to 40. */
const requireVersion = (name: string, version: number): void => {
  if (
    !Number.isInteger(version) ||
    version < MIN_VERSION ||
    version > MAX_VERSION
  ) {
    throw new RangeError(
      `${name}: the QR version must be a whole number from ${MIN_VERSION} to ${MAX_VERSION}, received ${version}`
    );
  }
};

/** Throws unless `ecc` is one of L, M, Q and H. */
const requireEcc = (name: string, ecc: string): void => {
  if (!Object.hasOwn(ECC_FORMAT_BITS, ecc)) {
    throw new TypeError(
      `${name}: the error-correction level must be L, M, Q or H, received ${ecc}`
    );
  }
};

/** Modules left for data and error correction once the function patterns are drawn. */
const qrRawDataModules = (version: number): number => {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return result;
};

const qrBlockLayout = (version: number, ecc: QrEcc): QrBlockLayout => {
  const blocks = at(QR_BLOCKS[ecc], version);
  const eccPerBlock = at(QR_ECC_PER_BLOCK[ecc], version);
  const total = Math.floor(qrRawDataModules(version) / 8);
  return {
    blocks,
    eccPerBlock,
    total,
    shortBlocks: blocks - (total % blocks),
    shortLength: Math.floor(total / blocks),
    dataCodewords: total - eccPerBlock * blocks,
  };
};

/** Bytes a QR version (1–40) holds in byte mode at an error-correction level. */
const qrByteCapacity = (version: number, ecc: QrEcc): number => {
  requireVersion("qrByteCapacity", version);
  requireEcc("qrByteCapacity", ecc);
  const bits =
    qrBlockLayout(version, ecc).dataCodewords * 8 - 4 - (version < 10 ? 8 : 16);
  return Math.floor(bits / 8);
};

/** Centres of the alignment patterns along one axis. */
const qrAlignmentPositions = (version: number): number[] => {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step =
    version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const size = version * 4 + 17;
  const positions = [6];
  for (let i = 0; i < count - 1; i += 1) {
    positions.splice(1, 0, size - 7 - i * step);
  }
  return positions;
};

/** The 15 format bits: level and mask with their BCH code, masked by 101010000010010. */
const qrFormatBits = (ecc: QrEcc, mask: number): number => {
  const data = (ECC_FORMAT_BITS[ecc] << 3) | mask;
  let remainder = data;
  for (let i = 0; i < 10; i += 1) {
    remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
  }
  return ((data << 10) | remainder) ^ 0x5412;
};

/** The 18 version bits (versions 7 and up) with their BCH code. */
const qrVersionBits = (version: number): number => {
  let remainder = version;
  for (let i = 0; i < 12; i += 1) {
    remainder = (remainder << 1) ^ ((remainder >>> 11) * 0x1f25);
  }
  return (version << 12) | remainder;
};

export type { QrBlockLayout };
export {
  MAX_VERSION,
  MIN_VERSION,
  qrAlignmentPositions,
  qrBlockLayout,
  qrByteCapacity,
  qrFormatBits,
  qrRawDataModules,
  qrVersionBits,
  requireEcc,
  requireVersion,
};
