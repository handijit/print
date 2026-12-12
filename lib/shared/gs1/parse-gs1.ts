import { isValidGs1 } from "../barcode/gs1";
import type { Gs1AiSpec } from "./ai-table";
import { gs1Ai, gs1AiAt } from "./ai-table";
import { readGs1Date } from "./gs1-date";
import { gs1FieldProblem } from "./gs1-field";

/** Why a scanned code could not be read as GS1 data. */
type Gs1ParseErrorCode =
  | "EMPTY"
  | "NOT_GS1"
  | "UNKNOWN_AI"
  | "INVALID_LENGTH"
  | "INVALID_CHARACTERS"
  | "INVALID_CHECK_DIGIT"
  | "INVALID_DATE"
  | "DUPLICATE_AI";

/** A problem with a scanned code; the caller words it for its user. */
type Gs1ParseError = {
  /** What went wrong. */
  code: Gs1ParseErrorCode;
  /** The application identifier the problem is in; null when there is none. */
  ai: string | null;
  /** Where in the received text (after the symbology identifier) the problem starts. */
  position: number;
};

/** A measure (31nn–33nn): `units / 10 ** decimals` of the identifier's unit. */
type Gs1Measure = {
  /** The six digits of the field as a whole number. */
  units: number;
  /** Digits after the implied decimal point (the AI's last digit). */
  decimals: number;
};

/** One element of a GS1 element string. */
type Gs1Element = {
  /** The application identifier, `01`, `10`, `3103`. */
  ai: string;
  /** GS1's data title, `GTIN`, `BATCH/LOT`. */
  title: string;
  /** The data field as it was scanned. */
  value: string;
  /** For a date field: the calendar day, `YYYY-MM-DD`. */
  date?: string;
  /** For a date field whose day is `00`: true, and `date` is the month's last day. */
  endOfMonth?: boolean;
  /** For a measure (31nn–33nn). */
  measure?: Gs1Measure;
};

/** How the code was received. */
type Gs1Form =
  /** With a GS1 symbology identifier (`]C1`, `]d2`, `]Q3`, `]e0`, `]J1`) or a leading GS. */
  | "symbol"
  /** The human-readable form with the identifiers in brackets, `(01)…(10)…`. */
  | "bracketed"
  /** Bare digits and data, as a scanner sends them without its identifier. */
  | "bare";

/** What a GS1 code says: every element, and the common ones by name. */
type Gs1Data = {
  /** How the code was received. */
  form: Gs1Form;
  /** The elements in the order they were scanned, repeats dropped. */
  elements: Gs1Element[];
  /** `00`: the serial shipping container code. */
  sscc?: string;
  /** `01`: the trade item's GTIN-14. */
  gtin?: string;
  /** `02`: the GTIN of the trade items inside a logistic unit. */
  content?: string;
  /** `10`: the batch or lot number. */
  lot?: string;
  /** `21`: the serial number. */
  serial?: string;
  /** `11`: the production date, `YYYY-MM-DD`. */
  productionDate?: string;
  /** `13`: the packaging date. */
  packDate?: string;
  /** `15`: the best before date. */
  bestBefore?: string;
  /** `16`: the sell by date. */
  sellBy?: string;
  /** `17`: the expiration (use by) date. */
  expiry?: string;
  /** `30`: the variable count of items. */
  variableCount?: number;
  /** `37`: the count of trade items in a logistic unit (a case). */
  count?: number;
  /** `310n`: the net weight in kilograms. */
  netWeightKg?: Gs1Measure;
  /** `330n`: the gross weight in kilograms. */
  grossWeightKg?: Gs1Measure;
};

/** The result of `parseGs1`: the data, or why there is none. */
type ParseGs1Result =
  { ok: true; data: Gs1Data } | { ok: false; error: Gs1ParseError };

/** Options of `parseGs1`. */
type ParseGs1Options = {
  /**
   * The characters that stand for FNC1 between elements. Default GS (0x1D), what scanners send;
   * add the replacement a scanner is set up to send (`"\x1D|"`).
   */
  separators?: string;
  /**
   * Read a code without a symbology identifier or brackets as an element string. Default true:
   * scanners in keyboard mode drop the identifier. A plain GTIN (8, 12, 13 or 14 digits with a
   * correct check digit) is never read so. False when no other plain code (an internal Code 128
   * starting with `10`) may be taken for GS1 data.
   */
  bare?: boolean;
  /** The day the two-digit years are read around (GS1's century rule), `YYYY-MM-DD`. Default today. */
  today?: string;
};

