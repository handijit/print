import type {
  LabelData,
  LabelTemplate,
  LabelWarning,
  LabelWarningCode,
  Primitive,
} from "../../types/label";
import { BarcodeError } from "../barcode/barcode-error";
import { encodeDataMatrix, encodeGs1DataMatrix } from "../barcode/datamatrix";
import { encodeLinear } from "../barcode/linear";
import { encodeQr } from "../barcode/qr";
import {
  layoutDataMatrix,
  layoutLinear,
  layoutQr,
  linearRects,
} from "../render/barcode-layout";
import { bindText } from "./bindings";
import type { TextFont } from "./text-metrics";
import { wrapLabelText } from "./text-metrics";
import { MM_PER_INCH, POINT_IN_MM } from "./units.constants";

/** Options of `layoutLabel` and the renderers built on it. */
type LayoutOptions = {
  /** Printer resolution: positions and module widths snap to its dots. None by default. */
  dpi?: number;
  /**
   * The face text is wrapped in: `"printer"` (default) for ZPL, TSPL and EPL, `"inter"` for what
   * `renderLabelSvg`, `renderLabelsHtml` and `renderFormPage` draw (they set it themselves).
   */
  font?: TextFont;
};

/** A laid-out label: its primitives and what did not come out as designed. */
type LabelLayout = {
  /** Drawing primitives in millimetres, in the template's item order. */
  primitives: Primitive[];
  /** One warning per problem, naming the item. */
  warnings: LabelWarning[];
};

const LINE_HEIGHT = 1.15;
/** Items may overhang the label by this much (rounding in an editor) without a warning. */
const BOUNDS_TOLERANCE = 0.01;
const IMAGE_SOURCE =
  /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+=*$/;

/**
 * A template and one row of data as drawing primitives in millimetres, with what went wrong.
 * Every renderer (SVG, HTML, ZPL, TSPL, EPL) translates the same primitives; only the text's
 * line breaks follow the face it is drawn in (`options.font`). A value a barcode cannot carry
 * becomes an `INVALID_VALUE` warning; any other error is not swallowed.
 */
