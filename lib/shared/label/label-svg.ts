import { PAPERS } from "@handijitcom/document-theme";

import type {
  LabelData,
  LabelPage,
  LabelTemplate,
  LabelWarning,
  Primitive,
} from "../../types/label";
import { barRuns, cellsToModules } from "../helpers/geometry.helper";
import {
  BODY_FONT,
  escapeXml,
  fmt,
  MONO_FONT,
  rectPath,
} from "../helpers/svg.helper";
import type { LayoutOptions } from "./layout-label";
import { layoutLabel } from "./layout-label";
import { measureText } from "./text-metrics";

/** A label as SVG, with what did not come out as designed. */
type LabelSvg = {
  /** An SVG document sized in millimetres. */
  svg: string;
  /** The warnings of the layout pass. */
  warnings: LabelWarning[];
};

/** Options of `renderLabelsHtml`. */
type LabelsHtmlOptions = LayoutOptions & {
  /**
   * The document stylesheet the print window needs, inlined into the page: `@handijitcom/ui`'s
   * `tokens.css` and `fonts.css` (fonts as `data:` URLs) and `@handijitcom/document-theme`'s
   * `styles.css`, in that order. `readDocumentCss()` of `@handijitcom/print/node` reads it.
   */
  css: string;
};

/** Distance from the top of a text line to its baseline, in font sizes. */
const ASCENT = 0.88;

const svgPrimitive = (primitive: Primitive): string => {
  switch (primitive.kind) {
    case "rect":
      return `<rect x="${fmt(primitive.x)}" y="${fmt(primitive.y)}" width="${fmt(primitive.width)}" height="${fmt(primitive.height)}"/>`;
    case "frame": {
      // The stroke is centred on the path, so the path runs half a stroke inside the box.
      const half = primitive.thickness / 2;
      const width = Math.max(0, primitive.width - primitive.thickness);
      const height = Math.max(0, primitive.height - primitive.thickness);
      return `<rect x="${fmt(primitive.x + half)}" y="${fmt(primitive.y + half)}" width="${fmt(width)}" height="${fmt(height)}" fill="none" stroke="#000" stroke-width="${fmt(primitive.thickness)}"/>`;
    }
    case "text": {
      const { align } = primitive;
      const anchor =
        align === "left" ? "start" : align === "center" ? "middle" : "end";
      const x =
        align === "left"
          ? primitive.x
          : align === "center"
            ? primitive.x + primitive.width / 2
            : primitive.x + primitive.width;
      const spread = primitive.fit
        ? ` textLength="${fmt(Math.min(primitive.width, measureText(primitive.text, primitive.fontSize) * 1.15))}" lengthAdjust="spacing"`
        : "";
      const weight = primitive.bold ? ' font-weight="700"' : "";
      // A barcode's digits (spread over the bars) are a code: the theme's mono face.
      const face = primitive.fit ? ` ${MONO_FONT}` : "";
      return `<text x="${fmt(x)}" y="${fmt(primitive.y + primitive.fontSize * ASCENT)}" font-size="${fmt(primitive.fontSize)}" text-anchor="${anchor}"${weight}${spread}${face}>${escapeXml(primitive.text)}</text>`;
    }
    case "matrix": {
      let path = "";
      primitive.cells.forEach((row, y) => {
        for (const [start, length] of barRuns(cellsToModules(row))) {
          path += rectPath(
            primitive.x + start * primitive.module,
            primitive.y + y * primitive.module,
            length * primitive.module,
            primitive.module
          );
        }
      });
      return `<path d="${path}" shape-rendering="crispEdges"/>`;
    }
    case "image":
      return primitive.src === null
        ? ""
        : `<image x="${fmt(primitive.x)}" y="${fmt(primitive.y)}" width="${fmt(primitive.width)}" height="${fmt(primitive.height)}" preserveAspectRatio="xMidYMid meet" href="${escapeXml(primitive.src)}"/>`;
  }
};

/** One label as an SVG document sized in millimetres (screen preview, file, PDF). */
const renderLabelSvg = (
  template: LabelTemplate,
  data: LabelData,
  options: LayoutOptions = {}
): LabelSvg => {
  const { primitives, warnings } = layoutLabel(template, data, options);
  const width = fmt(template.widthMm);
  const height = fmt(template.heightMm);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}" ${BODY_FONT} fill="#000"><rect width="${width}" height="${height}" fill="#fff"/>${primitives.map(svgPrimitive).join("")}</svg>`;
  return { svg, warnings };
};

// The page box of an absolute layout: the template's items are placed in millimetres from the
// paper's edge (inside the theme's margins when the template is the theme's, as
// `stockLabelTemplate` draws), so the page is the paper with no margin of its own.
const pageRule = (width: string, height: string): string =>
  `@page{size:${width} ${height};margin:0}`;

// The theme's classes for the paper the template is drawn on: a size the theme names gets its
// paper's classes (`hd-doc hd-doc--label hd-doc--label-40x30`); any other is a plain document.
const rootClass = (template: LabelTemplate): string =>
  Object.values(PAPERS).find(
    (paper) =>
      paper.widthMm === template.widthMm && paper.heightMm === template.heightMm
  )?.className ?? "hd-doc";

/**
 * Labels as one HTML document, one label per page at the label's own size: what Electron's
 * `printToPDF` and a silent `print` to a driver printer take (see `@handijitcom/print/electron`).
 * Its look is `@handijitcom/document-theme`'s: `options.css` (the stylesheet the print window
 * loads no other way) inlined, the root carries the theme's paper classes and each label is an
 * `hd-sheet` (a new page) holding an `hd-code` drawing. Copies are repeated pages, so one print
 * call carries the whole job. The document has no script and no outside resource, so it prints
 * from a window with JavaScript off. It has no CSP `<meta>` either: Chromium fails to load a
 * `data:` document that has one. Throws a `TypeError` when `options.css` is not a string.
 */
const renderLabelsHtml = (
  template: LabelTemplate,
  pages: readonly LabelPage[],
  options: LabelsHtmlOptions
): string => {
  const { css, ...layout } = options;
  if (typeof css !== "string") {
    throw new TypeError(
      "renderLabelsHtml: options.css must be the document stylesheet (readDocumentCss())"
    );
  }
  const body = pages
    .flatMap((page) => {
      const { svg } = renderLabelSvg(template, page.data, layout);
      const drawing = svg.replace("<svg ", '<svg class="hd-code" ');
      return Array.from(
        { length: Math.max(0, page.copies) },
        () => `<div class="hd-sheet">${drawing}</div>`
      );
    })
    .join("");
  const width = `${fmt(template.widthMm)}mm`;
  const height = `${fmt(template.heightMm)}mm`;
  // A closing tag inside the stylesheet would end the <style> element early.
  const style = css.replace(/<\/style/gi, "<\\/style");
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><style>${style}${pageRule(width, height)}</style></head><body class="${rootClass(template)}">${body}</body></html>`;
};

export type { LabelsHtmlOptions, LabelSvg };
export { renderLabelSvg, renderLabelsHtml };
