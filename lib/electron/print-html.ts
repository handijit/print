import { PAPERS } from "@handijitcom/document-theme";
import type { MarginsMm } from "@handijitcom/document-theme";
import { PrinterError } from "@handijitcom/print";

import { measureLoadedHeightMm } from "./content-height";
import { htmlDataUrl } from "./html-data-url";
import type {
  JobSizeMm,
  PrintWindow,
  PrintWindowFactory,
} from "./print-window";

/** What `printHtmlSilently` prints, and where. */
type SilentPrintJob = JobSizeMm & {
  /** The document, e.g. from `renderLabelsHtml`. */
  html: string;
  /** The printer's system name (`SystemPrinter.name`); the system default when absent. */
  deviceName?: string;
};

/** What `printHtmlToPdf` renders. */
type PdfJob = JobSizeMm & {
  /** The document, e.g. from `renderLabelsHtml`. */
  html: string;
};

const MICRONS_PER_MM = 1000;
const MM_PER_INCH = 25.4;
const DEFAULT_FAILURE = "The print job failed";

const HEAD_END = /<\/head>/i;

const NO_MARGINS: Readonly<MarginsMm> = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
};

// A roll's margins are the theme's for a roll of that width (80 mm: 3 · 4, 58 mm: 3 · 5); a roll
// the theme does not know prints edge to edge.
const rollMargins = (widthMm: number): Readonly<MarginsMm> =>
  Object.values(PAPERS).find(
    (paper) => paper.kind === "roll" && paper.widthMm === widthMm
  )?.marginsMm ?? NO_MARGINS;

// Millimetres as CSS wants them: at most two decimals.
const mm = (value: number): string => `${Number(value.toFixed(2))}mm`;

/**
 * The document with an `@page` rule of its own after its styles, so a size the document
 * declares (a roll template's default length) gives way to the measured one; the margins are
 * the roll's.
 */
const withPageSize = (
  html: string,
  widthMm: number,
  heightMm: number,
  margins: Readonly<MarginsMm>
): string => {
  const { top, right, bottom, left } = margins;
  const style = `<style>@page{size:${mm(widthMm)} ${mm(heightMm)};margin:${[top, right, bottom, left].map(mm).join(" ")}}</style>`;
  const end = HEAD_END.exec(html);
  return end === null
    ? `${style}${html}`
    : `${html.slice(0, end.index)}${style}${html.slice(end.index)}`;
};

/**
 * The page length of a roll of `widthMm` whose document is loaded in `window`: the content laid
 * out between the roll's side margins, plus its top and bottom margins.
 */
const measureRoll = async (
  window: PrintWindow,
  widthMm: number
): Promise<{ length: number; margins: Readonly<MarginsMm> }> => {
  const margins = rollMargins(widthMm);
  const content = await measureLoadedHeightMm(
    window,
    widthMm - margins.left - margins.right
  );
  const length = Math.round((content + margins.top + margins.bottom) * 10) / 10;
  return { length, margins };
};

/**
 * Loads the job's document into the window and returns its page height: as given, or, for
 * `"content"`, measured from the loaded document, which is then loaded again with that page
 * size.
 */
const loadJob = async (
  window: PrintWindow,
  html: string,
  widthMm: number,
  heightMm: number | "content"
): Promise<number> => {
  await window.loadURL(htmlDataUrl(html));
  if (heightMm !== "content") return heightMm;
  const { length, margins } = await measureRoll(window, widthMm);
  await window.loadURL(
    htmlDataUrl(withPageSize(html, widthMm, length, margins))
  );
  return length;
};

/**
 * Prints an HTML document to a system printer without a dialog, at the given page size and
 * without printer margins (the document's `@page` rule sets its own), from a fresh window that
 * is destroyed afterwards. With `heightMm: "content"` (a receipt roll) the page is as long as
 * the document laid out on the roll (`measureHtmlHeight`), and that size and the roll's theme
 * margins replace an `@page` rule the document declares.
 * Rejects with a `PrinterError` (`FAILED`, carrying Electron's reason) when the job fails.
 */
const printHtmlSilently = async (
  createWindow: PrintWindowFactory,
  { html, deviceName, widthMm, heightMm }: SilentPrintJob
): Promise<void> => {
  const window = createWindow();
  try {
    const height = await loadJob(window, html, widthMm, heightMm);
    await new Promise<void>((resolve, reject) => {
      window.webContents.print(
        {
          silent: true,
          ...(deviceName === undefined ? {} : { deviceName }),
          printBackground: true,
          margins: { marginType: "none" },
          pageSize: {
            width: Math.round(widthMm * MICRONS_PER_MM),
            height: Math.round(height * MICRONS_PER_MM),
          },
        },
        (success, failureReason) => {
          if (success) {
            resolve();
            return;
          }
          const reason = failureReason === "" ? DEFAULT_FAILURE : failureReason;
          reject(new PrinterError("FAILED", reason));
        }
      );
    });
  } finally {
    window.destroy();
  }
};

/**
 * The page length in millimetres a document takes on a receipt roll of `widthMm`, measured in a
 * fresh window that is destroyed afterwards: what `heightMm: "content"` prints at. The content
 * is laid out between the theme's margins for a roll of that width (`PAPERS["receipt-80"]`,
 * `PAPERS["receipt-58"]`), which the length includes; a roll the theme does not know has none.
 * Rejects with a `PrinterError` (`FAILED`) when it cannot be measured.
 */
const measureHtmlHeight = async (
  createWindow: PrintWindowFactory,
  { html, widthMm }: { html: string; widthMm: number }
): Promise<number> => {
  const window = createWindow();
  try {
    await window.loadURL(htmlDataUrl(html));
    return (await measureRoll(window, widthMm)).length;
  } finally {
    window.destroy();
  }
};

/**
 * Renders an HTML document to PDF bytes at the given page size, without margins, from a fresh
 * window that is destroyed afterwards; `heightMm: "content"` measures a roll as
 * `printHtmlSilently` does.
 */
const printHtmlToPdf = async (
  createWindow: PrintWindowFactory,
  { html, widthMm, heightMm }: PdfJob
): Promise<Uint8Array> => {
  const window = createWindow();
  try {
    const height = await loadJob(window, html, widthMm, heightMm);
    return await window.webContents.printToPDF({
      pageSize: {
        width: widthMm / MM_PER_INCH,
        height: height / MM_PER_INCH,
      },
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      printBackground: true,
      preferCSSPageSize: true,
    });
  } finally {
    window.destroy();
  }
};

export type { PdfJob, SilentPrintJob };
export { measureHtmlHeight, printHtmlSilently, printHtmlToPdf };
