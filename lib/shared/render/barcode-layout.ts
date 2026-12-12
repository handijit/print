import type {
  DataMatrixCode,
  LinearBarcode,
  QrCode,
} from "../../types/barcode";
import type { Box } from "../../types/common";
import { barRuns, snapDown } from "../helpers/geometry.helper";

/** Options of `layoutLinear`. */
type LinearLayoutOptions = {
  /** Draw the human-readable digits under the bars. Default true. */
  showText?: boolean;
  /** Height of the digits, in the drawing's units. Default nine modules, at most 40 % of the box. */
  fontSize?: number;
  /** Snap module widths and positions to this step (a printer dot in the drawing's units). */
  dot?: number;
};

/** One run of human-readable characters under a linear symbol. */
type LinearText = {
  /** The x the text is anchored at. */
  center: number;
  /** The characters. */
  text: string;
  /** The width the characters may take. */
  width: number;
  /** `middle` centres on `center`; `end` ends there (the first EAN-13 digit). */
  anchor: "middle" | "end";
};

/** Where each part of a linear symbol goes inside a box; shared by SVG and the printers. */
type LinearLayout = {
  /** Width of one module. */
  module: number;
  /** Left edge of the first bar. */
  left: number;
  /** Top of the bars. */
  top: number;
  /** Height of the bars. */
  barHeight: number;
  /** Height of the guard bars, which run down into the text (EAN). */
  guardHeight: number;
  /** Top of the human-readable text. */
  textTop: number;
  /** Height of the human-readable text; 0 without text. */
  fontSize: number;
  /** Whether text is drawn. */
  showText: boolean;
  /** Bearer frame thickness (ITF-14), 0 when none. */
  bearer: number;
  /** The text runs. */
  texts: LinearText[];
  /** True when the symbol needs more room than the box has (modules below one dot). */
  isCramped: boolean;
};

/** Where a QR symbol goes inside a box. */
type QrLayout = {
  /** Side of one module. */
  module: number;
  /** Left edge of the symbol (inside its quiet zone). */
  left: number;
  /** Top edge of the symbol (inside its quiet zone). */
  top: number;
  /** True when a module would be smaller than one dot. */
  isCramped: boolean;
};

const eanTexts = (
  code: LinearBarcode,
  module: number,
  left: number,
  center: (from: number, to: number) => number
): LinearText[] =>
  code.symbology === "ean13"
    ? [
        {
          center: left - module * 2,
          text: code.data.slice(0, 1),
          width: module * 7,
          anchor: "end",
        },
        {
          center: center(3, 45),
          text: code.data.slice(1, 7),
          width: module * 38,
          anchor: "middle",
        },
        {
          center: center(50, 92),
          text: code.data.slice(7),
          width: module * 38,
          anchor: "middle",
        },
      ]
    : [
        {
          center: center(3, 31),
          text: code.data.slice(0, 4),
          width: module * 25,
          anchor: "middle",
        },
        {
          center: center(36, 64),
          text: code.data.slice(4),
          width: module * 25,
          anchor: "middle",
        },
      ];