const GS1_IDENTIFIERS = ["]C1", "]e0", "]d2", "]Q3", "]J1"];
/** The lengths of a plain GTIN (EAN-8, UPC-A, EAN-13, GTIN-14). */
const PLAIN_GTIN = /^(\d{8}|\d{12,14})$/;
const IDENTIFIER = /^\][A-Za-z][0-9A-Za-z]/;
const BRACKETED_AI = /\((\d{2,4})\)/g;

type Field = { ai: string; value: string; position: number };
type Split = { fields: Field[] } | { error: Gs1ParseError };

const fail = (
  code: Gs1ParseErrorCode,
  ai: string | null,
  position: number
): { error: Gs1ParseError } => ({ error: { code, ai, position } });

/**
 * The elements of an element string: an identifier the table knows, then a predefined-length
 * field or a field up to the next separator. Separators between elements (also after a
 * predefined-length one, which needs none) are skipped.
 */
const splitElementString = (text: string, separators: string): Split => {
  const fields: Field[] = [];
  let index = 0;
  while (index < text.length) {
    if (separators.includes(text.charAt(index))) {
      index += 1;
      continue;
    }
    const spec = gs1AiAt(text, index);
    if (spec === undefined) return fail("UNKNOWN_AI", null, index);
    const start = index + spec.ai.length;
    let end: number;
    if (spec.predefined) {
      end = start + spec.max;
      if (end > text.length) return fail("INVALID_LENGTH", spec.ai, start);
    } else {
      end = start;
      while (end < text.length && !separators.includes(text.charAt(end))) {
        end += 1;
      }
    }
    fields.push({
      ai: spec.ai,
      value: text.slice(start, end),
      position: start,
    });
    index = end;
  }
  return { fields };
};

/**
 * The elements of the bracketed form, `(01)08690001000011(10)L24A`: each identifier in
 * brackets, its field up to the next bracketed identifier the table knows. Spaces around a
 * field are dropped (`(01) 0869… (10) L24A`); GS1 fields never hold one.
 */
const splitBracketed = (text: string): Split => {
  const marks = [...text.matchAll(BRACKETED_AI)].filter(
    (match) => gs1Ai(match[1] as string) !== undefined
  );
  const first = marks[0];
  if (first?.index !== 0) return fail("UNKNOWN_AI", null, 0);
  const fields: Field[] = marks.map((match, i) => {
    const start = match.index + match[0].length;
    const end = marks[i + 1]?.index ?? text.length;
    const raw = text.slice(start, end);
    const lead = raw.length - raw.trimStart().length;
    return {
      ai: match[1] as string,
      value: raw.trim(),
      position: start + lead,
    };
  });
  return { fields };
};

const currentYearOf = (today: string | undefined): number => {
  const year = today === undefined ? NaN : Number(today.slice(0, 4));
  return Number.isInteger(year) && year > 0
    ? year
    : new Date().getUTCFullYear();
};

/** Checks each field against its identifier and reads dates and measures. */
const readFields = (
  fields: readonly Field[],
  form: Gs1Form,
  currentYear: number
): ParseGs1Result => {
  const elements: Gs1Element[] = [];
  const seen = new Map<string, string>();
  for (const field of fields) {
    const spec = gs1Ai(field.ai) as Gs1AiSpec;
    const problem = gs1FieldProblem(spec, field.value);
    if (problem !== null) {
      return {
        ok: false,
        error: { code: problem, ai: field.ai, position: field.position },
      };
    }
    const earlier = seen.get(field.ai);
    if (earlier !== undefined) {
      if (earlier === field.value) continue;
      return {
        ok: false,
        error: { code: "DUPLICATE_AI", ai: field.ai, position: field.position },
      };
    }
    seen.set(field.ai, field.value);
    const element: Gs1Element = {
      ai: field.ai,
      title: spec.title,
      value: field.value,
    };
    if (spec.date) {
      const read = readGs1Date(field.value, currentYear);
      if (read === null) {
        return {
          ok: false,
          error: {
            code: "INVALID_DATE",
            ai: field.ai,
            position: field.position,
          },
        };
      }
      element.date = read.date;
      element.endOfMonth = read.endOfMonth;
    }
    if (spec.decimals !== null) {
      element.measure = { units: Number(field.value), decimals: spec.decimals };
    }
    elements.push(element);
  }
  return { ok: true, data: named(form, elements) };
};

