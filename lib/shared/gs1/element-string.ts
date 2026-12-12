import { BarcodeError } from "../barcode/barcode-error";
import type { Gs1AiSpec } from "./ai-table";
import { gs1Ai } from "./ai-table";
import { gs1FieldProblem } from "./gs1-field";
import { splitBracketed } from "./parse-gs1";

/** One element to print: an application identifier and its data field. */
type Gs1Field = {
  /** The application identifier, `01`, `10`, `17`, `3103`. */
  ai: string;
  /** The data field. A GTIN for `01` and `02` may be given as GTIN-8, -12 or -13. */
  value: string;
};

/** The elements of a GS1 symbol: a list, or the bracketed form `(01)…(10)…`. */
type Gs1Input = string | readonly Gs1Field[];

/** An element checked against the table, ready to be written. */
type CheckedField = { spec: Gs1AiSpec; value: string };

const SHORT_GTIN = /^(\d{8}|\d{12}|\d{13})$/;

/**
 * Pairs GS1 forbids in one element string (the Barcode Syntax Dictionary's `ex=`): a GTIN with
 * the GTIN of contained items or a count of them, and two values of one measure (`3102` with
 * `3103`). An identifier given twice is refused too.
 */
const conflict = (a: string, b: string): boolean => {
  const pair = [a, b].sort().join("+");
  if (pair === "01+02" || pair === "01+37") return true;
  return (
    a.length === 4 &&
    b.length === 4 &&
    a.startsWith("3") &&
    a.slice(0, 3) === b.slice(0, 3)
  );
};

/**
 * The elements checked against the application identifier table, in the order given. Throws a
 * `BarcodeError`: `EMPTY` without elements, `UNKNOWN_AI`, and the field's own problem
 * (`INVALID_LENGTH`, `INVALID_CHARACTERS`, `INVALID_CHECK_DIGIT`, `INVALID_DATE`).
 */
const checkGs1Fields = (input: Gs1Input, symbology: string): CheckedField[] => {
  let fields: readonly Gs1Field[];
  if (typeof input === "string") {
    const text = input.trim();
    if (text === "")
      throw new BarcodeError("EMPTY", `${symbology}: empty value`);
    const split = splitBracketed(text);
    if ("error" in split) {
      throw new BarcodeError(
        "UNKNOWN_AI",
        `${symbology}: expected "(AI)data…" with application identifiers the package knows`
      );
    }
    fields = split.fields;
  } else {
    fields = input;
  }
  if (fields.length === 0) {
    throw new BarcodeError("EMPTY", `${symbology}: no elements`);
  }
  fields.forEach((field, index) => {
    const other = fields
      .slice(0, index)
      .find(
        (earlier) => earlier.ai === field.ai || conflict(earlier.ai, field.ai)
      );
    if (other !== undefined) {
      throw new BarcodeError(
        "INVALID_COMBINATION",
        `${symbology}: (${other.ai}) and (${field.ai}) cannot be in one element string`
      );
    }
  });
  return fields.map(({ ai, value }) => {
    const spec = gs1Ai(ai);
    if (spec === undefined) {
      throw new BarcodeError(
        "UNKNOWN_AI",
        `${symbology}: unknown application identifier "${ai}"`
      );
    }
    // A GTIN-8, -12 or -13 is the GTIN-14 with leading zeros dropped; its check digit stays.
    const field =
      (ai === "01" || ai === "02") && SHORT_GTIN.test(value)
        ? value.padStart(14, "0")
        : value;
    const problem = gs1FieldProblem(spec, field);
    if (problem !== null) {
      throw new BarcodeError(
        problem,
        `${symbology}: (${ai}) "${value}" does not fit ${spec.title}`
      );
    }
    return { spec, value: field };
  });
};

/**
 * The element string a scanner reads: each identifier and its field, with `separator` (FNC1
 * in the symbol, GS when transmitted) after every variable-length element but the last.
 */
const elementString = (
  fields: readonly CheckedField[],
  separator: string
): string =>
  fields
    .map(({ spec, value }, index) => {
      const last = index === fields.length - 1;
      return `${spec.ai}${value}${spec.predefined || last ? "" : separator}`;
    })
    .join("");

/** The human-readable form: `(01)08690001000011(10)L24A`. */
const bracketedString = (fields: readonly CheckedField[]): string =>
  fields.map(({ spec, value }) => `(${spec.ai})${value}`).join("");

/**
 * The GS1 element string of `input` as a scanner transmits it, GS (0x1D) between elements
 * where FNC1 is needed, checked against the same table `parseGs1` reads with.
 */
const gs1ElementString = (input: Gs1Input): string =>
  elementString(checkGs1Fields(input, "GS1"), "\x1D");

/** The bracketed human-readable form of `input`, checked as `gs1ElementString` checks it. */
const gs1HumanReadable = (input: Gs1Input): string =>
  bracketedString(checkGs1Fields(input, "GS1"));

export type { CheckedField, Gs1Field, Gs1Input };
export {
  bracketedString,
  checkGs1Fields,
  elementString,
  gs1ElementString,
  gs1HumanReadable,
};
