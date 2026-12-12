import type { LabelItem, LabelTemplate } from "../../types/label";
import type { LayoutOffsets, OffsetMm } from "./offsets";
import { offsetTemplate } from "./offsets";

/** A calibration page and where its marks should land. */
type CalibrationPage = {
  /** The form's items as framed boxes named by their ids, and the marks, calibrated. */
  template: LabelTemplate;
  /**
   * The centres of the marks' crosses as designed, from the form's left and top edges: the
   * `expected` of a `calibratedOffsets` measure.
   */
  marks: OffsetMm[];
};

/** How far a mark sits in from the form's corners, in millimetres. */
const MARK_INSET_MM = 10;
const ARM_MM = 3;
const STROKE_MM = 0.2;
const ID_POINTS = 6;
const ID_HEIGHT_MM = 3;

const cross = (index: number, mark: OffsetMm, shift: OffsetMm): LabelItem[] => [
  {
    id: `mark${index}-h`,
    type: "line",
    x: mark.xMm + shift.xMm - ARM_MM,
    y: mark.yMm + shift.yMm - STROKE_MM / 2,
    width: 2 * ARM_MM,
    height: STROKE_MM,
    orientation: "horizontal",
    thickness: STROKE_MM,
  },
  {
    id: `mark${index}-v`,
    type: "line",
    x: mark.xMm + shift.xMm - STROKE_MM / 2,
    y: mark.yMm + shift.yMm - ARM_MM,
    width: STROKE_MM,
    height: 2 * ARM_MM,
    orientation: "vertical",
    thickness: STROKE_MM,
  },
  // The coordinates sit towards the middle of the form: below right of the top left cross,
  // above left of the bottom right one.
  {
    id: `mark${index}-text`,
    type: "text",
    x:
      index === 0
        ? mark.xMm + shift.xMm + 1
        : mark.xMm + shift.xMm - 1 - 2 * MARK_INSET_MM,
    y:
      index === 0
        ? mark.yMm + shift.yMm + 1
        : mark.yMm + shift.yMm - 1 - ID_HEIGHT_MM,
    width: 2 * MARK_INSET_MM,
    height: ID_HEIGHT_MM,
    text: `${mark.xMm}, ${mark.yMm} mm`,
    fontSize: ID_POINTS,
    bold: false,
    align: index === 0 ? "left" : "right",
    maxLines: 1,
  },
];

/**
 * A page to calibrate a pre-printed form with (the cheque print calibration screen): each item
 * of the form as a thin frame named by its id, and crosses `MARK_INSET_MM` in from the top
 * left and the bottom right corners (one when the form is too small for two), all moved by
 * the printer's current calibration (`offsets`; a cross by the whole layout's shift). Print
 * it on the form (or on plain paper laid over it), measure where the crosses landed from the
 * form's edges, and pass each `marks` entry with what was measured to `calibratedOffsets`.
 * Throws a `RangeError` for a calibration `layoutOffsetsProblems` finds wrong.
 */
const calibrationTemplate = (
  template: LabelTemplate,
  offsets: LayoutOffsets = { xMm: 0, yMm: 0 }
): CalibrationPage => {
  const shifted = offsetTemplate(template, offsets);
  const marks: OffsetMm[] = [{ xMm: MARK_INSET_MM, yMm: MARK_INSET_MM }];
  if (
    template.widthMm >= 4 * MARK_INSET_MM &&
    template.heightMm >= 4 * MARK_INSET_MM
  ) {
    marks.push({
      xMm: template.widthMm - MARK_INSET_MM,
      yMm: template.heightMm - MARK_INSET_MM,
    });
  }
  const frames = shifted.items.flatMap((item): LabelItem[] => [
    {
      id: `${item.id}-frame`,
      type: "box",
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
      thickness: STROKE_MM,
      filled: false,
    },
    {
      id: item.id,
      type: "text",
      x: item.x + 0.5,
      y: item.y + 0.5,
      width: Math.max(1, item.width - 1),
      height: Math.min(ID_HEIGHT_MM, Math.max(1, item.height - 1)),
      text: item.id,
      fontSize: ID_POINTS,
      bold: false,
      align: "left",
      maxLines: 1,
    },
  ]);
  return {
    template: {
      widthMm: template.widthMm,
      heightMm: template.heightMm,
      items: [
        ...frames,
        ...marks.flatMap((mark, index) => cross(index, mark, offsets)),
      ],
    },
    marks,
  };
};

export type { CalibrationPage };
export { calibrationTemplate, MARK_INSET_MM };
