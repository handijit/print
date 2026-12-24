import { PAPERS } from "@handijitcom/document-theme";
import type { MarginsMm } from "@handijitcom/document-theme";
import { PrinterError } from "@handijitcom/print";

import { measureLoadedHeightMm } from "./content-height";
import { htmlDataUrl } from "./html-data-url";
import type {
  JobSizeMm,
  PrintWindow,
  PrintWindowFactory,
  RollWindow,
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

// document-theme 1.8 makes a page wider at the right for its last line and gives it back in the
// document; a document that gives it back is laid on a page that has it. One written before (kept
// with its own styles) is not, and prints as it did.
const LINE_ROOM = /@media print\{\.hd-doc\{margin-right:([\d.]+)mm\}\}/;
const lineRoomOf = (html: string): number =>
  Number(LINE_ROOM.exec(html)?.[1] ?? 0);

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

const tenths = (value: number): number => Math.round(value * 10) / 10;

/** The loaded document as PDF bytes at a page size, edge to edge; its `@page` rule wins. */
const loadedToPdf = (
  window: RollWindow,
  widthMm: number,
  heightMm: number
): Promise<Uint8Array> =>
  window.webContents.printToPDF({
    pageSize: { width: widthMm / MM_PER_INCH, height: heightMm / MM_PER_INCH },
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    printBackground: true,
    preferCSSPageSize: true,
  });

const PDF_PAGE = /\/Type\s*\/Page\b/g;

/** How many pages a PDF of the print engine has: its page objects are written in plain text. */
const pageCount = (pdf: Uint8Array): number =>
  (new TextDecoder("latin1").decode(pdf).match(PDF_PAGE) ?? []).length;

/** The longest page a PDF can hold (200 inches): only the document's own breaks part it. */
const LONGEST_MM = 5080;
/** How much a roll grows at a time, at least and as a share of its length. */
const GROWTH_MM = 2;
const GROWTH_SHARE = 0.015;

/**
 * Loads a document for a roll of `widthMm` and returns its page length: the content laid out
 * between the roll's side margins, plus its top and bottom margins. The print engine lays boxes
 * out a little taller than the screen layout that is measured, so the length is tried in print
 * and grown until the last line stands on the page; the document stays loaded at that length.
 */
const loadRoll = async (
  window: RollWindow,
  html: string,
  widthMm: number
): Promise<number> => {
  await window.loadURL(htmlDataUrl(html));
  const roll = rollMargins(widthMm);
  const margins = {
    ...roll,
    right: Math.max(roll.right - lineRoomOf(html), 0),
  };
  const content = await measureLoadedHeightMm(
    window,
    widthMm - margins.left - margins.right
  );
  const pagesAt = async (length: number): Promise<number> => {
    await window.loadURL(
      htmlDataUrl(withPageSize(html, widthMm, length, margins))
    );
    return pageCount(await loadedToPdf(window, widthMm, length));
  };
  let length = tenths(content + margins.top + margins.bottom);
  let pages = await pagesAt(length);
  if (pages <= 1) return length;
  // Receipts merged into one document stand on pages of their own however long the page is (the
  // length above is the tallest one's).
  const own = await pagesAt(LONGEST_MM);
  if (pages <= own) await pagesAt(length);
  while (pages > own && length < LONGEST_MM) {
    length = Math.min(
      LONGEST_MM,
      tenths(length + Math.max(GROWTH_MM, length * GROWTH_SHARE))
    );
    pages = await pagesAt(length);
  }
  return length;
};

/**
 * Loads the job's document into the window and returns its page height: as given, or, for
 * `"content"`, measured; the document is then loaded with that page size.
 */
const loadJob = async (
  window: PrintWindow,
  html: string,
  widthMm: number,
  heightMm: number | "content"
): Promise<number> => {
  if (heightMm === "content") return loadRoll(window, html, widthMm);
  await window.loadURL(htmlDataUrl(html));
  return heightMm;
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
    return await loadRoll(window, html, widthMm);
  } finally {
    window.destroy();
  }
};

/**
 * Loads a document into the caller's own window at a receipt roll's page (`widthMm` wide, as long
 * as the content) and returns the page length in millimetres: for a host that prints the window
 * itself, through the system's dialog. The window stays open; print it or save it as a PDF with
 * that size and `preferCSSPageSize`. Rejects as `measureHtmlHeight` does.
 */
const loadHtmlRoll = (
  window: RollWindow,
  { html, widthMm }: { html: string; widthMm: number }
): Promise<number> => loadRoll(window, html, widthMm);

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
    return await loadedToPdf(window, widthMm, height);
  } finally {
    window.destroy();
  }
};

export type { PdfJob, SilentPrintJob };
export { loadHtmlRoll, measureHtmlHeight, printHtmlSilently, printHtmlToPdf };
