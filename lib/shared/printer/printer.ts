import type { CodePageId } from "../escpos/code-pages";
import type { LabelTarget } from "../label/label-payload";
import { parseNetworkAddress } from "./network-address";

/** How the program reaches a printer: raw TCP (port 9100) or the system's driver. */
type PrinterConnection = "network" | "driver";

/**
 * What a printer is sent: label commands (ZPL, TSPL, EPL), ESC/POS for a receipt printer on the
 * network, or pages (HTML) through the driver.
 */
type PrinterLanguage = "zpl" | "tspl" | "epl" | "escpos" | "page";

/** What paper a printer holds: labels, a receipt roll or sheets (A4, A5). */
type PrinterMedia = "label" | "receipt" | "sheet";

/** The paper loaded in a printer (its paper memory), in millimetres. */
type PrinterPaper = {
  /** Width: the label's, the roll's or the sheet's. */
  widthMm: number;
  /** Height: the label's or the sheet's; 0 for a receipt roll, printed at its content's length. */
  heightMm: number;
  /** The gap between labels; 0 for continuous media. */
  gapMm: number;
};

/** A printer as the program keeps it (`@handijitcom/print/sqlite`'s `print_printer`). */
type Printer = {
  /** The row's id in this installation. */
  id: number;
  /** The name the user gave it. */
  name: string;
  connection: PrinterConnection;
  /** `host[:port]` for a network printer; the system's printer name for a driver printer. */
  address: string;
  language: PrinterLanguage;
  media: PrinterMedia;
  /** The head's resolution. */
  dpi: 203 | 300 | 600;
  paper: PrinterPaper;
  /** ESC/POS and EPL: the code page text is sent in; null for the language's default. */
  codePage: CodePageId | null;
  /** TSPL and EPL: print direction; null for the printer's own setting. */
  direction: 0 | 1 | null;
  /** The printer a job goes to when this one fails; null when none. */
  fallbackPrinterId: number | null;
  /** The printer chosen for its media when a job names none. */
  isDefault: boolean;
  /** A passive printer is kept but takes no job. */
  status: "active" | "passive";
  /** ISO 8601 UTC. */
  createdAt: string;
  /** ISO 8601 UTC. */
  updatedAt: string;
};

/** What a form saves: a printer without its id and times. */
type PrinterInput = Omit<Printer, "id" | "createdAt" | "updatedAt"> & {
  /** The printer to change; absent or null for a new one. */
  id?: number | null;
};

/**
 * Why a printer's settings or a print job cannot be saved; the caller words it for its user.
 * `FALLBACK_NOT_FOUND` and `INVALID_COUNT` come from the store.
 */
type PrintProblemCode =
  | "NAME_REQUIRED"
  | "INVALID_ADDRESS"
  | "ADDRESS_REQUIRED"
  | "LANGUAGE_NEEDS_NETWORK"
  | "LANGUAGE_NEEDS_DRIVER"
  | "LANGUAGE_MEDIA_MISMATCH"
  | "INVALID_DPI"
  | "INVALID_PAPER"
  | "INVALID_CODE_PAGE"
  | "FALLBACK_IS_ITSELF"
  | "FALLBACK_NOT_FOUND"
  | "INVALID_COUNT";

/** One problem with one field of a printer's settings or a job's input. */
type PrintProblem = {
  /** The field: `name`, `address`, `language`, `dpi`, `paper`, `codePage`, `fallbackPrinterId`. */
  field: string;
  code: PrintProblemCode;
};

const DPIS: readonly number[] = [203, 300, 600];
const CODE_PAGES: readonly string[] = ["pc857", "wpc1254", "pc437"];
/** The longest label, roll width or sheet side the package takes: 2 m. */
const MAX_PAPER_MM = 2000;

