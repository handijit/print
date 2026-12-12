import { PAPERS } from "@handijitcom/document-theme";

import type { QrEcc } from "../../types/barcode";
import type { LabelItem, LabelTemplate } from "../../types/label";
import type { PrintMethod } from "./thermal-options";

/** The label materials the programs offer: plain paper, waterproof and outdoor. */
type LabelStockId = "paper" | "waterproof" | "outdoor";

/** A label material and how a label on it is printed. */
type LabelStock = {
  id: LabelStockId;
  /** The name a program shows (Turkish). */
  name: string;
  /**
   * Direct thermal paper darkens with heat, light and water; synthetic (waterproof) and
   * polyester (outdoor) labels are printed through a ribbon. Pass it as the job's `method`.
   */
  method: PrintMethod;
  /** The error correction of the stock templates' QR codes: higher where a code gets scuffed. */
  qrEcc: QrEcc;
};

/**
 * The label stocks behind `stockLabelTemplate`: paper (direct thermal), waterproof (synthetic,
 * through a ribbon: a tag that goes through washing or sits in a damp place) and outdoor
 * (polyester, through a ribbon: an elevator cabin, a fire extinguisher, a boiler room).
 */
const LABEL_STOCKS: readonly LabelStock[] = Object.freeze([
  Object.freeze({
    id: "paper",
    name: "Kâğıt (doğrudan termal)",
    method: "direct",
    qrEcc: "M",
  } as const),
  Object.freeze({
    id: "waterproof",
    name: "Suya dayanıklı (sentetik, ribbonlu)",
    method: "transfer",
    qrEcc: "Q",
  } as const),
  Object.freeze({
    id: "outdoor",
    name: "Dış ortam (polyester, ribbonlu)",
    method: "transfer",
    qrEcc: "Q",
  } as const),
]);

/** Options of `stockLabelTemplate`. */
type StockLabelOptions = {
  /**
   * A second QR code beside the first, bound to `{link}` (a ready message link from
   * `whatsAppChatUrl` or `smsUri`); the note gives way to it. Default false.
   */
  secondQr?: boolean;
};

/** The label sizes a stock template is drawn for: the service labels' sizes (40 × 30, 60 × 40, 100 × 50). */
type LabelPaperName = "label-40x30" | "label-60x40" | "label-100x50";

const GAP_MM = 1;

// The rows of each size: title and code heights in millimetres, their points. The label's size
// and margins are the theme's (`PAPERS`).
const ROWS: Readonly<
  Record<
    LabelPaperName,
    { titleMm: number; titlePt: number; codeMm: number; codePt: number }
  >
> = {
  "label-40x30": { titleMm: 5, titlePt: 9, codeMm: 4, codePt: 8 },
  "label-60x40": { titleMm: 6, titlePt: 11, codeMm: 5, codePt: 10 },
  "label-100x50": { titleMm: 8, titlePt: 14, codeMm: 6, codePt: 12 },
};

const NOTE_PT = 7;
const NOTE_LINE_MM = 3.2;

/**
 * A starter template for one of the service labels' sizes (`@handijitcom/document-theme`'s
 * `PAPERS`: `label-40x30`, `label-60x40`, `label-100x50`) on one of `LABEL_STOCKS`: the title
 * (`{title}`) on top, a QR code of `{qr}` under it with the note (`{note}`) beside it, or a
 * second QR code of `{link}` (`secondQr`), and the code (`{code}`) at the bottom, inside the
 * theme's label margins. Throws a `RangeError` for a size or stock that is not in the lists. A
 * program copies it into its template store (`@handijitcom/doc-template`) and changes it from
 * there.
 */
const stockLabelTemplate = (
  paper: LabelPaperName,
  stockId: LabelStockId,
  options: StockLabelOptions = {}
): LabelTemplate => {
  const stock = LABEL_STOCKS.find((candidate) => candidate.id === stockId);
  if (typeof paper !== "string" || !Object.hasOwn(ROWS, paper)) {
    throw new RangeError(
      `stockLabelTemplate: unknown label size ${String(paper)}; use one of ${Object.keys(ROWS).join(", ")}`
    );
  }
  if (stock === undefined) {
    throw new RangeError(
      `stockLabelTemplate: unknown stock ${String(stockId)}`
    );
  }
  const rows = ROWS[paper];
  const { widthMm, heightMm, marginsMm } = PAPERS[paper];
  const { top, right, bottom, left } = marginsMm;
  const inner = widthMm - left - right;
  const qrTop = top + rows.titleMm + GAP_MM;
  const codeTop = heightMm - bottom - rows.codeMm;
  const side = codeTop - GAP_MM - qrTop;
  const items: LabelItem[] = [
    {
      id: "title",
      type: "text",
      x: left,
      y: top,
      width: inner,
      height: rows.titleMm,
      text: "{title}",
      fontSize: rows.titlePt,
      bold: true,
      align: "left",
      maxLines: 1,
    },
    {
      id: "qr",
      type: "qr",
      x: left,
      y: qrTop,
      width: side,
      height: side,
      value: "{qr}",
      ecc: stock.qrEcc,
    },
    options.secondQr === true
      ? {
          id: "link",
          type: "qr",
          x: widthMm - right - side,
          y: qrTop,
          width: side,
          height: side,
          value: "{link}",
          ecc: stock.qrEcc,
        }
      : {
          id: "note",
          type: "text",
          x: left + side + GAP_MM,
          y: qrTop,
          width: inner - side - GAP_MM,
          height: side,
          text: "{note}",
          fontSize: NOTE_PT,
          bold: false,
          align: "left",
          maxLines: Math.max(1, Math.floor(side / NOTE_LINE_MM)),
        },
    {
      id: "code",
      type: "text",
      x: left,
      y: codeTop,
      width: inner,
      height: rows.codeMm,
      text: "{code}",
      fontSize: rows.codePt,
      bold: true,
      align: "center",
      maxLines: 1,
    },
  ];
  return { widthMm, heightMm, items };
};

export type { LabelPaperName, LabelStock, LabelStockId, StockLabelOptions };
export { LABEL_STOCKS, stockLabelTemplate };
