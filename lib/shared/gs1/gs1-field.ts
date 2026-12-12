import { gs1CheckDigit } from "../barcode/gs1";
import type { Gs1AiSpec } from "./ai-table";
import { fitsCharset } from "./ai-table";
import { readGs1Date } from "./gs1-date";

/** Why an element's data field does not fit its application identifier. */
type Gs1FieldProblem =
  | "INVALID_LENGTH"
  | "INVALID_CHARACTERS"
  | "INVALID_CHECK_DIGIT"
  | "INVALID_DATE";

/**
 * What is wrong with `value` as the data field of `spec`, or null when it fits: the same rule
 * for an element being printed and for one being read. A date is checked as a day of the
 * calendar in any century (its month and its day, `00` allowed).
 */
const gs1FieldProblem = (
  spec: Gs1AiSpec,
  value: string
): Gs1FieldProblem | null => {
  if (!fitsCharset(spec, value)) return "INVALID_CHARACTERS";
  if (value.length < spec.min || value.length > spec.max) {
    return "INVALID_LENGTH";
  }
  if (
    spec.check &&
    gs1CheckDigit(value.slice(0, -1)) !== Number(value.slice(-1))
  ) {
    return "INVALID_CHECK_DIGIT";
  }
  // The year is read in the window around 2000 (1951–2050); `parseGs1` reads it again in the
  // window of the day it runs, where `000229` may fall in 2100 and stop being a day.
  if (spec.date && readGs1Date(value, 2000) === null) return "INVALID_DATE";
  return null;
};

export type { Gs1FieldProblem };
export { gs1FieldProblem };
