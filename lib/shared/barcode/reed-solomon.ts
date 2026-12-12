import { at } from "../helpers/at.helper";

// Reed–Solomon error correction over GF(256): QR codes use the field of
// x^8 + x^4 + x^3 + x^2 + 1 (0x11D) with generator roots α^0…; Data Matrix ECC 200 the field
// of x^8 + x^5 + x^3 + x^2 + 1 (0x12D) with roots α^1…. Internal to the encoders; exported for
// the tests.

type GaloisField = { exp: Uint8Array; log: Uint8Array };

/** The arithmetic and the error-correction codewords of one field and generator. */
type ReedSolomon = {
  /** a · b in the field. */
  multiply(a: number, b: number): number;
  /** α^n in the field. */
  pow(exponent: number): number;
  /** The generator polynomial of `degree`, highest term omitted. */
  generator(degree: number): number[];
  /** The error-correction codewords of a block: the remainder of data·x^n by the generator. */
  remainder(data: readonly number[], degree: number): number[];
};

/**
 * Reed–Solomon over GF(256) built on `polynomial`, the generator's roots starting at
 * α^`firstRoot`. The tables are built on first use, so importing the package computes nothing.
 */
const reedSolomon = (polynomial: number, firstRoot: number): ReedSolomon => {
  let field: GaloisField | undefined;
  const galoisField = (): GaloisField => {
    if (field !== undefined) return field;
    // Products read exp[log a + log b] with each log at most 254: 509 entries are enough.
    const exp = new Uint8Array(512);
    const log = new Uint8Array(256);
    let value = 1;
    for (let i = 0; i < 255; i += 1) {
      exp[i] = value;
      log[value] = i;
      value <<= 1;
      if (value & 0x100) value ^= polynomial;
    }
    exp.set(exp.subarray(0, 255), 255);
    field = { exp, log };
    return field;
  };
  const multiply = (a: number, b: number): number => {
    if (a === 0 || b === 0) return 0;
    const { exp, log } = galoisField();
    return at(exp, at(log, a) + at(log, b));
  };
  const pow = (exponent: number): number =>
    at(galoisField().exp, exponent % 255);
  const generator = (degree: number): number[] => {
    let poly = [1];
    for (let root = firstRoot; root < firstRoot + degree; root += 1) {
      const next = new Array<number>(poly.length + 1).fill(0);
      for (let i = 0; i < poly.length; i += 1) {
        const term = at(poly, i);
        next[i] = at(next, i) ^ term;
        next[i + 1] = at(next, i + 1) ^ multiply(term, pow(root));
      }
      poly = next;
    }
    return poly.slice(1);
  };
  const remainder = (data: readonly number[], degree: number): number[] => {
    const terms = generator(degree);
    const rest = new Array<number>(degree).fill(0);
    for (const byte of data) {
      const factor = byte ^ at(rest, 0);
      rest.shift();
      rest.push(0);
      for (let i = 0; i < degree; i += 1) {
        rest[i] = at(rest, i) ^ multiply(at(terms, i), factor);
      }
    }
    return rest;
  };
  return { multiply, pow, generator, remainder };
};

/** QR codes' field and generator. */
const QR_RS = /* @__PURE__ */ reedSolomon(0x11d, 0);
/** Data Matrix ECC 200's field and generator (ISO/IEC 16022 5.7). */
const DATAMATRIX_RS = /* @__PURE__ */ reedSolomon(0x12d, 1);

/** a · b in QR's GF(256). */
const gfMultiply = (a: number, b: number): number => QR_RS.multiply(a, b);
/** α^n in QR's GF(256). */
const gfPow = (exponent: number): number => QR_RS.pow(exponent);
/** QR's generator polynomial (x − α^0)…(x − α^(degree−1)), highest term omitted. */
const reedSolomonGenerator = (degree: number): number[] =>
  QR_RS.generator(degree);
/** QR's error-correction codewords of a block. */
const reedSolomonRemainder = (
  data: readonly number[],
  degree: number
): number[] => QR_RS.remainder(data, degree);

export type { ReedSolomon };
export {
  DATAMATRIX_RS,
  gfMultiply,
  gfPow,
  reedSolomon,
  reedSolomonGenerator,
  reedSolomonRemainder,
};