const paperProblem = (input: PrinterInput): boolean => {
  const { widthMm, heightMm, gapMm } = input.paper;
  const fine = (value: number, min: number): boolean =>
    Number.isFinite(value) && value >= min && value <= MAX_PAPER_MM;
  return (
    !fine(widthMm, 1) ||
    !fine(gapMm, 0) ||
    (input.media === "receipt" ? !fine(heightMm, 0) : !fine(heightMm, 1))
  );
};

/**
 * What is wrong with a printer's settings, field by field; empty when they can be saved. A
 * network printer needs an address `parseNetworkAddress` reads and a raw language (ZPL, TSPL,
 * EPL for labels, ESC/POS for receipts); a driver printer needs the system's name and takes
 * pages. Only a receipt roll may have no height. The fallback is checked against the printer
 * itself here; that it exists is the store's to check.
 */
const printerProblems = (input: PrinterInput): PrintProblem[] => {
  const problems: PrintProblem[] = [];
  const add = (field: string, code: PrintProblemCode): void => {
    problems.push({ field, code });
  };
  if (input.name.trim() === "") add("name", "NAME_REQUIRED");
  if (input.connection === "network") {
    if (parseNetworkAddress(input.address) === null) {
      add("address", "INVALID_ADDRESS");
    }
    if (input.language === "page") add("language", "LANGUAGE_NEEDS_DRIVER");
  } else {
    if (input.address.trim() === "") add("address", "ADDRESS_REQUIRED");
    if (input.language !== "page") add("language", "LANGUAGE_NEEDS_NETWORK");
  }
  const labelLanguage =
    input.language === "zpl" ||
    input.language === "tspl" ||
    input.language === "epl";
  if (
    (labelLanguage && input.media !== "label") ||
    (input.language === "escpos" && input.media !== "receipt")
  ) {
    add("language", "LANGUAGE_MEDIA_MISMATCH");
  }
  if (
    !DPIS.includes(input.dpi) ||
    (input.language === "epl" && input.dpi === 600)
  ) {
    add("dpi", "INVALID_DPI");
  }
  if (paperProblem(input)) add("paper", "INVALID_PAPER");
  if (input.codePage !== null && !CODE_PAGES.includes(input.codePage)) {
    add("codePage", "INVALID_CODE_PAGE");
  }
  if (
    input.fallbackPrinterId !== null &&
    input.id !== undefined &&
    input.id !== null &&
    input.fallbackPrinterId === input.id
  ) {
    add("fallbackPrinterId", "FALLBACK_IS_ITSELF");
  }
  return problems;
};

/**
 * What `renderLabelPayload` needs to render labels for a printer: its language, resolution,
 * gap, code page and direction, and for a page printer the document stylesheet
 * (`options.css`, from `readDocumentCss()`). Null for a receipt printer on ESC/POS, which prints
 * receipts (`renderReceipt`), not labels. Throws a `TypeError` for a page printer without
 * `options.css`.
 */
const labelTargetOf = (
  printer: Printer,
  options: { css?: string } = {}
): LabelTarget | null => {
  const direction =
    printer.direction === null ? {} : { direction: printer.direction };
  switch (printer.language) {
    case "zpl":
      return { language: "zpl", dpi: printer.dpi };
    case "tspl":
      return {
        language: "tspl",
        dpi: printer.dpi,
        gapMm: printer.paper.gapMm,
        ...direction,
      };
    case "epl":
      return {
        language: "epl",
        dpi: printer.dpi === 300 ? 300 : 203,
        gapMm: printer.paper.gapMm,
        ...(printer.codePage === null ? {} : { codePage: printer.codePage }),
        ...direction,
      };
    case "page":
      if (typeof options.css !== "string") {
        throw new TypeError(
          "labelTargetOf: a page printer needs options.css, the document stylesheet"
        );
      }
      return { language: "page", css: options.css, dpi: printer.dpi };
    default:
      return null;
  }
};

export type {
  Printer,
  PrinterConnection,
  PrinterInput,
  PrinterLanguage,
  PrinterMedia,
  PrinterPaper,
  PrintProblem,
  PrintProblemCode,
};
export { labelTargetOf, printerProblems };
