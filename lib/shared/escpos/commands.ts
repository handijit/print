import type { QrEcc } from "../../types/barcode";
import type { TextAlign } from "../../types/common";

/**
 * ESC/POS commands for receipt printers (Epson's command set, which most 58 and 80 mm thermal
 * printers follow). Each function returns the command's bytes. Formats from Epson's ESC/POS
 * Command Reference:
 *
 * - `ESC @` 1B 40 initialize; `ESC t n` 1B 74 n character code table;
 * - `ESC E n` 1B 45 n emphasis; `ESC a n` 1B 61 n justification (0 left, 1 centre, 2 right);
 * - `GS ! n` 1D 21 n character size (bits 4–6 width multiplier − 1, bits 0–2 height − 1);
 * - `ESC d n` 1B 64 n print and feed n lines; `GS V 66 n` 1D 56 42 n feed n dots and partial
 *   cut (`GS V 65 n` full cut);
 * - `ESC p m t1 t2` 1B 70 m t1 t2 drawer kick pulse on pin 2 (m 0) or pin 5 (m 1), on
 *   t1 × 2 ms, off t2 × 2 ms;
 * - `GS h n` 1D 68 n bar code height, `GS w n` 1D 77 n module width, `GS H n` 1D 48 n HRI
 *   position, `GS k m n d…` 1D 6B m n d… bar code (m 67 EAN-13, m 73 CODE128 with the code set
 *   prefix `{B`);
 * - `GS ( k` 1D 28 6B pL pH cn fn … QR code (cn 49): fn 65 model, fn 67 module size, fn 69
 *   error correction, fn 80 store data, fn 81 print.
 */

/** Character size: double height (`tall`), double width (`wide`), both (`large`). */
type TextSize = "normal" | "tall" | "wide" | "large";

/** A full cut, or a partial one that leaves a hinge. */
type CutKind = "full" | "partial";

/** The cash drawer connector pin a kick pulses. */
type DrawerPin = 2 | 5;

/** The commands, each returning its bytes. */
type EscPosCommands = {
  /** `ESC @`: back to the power-on settings. */
  initialize: () => number[];
  /** `ESC t n`: the character code table (0–255). */
  codeTable: (n: number) => number[];
  /** `ESC E n`: bold on or off. */
  bold: (isOn: boolean) => number[];
  /** `ESC a n`: justification. */
  align: (align: TextAlign) => number[];
  /** `GS ! n`: character size. */
  size: (size: TextSize) => number[];
  /** `LF`: print the buffer and feed one line. */
  lineFeed: () => number[];
  /** `ESC d n`: print and feed `lines` lines (0–255). */
  feed: (lines: number) => number[];
  /** `GS V`: feed to the cutter (plus `feedDots`, 0–255) and cut. */
  cut: (kind: CutKind, feedDots?: number) => number[];
  /** `ESC p`: a pulse to the cash drawer; 100 ms on and 200 ms off by default. */
  drawerKick: (pin?: DrawerPin, onMs?: number, offMs?: number) => number[];
  /** `GS h n`: bar code height in dots (1–255). */
  barcodeHeight: (dots: number) => number[];
  /** `GS w n`: bar code module width in dots (2–6). */
  barcodeWidth: (module: number) => number[];
  /** `GS H n`: human-readable digits under the bar code, or none. */
  barcodeText: (position: "none" | "below") => number[];
  /** `GS k`: EAN-13 from 12 or 13 digits (the printer adds or checks the check digit). */
  ean13: (digits: string) => number[];
  /** `GS k`: CODE128 in code set B (1–253 printable ASCII characters). */
  code128: (data: string) => number[];
  /** `GS ( k`: a QR code (model 2): module size 1–16 dots, error correction, data, print. */
  qr: (data: string, moduleSize?: number, ecc?: QrEcc) => number[];
};

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;
const EAN13_DIGITS = /^\d{12,13}$/;
const CODE128_B = /^[\x20-\x7e]{1,253}$/;
const QR_MAX_BYTES = 7089;
const QR_ECC_BYTE: Record<QrEcc, number> = { L: 48, M: 49, Q: 50, H: 51 };

const clampByte = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, Math.round(value)));

const asciiBytes = (text: string): number[] =>
  [...text].map((char) => char.charCodeAt(0));

/** `GS ( k` with cn 49 (QR code). */
const qrFunction = (length: number, ...rest: number[]): number[] => [
  GS,
  0x28,
  0x6b,
  length & 0xff,
  length >> 8,
  0x31,
  ...rest,
];

/** The ESC/POS commands. Numbers outside a command's range are clamped to it. */
const escpos: EscPosCommands = {
  initialize: () => [ESC, 0x40],
  codeTable: (n) => [ESC, 0x74, clampByte(n, 0, 255)],
  bold: (isOn) => [ESC, 0x45, isOn ? 1 : 0],
  align: (align) => [
    ESC,
    0x61,
    align === "left" ? 0 : align === "center" ? 1 : 2,
  ],
  size: (size) => {
    const width = size === "wide" || size === "large" ? 1 : 0;
    const height = size === "tall" || size === "large" ? 1 : 0;
    return [GS, 0x21, (width << 4) | height];
  },
  lineFeed: () => [LF],
  feed: (lines) => [ESC, 0x64, clampByte(lines, 0, 255)],
  cut: (kind, feedDots = 0) => [
    GS,
    0x56,
    kind === "full" ? 65 : 66,
    clampByte(feedDots, 0, 255),
  ],
  drawerKick: (pin = 2, onMs = 100, offMs = 200) => [
    ESC,
    0x70,
    pin === 2 ? 0 : 1,
    clampByte(onMs / 2, 1, 255),
    clampByte(offMs / 2, 1, 255),
  ],
  barcodeHeight: (dots) => [GS, 0x68, clampByte(dots, 1, 255)],
  barcodeWidth: (module) => [GS, 0x77, clampByte(module, 2, 6)],
  barcodeText: (position) => [GS, 0x48, position === "none" ? 0 : 2],
  ean13: (digits) => {
    if (!EAN13_DIGITS.test(digits)) {
      throw new RangeError(
        `escpos.ean13: 12 or 13 digits expected, received "${digits}"`
      );
    }
    return [GS, 0x6b, 67, digits.length, ...asciiBytes(digits)];
  },
  code128: (data) => {
    if (!CODE128_B.test(data)) {
      throw new RangeError(
        "escpos.code128: 1 to 253 printable ASCII characters expected"
      );
    }
    const bytes = [0x7b, 0x42, ...asciiBytes(data)];
    return [GS, 0x6b, 73, bytes.length, ...bytes];
  },
  qr: (data, moduleSize = 6, ecc = "M") => {
    const payload = [...new TextEncoder().encode(data)];
    if (payload.length === 0 || payload.length > QR_MAX_BYTES) {
      throw new RangeError(
        `escpos.qr: a QR code holds 1 to ${QR_MAX_BYTES} bytes, received ${payload.length}`
      );
    }
    return [
      ...qrFunction(4, 0x41, 0x32, 0x00),
      ...qrFunction(3, 0x43, clampByte(moduleSize, 1, 16)),
      ...qrFunction(3, 0x45, QR_ECC_BYTE[ecc]),
      ...qrFunction(payload.length + 3, 0x50, 0x30, ...payload),
      ...qrFunction(3, 0x51, 0x30),
    ];
  },
};

export type { CutKind, DrawerPin, EscPosCommands, TextSize };
export { escpos };
