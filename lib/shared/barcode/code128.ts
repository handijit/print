import { encodeCode128 as code128Widths } from "@handijitcom/barcode";

import type { LinearBarcode } from "../../types/barcode";
import { BarcodeError } from "./barcode-error";

const MAX_LENGTH = 80;

/** Module widths (bar, space, bar…) as modules ("110100…"), bars first. */
const widthsToModules = (widths: readonly number[]): string =>
  widths
    .map((width, index) => (index % 2 === 0 ? "1" : "0").repeat(width))
    .join("");

/**
 * Code 128 of printable ASCII and control characters (at most 80), subsets chosen for the
 * shortest symbol by `@handijitcom/barcode`.
 */
const encodeCode128 = (value: string): LinearBarcode => {
  if (value === "") throw new BarcodeError("EMPTY", "Code 128: empty value");
  if ([...value].some((char) => char.charCodeAt(0) > 127)) {
    throw new BarcodeError(
      "INVALID_CHARACTERS",
      "Code 128: only ASCII characters are allowed"
    );
  }
  if (value.length > MAX_LENGTH) {
    throw new BarcodeError(
      "TOO_LONG",
      `Code 128: at most ${MAX_LENGTH} characters, received ${value.length}`
    );
  }
  return {
    symbology: "code128",
    data: value,
    modules: widthsToModules(code128Widths(value)),
    quietZone: 10,
    guards: [],
    bearer: false,
  };
};

export { encodeCode128, widthsToModules };
