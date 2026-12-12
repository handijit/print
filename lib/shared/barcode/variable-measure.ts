import { BarcodeError } from "./barcode-error";
import { gs1CheckDigit, isValidGs1 } from "./gs1";

/**
 * How a scale or a shop writes a weight or a price into an EAN-13 of the restricted
 * circulation range (prefixes 20–29, GS1 General Specifications 2.1.11): the prefix, the item
 * (PLU) code, the value, the check digit; 12 digits before the check digit. A common Turkish
 * scale label is `{ prefix: "27", itemDigits: 5, valueDigits: 5, decimals: 3, kind: "weight" }`.
 */
type VariableMeasureRule = {
  /** The leading digits, starting with 2: `"2"`, `"27"`, `"280"`. */
  prefix: string;
  /** Digits of the item code. */
  itemDigits: number;
  /** Digits of the value; `prefix + itemDigits + valueDigits` is 12. */
  valueDigits: number;
  /** Digits of the value after the decimal point: 3 for grams of a kilogram, 2 for kuruş. */
  decimals: number;
  /** What the value is. */
  kind: "weight" | "price";
};

/** What a variable-measure EAN-13 says under one rule. */
type VariableMeasure = {
  /** The rule that read it (the first of the list whose prefix matched). */
  rule: VariableMeasureRule;
  /** The item code, with its leading zeros. */
  item: string;
  /** The value as a whole number: `units / 10 ** rule.decimals`. */
  units: number;
};

const DIGITS = /^\d+$/;

/** Throws a `RangeError` for a rule that cannot describe an EAN-13. */
const checkRule = (rule: VariableMeasureRule): void => {
  const counts = [rule.itemDigits, rule.valueDigits, rule.decimals];
  if (
    !/^2\d*$/.test(rule.prefix) ||
    counts.some((count) => !Number.isInteger(count) || count < 0) ||
    rule.itemDigits < 1 ||
    rule.valueDigits < 1 ||
    rule.decimals > rule.valueDigits ||
    rule.prefix.length + rule.itemDigits + rule.valueDigits !== 12
  ) {
    throw new RangeError(
      `variable-measure EAN-13: the rule ${JSON.stringify(rule)} does not make 12 digits after a prefix starting with 2`
    );
  }
};

/**
 * The 13 digits of a variable-measure EAN-13: the rule's prefix, `item` padded with zeros to
 * `itemDigits`, `units` (the value as a whole number, `1.25 kg` at 3 decimals is 1250) padded to
 * `valueDigits`, the check digit. Encode it with `encodeEan13`. Throws a `RangeError` for a
 * rule that cannot be, a `BarcodeError` for an item that is not digits or too long
 * (`INVALID_CHARACTERS`, `INVALID_LENGTH`) and a value that is not a whole number from 0 or
 * does not fit (`INVALID_CHARACTERS`, `TOO_LONG`).
 */
const variableMeasureEan13 = (
  rule: VariableMeasureRule,
  item: string,
  units: number
): string => {
  checkRule(rule);
  if (!DIGITS.test(item)) {
    throw new BarcodeError(
      "INVALID_CHARACTERS",
      "variable-measure EAN-13: the item code takes digits only"
    );
  }
  if (item.length > rule.itemDigits) {
    throw new BarcodeError(
      "INVALID_LENGTH",
      `variable-measure EAN-13: the item code takes at most ${rule.itemDigits} digits`
    );
  }
  if (!Number.isSafeInteger(units) || units < 0) {
    throw new BarcodeError(
      "INVALID_CHARACTERS",
      "variable-measure EAN-13: the value is a whole number from 0"
    );
  }
  const value = String(units);
  if (value.length > rule.valueDigits) {
    throw new BarcodeError(
      "TOO_LONG",
      `variable-measure EAN-13: the value takes at most ${rule.valueDigits} digits`
    );
  }
  const twelve = `${rule.prefix}${item.padStart(rule.itemDigits, "0")}${value.padStart(rule.valueDigits, "0")}`;
  return `${twelve}${gs1CheckDigit(twelve)}`;
};

/**
 * Reads a scanned EAN-13 with the first rule whose prefix it starts with: the item code and the
 * value. Null when no rule matches or the code is not 13 digits with a correct check digit.
 * Throws a `RangeError` for a rule that cannot be.
 */
const readVariableMeasureEan13 = (
  code: string,
  rules: readonly VariableMeasureRule[]
): VariableMeasure | null => {
  rules.forEach(checkRule);
  const digits = code.trim();
  if (digits.length !== 13 || !isValidGs1(digits)) return null;
  const rule = rules.find((candidate) => digits.startsWith(candidate.prefix));
  if (rule === undefined) return null;
  const itemEnd = rule.prefix.length + rule.itemDigits;
  return {
    rule,
    item: digits.slice(rule.prefix.length, itemEnd),
    units: Number(digits.slice(itemEnd, 12)),
  };
};

export type { VariableMeasure, VariableMeasureRule };
export { readVariableMeasureEan13, variableMeasureEan13 };