/** Fits a linear symbol into `box`, quiet zones included in the width. */
const layoutLinear = (
  code: LinearBarcode,
  box: Box,
  options: LinearLayoutOptions = {}
): LinearLayout => {
  const { dot } = options;
  const showText = options.showText ?? true;
  const totalModules = code.modules.length + code.quietZone * 2;
  const exact = box.width / totalModules;
  const module = snapDown(exact, dot);
  const isCramped = dot !== undefined && exact < dot;
  const barsWidth = module * code.modules.length;
  const centred = box.x + (box.width - barsWidth) / 2;
  const left = dot === undefined ? centred : Math.round(centred / dot) * dot;
  const fontSize = showText
    ? Math.min(options.fontSize ?? module * 9, box.height * 0.4)
    : 0;
  const textArea = showText ? fontSize * 1.15 : 0;
  const bearer = code.bearer ? Math.max(module * 2, dot ?? 0) : 0;
  const top = box.y + bearer;
  const barHeight = Math.max(module, box.height - textArea - bearer * 2);
  const hasGuards = code.guards.length > 0 && showText;
  const guardHeight = hasGuards ? barHeight + textArea * 0.5 : barHeight;
  const textTop = box.y + bearer * 2 + barHeight;
  const center = (from: number, to: number): number =>
    left + ((from + to) / 2) * module;
  let texts: LinearText[] = [];
  if (showText) {
    texts =
      code.symbology === "ean13" || code.symbology === "ean8"
        ? eanTexts(code, module, left, center)
        : [
            {
              center: center(0, code.modules.length),
              text: code.text ?? code.data,
              width: barsWidth,
              anchor: "middle",
            },
          ];
  }
  return {
    module,
    left,
    top,
    barHeight,
    guardHeight,
    textTop,
    fontSize,
    showText,
    bearer,
    texts,
    isCramped,
  };
};

/** The rectangles of a linear symbol (bars and bearer frame), in the drawing's units. */
const linearRects = (
  code: LinearBarcode,
  layout: LinearLayout,
  box: Box
): Box[] => {
  const inGuard = (start: number): boolean =>
    code.guards.some(([from, to]) => start >= from && start < to);
  const rects: Box[] = barRuns(code.modules).map(([start, length]) => ({
    x: layout.left + start * layout.module,
    y: layout.top,
    width: length * layout.module,
    height: inGuard(start) ? layout.guardHeight : layout.barHeight,
  }));
  if (layout.bearer > 0) {
    const frameLeft = layout.left - code.quietZone * layout.module;
    const frameWidth =
      (code.modules.length + code.quietZone * 2) * layout.module;
    const frameHeight = layout.barHeight + layout.bearer * 2;
    const thickness = layout.bearer;
    rects.push(
      { x: frameLeft, y: box.y, width: frameWidth, height: thickness },
      {
        x: frameLeft,
        y: box.y + frameHeight - thickness,
        width: frameWidth,
        height: thickness,
      },
      { x: frameLeft, y: box.y, width: thickness, height: frameHeight },
      {
        x: frameLeft + frameWidth - thickness,
        y: box.y,
        width: thickness,
        height: frameHeight,
      }
    );
  }
  return rects;
};

/** Fits a matrix of square modules into `box`, centred, modules snapped to `dot` when given. */
const layoutMatrix = (
  rows: number,
  columns: number,
  box: Box,
  quietZone: number,
  dot: number | undefined
): QrLayout => {
  const across = columns + quietZone * 2;
  const down = rows + quietZone * 2;
  const exact = Math.min(box.width / across, box.height / down);
  const module = snapDown(exact, dot);
  const snap = (value: number): number =>
    dot === undefined ? value : Math.round(value / dot) * dot;
  return {
    module,
    left: snap(box.x + (box.width - module * across) / 2 + quietZone * module),
    top: snap(box.y + (box.height - module * down) / 2 + quietZone * module),
    isCramped: dot !== undefined && exact < dot,
  };
};

/** Fits a QR symbol into `box`: square, centred, modules snapped to `dot` when given. */
const layoutQr = (
  code: QrCode,
  box: Box,
  quietZone = 0,
  dot?: number
): QrLayout => layoutMatrix(code.size, code.size, box, quietZone, dot);

/**
 * Fits a Data Matrix symbol into `box` with its quiet zone (one module, as ISO/IEC 16022 asks),
 * centred, modules snapped to `dot` when given.
 */
const layoutDataMatrix = (
  code: DataMatrixCode,
  box: Box,
  quietZone = 1,
  dot?: number
): QrLayout => layoutMatrix(code.rows, code.columns, box, quietZone, dot);

export type { LinearLayout, LinearLayoutOptions, LinearText, QrLayout };
export { layoutDataMatrix, layoutLinear, layoutQr, linearRects };
