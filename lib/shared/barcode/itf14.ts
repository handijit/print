import type { LinearBarcode } from "../../types/barcode";
import { at } from "../helpers/at.helper";
import { withCheckDigit } from "./gs1";

/** Interleaved 2 of 5: which of the five elements of a digit are wide. */
const ITF_WIDTHS = [
  "nnwwn",
  "wnnnw",
  "nwnnw",
  "wwnnn",
  "nnwnw",
  "wnwnn",
  "nwwnn",
  "nnnww",
  "wnnwn",
  "nwnwn",
] as const;
/** Wide to narrow ratio: 3:1, the top of the GS1 range and the ratio printers default to. */
const ITF_WIDE = 3;

const run = (bit: "0" | "1", element: string | undefined): string =>
  bit.repeat(element === "w" ? ITF_WIDE : 1);

/** ITF-14 (a GTIN-14 on a shipping case) of 13 digits or 14 (the check digit is verified). */
const encodeItf14 = (value: string): LinearBarcode => {
  const data = withCheckDigit(value.trim(), 13, "ITF-14");
  let modules = "1010";
  for (let i = 0; i < data.length; i += 2) {
    const bars = at(ITF_WIDTHS, Number(data[i]));
    const spaces = at(ITF_WIDTHS, Number(data[i + 1]));
    for (let element = 0; element < 5; element += 1) {
      modules += run("1", bars[element]) + run("0", spaces[element]);
    }
  }
  modules += `${"1".repeat(ITF_WIDE)}01`;
  return {
    symbology: "itf14",
    data,
    modules,
    quietZone: 10,
    guards: [],
    bearer: true,
  };
};

export { encodeItf14 };
