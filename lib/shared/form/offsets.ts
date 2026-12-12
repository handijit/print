import type { LabelItem, LabelTemplate } from "../../types/label";

/** A shift in millimetres: right and down are positive. */
type OffsetMm = {
  xMm: number;
  yMm: number;
};

/**
 * A printer's calibration for one pre-printed form (a bank's cheque leaf, a note form): a
 * shift of the whole layout, and per item a shift on top of it (an item by its id). What a
 * program saves for the form and the printer (`cheques.calibrate`).
 */
type LayoutOffsets = OffsetMm & {
  /** Shifts of single items by id, added to the whole layout's. */
  items?: Readonly<Record<string, OffsetMm>>;
};

/** Why a calibration cannot be used; `path` names the value (`xMm`, `items.amount.yMm`). */
type LayoutOffsetProblem = {
  path: string;
  code: "NOT_A_NUMBER" | "OUT_OF_RANGE" | "UNKNOWN_ITEM";
};

/**
 * The largest shift, whole layout and item added, in millimetres either way: a form further
 * off than this sits in the printer wrongly, which no calibration should hide.
 */
const MAX_OFFSET_MM = 50;

const STEP = 100;
/** Millimetres to a hundredth, so sums of tenths do not print as 0.30000000000000004. */
const round = (value: number): number => {
  const rounded = Math.round(value * STEP) / STEP;
  return Object.is(rounded, -0) ? 0 : rounded;
};

/** An item's own shift; only the record's own keys count (`constructor` is no item's). */
const ownOffset = (offsets: LayoutOffsets, id: string): OffsetMm | undefined =>
  offsets.items !== undefined && Object.hasOwn(offsets.items, id)
    ? offsets.items[id]
    : undefined;

const checkPair = (
  pair: OffsetMm,
  base: OffsetMm,
  path: string,
  problems: LayoutOffsetProblem[]
): void => {
  for (const axis of ["xMm", "yMm"] as const) {
    const value = pair[axis];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      problems.push({ path: `${path}${axis}`, code: "NOT_A_NUMBER" });
    } else if (Math.abs(value + base[axis]) > MAX_OFFSET_MM) {
      problems.push({ path: `${path}${axis}`, code: "OUT_OF_RANGE" });
    }
  }
};

/**
 * What is wrong with a calibration: values that are not finite numbers, shifts (an item's
 * with the whole layout's) beyond `MAX_OFFSET_MM`, and, with a template, item ids it does not
 * have. Empty when the calibration can be used.
 */
const layoutOffsetsProblems = (
  offsets: LayoutOffsets,
  template?: LabelTemplate
): LayoutOffsetProblem[] => {
  const problems: LayoutOffsetProblem[] = [];
  const zero = { xMm: 0, yMm: 0 };
  checkPair(offsets, zero, "", problems);
  // A layout shift already reported is not reported again on every item.
  const usable = (value: number): number =>
    Number.isFinite(value) && Math.abs(value) <= MAX_OFFSET_MM ? value : 0;
  const base = { xMm: usable(offsets.xMm), yMm: usable(offsets.yMm) };
  const ids =
    template === undefined
      ? null
      : new Set(template.items.map((item) => item.id));
  for (const [id, pair] of Object.entries(offsets.items ?? {})) {
    if (ids !== null && !ids.has(id)) {
      problems.push({ path: `items.${id}`, code: "UNKNOWN_ITEM" });
      continue;
    }
    checkPair(pair, base, `items.${id}.`, problems);
  }
  return problems;
};

const assertUsable = (
  offsets: LayoutOffsets,
  template: LabelTemplate | undefined,
  caller: string
): void => {
  const problems = layoutOffsetsProblems(offsets, template);
  if (problems.length > 0) {
    throw new RangeError(
      `${caller}: ${problems.map((problem) => `${problem.path} ${problem.code}`).join(", ")}`
    );
  }
};

/**
 * The template with every item moved by the calibration: the whole layout's shift plus the
 * item's own. The size stays; an item moved past an edge comes out as an `OUT_OF_BOUNDS`
 * warning of the layout. Throws a `RangeError` for a calibration `layoutOffsetsProblems`
 * finds wrong.
 */
const offsetTemplate = (
  template: LabelTemplate,
  offsets: LayoutOffsets
): LabelTemplate => {
  assertUsable(offsets, template, "offsetTemplate");
  const items = template.items.map((item): LabelItem => {
    const own = ownOffset(offsets, item.id);
    return {
      ...item,
      x: round(item.x + offsets.xMm + (own?.xMm ?? 0)),
      y: round(item.y + offsets.yMm + (own?.yMm ?? 0)),
    };
  });
  return { ...template, items };
};

/** What the user measured on a printed calibration page. */
type CalibrationMeasure = {
  /** Where the mark should be, from the form's left and top edges (a `calibrationTemplate` mark). */
  expected: OffsetMm;
  /** Where it came out, from the same edges. */
  measured: OffsetMm;
  /** The item the measure corrects; the whole layout when absent. */
  itemId?: string;
};

/**
 * The calibration corrected by one measure: the mark's distance from where it should be is
 * taken off the current shift (of the whole layout, or of the item). The page measured must
 * have been printed with `current`. Throws a `RangeError` when the result is out of range.
 */
const calibratedOffsets = (
  current: LayoutOffsets,
  measure: CalibrationMeasure
): LayoutOffsets => {
  const dx = measure.expected.xMm - measure.measured.xMm;
  const dy = measure.expected.yMm - measure.measured.yMm;
  let next: LayoutOffsets;
  if (measure.itemId === undefined) {
    next = {
      ...current,
      xMm: round(current.xMm + dx),
      yMm: round(current.yMm + dy),
    };
  } else {
    const own = ownOffset(current, measure.itemId) ?? { xMm: 0, yMm: 0 };
    next = {
      ...current,
      items: {
        ...current.items,
        [measure.itemId]: {
          xMm: round(own.xMm + dx),
          yMm: round(own.yMm + dy),
        },
      },
    };
  }
  assertUsable(next, undefined, "calibratedOffsets");
  return next;
};

export type {
  CalibrationMeasure,
  LayoutOffsetProblem,
  LayoutOffsets,
  OffsetMm,
};
export {
  calibratedOffsets,
  layoutOffsetsProblems,
  MAX_OFFSET_MM,
  offsetTemplate,
};