/** The common elements by name. */
const named = (form: Gs1Form, elements: Gs1Element[]): Gs1Data => {
  const data: Gs1Data = { form, elements };
  for (const element of elements) {
    switch (element.ai) {
      case "00":
        data.sscc = element.value;
        break;
      case "01":
        data.gtin = element.value;
        break;
      case "02":
        data.content = element.value;
        break;
      case "10":
        data.lot = element.value;
        break;
      case "21":
        data.serial = element.value;
        break;
      case "11":
        data.productionDate = element.date as string;
        break;
      case "13":
        data.packDate = element.date as string;
        break;
      case "15":
        data.bestBefore = element.date as string;
        break;
      case "16":
        data.sellBy = element.date as string;
        break;
      case "17":
        data.expiry = element.date as string;
        break;
      case "30":
        data.variableCount = Number(element.value);
        break;
      case "37":
        data.count = Number(element.value);
        break;
      default:
        if (element.ai.startsWith("310"))
          data.netWeightKg = element.measure as Gs1Measure;
        if (element.ai.startsWith("330"))
          data.grossWeightKg = element.measure as Gs1Measure;
    }
  }
  return data;
};

/**
 * Reads a scanned GS1 code: GS1-128, GS1 DataMatrix, GS1 QR or GS1 DataBar as a scanner sends
 * it (with its symbology identifier `]C1`, `]d2`, `]Q3`, `]e0`, or without), with GS (FNC1)
 * between the elements, or the bracketed human-readable form `(01)…(10)…`. The application
 * identifiers and their fields follow the same table the encoders print with;
 * check digits, dates (a day `00` is the month's end, the century by GS1's rule) and lengths
 * are checked. Never throws: a code it cannot read comes back with the reason.
 */
const parseGs1 = (
  text: string,
  options: ParseGs1Options = {}
): ParseGs1Result => {
  const separators = options.separators ?? "\x1D";
  const currentYear = currentYearOf(options.today);
  const trimmed = text.replace(/[\r\n]+$/, "");
  if (trimmed.trim() === "") {
    return { ok: false, error: { code: "EMPTY", ai: null, position: 0 } };
  }
  let split: Split;
  let form: Gs1Form;
  if (IDENTIFIER.test(trimmed)) {
    if (!GS1_IDENTIFIERS.includes(trimmed.slice(0, 3))) {
      return { ok: false, error: { code: "NOT_GS1", ai: null, position: 0 } };
    }
    form = "symbol";
    split = splitElementString(trimmed.slice(3), separators);
  } else if (separators.includes(trimmed.charAt(0))) {
    form = "symbol";
    split = splitElementString(trimmed, separators);
  } else if (trimmed.trimStart().startsWith("(")) {
    form = "bracketed";
    split = splitBracketed(trimmed.trim());
  } else if (options.bare ?? true) {
    // A plain GTIN with a correct check digit is that, not an element string: an in-store
    // EAN-13 starting with 21 or 22 would otherwise read as a serial number.
    if (PLAIN_GTIN.test(trimmed) && isValidGs1(trimmed)) {
      return { ok: false, error: { code: "NOT_GS1", ai: null, position: 0 } };
    }
    form = "bare";
    split = splitElementString(trimmed, separators);
  } else {
    return { ok: false, error: { code: "NOT_GS1", ai: null, position: 0 } };
  }
  if ("error" in split) {
    // Bare digits whose start is no identifier the table knows are a plain code, not GS1 data.
    const plain =
      form === "bare" &&
      split.error.code === "UNKNOWN_AI" &&
      split.error.position === 0;
    return {
      ok: false,
      error: plain ? { code: "NOT_GS1", ai: null, position: 0 } : split.error,
    };
  }
  return readFields(split.fields, form, currentYear);
};

export type {
  Gs1Data,
  Gs1Element,
  Gs1Form,
  Gs1Measure,
  Gs1ParseError,
  Gs1ParseErrorCode,
  ParseGs1Options,
  ParseGs1Result,
};
export { parseGs1, splitBracketed };
