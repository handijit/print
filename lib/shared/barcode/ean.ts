import type { LinearBarcode } from "../../types/barcode";
import { at } from "../helpers/at.helper";
import { withCheckDigit } from "./gs1";

// The three code sets of GS1 General Specifications 5.2.1.2, written out rather than derived,
// so the module computes nothing when it is imported.
const EAN_L = [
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
] as const;
const EAN_G = [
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
] as const;
const EAN_R = [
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
] as const;
/** Which left-half digits use the G set, by the first digit (L = odd parity, G = even). */
const EAN13_PARITY = [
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
] as const;
const EDGE_GUARD = "101";
const CENTRE_GUARD = "01010";

const digitAt = (data: string, index: number): number => Number(data[index]);

/** EAN-13 of 12 digits (the check digit is appended) or 13 (the check digit is verified). */
const encodeEan13 = (value: string): LinearBarcode => {
  const data = withCheckDigit(value.trim(), 12, "EAN-13");
  const parity = at(EAN13_PARITY, digitAt(data, 0));
  let modules = EDGE_GUARD;
  for (let i = 1; i <= 6; i += 1) {
    const set = parity[i - 1] === "G" ? EAN_G : EAN_L;
    modules += at(set, digitAt(data, i));
  }
  modules += CENTRE_GUARD;
  for (let i = 7; i <= 12; i += 1) modules += at(EAN_R, digitAt(data, i));
  modules += EDGE_GUARD;
  return {
    symbology: "ean13",
    data,
    modules,
    quietZone: 11,
    guards: [
      [0, 3],
      [45, 50],
      [92, 95],
    ],
    bearer: false,
  };
};

/** EAN-8 of 7 digits (the check digit is appended) or 8 (the check digit is verified). */
const encodeEan8 = (value: string): LinearBarcode => {
  const data = withCheckDigit(value.trim(), 7, "EAN-8");
  let modules = EDGE_GUARD;
  for (let i = 0; i < 4; i += 1) modules += at(EAN_L, digitAt(data, i));
  modules += CENTRE_GUARD;
  for (let i = 4; i < 8; i += 1) modules += at(EAN_R, digitAt(data, i));
  modules += EDGE_GUARD;
  return {
    symbology: "ean8",
    data,
    modules,
    quietZone: 7,
    guards: [
      [0, 3],
      [31, 36],
      [64, 67],
    ],
    bearer: false,
  };
};

export { encodeEan13, encodeEan8 };
