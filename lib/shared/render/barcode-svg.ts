import type {
  Barcode,
  DataMatrixCode,
  LinearBarcode,
  QrCode,
} from "../../types/barcode";
import type { Box } from "../../types/common";
import { barRuns, cellsToModules } from "../helpers/geometry.helper";
import { escapeXml, fmt, MONO_FONT, rectPath } from "../helpers/svg.helper";
import type { LinearLayoutOptions } from "./barcode-layout";
import type { QrLayout } from "./barcode-layout";
import {
  layoutDataMatrix,
  layoutLinear,
  layoutQr,
  linearRects,
} from "./barcode-layout";

/** Options of `renderBarcodeSvg`. */
type BarcodeSvgOptions = {
  /** Size of one module, in pixels. Default 2. */
  module?: number;
  /** Bar height of a linear symbol, in pixels. Default 40 modules. */
  height?: number;
  /** Draw the human-readable digits under a linear symbol. Default true. */
  showText?: boolean;
  /** Quiet zone of a QR (default 4) or Data Matrix (default 1) symbol, in modules, as their standards ask. */
  quietZone?: number;
};

/**
 * SVG elements (a path and texts) of a linear symbol fitted into `box`, to place inside an
 * SVG of your own; quiet zones are included in the width.
 */
const linearSvgElements = (
  code: LinearBarcode,
  box: Box,
  options: LinearLayoutOptions = {}
): string => {
  const layout = layoutLinear(code, box, options);
  const path = linearRects(code, layout, box)
    .map((rect) => rectPath(rect.x, rect.y, rect.width, rect.height))
    .join("");
  const texts = layout.texts
    .map((piece) => {
      const spread =
        piece.anchor === "middle" && piece.text.length > 1
          ? ` textLength="${fmt(Math.min(piece.width, piece.text.length * layout.fontSize * 0.62))}" lengthAdjust="spacing"`
          : "";
      const y = fmt(layout.textTop + layout.fontSize * 0.95);
      return `<text x="${fmt(piece.center)}" y="${y}" font-size="${fmt(layout.fontSize)}" text-anchor="${piece.anchor}"${spread}>${escapeXml(piece.text)}</text>`;
    })
    .join("");
  return `<path d="${path}" fill="#000"/>${texts}`;
};

/** One path of a matrix's dark modules, row runs merged. */
const matrixPath = (
  modules: readonly (readonly boolean[])[],
  { module, left, top }: QrLayout
): string => {
  let path = "";
  modules.forEach((row, y) => {
    for (const [start, length] of barRuns(cellsToModules(row))) {
      path += rectPath(
        left + start * module,
        top + y * module,
        length * module,
        module
      );
    }
  });
  return `<path d="${path}" fill="#000" shape-rendering="crispEdges"/>`;
};

/**
 * SVG elements (one path) of a QR symbol fitted into `box`, to place inside an SVG of your
 * own. `quietZone` is in modules; `dot` snaps modules to a printer dot.
 */
const qrSvgElements = (
  code: QrCode,
  box: Box,
  quietZone = 0,
  dot?: number
): string => matrixPath(code.modules, layoutQr(code, box, quietZone, dot));

/**
 * SVG elements (one path) of a Data Matrix symbol fitted into `box` with its quiet zone, to
 * place inside an SVG of your own. `quietZone` is in modules (default 1); `dot` snaps modules
 * to a printer dot.
 */
const dataMatrixSvgElements = (
  code: DataMatrixCode,
  box: Box,
  quietZone = 1,
  dot?: number
): string =>
  matrixPath(code.modules, layoutDataMatrix(code, box, quietZone, dot));

/** A barcode as a standalone SVG document, sized in pixels (for a screen, a file or an `<img>`). */
const renderBarcodeSvg = (
  code: Barcode,
  options: BarcodeSvgOptions = {}
): string => {
  const module = options.module ?? 2;
  if (code.symbology === "datamatrix") {
    const quietZone = options.quietZone ?? 1;
    const width = (code.columns + quietZone * 2) * module;
    const height = (code.rows + quietZone * 2) * module;
    const box = { x: 0, y: 0, width, height };
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(width)}" height="${fmt(height)}" viewBox="0 0 ${fmt(width)} ${fmt(height)}"><rect width="100%" height="100%" fill="#fff"/>${dataMatrixSvgElements(code, box, quietZone)}</svg>`;
  }
  if (code.symbology === "qr") {
    const quietZone = options.quietZone ?? 4;
    const side = (code.size + quietZone * 2) * module;
    const box = { x: 0, y: 0, width: side, height: side };
    const sideText = fmt(side);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${sideText}" height="${sideText}" viewBox="0 0 ${sideText} ${sideText}"><rect width="100%" height="100%" fill="#fff"/>${qrSvgElements(code, box, quietZone)}</svg>`;
  }
  const showText = options.showText ?? true;
  const fontSize = module * 9;
  const width = (code.modules.length + code.quietZone * 2) * module;
  const height =
    (options.height ?? module * 40) + (showText ? fontSize * 1.15 : 0);
  const box = { x: 0, y: 0, width, height };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${fmt(width)}" height="${fmt(height)}" viewBox="0 0 ${fmt(width)} ${fmt(height)}" ${MONO_FONT}><rect width="100%" height="100%" fill="#fff"/>${linearSvgElements(code, box, { showText, fontSize })}</svg>`;
};

export type { BarcodeSvgOptions };
export {
  dataMatrixSvgElements,
  linearSvgElements,
  qrSvgElements,
  renderBarcodeSvg,
};
