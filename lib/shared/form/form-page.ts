import type { LabelData, LabelTemplate, LabelWarning } from "../../types/label";
import { renderLabelsHtml } from "../label/label-svg";
import { layoutLabel } from "../label/layout-label";
import type { LayoutOffsets } from "./offsets";
import { offsetTemplate } from "./offsets";

/**
 * A sheet the form is fed on, for a printer that takes no paper of the form's size: the form
 * lies on it `xMm` from the left and `yMm` from the top edge.
 */
type FormSheet = {
  widthMm: number;
  heightMm: number;
  xMm: number;
  yMm: number;
};

/** Options of `renderFormPage`. */
type FormPageOptions = {
  /** The document stylesheet inlined into the page (`renderLabelsHtml`'s `css`). */
  css: string;
  /** The printer's calibration for this form; none by default. */
  offsets?: LayoutOffsets;
  /** Snap positions to the printer's dots; none by default. */
  dpi?: number;
  /** Print the form on a larger sheet; the page is the form's size by default. */
  sheet?: FormSheet;
};

/** A form ready for `printHtmlSilently` or `printHtmlToPdf`. */
type FormPage = {
  /** One page at `widthMm` × `heightMm`. */
  html: string;
  widthMm: number;
  heightMm: number;
  /**
   * The layout's warnings on the form itself: a value that did not fit its box
   * (`TEXT_TRUNCATED`), an item the calibration moved off the form (`OUT_OF_BOUNDS`). A cheque
   * or a note with a warning should not be printed.
   */
  warnings: LabelWarning[];
};

const fitsOn = (template: LabelTemplate, sheet: FormSheet): boolean =>
  [sheet.widthMm, sheet.heightMm, sheet.xMm, sheet.yMm].every(
    Number.isFinite
  ) &&
  sheet.xMm >= 0 &&
  sheet.yMm >= 0 &&
  sheet.xMm + template.widthMm <= sheet.widthMm &&
  sheet.yMm + template.heightMm <= sheet.heightMm;

/**
 * One filled pre-printed form (a cheque on a bank's leaf, a note) as a page aligned to the
 * form: the template's items at their places in millimetres, moved by the printer's
 * calibration, on a page of the form's size or on `sheet`, in the theme's look
 * (`options.css`). Throws a `RangeError` for a calibration `layoutOffsetsProblems` finds wrong
 * or a form that does not fit on its sheet, a `TypeError` when `options.css` is not a string.
 */
const renderFormPage = (
  template: LabelTemplate,
  data: LabelData,
  options: FormPageOptions
): FormPage => {
  const form =
    options.offsets === undefined
      ? template
      : offsetTemplate(template, options.offsets);
  const layout = options.dpi === undefined ? {} : { dpi: options.dpi };
  // The page is drawn in the theme's body face, so its warnings come from the same line breaks.
  const { warnings } = layoutLabel(form, data, { ...layout, font: "inter" });
  const { sheet } = options;
  if (sheet !== undefined && !fitsOn(template, sheet)) {
    throw new RangeError("renderFormPage: the form does not fit on the sheet");
  }
  const page: LabelTemplate =
    sheet === undefined
      ? form
      : {
          widthMm: sheet.widthMm,
          heightMm: sheet.heightMm,
          items: form.items.map((item) => ({
            ...item,
            x: item.x + sheet.xMm,
            y: item.y + sheet.yMm,
          })),
        };
  return {
    html: renderLabelsHtml(page, [{ data, copies: 1 }], {
      ...layout,
      css: options.css,
    }),
    widthMm: page.widthMm,
    heightMm: page.heightMm,
    warnings,
  };
};

export type { FormPage, FormPageOptions, FormSheet };
export { renderFormPage };
