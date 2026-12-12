import { BarcodeError } from "./barcode-error";

const DIGITS = /^\d+$/;
const GS1_CODE = /^\d{8,18}$/;
const GTIN_14 = /^\d{14}$/;

/**
 * The GS1 mod-10 check digit of `digits`: weights 3 and 1 from the rightmost digit.
 * Throws a `BarcodeError` (`INVALID_CHARACTERS`) for anything but digits.
 */
const gs1CheckDigit = (digits: string): number => {
  if (!DIGITS.test(digits)) {
    throw new BarcodeError(
      "INVALID_CHARACTERS",
      `gs1CheckDigit: expected digits, received "${digits}"`
    );
  }
  let sum = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const weight = (digits.length - i) % 2 === 1 ? 3 : 1;
    sum += Number(digits[i]) * weight;
  }
  return (10 - (sum % 10)) % 10;
};

/**
 * `dataLength` digits get their check digit appended; `dataLength + 1` digits get theirs
 * verified. Internal to the encoders; not part of the public API.
 */
const withCheckDigit = (
  value: string,
  dataLength: number,
  symbology: string
): string => {
  if (value === "") {
    throw new BarcodeError("EMPTY", `${symbology}: empty value`);
  }
  if (!DIGITS.test(value)) {
    throw new BarcodeError(
      "INVALID_CHARACTERS",
      `${symbology}: only digits are allowed`
    );
  }
  if (value.length === dataLength) return `${value}${gs1CheckDigit(value)}`;
  if (value.length !== dataLength + 1) {
    throw new BarcodeError(
      "INVALID_LENGTH",
      `${symbology}: ${dataLength} or ${dataLength + 1} digits expected, received ${value.length}`
    );
  }
  if (gs1CheckDigit(value.slice(0, dataLength)) !== Number(value[dataLength])) {
    throw new BarcodeError(
      "INVALID_CHECK_DIGIT",
      `${symbology}: wrong check digit`
    );
  }
  return value;
};

/** Whether a GS1 code (EAN-8, EAN-13, GTIN-14 and up to 18 digits) has a correct check digit. */
const isValidGs1 = (value: string): boolean =>
  GS1_CODE.test(value) &&
  gs1CheckDigit(value.slice(0, -1)) === Number(value.slice(-1));

/**
 * The GTIN-14 of a trade item's outer case: the packaging indicator (0–9; 1–8 for cases),
 * the item's GTIN (EAN-8, UPC-A, EAN-13) without its check digit, and a new check digit.
 * A GTIN-14 is verified and returned as it is.
 */
const gtin14FromGtin = (gtin: string, indicator = 1): string => {
  if (!Number.isInteger(indicator) || indicator < 0 || indicator > 9) {
    throw new RangeError(
      `gtin14FromGtin: the indicator must be a digit from 0 to 9, received ${indicator}`
    );
  }
  if (GTIN_14.test(gtin)) return withCheckDigit(gtin, 13, "GTIN-14");
  const gtin13 = withCheckDigit(gtin.padStart(13, "0"), 12, "GTIN-13");
  const thirteen = `${indicator}${gtin13.slice(0, 12)}`;
  return `${thirteen}${gs1CheckDigit(thirteen)}`;
};

export { gs1CheckDigit, gtin14FromGtin, isValidGs1, withCheckDigit };
