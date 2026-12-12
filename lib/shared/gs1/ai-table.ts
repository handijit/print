/**
 * One GS1 application identifier as the package knows it: how its data field is written and
 * read. The same table builds element strings (GS1-128, GS1 DataMatrix) and parses scanned
 * ones (`parseGs1`), so what the package prints it can read back.
 */
type Gs1AiSpec = {
  /** The application identifier, 2 to 4 digits. */
  ai: string;
  /** GS1's data title, `BATCH/LOT`, `NET WEIGHT (kg)`. */
  title: string;
  /** `N` digits only; `X` GS1 AI encodable character set 82. */
  charset: "N" | "X";
  /** The shortest data field. */
  min: number;
  /** The longest data field. */
  max: number;
  /**
   * A predefined-length element (the GS1 General Specifications' table of the first two
   * digits): it never needs an FNC1 separator after it.
   */
  predefined: boolean;
  /** The last digit is a GS1 mod-10 check digit. */
  check: boolean;
  /** A date `YYMMDD` whose day may be `00` (the end of the month). */
  date: boolean;
  /** For the measures (31nn–36nn): the digits after the implied decimal point. */
  decimals: number | null;
};

type Row = readonly [
  ai: string,
  title: string,
  charset: "N" | "X",
  min: number,
  max: number,
  flags?: string,
];

// From GS1's Barcode Syntax Dictionary (github.com/gs1/gs1-syntax-dictionary): `*` marks a
// predefined length (no FNC1 after it), `c` a check digit, `d` a `yymmd0` date. The measures
// 31nn–33nn are written out below; the last digit of their AI is the decimal point's place.
// prettier-ignore
const ROWS: readonly Row[] = [
  ["00", "SSCC", "N", 18, 18, "*c"],
  ["01", "GTIN", "N", 14, 14, "*c"],
  ["02", "CONTENT", "N", 14, 14, "*c"],
  ["10", "BATCH/LOT", "X", 1, 20],
  ["11", "PROD DATE", "N", 6, 6, "*d"],
  ["12", "DUE DATE", "N", 6, 6, "*d"],
  ["13", "PACK DATE", "N", 6, 6, "*d"],
  ["15", "BEST BEFORE or BEST BY", "N", 6, 6, "*d"],
  ["16", "SELL BY", "N", 6, 6, "*d"],
  ["17", "USE BY or EXPIRY", "N", 6, 6, "*d"],
  ["20", "VARIANT", "N", 2, 2, "*"],
  ["21", "SERIAL", "X", 1, 20],
  ["22", "CPV", "X", 1, 20],
  ["30", "VAR. COUNT", "N", 1, 8],
  ["37", "COUNT", "N", 1, 8],
  ["240", "ADDITIONAL ID", "X", 1, 30],
  ["241", "CUST. PART No.", "X", 1, 30],
  ["250", "SECONDARY SERIAL", "X", 1, 30],
  ["251", "REF. TO SOURCE", "X", 1, 30],
  ["400", "ORDER NUMBER", "X", 1, 30],
  ["410", "SHIP TO LOC", "N", 13, 13, "*c"],
  ["414", "LOC No.", "N", 13, 13, "*c"],
  ["422", "ORIGIN", "N", 3, 3],
  ["90", "INTERNAL", "X", 1, 30],
];

/** The measures: AI prefix (the decimal point's place follows) and title. */
// prettier-ignore
const MEASURES: readonly (readonly [string, string])[] = [
  ["310", "NET WEIGHT (kg)"],
  ["311", "LENGTH (m)"],
  ["312", "WIDTH (m)"],
  ["313", "HEIGHT (m)"],
  ["314", "AREA (m²)"],
  ["315", "NET VOLUME (l)"],
  ["316", "NET VOLUME (m³)"],
  ["330", "GROSS WEIGHT (kg)"],
];

let table: ReadonlyMap<string, Gs1AiSpec> | undefined;

/** Built on first use, so importing the package computes nothing. */
const gs1AiTable = (): ReadonlyMap<string, Gs1AiSpec> => {
  if (table !== undefined) return table;
  const map = new Map<string, Gs1AiSpec>();
  for (const [ai, title, charset, min, max, flags = ""] of ROWS) {
    map.set(ai, {
      ai,
      title,
      charset,
      min,
      max,
      predefined: flags.includes("*"),
      check: flags.includes("c"),
      date: flags.includes("d"),
      decimals: null,
    });
  }
  for (const [prefix, title] of MEASURES) {
    for (let decimals = 0; decimals <= 5; decimals += 1) {
      const ai = `${prefix}${decimals}`;
      map.set(ai, {
        ai,
        title,
        charset: "N",
        min: 6,
        max: 6,
        predefined: true,
        check: false,
        date: false,
        decimals,
      });
    }
  }
  // 91–99: company internal information.
  for (let ai = 91; ai <= 99; ai += 1) {
    map.set(String(ai), {
      ai: String(ai),
      title: "INTERNAL",
      charset: "X",
      min: 1,
      max: 90,
      predefined: false,
      check: false,
      date: false,
      decimals: null,
    });
  }
  table = map;
  return map;
};

/** The table's entry for `ai`, or undefined for an application identifier it does not know. */
const gs1Ai = (ai: string): Gs1AiSpec | undefined => gs1AiTable().get(ai);

/**
 * The application identifier at the start of `text`: identifiers are prefix-free, so the first
 * of two, three and four digits the table knows is the one.
 */
const gs1AiAt = (text: string, from: number): Gs1AiSpec | undefined => {
  for (let length = 2; length <= 4; length += 1) {
    const spec = gs1Ai(text.slice(from, from + length));
    if (spec !== undefined) return spec;
  }
  return undefined;
};

/**
 * GS1 AI encodable character set 82 (General Specifications Figure 7.11-1): digits, letters
 * and `! " % & ' ( ) * + , - . / : ; < = > ? _`.
 */
const CSET_82 = /^[!"%&'()*+,\-./0-9:;<=>?A-Z_a-z]*$/;
const DIGITS = /^\d*$/;

/** Whether `value` uses only the characters the identifier's data field may hold. */
const fitsCharset = (spec: Gs1AiSpec, value: string): boolean =>
  spec.charset === "N" ? DIGITS.test(value) : CSET_82.test(value);

export type { Gs1AiSpec };
export { fitsCharset, gs1Ai, gs1AiAt, gs1AiTable };
