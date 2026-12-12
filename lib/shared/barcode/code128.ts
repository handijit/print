import type { LinearBarcode } from "../../types/barcode";
import { at } from "../helpers/at.helper";
import { BarcodeError } from "./barcode-error";

/** Bar and space widths of the 107 symbols (103–105 start A/B/C, 106 stop), ISO/IEC 15417. */
// prettier-ignore
const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212",
  "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221",
  "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221",
  "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321",
  "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131",
  "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131",
  "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111",
  "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
  "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242",
  "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311",
  "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
] as const;

type Subset = "A" | "B" | "C";
type Cursor = { index: number; subset: Subset };
type Step = { cost: number; from: Cursor | null; values: number[] };

/** Ties keep the order B, A, C: B first, which is what a person reading the values expects. */
const SUBSETS: readonly Subset[] = ["B", "A", "C"];
const SHIFT = 98;
/** FNC1: in first position it marks a GS1-128 symbol; later, it ends a variable-length field. */
const FNC1 = 102;
const SWITCH: Record<Subset, number> = { C: 99, B: 100, A: 101 };
const START: Record<Subset, number> = { A: 103, B: 104, C: 105 };
const STOP = 106;
const MAX_LENGTH = 80;

const isDigit = (code: number): boolean => code >= 48 && code <= 57;
const fitsIn = (subset: "A" | "B", code: number): boolean =>
  subset === "A" ? code < 96 : code >= 32;
const valueIn = (subset: "A" | "B", code: number): number =>
  subset === "A" && code < 32 ? code + 64 : code - 32;

/** Widths ("2112...") to modules ("110100..."), bars first. */
const widthsToModules = (widths: string): string =>
  [...widths]
    .map((width, i) => (i % 2 === 0 ? "1" : "0").repeat(Number(width)))
    .join("");

/**
 * The shortest symbol sequence for ASCII `text` (start, data and switches; no checksum or
 * stop), choosing subsets A, B and C as it goes: dynamic programming over the three subsets.
 * Each `fnc1` character in `text` becomes FNC1, which every subset has. Internal; exported for
 * the tests.
 */
const code128Values = (text: string, fnc1?: string): number[] => {
  const count = text.length;
  const best: Partial<Record<Subset, Step>>[] = Array.from(
    { length: count + 1 },
    () => ({})
  );
  const offer = (index: number, subset: Subset, step: Step): void => {
    const slot = at(best, index);
    const current = slot[subset];
    if (current === undefined || step.cost < current.cost) slot[subset] = step;
  };
  for (const subset of SUBSETS) {
    offer(0, subset, { cost: 1, from: null, values: [START[subset]] });
  }

  for (let index = 0; index <= count; index += 1) {
    const slot = at(best, index);
    // Every character is ASCII, so A and B always reach this index (directly or by a shift);
    // C, which only takes digit pairs, may not, but a switch from B reaches it before C is
    // read below. After this pass every subset has a step.
    for (const from of SUBSETS) {
      const step = slot[from] as Step;
      for (const to of SUBSETS) {
        if (to === from) continue;
        offer(index, to, {
          cost: step.cost + 1,
          from: { index, subset: from },
          values: [SWITCH[to]],
        });
      }
    }
    if (index === count) break;

    const code = text.charCodeAt(index);
    for (const subset of SUBSETS) {
      const step = slot[subset] as Step;
      const from = { index, subset };
      if (text.charAt(index) === fnc1) {
        offer(index + 1, subset, {
          cost: step.cost + 1,
          from,
          values: [FNC1],
        });
      } else if (subset === "C") {
        const next = text.charCodeAt(index + 1);
        if (isDigit(code) && isDigit(next)) {
          offer(index + 2, "C", {
            cost: step.cost + 1,
            from,
            values: [(code - 48) * 10 + (next - 48)],
          });
        }
      } else if (fitsIn(subset, code)) {
        offer(index + 1, subset, {
          cost: step.cost + 1,
          from,
          values: [valueIn(subset, code)],
        });
      } else {
        // An ASCII character outside one of A and B is inside the other: shift for it.
        const other = subset === "A" ? "B" : "A";
        offer(index + 1, subset, {
          cost: step.cost + 2,
          from,
          values: [SHIFT, valueIn(other, code)],
        });
      }
    }
  }

  const end = at(best, count) as Record<Subset, Step>;
  let finish: Subset = "B";
  for (const subset of SUBSETS) {
    if (end[subset].cost < end[finish].cost) finish = subset;
  }
  const values: number[] = [];
  let cursor: Cursor | null = { index: count, subset: finish };
  while (cursor !== null) {
    // Every `from` points at a step that was offered, so the slot is never empty.
    const step = at(best, cursor.index)[cursor.subset] as Step;
    values.unshift(...step.values);
    cursor = step.from;
  }
  return values;
};

/** The modules of a symbol sequence with its checksum and the stop pattern. */
const code128Modules = (values: readonly number[]): string => {
  const checksum =
    values.reduce(
      (sum, symbol, index) => sum + symbol * (index === 0 ? 1 : index),
      0
    ) % 103;
  return [...values, checksum, STOP]
    .map((symbol) => widthsToModules(at(CODE128_PATTERNS, symbol)))
    .join("");
};

/**
 * Code 128 of printable ASCII and control characters (at most 80), subsets chosen for the
 * shortest symbol.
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
    modules: code128Modules(code128Values(value)),
    quietZone: 10,
    guards: [],
    bearer: false,
  };
};

export { CODE128_PATTERNS, code128Modules, code128Values, encodeCode128 };
