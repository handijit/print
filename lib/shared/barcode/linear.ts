import type { LinearBarcode, LinearSymbology } from "../../types/barcode";
import { encodeCode128 } from "./code128";
import { encodeEan13, encodeEan8 } from "./ean";
import { isValidGs1 } from "./gs1";
import { encodeGs1128 } from "./gs1-128";
import { encodeItf14 } from "./itf14";

const EAN_13 = /^\d{13}$/;
const EAN_8 = /^\d{8}$/;
const GTIN_14 = /^\d{14}$/;

/** The symbology a value suits: a valid EAN-13 or EAN-8, a GTIN-14 (ITF-14), else Code 128. */
const detectSymbology = (value: string): LinearSymbology => {
  const trimmed = value.trim();
  if (EAN_13.test(trimmed) && isValidGs1(trimmed)) return "ean13";
  if (EAN_8.test(trimmed) && isValidGs1(trimmed)) return "ean8";
  if (GTIN_14.test(trimmed) && isValidGs1(trimmed)) return "itf14";
  return "code128";
};

/**
 * A linear symbol in the given symbology, or in the one the value suits (`"auto"`, which never
 * chooses GS1-128). For `gs1-128` the value is the bracketed form, `(01)…(10)…`.
 */
const encodeLinear = (
  symbology: LinearSymbology | "auto",
  value: string
): LinearBarcode => {
  const chosen = symbology === "auto" ? detectSymbology(value) : symbology;
  switch (chosen) {
    case "ean13":
      return encodeEan13(value);
    case "ean8":
      return encodeEan8(value);
    case "itf14":
      return encodeItf14(value);
    case "code128":
      return encodeCode128(value);
    case "gs1-128":
      return encodeGs1128(value);
    default:
      throw new TypeError(
        `encodeLinear: unknown symbology ${String(chosen as unknown)}`
      );
  }
};

export { detectSymbology, encodeLinear };
