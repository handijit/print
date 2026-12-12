import { encodeGs1128 as gs1128Widths } from "@handijitcom/barcode";

import type { LinearBarcode } from "../../types/barcode";
import type { Gs1Input } from "../gs1/element-string";
import {
  bracketedString,
  checkGs1Fields,
  elementString,
} from "../gs1/element-string";
import { BarcodeError } from "./barcode-error";
import { widthsToModules } from "./code128";

/** What a scanner sends for FNC1; `@handijitcom/barcode` encodes it as FNC1. */
const GS = "\x1D";
/** GS1 General Specifications 5.4.1: at most 48 data characters, separators included. */
const MAX_CHARACTERS = 48;

/**
 * GS1-128: Code 128 with FNC1 in first position, carrying a GS1 element string, FNC1 after each
 * variable-length element but the last. `input` is a list of elements or the bracketed form
 * `(01)08690001000011(10)L24A(17)270101`; every element is checked against the same
 * application identifier table `parseGs1` reads with. `data` is what a scanner sends after
 * `]C1` (GS for FNC1); `text` is the bracketed line printed under the bars. Throws a
 * `BarcodeError`.
 */
const encodeGs1128 = (input: Gs1Input): LinearBarcode => {
  const fields = checkGs1Fields(input, "GS1-128");
  const data = elementString(fields, GS);
  if (data.length > MAX_CHARACTERS) {
    throw new BarcodeError(
      "TOO_LONG",
      `GS1-128: at most ${MAX_CHARACTERS} characters, received ${data.length}`
    );
  }
  return {
    symbology: "gs1-128",
    data,
    modules: widthsToModules(gs1128Widths(data)),
    quietZone: 10,
    guards: [],
    bearer: false,
    text: bracketedString(fields),
  };
};

export { encodeGs1128 };
