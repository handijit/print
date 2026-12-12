import type { LabelData, LabelPage } from "../../types/label";

/** What `numberedLabelPages` numbers. */
type NumberedLabelOptions = {
  /** How many labels; a whole number from 1 to `MAX_NUMBERED_LABELS`. */
  count: number;
  /** The first number; a whole number, 0 or more. */
  start: number;
  /** The field the number is written to. Default `"no"`. */
  field?: string;
  /** Pad the number with leading zeros to this many digits. Default 0 (no padding). */
  digits?: number;
  /** Text before the number, e.g. `"H-"`. Default empty. */
  prefix?: string;
  /** The fields every label shares (the order number, the customer). */
  data?: LabelData;
  /** Copies of each numbered label. Default 1. */
  copies?: number;
};

/** The most labels one numbered set holds. */
const MAX_NUMBERED_LABELS = 10_000;

const isWhole = (value: number, min: number, max: number): boolean =>
  Number.isSafeInteger(value) && value >= min && value <= max;

/**
 * A numbered label set (a piece's tags: 1 of 12, 2 of 12, …) as pages for any label renderer:
 * label n carries `start + n` in `field`, padded to `digits` and after `prefix`, beside the
 * shared `data`. Throws a `RangeError` for a count, start, digit count or copy count that is
 * not a whole number in range, or a set whose last number is not a safe integer.
 */
const numberedLabelPages = (options: NumberedLabelOptions): LabelPage[] => {
  const {
    count,
    start,
    field = "no",
    digits = 0,
    prefix = "",
    data = {},
    copies = 1,
  } = options;
  if (!isWhole(count, 1, MAX_NUMBERED_LABELS)) {
    throw new RangeError(
      `numberedLabelPages: count must be a whole number from 1 to ${MAX_NUMBERED_LABELS}`
    );
  }
  if (!isWhole(start, 0, Number.MAX_SAFE_INTEGER - count + 1)) {
    throw new RangeError(
      "numberedLabelPages: start must be a whole number, 0 or more, and the set must end at a safe integer"
    );
  }
  if (!isWhole(digits, 0, 16)) {
    throw new RangeError(
      "numberedLabelPages: digits must be a whole number from 0 to 16"
    );
  }
  if (!isWhole(copies, 1, MAX_NUMBERED_LABELS)) {
    throw new RangeError(
      `numberedLabelPages: copies must be a whole number from 1 to ${MAX_NUMBERED_LABELS}`
    );
  }
  return Array.from({ length: count }, (_unused, index) => ({
    data: {
      ...data,
      [field]: `${prefix}${String(start + index).padStart(digits, "0")}`,
    },
    copies,
  }));
};

export type { NumberedLabelOptions };
export { MAX_NUMBERED_LABELS, numberedLabelPages };