const layoutLabel = (
  template: LabelTemplate,
  data: LabelData,
  options: LayoutOptions = {}
): LabelLayout => {
  // A resolution that is not a positive number snaps nothing, as when none is given.
  const dot =
    options.dpi !== undefined && options.dpi > 0
      ? MM_PER_INCH / options.dpi
      : undefined;
  const primitives: Primitive[] = [];
  const warnings: LabelWarning[] = [];
  const warn = (itemId: string, code: LabelWarningCode, detail = ""): void => {
    warnings.push({ itemId, code, detail });
  };
  const encodeOrWarn = <T>(itemId: string, encode: () => T): T | null => {
    try {
      return encode();
    } catch (error) {
      if (!(error instanceof BarcodeError)) throw error;
      warn(itemId, "INVALID_VALUE", error.code);
      return null;
    }
  };

  for (const item of template.items) {
    if (
      item.x < -BOUNDS_TOLERANCE ||
      item.y < -BOUNDS_TOLERANCE ||
      item.x + item.width > template.widthMm + BOUNDS_TOLERANCE ||
      item.y + item.height > template.heightMm + BOUNDS_TOLERANCE
    ) {
      warn(item.id, "OUT_OF_BOUNDS");
    }
    const box = {
      x: item.x,
      y: item.y,
      width: item.width,
      height: item.height,
    };

    switch (item.type) {
      case "text": {
        const fontSize = item.fontSize * POINT_IN_MM;
        const fitLines = Math.max(
          1,
          Math.floor(item.height / (fontSize * LINE_HEIGHT) + 1e-6)
        );
        const { lines, isTruncated } = wrapLabelText(
          bindText(item.text, data),
          {
            width: item.width,
            fontSize,
            maxLines: Math.min(item.maxLines, fitLines),
            bold: item.bold,
            font: options.font,
          }
        );
        if (isTruncated) warn(item.id, "TEXT_TRUNCATED");
        lines.forEach((line, index) => {
          if (line === "") return;
          primitives.push({
            kind: "text",
            x: item.x,
            y: item.y + index * fontSize * LINE_HEIGHT,
            width: item.width,
            fontSize,
            points: item.fontSize,
            bold: item.bold,
            align: item.align,
            text: line,
            fit: false,
          });
        });
        break;
      }
      case "barcode": {
        const value = bindText(item.value, data).trim();
        if (value === "") {
          warn(item.id, "EMPTY_VALUE");
          break;
        }
        const code = encodeOrWarn(item.id, () =>
          encodeLinear(item.symbology, value)
        );
        if (code === null) break;
        const layout = layoutLinear(code, box, {
          showText: item.showText,
          dot,
        });
        if (layout.isCramped) warn(item.id, "CRAMPED");
        for (const rect of linearRects(code, layout, box)) {
          primitives.push({ kind: "rect", ...rect });
        }
        for (const piece of layout.texts) {
          const isEnd = piece.anchor === "end";
          primitives.push({
            kind: "text",
            x: isEnd
              ? piece.center - piece.width
              : piece.center - piece.width / 2,
            y: layout.textTop,
            width: piece.width,
            fontSize: layout.fontSize,
            points: layout.fontSize / POINT_IN_MM,
            bold: false,
            align: isEnd ? "right" : "center",
            text: piece.text,
            // EAN digit groups are spread under their half of the symbol.
            fit: !isEnd && piece.text.length > 1 && code.guards.length > 0,
          });
        }
        break;
      }
      case "qr": {
        const value = bindText(item.value, data).trim();
        if (value === "") {
          warn(item.id, "EMPTY_VALUE");
          break;
        }
        const code = encodeOrWarn(item.id, () =>
          encodeQr(value, { ecc: item.ecc })
        );
        if (code === null) break;
        const layout = layoutQr(code, box, 0, dot);
        if (layout.isCramped) warn(item.id, "CRAMPED");
        primitives.push({
          kind: "matrix",
          x: layout.left,
          y: layout.top,
          module: layout.module,
          cells: code.modules,
        });
        break;
      }
      case "datamatrix": {
        const value = bindText(item.value, data).trim();
        if (value === "") {
          warn(item.id, "EMPTY_VALUE");
          break;
        }
        const code = encodeOrWarn(item.id, () =>
          item.gs1 ? encodeGs1DataMatrix(value) : encodeDataMatrix(value)
        );
        if (code === null) break;
        const layout = layoutDataMatrix(code, box, 1, dot);
        if (layout.isCramped) warn(item.id, "CRAMPED");
        primitives.push({
          kind: "matrix",
          x: layout.left,
          y: layout.top,
          module: layout.module,
          cells: code.modules,
        });
        break;
      }
      case "line": {
        // A line thinner than one dot would not print at all.
        const thickness = Math.max(item.thickness, dot ?? 0);
        primitives.push(
          item.orientation === "horizontal"
            ? { kind: "rect", ...box, height: thickness }
            : { kind: "rect", ...box, width: thickness }
        );
        break;
      }
      case "box":
        primitives.push(
          item.filled
            ? { kind: "rect", ...box }
            : {
                kind: "frame",
                ...box,
                thickness: Math.max(item.thickness, dot ?? 0),
              }
        );
        break;
      case "image": {
        const src = IMAGE_SOURCE.test(item.src) ? item.src : null;
        if (item.bitmap === null) warn(item.id, "IMAGE_NOT_PRINTABLE");
        primitives.push({ kind: "image", ...box, src, bitmap: item.bitmap });
        break;
      }
    }
  }
  return { primitives, warnings };
};

export type { LabelLayout, LayoutOptions };
export { layoutLabel };
