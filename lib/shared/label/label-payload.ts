import type { LabelPage, LabelTemplate } from "../../types/label";
import type { CodePageId } from "../escpos/code-pages";
import type { PrintMethod } from "./thermal-options";
import { renderEpl } from "./epl";
import { renderLabelsHtml } from "./label-svg";
import { renderTspl } from "./tspl";
import { renderZpl } from "./zpl";

/** The printer a label job is rendered for: its language and what that language needs. */
type LabelTarget =
  | {
      /** ZPL II (Zebra and compatibles). */
      language: "zpl";
      dpi: 203 | 300 | 600;
      /** `^MTT` or `^MTD` for this job; the printer's setting when not given. */
      method?: PrintMethod;
    }
  | {
      /** TSPL (TSC and compatibles). */
      language: "tspl";
      dpi: 203 | 300 | 600;
      gapMm?: number;
      direction?: 0 | 1;
      /** `SET RIBBON ON` or `OFF` for this job; the printer's setting when not given. */
      method?: PrintMethod;
    }
  | {
      /** EPL2 (Zebra's EPL printers). */
      language: "epl";
      dpi: 203 | 300;
      gapMm?: number;
      codePage?: CodePageId;
      direction?: 0 | 1;
    }
  | {
      /** A page for a printer driver or a PDF (`@handijitcom/print/electron`). */
      language: "page";
      /** The document stylesheet inlined into the page (`renderLabelsHtml`'s `css`). */
      css: string;
      /** Snap positions to the printer's dots; none by default. */
      dpi?: number;
    };

/** What a label job sends: raw printer commands, or a document for a driver or a PDF. */
type LabelPayload =
  | {
      kind: "raw";
      /** ZPL and TSPL as text (sent as UTF-8), EPL as bytes in its code page. */
      data: string | Uint8Array;
    }
  | {
      kind: "html";
      /** One page per label (`renderLabelsHtml`). */
      html: string;
      /** The page size, the label's. */
      widthMm: number;
      heightMm: number;
    };

/**
 * Labels rendered for one printer: ZPL, TSPL or EPL commands to send raw (`sendRaw`), or the
 * HTML pages a driver printer or a PDF takes (`printHtmlSilently`, `printHtmlToPdf`).
 */
const renderLabelPayload = (
  template: LabelTemplate,
  pages: readonly LabelPage[],
  target: LabelTarget
): LabelPayload => {
  switch (target.language) {
    case "zpl":
      return { kind: "raw", data: renderZpl(template, pages, target) };
    case "tspl":
      return { kind: "raw", data: renderTspl(template, pages, target) };
    case "epl":
      return { kind: "raw", data: renderEpl(template, pages, target) };
    case "page":
      return {
        kind: "html",
        html: renderLabelsHtml(template, pages, {
          css: target.css,
          ...(target.dpi === undefined ? {} : { dpi: target.dpi }),
        }),
        widthMm: template.widthMm,
        heightMm: template.heightMm,
      };
    default:
      throw new TypeError(
        `renderLabelPayload: unknown language ${String((target as { language: unknown }).language)}`
      );
  }
};

export type { LabelPayload, LabelTarget };
export { renderLabelPayload };
